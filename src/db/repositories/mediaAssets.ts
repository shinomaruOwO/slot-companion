import { createId, db } from '../database';
import type { MediaAssetRecord } from '../types';
import { compressImageFile } from '../../utils/imageCompress';

export const MAX_SESSION_PHOTOS = 6;

const SESSION_PHOTO_COMPRESS_OPTIONS = {
  maxEdge: 1200,
  quality: 0.82,
} as const;

/**
 * 実戦記録の写真保存キーを一意に解決する
 */
export function resolveSessionMediaKey(sessionId: string): string {
  const trimmed = sessionId.trim();
  return trimmed ? `session:${trimmed}` : 'session:unknown';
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
  }

  return { added: records, skippedCount };
}

export async function updateMediaAssetLabel(id: string, label: string): Promise<void> {
  await db.mediaAssets.update(id, {
    label: label.trim() || '実戦写真',
    updatedAt: Date.now(),
  });
}

export async function deleteMediaAsset(id: string): Promise<void> {
  await db.mediaAssets.delete(id);
}

/**
 * 指定された実戦に紐づく写真をすべて削除する
 */
export async function deleteSessionPhotos(sessionId: string): Promise<void> {
  const ownerKey = resolveSessionMediaKey(sessionId);
  const existing = await db.mediaAssets
    .where('[ownerKey+kind]')
    .equals([ownerKey, 'session_photo'])
    .toArray();
  if (existing.length > 0) {
    await db.mediaAssets.bulkDelete(existing.map((item) => item.id));
  }
}

export async function clearAllMediaAssets(): Promise<void> {
  await db.mediaAssets.clear();
}

export async function getMediaAssetsSummary(): Promise<{ count: number; totalBytes: number }> {
  const all = await db.mediaAssets.toArray();
  const totalBytes = all.reduce((sum, item) => sum + (item.sizeBytes || item.blob.size || 0), 0);
  return { count: all.length, totalBytes };
}
