import { loadRepoSyncConfig } from './cloudSyncState';
import { db } from './database';
import { recordDiagnostic } from './diagnostics';
import {
  base64ToBytes,
  fetchContentsFileBase64,
  fetchGitBlobBase64,
  parseRepoSlug,
} from './githubApi';
import {
  extractMediaArrayBuffer,
  hasLocalMediaBinary,
  isNonEmptyArrayBuffer,
  normalizeToArrayBuffer,
  stripMediaBinary,
} from './mediaBinary';
import type { MediaAssetRecord } from './types';

const MAX_CONCURRENT_MEDIA_DOWNLOADS = 3;

type DownloadPriority = 'high' | 'normal';

interface QueueTask {
  priority: DownloadPriority;
  run: () => void;
}

const inFlightDownloads = new Map<string, Promise<Blob>>();
const pendingQueue: QueueTask[] = [];
let activeDownloads = 0;

function pumpQueue(): void {
  while (activeDownloads < MAX_CONCURRENT_MEDIA_DOWNLOADS && pendingQueue.length > 0) {
    const next = pendingQueue.shift();
    if (!next) break;
    activeDownloads += 1;
    next.run();
  }
}

function enqueueDownload<T>(priority: DownloadPriority, task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const queueItem: QueueTask = {
      priority,
      run: () => {
        task()
          .then(resolve, reject)
          .finally(() => {
            activeDownloads -= 1;
            pumpQueue();
          });
      },
    };
    if (priority === 'high') {
      pendingQueue.unshift(queueItem);
    } else {
      pendingQueue.push(queueItem);
    }
    pumpQueue();
  });
}

async function downloadAndCacheMediaBlob(
  asset: MediaAssetRecord,
  options?: { forceRefresh?: boolean }
): Promise<Blob> {
  const forceRefresh = Boolean(options?.forceRefresh);

  if (!forceRefresh) {
    const existingBytes = await extractMediaArrayBuffer(asset);
    if (existingBytes && existingBytes.byteLength > 0) {
      return new Blob([existingBytes], { type: asset.mimeType || 'image/webp' });
    }
  }

  const latest = await db.mediaAssets.get(asset.id);
  if (!forceRefresh && latest) {
    const latestBytes = await extractMediaArrayBuffer(latest);
    if (latestBytes && latestBytes.byteLength > 0) {
      return new Blob([latestBytes], { type: latest.mimeType || asset.mimeType || 'image/webp' });
    }
  }

  const remoteSha = latest?.remoteSha ?? asset.remoteSha;
  const remotePath = latest?.remotePath ?? asset.remotePath;
  const mimeType = latest?.mimeType ?? asset.mimeType;

  if (!remoteSha && !remotePath) {
    throw new Error('この写真のリモート参照情報がありません');
  }

  const config = loadRepoSyncConfig();
  const slug = parseRepoSlug(config.repo);
  if (!slug || !config.token.trim()) {
    throw new Error('GitHubリポジトリ設定またはトークンが未設定です');
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('オフラインのため写真を取得できません');
  }

  let base64: string | null = null;
  let lastError = '写真データの取得に失敗しました';

  if (remoteSha) {
    const blobRes = await fetchGitBlobBase64(slug.owner, slug.name, config.token, remoteSha);
    if (blobRes.ok) {
      base64 = blobRes.content;
    } else {
      lastError = blobRes.error;
    }
  }

  if (!base64 && remotePath) {
    const contentsRes = await fetchContentsFileBase64(
      slug.owner,
      slug.name,
      config.branch,
      remotePath,
      config.token
    );
    if (contentsRes.ok && contentsRes.exists) {
      base64 = contentsRes.content;
    } else if (!contentsRes.ok) {
      lastError = contentsRes.error;
    } else {
      lastError = 'GitHub上に写真ファイルが見つかりませんでした';
    }
  }

  if (!base64) {
    recordDiagnostic('error', 'sync', `写真取得失敗 (${asset.id}): ${lastError}`);
    throw new Error(lastError);
  }

  let decodedBytes: Uint8Array;
  try {
    decodedBytes = base64ToBytes(base64);
  } catch {
    const decodeErr = '取得した写真データのデコードに失敗しました';
    recordDiagnostic('error', 'sync', `写真デコード失敗 (${asset.id})`);
    throw new Error(decodeErr);
  }

  if (decodedBytes.byteLength === 0) {
    const emptyErr = '取得した写真データが空でした';
    recordDiagnostic('error', 'sync', `写真データ空 (${asset.id})`);
    throw new Error(emptyErr);
  }

  const arrayBuffer = normalizeToArrayBuffer(decodedBytes);
  const baseRecord = latest ?? asset;
  // updatedAt は変更せずローカルキャッシュのみ ArrayBuffer（bytes）で保存（WebKit Blob バグと再同期ループを防止）
  await db.mediaAssets.put({
    ...stripMediaBinary(baseRecord),
    bytes: arrayBuffer,
    blob: null,
    sizeBytes: arrayBuffer.byteLength || baseRecord.sizeBytes,
  });
  return new Blob([arrayBuffer], { type: mimeType || 'image/webp' });
}

/**
 * 壊れたローカルキャッシュのみをクリアする（リモート参照は保持し、トゥームストーンは作らない）
 */
export async function clearLocalMediaBlobCache(assetId: string): Promise<void> {
  const existing = await db.mediaAssets.get(assetId);
  if (!existing) return;
  await db.mediaAssets.put({
    ...stripMediaBinary(existing),
    bytes: null,
    blob: null,
  });
}

/**
 * 必要に応じて GitHub から写真バイナリを取得し、IndexedDB にキャッシュする（重複排除＋同時3並列）
 */
export function ensureMediaAssetBlob(
  asset: MediaAssetRecord,
  options?: { priority?: DownloadPriority; forceRefresh?: boolean }
): Promise<Blob> {
  const forceRefresh = Boolean(options?.forceRefresh);
  if (!forceRefresh && isNonEmptyArrayBuffer(asset.bytes)) {
    const buf = normalizeToArrayBuffer(asset.bytes);
    return Promise.resolve(new Blob([buf], { type: asset.mimeType || 'image/webp' }));
  }

  const existing = inFlightDownloads.get(asset.id);
  if (existing) {
    return existing;
  }

  const priority = options?.priority ?? 'normal';
  const promise = enqueueDownload(priority, () =>
    downloadAndCacheMediaBlob(asset, { forceRefresh })
  ).finally(() => {
    inFlightDownloads.delete(asset.id);
  });
  inFlightDownloads.set(asset.id, promise);
  return promise;
}

/**
 * 未取得（リモートのみ存在、または空キャッシュ）の写真をまとめて端末にキャッシュする
 */
export async function prefetchUncachedMediaAssets(
  onProgress?: (done: number, total: number) => void
): Promise<{ downloaded: number; failed: number; total: number }> {
  const all = await db.mediaAssets.toArray();
  const targets = all.filter(
    (item) => !hasLocalMediaBinary(item) && Boolean(item.remoteSha || item.remotePath)
  );
  const total = targets.length;
  if (total === 0) {
    return { downloaded: 0, failed: 0, total: 0 };
  }

  let done = 0;
  let downloaded = 0;
  let failed = 0;
  onProgress?.(0, total);

  await Promise.all(
    targets.map(async (item) => {
      try {
        await ensureMediaAssetBlob(item, { priority: 'normal' });
        downloaded += 1;
      } catch {
        failed += 1;
      } finally {
        done += 1;
        onProgress?.(done, total);
      }
    })
  );

  return { downloaded, failed, total };
}
