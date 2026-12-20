import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { resolveSessionMediaKey } from '../db/repositories/mediaAssets';
import type { MediaAssetRecord } from '../db/types';

/**
 * Blob から ObjectURL を生成し、アンマウントや変更時に確実に解放するフック
 */
export function useBlobUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [blob]);

  return url;
}

/**
 * 指定された実戦記録に紐づく写真一覧をリアルタイム取得
 */
export function useSessionPhotos(sessionId: string | null | undefined): MediaAssetRecord[] {
  const ownerKey = sessionId ? resolveSessionMediaKey(sessionId) : null;
  const list =
    useLiveQuery(
      () =>
        ownerKey
          ? db.mediaAssets
              .where('[ownerKey+kind]')
              .equals([ownerKey, 'session_photo'])
              .toArray()
          : Promise.resolve([] as MediaAssetRecord[]),
      [ownerKey]
    ) ?? [];

  return useMemo(
    () => [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt),
    [list]
  );
}
