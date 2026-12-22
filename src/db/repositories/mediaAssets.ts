import { scheduleAutoRepoSync } from '../cloudSync';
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

/**
 * 実戦記録に写真を追加（1実戦あたり最大6枚）
 */
export async function addSessionPhotos(
  sessionId: string,
  files: File[],
  defaultLabel = '確定画面'
): Promise<{ added: MediaAssetRecord[]; skippedCount: number }> {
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
  for (let i = 0; i < targetFiles.length; i++) {
    const file = targetFiles[i];
    if (!file) continue;
    const compressed = await compressImageFile(file, SESSION_PHOTO_COMPRESS_OPTIONS);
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
      sortOrder: maxSortOrder + 1 + i,
      createdAt: now,
      updatedAt: now,
    });
  }

  if (records.length > 0) {
    await db.mediaAssets.bulkAdd(records);
    await scheduleSyncIfSessionCompleted(ownerKey);
  }

  return { added: records, skippedCount };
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
 * 指定された実戦に紐づく写真をすべて削除する（自動同期は呼び出し元で行う）
 */
export async function deleteSessionPhotos(sessionId: string): Promise<void> {
  const ownerKey = resolveSessionMediaKey(sessionId);
  const existing = await db.mediaAssets
    .where('[ownerKey+kind]')
    .equals([ownerKey, 'session_photo'])
    .toArray();
  if (existing.length > 0) {
    await db.mediaAssets.bulkDelete(existing.map((item) => item.id));
    for (const item of existing) {
      recordTombstone('mediaAssets', item.id, item.updatedAt);
    }
  }
}

/**
 * GitHubに同期済みの写真のみ、端末キャッシュ（blob）を解放する（トゥームストーンは作らない）
 */
export async function clearSyncedMediaCache(): Promise<{
  clearedCount: number;
  freedBytes: number;
}> {
  const all = await db.mediaAssets.toArray();
  const targets = all.filter((item) => Boolean(item.remotePath && item.remoteSha && item.blob));
  let freedBytes = 0;
  for (const item of targets) {
    freedBytes += item.blob?.size ?? item.sizeBytes ?? 0;
  }
  if (targets.length > 0) {
    await db.mediaAssets.bulkPut(
      targets.map((item) => ({
        ...item,
        blob: null,
      }))
    );
  }
  return { clearedCount: targets.length, freedBytes };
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
    const hasBlob = Boolean(item.blob);
    const isSynced = Boolean(item.remotePath && item.remoteSha);
    const itemSize = item.blob?.size ?? item.sizeBytes ?? 0;
    totalBytes += itemSize;
    if (hasBlob) {
      cachedCount += 1;
      cachedBytes += item.blob?.size ?? item.sizeBytes ?? 0;
    } else if (isSynced) {
      uncachedCount += 1;
    }
    if (isSynced) {
      syncedCount += 1;
      if (hasBlob) syncedCachedCount += 1;
    } else if (hasBlob) {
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
