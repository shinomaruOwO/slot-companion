import { db } from './database';
import { recordDiagnostic } from './diagnostics';
import type { MediaAssetMeta, MediaAssetRecord } from './types';

export function stripMediaBinary(record: MediaAssetRecord): MediaAssetMeta {
  return {
    id: record.id,
    ownerKey: record.ownerKey,
    kind: record.kind,
    label: record.label,
    mimeType: record.mimeType,
    width: record.width,
    height: record.height,
    sizeBytes: record.sizeBytes,
    sortOrder: record.sortOrder,
    ...(record.remotePath ? { remotePath: record.remotePath } : {}),
    ...(record.remoteSha ? { remoteSha: record.remoteSha } : {}),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export function isNonEmptyArrayBuffer(
  value: ArrayBuffer | Uint8Array | null | undefined
): value is ArrayBuffer | Uint8Array {
  if (value instanceof ArrayBuffer) return value.byteLength > 0;
  if (value instanceof Uint8Array) return value.byteLength > 0;
  return false;
}

export function isNonEmptyBlob(value: Blob | null | undefined): value is Blob {
  return value instanceof Blob && value.size > 0;
}

export function normalizeToArrayBuffer(data: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (data instanceof ArrayBuffer) {
    return data;
  }
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  return copy.buffer;
}

/**
 * レコードに有効なローカル画像バイナリ（新形式 bytes または旧形式 blob）があるか判定する
 */
export function hasLocalMediaBinary(
  record: Pick<MediaAssetRecord, 'bytes' | 'blob'> | null | undefined
): boolean {
  if (!record) return false;
  return isNonEmptyArrayBuffer(record.bytes) || isNonEmptyBlob(record.blob);
}

/**
 * ローカルに保持している画像バイナリのバイト数を返す
 */
export function getLocalMediaByteSize(
  record: Pick<MediaAssetRecord, 'bytes' | 'blob'> | null | undefined
): number {
  if (!record) return 0;
  if (record.bytes instanceof ArrayBuffer && record.bytes.byteLength > 0) {
    return record.bytes.byteLength;
  }
  if (record.bytes instanceof Uint8Array && record.bytes.byteLength > 0) {
    return record.bytes.byteLength;
  }
  if (record.blob instanceof Blob && record.blob.size > 0) {
    return record.blob.size;
  }
  return 0;
}

/**
 * Blob を安全に ArrayBuffer へ変換する（WebKit で実体消失・破損した Blob の場合は例外を投げず null を返す）
 */
export async function blobToSafeArrayBuffer(blob: Blob | null | undefined): Promise<ArrayBuffer | null> {
  if (!isNonEmptyBlob(blob)) return null;
  try {
    if (typeof blob.arrayBuffer === 'function') {
      const buf = await blob.arrayBuffer();
      return buf.byteLength > 0 ? buf : null;
    }
  } catch {
    // WebKit 固有の破損 Blob や FileReader フォールバック対象
  }

  if (typeof FileReader !== 'undefined') {
    try {
      const buf = await new Promise<ArrayBuffer | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
          resolve(reader.result instanceof ArrayBuffer && reader.result.byteLength > 0 ? reader.result : null);
        };
        reader.onerror = () => resolve(null);
        reader.readAsArrayBuffer(blob);
      });
      return buf;
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * レコードから安全に ArrayBuffer を取り出す（bytes 優先、旧形式 blob は例外吸収して読み出す）
 */
export async function extractMediaArrayBuffer(
  record: Pick<MediaAssetRecord, 'bytes' | 'blob'> | null | undefined
): Promise<ArrayBuffer | null> {
  if (!record) return null;
  if (isNonEmptyArrayBuffer(record.bytes)) {
    return normalizeToArrayBuffer(record.bytes);
  }
  return blobToSafeArrayBuffer(record.blob);
}

/**
 * 表示用の Blob を生成する（bytes がある場合はオンメモリで即生成、旧形式 blob のみならそのまま返す）
 */
export function materializeMediaBlob(
  record: Pick<MediaAssetRecord, 'bytes' | 'blob' | 'mimeType'> | null | undefined
): Blob | null {
  if (!record) return null;
  if (isNonEmptyArrayBuffer(record.bytes)) {
    return new Blob([normalizeToArrayBuffer(record.bytes)], {
      type: record.mimeType || 'image/webp',
    });
  }
  if (isNonEmptyBlob(record.blob)) {
    return record.blob;
  }
  return null;
}

let migrationInFlight: Promise<{ migrated: number; clearedCorrupt: number }> | null = null;

/**
 * 旧バージョンで IndexedDB に保存された Blob フィールドを、WebKit 安全な ArrayBuffer（bytes）形式へ移行する。
 * - 必ず Dexie トランザクションの外で呼び出すこと（blob.arrayBuffer() は非IDB非同期処理のため）
 * - iOS Safari で実体消失・破損した Blob（Error preparing Blob/File data to be stored in object store の原因）は
 *   例外で同期全体を止めずに blob: null へ安全に浄化し、remotePath/remoteSha があればオンデマンド再取得で自動修復させる
 */
export function migrateLegacyMediaBlobsToBytes(): Promise<{
  migrated: number;
  clearedCorrupt: number;
}> {
  if (migrationInFlight) return migrationInFlight;

  migrationInFlight = (async () => {
    const all = await db.mediaAssets.toArray();
    const targets = all.filter((item) => item.blob !== undefined && item.blob !== null);
    if (targets.length === 0) {
      return { migrated: 0, clearedCorrupt: 0 };
    }

    let migrated = 0;
    let clearedCorrupt = 0;

    for (const item of targets) {
      const meta = stripMediaBinary(item);
      if (isNonEmptyArrayBuffer(item.bytes)) {
        // すでに bytes がある場合は旧 blob フィールドを含まないクリーンなレコードで置換
        await db.mediaAssets.put({
          ...meta,
          bytes: normalizeToArrayBuffer(item.bytes),
          blob: null,
        });
        migrated += 1;
        continue;
      }

      const buf = await blobToSafeArrayBuffer(item.blob);
      if (buf && buf.byteLength > 0) {
        await db.mediaAssets.put({
          ...meta,
          bytes: buf,
          blob: null,
          sizeBytes: buf.byteLength || item.sizeBytes,
        });
        migrated += 1;
      } else {
        await db.mediaAssets.put({
          ...meta,
          bytes: null,
          blob: null,
        });
        clearedCorrupt += 1;
      }
    }

    if (clearedCorrupt > 0) {
      recordDiagnostic(
        'warn',
        'sync',
        `破損していた端末キャッシュ写真 ${clearedCorrupt}件をリセットしました（同期済み写真は自動で再取得されます）`
      );
    }

    return { migrated, clearedCorrupt };
  })().finally(() => {
    migrationInFlight = null;
  });

  return migrationInFlight;
}
