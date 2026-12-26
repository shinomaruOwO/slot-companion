import { scheduleAutoRepoSync } from '../cloudSyncScheduler';
import { createId, db } from '../database';
import { extractSessionIdFromMediaOwnerKey, recordTombstone } from '../syncMerge';
import type { MediaAssetRecord } from '../types';
import { compressImageFile } from '../../utils/imageCompress';

export const MAX_SESSION_PHOTOS = 6;

const SESSION_PHOTO_COMPRESS_OPTIONS = {
  maxEdge: 1200,
  quality: 0.82,
} as const;

export interface MediaAssetsSummary {
  count: number;
  cachedCount: number;
  syncedCount: number;
  syncedCachedCount: number;
  uncachedCount: number;
  pendingUploadCount: number;
  cachedBytes: number;
  totalBytes: number;
}

/**
 * 実戦記録の写真保存キーを一意に解決する
 */
export function resolveSessionMediaKey(sessionId: string): string {
  const trimmed = sessionId.trim();
  return trimmed ? `session:${trimmed}` : 'session:unknown';
}

async function scheduleSyncIfSessionCompleted(ownerKey: string | undefined): Promise<void> {
  if (!ownerKey) return;
  const sessionId = extractSessionIdFromMediaOwnerKey(ownerKey);
  if (!sessionId) {
    scheduleAutoRepoSync();
    return;
  }
  const session = await db.sessions.get(sessionId);
  if (session?.status !== 'active') {
    scheduleAutoRepoSync();
  }
}

export function hasValidMediaBlob(blob: Blob | null | undefined): blob is Blob {
  return blob instanceof Blob && blob.size > 0;
}

/**
 * 実戦記録に写真を追加（1実戦あたり最大6枚）
 * 複数枚選択時は1枚ずつ処理し、一部が破損・未対応形式でも正常な写真はすべて保存する
 */
export async function addSessionPhotos(
  sessionId: string,
  files: File[],
  defaultLabel = '確定画面'
): Promise<{
  added: MediaAssetRecord[];
  skippedCount: number;
  failedCount: number;
  lastError: string | null;
}> {
  const ownerKey = resolveSessionMediaKey(sessionId);
  const existing = await db.mediaAssets
    .where('[ownerKey+kind]')
    .equals([ownerKey, 'session_photo'])
    .toArray();

  const remainingSlots = Math.max(0, MAX_SESSION_PHOTOS - existing.length);
  if (remainingSlots === 0) {
    throw new Error(`写真は1実戦あたり最大${MAX_SESSION_PHOTOS}枚までです`);
  }

  const targetFiles = files.slice(0, remainingSlots);
  const skippedCount = Math.max(0, files.length - targetFiles.length);
  const maxSortOrder = existing.reduce((max, item) => Math.max(max, item.sortOrder), -1);

  const records: MediaAssetRecord[] = [];
  let failedCount = 0;
  let lastError: string | null = null;
  for (let i = 0; i < targetFiles.length; i++) {
    const file = targetFiles[i];
    if (!file) continue;
    try {
      const compressed = await compressImageFile(file, SESSION_PHOTO_COMPRESS_OPTIONS);
      if (!hasValidMediaBlob(compressed.blob)) {
        throw new Error('圧縮後の画像データが空になりました');
      }
      const now = Date.now();
      records.push({
        id: createId(),
        ownerKey,
        kind: 'session_photo',
        label: defaultLabel.trim() || '実戦写真',
        mimeType: compressed.mimeType,
        blob: compressed.blob,
        width: compressed.width,
        height: compressed.height,
        sizeBytes: compressed.blob.size,
        sortOrder: maxSortOrder + 1 + records.length,
        createdAt: now,
        updatedAt: now,
      });
    } catch (err) {
      failedCount += 1;
      lastError = err instanceof Error ? err.message : '画像の読み込みに失敗しました';
    }
  }

  if (records.length === 0 && failedCount > 0) {
    throw new Error(lastError ?? '写真の保存に失敗しました');
  }

  let addedRecords: MediaAssetRecord[] = [];
  let actualSkipped = skippedCount;

  if (records.length > 0) {
    await db.transaction('rw', db.mediaAssets, async () => {
      const latestExisting = await db.mediaAssets
        .where('[ownerKey+kind]')
        .equals([ownerKey, 'session_photo'])
        .toArray();
      const latestRemaining = Math.max(0, MAX_SESSION_PHOTOS - latestExisting.length);
      if (latestRemaining === 0) {
        actualSkipped = Math.max(0, files.length - failedCount);
        return;
      }
      const latestMaxSort = latestExisting.reduce((max, item) => Math.max(max, item.sortOrder), -1);
      const toInsert = records.slice(0, latestRemaining).map((r, idx) => ({
        ...r,
        sortOrder: latestMaxSort + 1 + idx,
      }));
      actualSkipped = Math.max(0, files.length - failedCount - toInsert.length);
      if (toInsert.length > 0) {
        await db.mediaAssets.bulkAdd(toInsert);
        addedRecords = toInsert;
      }
    });

    if (addedRecords.length > 0) {
      await scheduleSyncIfSessionCompleted(ownerKey);
    }
  }

  return { added: addedRecords, skippedCount: actualSkipped, failedCount, lastError };
}

export async function updateMediaAssetLabel(id: string, label: string): Promise<void> {
  const existing = await db.mediaAssets.get(id);
  if (!existing) return;
  await db.mediaAssets.update(id, {
    label: label.trim() || '実戦写真',
    updatedAt: Date.now(),
  });
  await scheduleSyncIfSessionCompleted(existing.ownerKey);
}

export async function deleteMediaAsset(id: string): Promise<void> {
  const existing = await db.mediaAssets.get(id);
  await db.mediaAssets.delete(id);
  recordTombstone('mediaAssets', id, existing?.updatedAt ?? 0);
  await scheduleSyncIfSessionCompleted(existing?.ownerKey);
}

/**
 * GitHubに同期済みの写真のみ、端末キャッシュ（blob）を解放する（トゥームストーンは作らない）
 */
export async function clearSyncedMediaCache(): Promise<{
  clearedCount: number;
  freedBytes: number;
}> {
  let clearedCount = 0;
  let freedBytes = 0;
  await db.transaction('rw', db.mediaAssets, async () => {
    await db.mediaAssets.toCollection().modify((item) => {
      if (item.remotePath && item.remoteSha && item.blob) {
        freedBytes += item.blob.size ?? item.sizeBytes ?? 0;
        item.blob = null;
        clearedCount += 1;
      }
    });
  });
  return { clearedCount, freedBytes };
}

export async function clearAllMediaAssets(): Promise<void> {
  const existing = await db.mediaAssets.toArray();
  await db.mediaAssets.clear();
  for (const item of existing) {
    recordTombstone('mediaAssets', item.id, item.updatedAt);
  }
  if (existing.length > 0) {
    scheduleAutoRepoSync();
  }
}

export async function getMediaAssetsSummary(): Promise<MediaAssetsSummary> {
  const all = await db.mediaAssets.toArray();
  let cachedCount = 0;
  let syncedCount = 0;
  let syncedCachedCount = 0;
  let uncachedCount = 0;
  let pendingUploadCount = 0;
  let cachedBytes = 0;
  let totalBytes = 0;

  for (const item of all) {
    const validBlob = hasValidMediaBlob(item.blob) ? item.blob : null;
    const isSynced = Boolean(item.remotePath && item.remoteSha);
    const itemSize = validBlob ? validBlob.size : (item.sizeBytes ?? 0);
    totalBytes += itemSize;
    if (validBlob) {
      cachedCount += 1;
      cachedBytes += validBlob.size;
    } else if (isSynced) {
      uncachedCount += 1;
    }
    if (isSynced) {
      syncedCount += 1;
      if (validBlob) syncedCachedCount += 1;
    } else if (validBlob) {
      pendingUploadCount += 1;
    }
  }

  return {
    count: all.length,
    cachedCount,
    syncedCount,
    syncedCachedCount,
    uncachedCount,
    pendingUploadCount,
    cachedBytes,
    totalBytes,
  };
}
