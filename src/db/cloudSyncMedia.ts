import { db } from './database';
import { recordDiagnostic } from './diagnostics';
import {
  buildRemoteMediaPath,
  bytesToBase64,
  createGitBlob,
  createGitCommit,
  createGitTree,
  FETCH_TIMEOUT_MS,
  getBranchHeadCommit,
  getCommitTreeSha,
  listTreeBlobPaths,
  normalizeRepoPath,
  updateBranchRef,
  type GitTreeEntry,
} from './githubApi';
import {
  extractMediaArrayBuffer,
  migrateLegacyMediaBlobsToBytes,
} from './mediaBinary';
import type { BackupPayload, MediaAssetMeta } from './types';

const MAX_MEDIA_UPLOADS_PER_COMMIT = 10;
const MEDIA_UPLOAD_CONCURRENCY = 2;

export function formatPhotoDeltaSuffix(uploaded: number, deleted: number): string {
  if (uploaded === 0 && deleted === 0) return '';
  const parts: string[] = [];
  if (uploaded > 0) parts.push(`+${uploaded}枚`);
  if (deleted > 0) parts.push(`-${deleted}枚`);
  return `（写真 ${parts.join(' / ')}）`;
}

export function stripUnsyncedMediaAssets(payload: BackupPayload): BackupPayload {
  if (!payload.data.mediaAssets) return payload;
  return {
    ...payload,
    data: {
      ...payload.data,
      mediaAssets: payload.data.mediaAssets.filter((m) => Boolean(m.remotePath && m.remoteSha)),
    },
  };
}

async function runWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;

  const runner = async () => {
    while (nextIndex < items.length) {
      const idx = nextIndex;
      nextIndex += 1;
      const item = items[idx];
      if (item === undefined) continue;
      results[idx] = await worker(item);
    }
  };

  const count = Math.min(Math.max(1, limit), items.length);
  await Promise.all(Array.from({ length: count }, () => runner()));
  return results;
}

export interface PendingPhotoUpload {
  meta: MediaAssetMeta;
  remotePath: string;
  bytes: Uint8Array;
}

export async function collectPendingMediaChanges(
  filePath: string,
  basePayload: BackupPayload,
  previousRemoteMedia: readonly MediaAssetMeta[]
): Promise<{ pendingUploads: PendingPhotoUpload[]; pathsToDelete: string[] }> {
  await migrateLegacyMediaBlobsToBytes();
  const mediaList = basePayload.data.mediaAssets ?? [];
  const needUpload = mediaList.filter((m) => !m.remotePath || !m.remoteSha);
  const pendingUploads: PendingPhotoUpload[] = [];

  if (needUpload.length > 0) {
    const localRecords = await db.mediaAssets.bulkGet(needUpload.map((m) => m.id));
    for (let i = 0; i < needUpload.length; i += 1) {
      const meta = needUpload[i];
      const rec = localRecords[i];
      if (!meta || !rec) continue;
      const buf = await extractMediaArrayBuffer(rec);
      if (!buf || buf.byteLength === 0) continue;
      const remotePath = meta.remotePath?.trim() || buildRemoteMediaPath(filePath, meta);
      pendingUploads.push({ meta, remotePath, bytes: new Uint8Array(buf) });
    }
  }

  const survivingRemotePaths = new Set<string>();
  for (const m of mediaList) {
    if (m.remotePath) survivingRemotePaths.add(normalizeRepoPath(m.remotePath));
  }
  const deleteSet = new Set<string>();
  for (const prev of previousRemoteMedia) {
    if (!prev.remotePath) continue;
    const normalized = normalizeRepoPath(prev.remotePath);
    if (normalized && !survivingRemotePaths.has(normalized)) {
      deleteSet.add(normalized);
    }
  }

  return { pendingUploads, pathsToDelete: Array.from(deleteSet) };
}

export type BatchCommitResult =
  | {
      ok: true;
      committed: boolean;
      sha: string | null;
      uploadedCount: number;
      deletedCount: number;
    }
  | {
      ok: false;
      conflict: boolean;
      branchMissing?: boolean;
      error: string;
    };

export async function commitMediaAndJsonBatched(params: {
  owner: string;
  name: string;
  branch: string;
  filePath: string;
  token: string;
  basePayload: BackupPayload;
  pendingUploads: PendingPhotoUpload[];
  pathsToDelete: string[];
  commitMessageBase: string;
  forceCommitJsonWhenNoRealDelete: boolean;
}): Promise<BatchCommitResult> {
  const {
    owner,
    name,
    branch,
    filePath,
    token,
    basePayload,
    pendingUploads,
    pathsToDelete,
    commitMessageBase,
    forceCommitJsonWhenNoRealDelete,
  } = params;

  const normalizedJsonPath = normalizeRepoPath(filePath);
  const uploadChunks: PendingPhotoUpload[][] = [];
  if (pendingUploads.length === 0) {
    uploadChunks.push([]);
  } else {
    for (let i = 0; i < pendingUploads.length; i += MAX_MEDIA_UPLOADS_PER_COMMIT) {
      uploadChunks.push(pendingUploads.slice(i, i + MAX_MEDIA_UPLOADS_PER_COMMIT));
    }
  }

  const uploadedLinks = new Map<string, { remotePath: string; remoteSha: string }>();
  let totalUploaded = 0;
  let totalDeleted = 0;
  let latestJsonSha: string | null = null;
  let committedAny = false;

  for (let chunkIdx = 0; chunkIdx < uploadChunks.length; chunkIdx += 1) {
    const chunk = uploadChunks[chunkIdx] ?? [];
    const isFirstChunk = chunkIdx === 0;

    // 1. まず現在のブランチHEADとベースTreeを確認
    const headRes = await getBranchHeadCommit(owner, name, branch, token);
    if (!headRes.ok) {
      return { ok: false, conflict: false, error: headRes.error };
    }
    if (!headRes.exists) {
      return {
        ok: false,
        conflict: false,
        branchMissing: true,
        error: 'リモートブランチが未作成です',
      };
    }

    const commitTreeRes = await getCommitTreeSha(owner, name, headRes.commitSha, token);
    if (!commitTreeRes.ok) {
      return { ok: false, conflict: false, error: commitTreeRes.error };
    }

    // 2. 削除対象がある場合、実在するblobパスのみに絞って GitHub Trees API の 422 を防ぐ
    let verifiedDeletes: string[] = [];
    if (isFirstChunk && pathsToDelete.length > 0) {
      const treeListRes = await listTreeBlobPaths(owner, name, commitTreeRes.treeSha, token);
      if (!treeListRes.ok) {
        return { ok: false, conflict: false, error: treeListRes.error };
      }
      if (treeListRes.truncated) {
        recordDiagnostic(
          'warn',
          'sync',
          'リモートツリーが上限で切り詰められたため古い画像削除をスキップしました'
        );
      } else {
        verifiedDeletes = pathsToDelete.filter((p) => treeListRes.paths.has(p));
      }
    }

    if (chunk.length === 0 && verifiedDeletes.length === 0 && !forceCommitJsonWhenNoRealDelete) {
      continue;
    }

    // 3. このチャンクの画像バイナリを並列2で Git Blob としてアップロード
    const uploadedEntries = await runWithConcurrency(
      chunk,
      MEDIA_UPLOAD_CONCURRENCY,
      async (item) => {
        const b64 = bytesToBase64(item.bytes);
        const res = await createGitBlob(owner, name, token, b64, 'base64');
        return { item, res };
      }
    );

    const chunkLinked: Array<{ id: string; remotePath: string; remoteSha: string }> = [];
    const treeEntries: GitTreeEntry[] = [];
    for (const entry of uploadedEntries) {
      if (!entry.res.ok) {
        return { ok: false, conflict: false, error: entry.res.error };
      }
      const normalizedPath = normalizeRepoPath(entry.item.remotePath);
      chunkLinked.push({
        id: entry.item.meta.id,
        remotePath: normalizedPath,
        remoteSha: entry.res.sha,
      });
      treeEntries.push({
        path: normalizedPath,
        mode: '100644',
        type: 'blob',
        sha: entry.res.sha,
      });
    }

    for (const delPath of verifiedDeletes) {
      treeEntries.push({
        path: delPath,
        mode: '100644',
        type: 'blob',
        sha: null,
      });
    }

    // 4. このチャンクまでにアップロード完了した写真のみを含めた同期JSONを生成して Blob 化
    const effectiveLinks = new Map(uploadedLinks);
    for (const link of chunkLinked) {
      effectiveLinks.set(link.id, { remotePath: link.remotePath, remoteSha: link.remoteSha });
    }

    const chunkMediaAssets: MediaAssetMeta[] = [];
    for (const m of basePayload.data.mediaAssets ?? []) {
      const link = effectiveLinks.get(m.id);
      if (link) {
        chunkMediaAssets.push({
          ...m,
          remotePath: link.remotePath,
          remoteSha: link.remoteSha,
        });
      } else if (m.remotePath && m.remoteSha) {
        chunkMediaAssets.push(m);
      }
    }
    chunkMediaAssets.sort((a, b) => a.id.localeCompare(b.id));

    const chunkPayload: BackupPayload = {
      ...basePayload,
      data: {
        ...basePayload.data,
        mediaAssets: chunkMediaAssets,
      },
    };

    const jsonBlobRes = await createGitBlob(
      owner,
      name,
      token,
      JSON.stringify(chunkPayload, null, 2),
      'utf-8',
      FETCH_TIMEOUT_MS
    );
    if (!jsonBlobRes.ok) {
      return { ok: false, conflict: false, error: jsonBlobRes.error };
    }

    treeEntries.push({
      path: normalizedJsonPath,
      mode: '100644',
      type: 'blob',
      sha: jsonBlobRes.sha,
    });

    // 5. Tree → Commit → Ref 更新（1コミットに集約）
    const newTreeRes = await createGitTree(owner, name, token, commitTreeRes.treeSha, treeEntries);
    if (!newTreeRes.ok) {
      return { ok: false, conflict: false, error: newTreeRes.error };
    }

    const suffix = formatPhotoDeltaSuffix(chunkLinked.length, verifiedDeletes.length);
    const partLabel =
      uploadChunks.length > 1 ? ` [${chunkIdx + 1}/${uploadChunks.length}]` : '';
    const commitRes = await createGitCommit(
      owner,
      name,
      token,
      `${commitMessageBase}${suffix}${partLabel}`,
      newTreeRes.treeSha,
      headRes.commitSha
    );
    if (!commitRes.ok) {
      return { ok: false, conflict: false, error: commitRes.error };
    }

    const refRes = await updateBranchRef(owner, name, branch, token, commitRes.commitSha);
    if (!refRes.ok) {
      return { ok: false, conflict: refRes.conflict, error: refRes.error };
    }

    // 6. コミット確定後にのみローカルへ remotePath / remoteSha を書き戻す（updatedAt は変更しない）
    for (const link of chunkLinked) {
      uploadedLinks.set(link.id, { remotePath: link.remotePath, remoteSha: link.remoteSha });
      await db.mediaAssets.update(link.id, {
        remotePath: link.remotePath,
        remoteSha: link.remoteSha,
      });
    }

    committedAny = true;
    latestJsonSha = jsonBlobRes.sha;
    totalUploaded += chunkLinked.length;
    totalDeleted += verifiedDeletes.length;
  }

  return {
    ok: true,
    committed: committedAny,
    sha: latestJsonSha,
    uploadedCount: totalUploaded,
    deletedCount: totalDeleted,
  };
}
