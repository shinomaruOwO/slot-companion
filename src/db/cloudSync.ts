import {
  exportBackupPayload,
  importBackupPayload,
  reconcileAndApplyRemotePayload,
  recordLastBackupNow,
  validateBackupJson,
} from './backup';
import {
  loadRepoSyncConfig,
  saveRepoSyncConfig,
  type GitRepoSyncConfig,
  type SyncDirection,
} from './cloudSyncState';
import { db } from './database';
import { recordDiagnostic } from './diagnostics';
import {
  blobToBase64,
  buildRemoteMediaPath,
  captureTokenExpirationHeader,
  createGitBlob,
  createGitCommit,
  createGitTree,
  decodeBase64ToUtf8,
  encodePathSegments,
  encodeUtf8ToBase64,
  FETCH_TIMEOUT_MS,
  fetchContentsFileBase64,
  fetchWithTimeout,
  getBranchHeadCommit,
  getCommitTreeSha,
  githubHeaders,
  listTreeBlobPaths,
  normalizeRepoPath,
  parseRepoSlug,
  updateBranchRef,
  type GitTreeEntry,
} from './githubApi';
import { normalizeBackupPayload } from './normalize';
import { extractSessionIdFromMediaOwnerKey } from './syncMerge';
import type { BackupPayload, MediaAssetMeta } from './types';

export {
  loadRepoSyncConfig,
  saveRepoSyncConfig,
  type GitRepoSyncConfig,
  type SyncDirection,
};

const MAX_MEDIA_UPLOADS_PER_COMMIT = 10;
const MEDIA_UPLOAD_CONCURRENCY = 2;

export function getTokenExpirationWarning(
  tokenExpiresAt: string | null | undefined,
  nowMs = Date.now()
): { level: 'expired' | 'soon'; message: string; daysRemaining: number } | null {
  if (!tokenExpiresAt) return null;
  const normalized = tokenExpiresAt.replace(' UTC', 'Z').replace(' ', 'T');
  const expiresMs = Date.parse(normalized);
  if (Number.isNaN(expiresMs)) return null;
  const diffDays = Math.ceil((expiresMs - nowMs) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) {
    return {
      level: 'expired',
      daysRemaining: diffDays,
      message: 'GitHubトークンの有効期限が切れています。新しいトークンを発行して更新してください。',
    };
  }
  if (diffDays <= 14) {
    return {
      level: 'soon',
      daysRemaining: diffDays,
      message: `GitHubトークンの有効期限まで残り約${diffDays}日です。期限前にトークンを更新してください。`,
    };
  }
  return null;
}

async function fetchRemoteFile(
  owner: string,
  name: string,
  branch: string,
  filePath: string,
  token: string
): Promise<
  | { ok: true; exists: false }
  | { ok: true; exists: true; sha: string; payload: BackupPayload }
  | { ok: false; error: string }
> {
  const res = await fetchContentsFileBase64(owner, name, branch, filePath, token);
  if (!res.ok) return { ok: false, error: res.error };
  if (!res.exists) return { ok: true, exists: false };

  const rawText = decodeBase64ToUtf8(res.content);
  const validated = validateBackupJson(rawText);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  return {
    ok: true,
    exists: true,
    sha: res.sha,
    payload: validated.payload,
  };
}

async function putRemoteFile(
  owner: string,
  name: string,
  branch: string,
  filePath: string,
  token: string,
  payload: BackupPayload,
  sha: string | undefined,
  commitMessage: string
): Promise<{ ok: true; sha: string } | { ok: false; conflict: boolean; error: string }> {
  const encodedPath = encodePathSegments(filePath);
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    name
  )}/contents/${encodedPath}`;

  const body: Record<string, unknown> = {
    message: commitMessage,
    content: encodeUtf8ToBase64(JSON.stringify(payload, null, 2)),
    branch,
  };
  if (sha) body.sha = sha;

  const res = await fetchWithTimeout(url, {
    method: 'PUT',
    headers: githubHeaders(token),
    body: JSON.stringify(body),
  });
  captureTokenExpirationHeader(res);

  if (res.status === 409) {
    return { ok: false, conflict: true, error: '他端末と更新が競合しました' };
  }

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errJson = (await res.json()) as { message?: string };
      if (errJson?.message) detail = `${errJson.message} (${res.status})`;
    } catch {
      // 無視
    }
    return { ok: false, conflict: false, error: `GitHub送信エラー: ${detail}` };
  }

  const json = (await res.json()) as { content?: { sha?: string } };
  return { ok: true, sha: json.content?.sha ?? sha ?? '' };
}

export interface RepoSyncResult {
  ok: boolean;
  skipped?: boolean;
  direction?: SyncDirection;
  pulledCount?: number;
  pushedCount?: number;
  uploadedPhotosCount?: number;
  deletedPhotosCount?: number;
  summary?: string;
  error?: string;
}

let inFlight = false;
let pendingSaveSync = false;
let pendingOfflineSync = false;
let onlineListenerAttached = false;
let lastAttemptMs = 0;

function ensureOnlineRetryListener(): void {
  if (onlineListenerAttached || typeof window === 'undefined') return;
  onlineListenerAttached = true;
  window.addEventListener('online', () => {
    if (!pendingOfflineSync) return;
    pendingOfflineSync = false;
    scheduleAutoRepoSync();
  });
}

function patchRepoSyncStatus(
  fallbackConfig: GitRepoSyncConfig,
  patch: Partial<GitRepoSyncConfig>
): void {
  const latest = loadRepoSyncConfig();
  const base = latest.repo || latest.token ? latest : fallbackConfig;
  if (patch.lastError) {
    recordDiagnostic('error', 'sync', patch.lastError);
  }
  saveRepoSyncConfig({
    ...base,
    ...patch,
  });
}

export function clearRepoSyncConfig(): GitRepoSyncConfig {
  const cleared: GitRepoSyncConfig = {
    enabled: false,
    repo: '',
    branch: 'main',
    filePath: 'slot-companion-data.json',
    token: '',
    autoSync: true,
    syncPhotos: true,
    lastSha: null,
    lastSyncedAt: null,
    lastDirection: null,
    lastSummary: null,
    lastError: null,
  };
  saveRepoSyncConfig(cleared);
  return cleared;
}

function stripActiveForRemote(rawPayload: BackupPayload): BackupPayload {
  const payload = normalizeBackupPayload(rawPayload).payload;
  const activeIds = new Set(
    payload.data.sessions.filter((s) => s.status === 'active').map((s) => s.id)
  );
  if (activeIds.size === 0) return payload;
  const nextMedia = payload.data.mediaAssets?.filter((m) => {
    const sid = extractSessionIdFromMediaOwnerKey(m.ownerKey);
    return sid === null || !activeIds.has(sid);
  });
  return {
    ...payload,
    data: {
      ...payload.data,
      sessions: payload.data.sessions.filter((s) => s.status !== 'active'),
      counterRecords: payload.data.counterRecords.filter((c) => !activeIds.has(c.sessionId)),
      ...(nextMedia !== undefined ? { mediaAssets: nextMedia } : {}),
    },
  };
}

function formatPhotoDeltaSuffix(uploaded: number, deleted: number): string {
  if (uploaded === 0 && deleted === 0) return '';
  const parts: string[] = [];
  if (uploaded > 0) parts.push(`+${uploaded}枚`);
  if (deleted > 0) parts.push(`-${deleted}枚`);
  return `（写真 ${parts.join(' / ')}）`;
}

function stripUnsyncedMediaAssets(payload: BackupPayload): BackupPayload {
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

interface PendingPhotoUpload {
  meta: MediaAssetMeta;
  remotePath: string;
  blob: Blob;
}

async function collectPendingMediaChanges(
  filePath: string,
  basePayload: BackupPayload,
  previousRemoteMedia: readonly MediaAssetMeta[]
): Promise<{ pendingUploads: PendingPhotoUpload[]; pathsToDelete: string[] }> {
  const mediaList = basePayload.data.mediaAssets ?? [];
  const needUpload = mediaList.filter((m) => !m.remotePath || !m.remoteSha);
  const pendingUploads: PendingPhotoUpload[] = [];

  if (needUpload.length > 0) {
    const localRecords = await db.mediaAssets.bulkGet(needUpload.map((m) => m.id));
    for (let i = 0; i < needUpload.length; i += 1) {
      const meta = needUpload[i];
      const rec = localRecords[i];
      if (!meta || !rec?.blob || !(rec.blob instanceof Blob)) continue;
      const remotePath = meta.remotePath?.trim() || buildRemoteMediaPath(filePath, meta);
      pendingUploads.push({ meta, remotePath, blob: rec.blob });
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

type BatchCommitResult =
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

async function commitMediaAndJsonBatched(params: {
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
      verifiedDeletes = pathsToDelete.filter((p) => treeListRes.paths.has(p));
    }

    if (chunk.length === 0 && verifiedDeletes.length === 0 && !forceCommitJsonWhenNoRealDelete) {
      continue;
    }

    // 3. このチャンクの画像バイナリを並列2で Git Blob としてアップロード
    const uploadedEntries = await runWithConcurrency(
      chunk,
      MEDIA_UPLOAD_CONCURRENCY,
      async (item) => {
        const b64 = await blobToBase64(item.blob);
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

/**
 * GitHub リポジトリとの双方向自動同期（Pull → レコード単位マージ → 必要時のみPush）
 * 競合（409 / 422）発生時は自動で1回再取得・再マージしてリトライする
 */
export async function syncWithGitHubRepo(
  trigger: 'manual' | 'startup' | 'resume' | 'save',
  configInput?: GitRepoSyncConfig
): Promise<RepoSyncResult> {
  const config = configInput ?? loadRepoSyncConfig();

  if (trigger !== 'manual') {
    if (!config.enabled || !config.autoSync) {
      return { ok: true, skipped: true };
    }
    if (trigger === 'resume' && Date.now() - lastAttemptMs < 180000) {
      return { ok: true, skipped: true };
    }
    if (trigger === 'startup' && Date.now() - lastAttemptMs < 30000) {
      return { ok: true, skipped: true };
    }
  }

  const slug = parseRepoSlug(config.repo);
  if (!slug) {
    const err = 'リポジトリは「ユーザー名/リポジトリ名」形式で入力してください';
    if (trigger === 'manual') saveRepoSyncConfig({ ...config, lastError: err });
    return { ok: false, error: err };
  }
  if (!config.token.trim()) {
    const err = 'GitHub Personal Access Token が未入力です';
    if (trigger === 'manual') saveRepoSyncConfig({ ...config, lastError: err });
    return { ok: false, error: err };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (trigger === 'save') {
      pendingOfflineSync = true;
      ensureOnlineRetryListener();
    }
    return {
      ok: false,
      skipped: trigger !== 'manual',
      error: 'オフラインのため同期を保留しました',
    };
  }
  if (inFlight) {
    if (trigger === 'save') {
      pendingSaveSync = true;
    }
    return { ok: true, skipped: true };
  }

  inFlight = true;
  lastAttemptMs = Date.now();

  try {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const remoteRes = await fetchRemoteFile(
        slug.owner,
        slug.name,
        config.branch,
        config.filePath,
        config.token
      );

      if (!remoteRes.ok) {
        patchRepoSyncStatus(config, { lastError: remoteRes.error });
        return { ok: false, error: remoteRes.error };
      }

      // リモートにファイルがまだ無い場合 → 初回コミット作成（進行中セッション・写真は送信しない）
      if (!remoteRes.exists) {
        const localPayload = await exportBackupPayload({ includeMediaAssets: config.syncPhotos });
        const stamp = new Date().toLocaleString('ja-JP');
        const initialRemotePayload = stripActiveForRemote(localPayload);
        const { pendingUploads } = config.syncPhotos
          ? await collectPendingMediaChanges(config.filePath, initialRemotePayload, [])
          : { pendingUploads: [] };

        let finalSha = '';
        let uploadedPhotos = 0;

        if (config.syncPhotos && pendingUploads.length > 0) {
          const headRes = await getBranchHeadCommit(
            slug.owner,
            slug.name,
            config.branch,
            config.token
          );
          if (!headRes.ok) {
            patchRepoSyncStatus(config, { lastError: headRes.error });
            return { ok: false, error: headRes.error };
          }
          if (!headRes.exists) {
            // 完全空リポジトリ：先に初回JSON（未送信写真は除外）を作成してブランチを生やす
            const seedPut = await putRemoteFile(
              slug.owner,
              slug.name,
              config.branch,
              config.filePath,
              config.token,
              stripUnsyncedMediaAssets(initialRemotePayload),
              undefined,
              `chore(sync): initial backup (${stamp})`
            );
            if (!seedPut.ok) {
              if (seedPut.conflict && attempt === 0) continue;
              patchRepoSyncStatus(config, { lastError: seedPut.error });
              return { ok: false, error: seedPut.error };
            }
            finalSha = seedPut.sha;
          }

          const batchRes = await commitMediaAndJsonBatched({
            owner: slug.owner,
            name: slug.name,
            branch: config.branch,
            filePath: config.filePath,
            token: config.token,
            basePayload: initialRemotePayload,
            pendingUploads,
            pathsToDelete: [],
            commitMessageBase: `chore(sync): initial backup (${stamp})`,
            forceCommitJsonWhenNoRealDelete: true,
          });
          if (!batchRes.ok) {
            if (batchRes.conflict && attempt === 0) continue;
            patchRepoSyncStatus(config, { lastError: batchRes.error });
            return { ok: false, error: batchRes.error };
          }
          if (batchRes.sha) finalSha = batchRes.sha;
          uploadedPhotos = batchRes.uploadedCount;
        } else {
          const putRes = await putRemoteFile(
            slug.owner,
            slug.name,
            config.branch,
            config.filePath,
            config.token,
            stripUnsyncedMediaAssets(initialRemotePayload),
            undefined,
            `chore(sync): initial backup (${stamp})`
          );
          if (!putRes.ok) {
            if (putRes.conflict && attempt === 0) continue;
            patchRepoSyncStatus(config, { lastError: putRes.error });
            return { ok: false, error: putRes.error };
          }
          finalSha = putRes.sha;
        }

        const syncedAt = recordLastBackupNow();
        const summary = `初回データをクラウドへ作成しました${formatPhotoDeltaSuffix(uploadedPhotos, 0)}`;
        const autoEnableOnFirst = trigger === 'manual' && !config.lastSyncedAt;
        patchRepoSyncStatus(config, {
          ...(autoEnableOnFirst ? { enabled: true, autoSync: true } : {}),
          lastSha: finalSha,
          lastSyncedAt: syncedAt,
          lastDirection: 'up',
          lastSummary: summary,
          lastError: null,
        });
        return {
          ok: true,
          direction: 'up',
          pushedCount: localPayload.data.sessions.length,
          uploadedPhotosCount: uploadedPhotos,
          deletedPhotosCount: 0,
          summary,
        };
      }

      // Dexie トランザクション内で最新ローカルを再読込して原子的に双方向マージ＆適用
      const reconciled = await reconcileAndApplyRemotePayload(remoteRes.payload, {
        includeMediaAssets: config.syncPhotos,
      });

      const previousRemoteMedia = remoteRes.payload.data.mediaAssets ?? [];
      const { pendingUploads, pathsToDelete } = config.syncPhotos
        ? await collectPendingMediaChanges(
            config.filePath,
            reconciled.remotePayload,
            previousRemoteMedia
          )
        : { pendingUploads: [], pathsToDelete: [] };

      let finalSha = remoteRes.sha;
      let uploadedPhotos = 0;
      let deletedPhotos = 0;
      let remoteWritten = false;

      if (config.syncPhotos && (pendingUploads.length > 0 || pathsToDelete.length > 0)) {
        const stamp = new Date().toLocaleString('ja-JP');
        const batchRes = await commitMediaAndJsonBatched({
          owner: slug.owner,
          name: slug.name,
          branch: config.branch,
          filePath: config.filePath,
          token: config.token,
          basePayload: reconciled.remotePayload,
          pendingUploads,
          pathsToDelete,
          commitMessageBase: `chore(sync): update data (${stamp})`,
          forceCommitJsonWhenNoRealDelete: reconciled.remoteChanged,
        });
        if (!batchRes.ok) {
          if (batchRes.conflict && attempt === 0) continue;
          patchRepoSyncStatus(config, { lastError: batchRes.error });
          return { ok: false, error: batchRes.error };
        }
        if (batchRes.committed && batchRes.sha) {
          finalSha = batchRes.sha;
          remoteWritten = true;
        }
        uploadedPhotos = batchRes.uploadedCount;
        deletedPhotos = batchRes.deletedCount;
      } else if (reconciled.remoteChanged) {
        const stamp = new Date().toLocaleString('ja-JP');
        const payloadToPut = config.syncPhotos
          ? stripUnsyncedMediaAssets(reconciled.remotePayload)
          : reconciled.remotePayload;
        const putRes = await putRemoteFile(
          slug.owner,
          slug.name,
          config.branch,
          config.filePath,
          config.token,
          payloadToPut,
          remoteRes.sha,
          `chore(sync): update data (${stamp})`
        );
        if (!putRes.ok) {
          if (putRes.conflict && attempt === 0) {
            continue;
          }
          patchRepoSyncStatus(config, { lastError: putRes.error });
          return { ok: false, error: putRes.error };
        }
        finalSha = putRes.sha;
        remoteWritten = true;
      }

      const photoChanged = uploadedPhotos > 0 || deletedPhotos > 0;
      const effectiveRemoteChanged = remoteWritten || photoChanged;
      const direction: SyncDirection =
        reconciled.localChanged && effectiveRemoteChanged
          ? 'both'
          : reconciled.localChanged
            ? 'down'
            : effectiveRemoteChanged
              ? 'up'
              : 'noop';

      const photoSuffix = formatPhotoDeltaSuffix(uploadedPhotos, deletedPhotos);
      const summary =
        direction === 'noop'
          ? '最新状態です（差分なし）'
          : direction === 'down'
            ? 'リモートから最新データを取り込みました'
            : direction === 'up'
              ? photoChanged && !reconciled.remoteChanged
                ? `写真をクラウドへ同期しました${photoSuffix}`
                : `変更をクラウドへ同期しました${photoSuffix}`
              : `双方向マージしてクラウドへ同期しました${photoSuffix}`;

      const syncedAt = recordLastBackupNow();
      const autoEnableOnFirst = trigger === 'manual' && !config.lastSyncedAt;
      patchRepoSyncStatus(config, {
        ...(autoEnableOnFirst ? { enabled: true, autoSync: true } : {}),
        lastSha: finalSha,
        lastSyncedAt: syncedAt,
        lastDirection: direction,
        lastSummary: summary,
        lastError: null,
      });

      return {
        ok: true,
        direction,
        pulledCount: reconciled.pulledCount,
        pushedCount: reconciled.pushedCount,
        uploadedPhotosCount: uploadedPhotos,
        deletedPhotosCount: deletedPhotos,
        summary,
      };
    }

    return { ok: false, error: '競合が解消できませんでした。もう一度同期をお試しください。' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '通信エラーが発生しました';
    const nextErr = `通信エラー: ${msg}`;
    patchRepoSyncStatus(config, { lastError: nextErr });
    return { ok: false, error: nextErr };
  } finally {
    inFlight = false;
    if (pendingSaveSync) {
      pendingSaveSync = false;
      scheduleAutoRepoSync();
    }
  }
}

/**
 * 緊急用：リモートの内容でローカルを完全上書き復元
 */
export async function forcePullFromGitHubRepo(
  configInput?: GitRepoSyncConfig
): Promise<RepoSyncResult> {
  const config = configInput ?? loadRepoSyncConfig();
  const slug = parseRepoSlug(config.repo);
  if (!slug || !config.token.trim()) {
    return { ok: false, error: 'リポジトリとトークンを入力してください' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, error: 'オフラインのためリモートから取得できません' };
  }
  if (inFlight) {
    return { ok: false, error: '別の同期処理が進行中です。少し待ってからお試しください' };
  }

  inFlight = true;
  try {
    const remoteRes = await fetchRemoteFile(
      slug.owner,
      slug.name,
      config.branch,
      config.filePath,
      config.token
    );
    if (!remoteRes.ok) {
      saveRepoSyncConfig({ ...config, lastError: remoteRes.error });
      return { ok: false, error: remoteRes.error };
    }
    if (!remoteRes.exists) {
      return { ok: false, error: 'リモートリポジトリにまだデータファイルが存在しません' };
    }
    await importBackupPayload(remoteRes.payload);
    const syncedAt = recordLastBackupNow();
    const summary = 'リモートの内容で端末データを上書き復元しました';
    saveRepoSyncConfig({
      ...config,
      lastSha: remoteRes.sha,
      lastSyncedAt: syncedAt,
      lastDirection: 'down',
      lastSummary: summary,
      lastError: null,
    });
    return { ok: true, direction: 'down', summary };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '通信エラーが発生しました';
    const nextErr = `通信エラー: ${msg}`;
    saveRepoSyncConfig({ ...config, lastError: nextErr });
    return { ok: false, error: nextErr };
  } finally {
    inFlight = false;
  }
}

/**
 * 緊急用：端末の内容でリモートを強制上書き送信
 */
export async function forcePushToGitHubRepo(
  configInput?: GitRepoSyncConfig
): Promise<RepoSyncResult> {
  const config = configInput ?? loadRepoSyncConfig();
  const slug = parseRepoSlug(config.repo);
  if (!slug || !config.token.trim()) {
    return { ok: false, error: 'リポジトリとトークンを入力してください' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, error: 'オフラインのためリモートへ送信できません' };
  }
  if (inFlight) {
    return { ok: false, error: '別の同期処理が進行中です。少し待ってからお試しください' };
  }

  inFlight = true;
  try {
    const [localPayload, remoteRes] = await Promise.all([
      exportBackupPayload({ includeMediaAssets: config.syncPhotos }),
      fetchRemoteFile(slug.owner, slug.name, config.branch, config.filePath, config.token),
    ]);
    if (!remoteRes.ok) {
      saveRepoSyncConfig({ ...config, lastError: remoteRes.error });
      return { ok: false, error: remoteRes.error };
    }
    const stamp = new Date().toLocaleString('ja-JP');
    const stripped = stripActiveForRemote(localPayload);

    let finalSha = remoteRes.exists ? remoteRes.sha : '';
    let uploadedPhotos = 0;
    let deletedPhotos = 0;

    if (config.syncPhotos) {
      const previousRemoteMedia = remoteRes.exists ? (remoteRes.payload.data.mediaAssets ?? []) : [];
      const { pendingUploads, pathsToDelete } = await collectPendingMediaChanges(
        config.filePath,
        stripped,
        previousRemoteMedia
      );

      if (pendingUploads.length > 0 || pathsToDelete.length > 0) {
        if (!remoteRes.exists) {
          const headRes = await getBranchHeadCommit(
            slug.owner,
            slug.name,
            config.branch,
            config.token
          );
          if (!headRes.ok) {
            saveRepoSyncConfig({ ...config, lastError: headRes.error });
            return { ok: false, error: headRes.error };
          }
          if (!headRes.exists) {
            const seedPut = await putRemoteFile(
              slug.owner,
              slug.name,
              config.branch,
              config.filePath,
              config.token,
              stripUnsyncedMediaAssets(stripped),
              undefined,
              `chore(sync): force overwrite from device (${stamp})`
            );
            if (!seedPut.ok) {
              saveRepoSyncConfig({ ...config, lastError: seedPut.error });
              return { ok: false, error: seedPut.error };
            }
            finalSha = seedPut.sha;
          }
        }

        const batchRes = await commitMediaAndJsonBatched({
          owner: slug.owner,
          name: slug.name,
          branch: config.branch,
          filePath: config.filePath,
          token: config.token,
          basePayload: stripped,
          pendingUploads,
          pathsToDelete,
          commitMessageBase: `chore(sync): force overwrite from device (${stamp})`,
          forceCommitJsonWhenNoRealDelete: true,
        });
        if (!batchRes.ok) {
          saveRepoSyncConfig({ ...config, lastError: batchRes.error });
          return { ok: false, error: batchRes.error };
        }
        if (batchRes.sha) finalSha = batchRes.sha;
        uploadedPhotos = batchRes.uploadedCount;
        deletedPhotos = batchRes.deletedCount;
      } else {
        const putRes = await putRemoteFile(
          slug.owner,
          slug.name,
          config.branch,
          config.filePath,
          config.token,
          stripUnsyncedMediaAssets(stripped),
          remoteRes.exists ? remoteRes.sha : undefined,
          `chore(sync): force overwrite from device (${stamp})`
        );
        if (!putRes.ok) {
          saveRepoSyncConfig({ ...config, lastError: putRes.error });
          return { ok: false, error: putRes.error };
        }
        finalSha = putRes.sha;
      }
    } else {
      const preservedMedia = remoteRes.exists ? remoteRes.payload.data.mediaAssets : undefined;
      const payloadWithPreservedMedia: BackupPayload = {
        ...stripped,
        data: {
          ...stripped.data,
          ...(preservedMedia !== undefined ? { mediaAssets: preservedMedia } : {}),
        },
      };
      const putRes = await putRemoteFile(
        slug.owner,
        slug.name,
        config.branch,
        config.filePath,
        config.token,
        payloadWithPreservedMedia,
        remoteRes.exists ? remoteRes.sha : undefined,
        `chore(sync): force overwrite from device (${stamp})`
      );
      if (!putRes.ok) {
        saveRepoSyncConfig({ ...config, lastError: putRes.error });
        return { ok: false, error: putRes.error };
      }
      finalSha = putRes.sha;
    }

    const syncedAt = recordLastBackupNow();
    const summary = `端末データでクラウドを上書き保存しました${formatPhotoDeltaSuffix(
      uploadedPhotos,
      deletedPhotos
    )}`;
    saveRepoSyncConfig({
      ...config,
      lastSha: finalSha,
      lastSyncedAt: syncedAt,
      lastDirection: 'up',
      lastSummary: summary,
      lastError: null,
    });
    return {
      ok: true,
      direction: 'up',
      uploadedPhotosCount: uploadedPhotos,
      deletedPhotosCount: deletedPhotos,
      summary,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '通信エラーが発生しました';
    const nextErr = `通信エラー: ${msg}`;
    saveRepoSyncConfig({ ...config, lastError: nextErr });
    return { ok: false, error: nextErr };
  } finally {
    inFlight = false;
  }
}

let debounceTimer: number | null = null;

/**
 * データ保存・編集・削除時に3秒デバウンスで自動双方向同期をスケジュール
 */
export function scheduleAutoRepoSync(): void {
  if (typeof window === 'undefined') return;
  const config = loadRepoSyncConfig();
  if (!config.enabled || !config.autoSync || !config.repo.trim() || !config.token.trim()) {
    return;
  }
  if (debounceTimer !== null) {
    window.clearTimeout(debounceTimer);
  }
  debounceTimer = window.setTimeout(() => {
    debounceTimer = null;
    void syncWithGitHubRepo('save');
  }, 3000);
}
