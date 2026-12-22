import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { ensureMediaAssetBlob } from '../db/mediaSync';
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

export type MediaAssetUrlStatus = 'ready' | 'loading' | 'error' | 'empty';

export interface MediaAssetUrlState {
  url: string | null;
  status: MediaAssetUrlStatus;
  error: string | null;
  retry: () => void;
}

/**
 * MediaAssetRecord の表示URLを解決するフック
 * - ローカルに blob があれば即座に ObjectURL を返す
 * - 未取得だが remoteSha / remotePath がある場合は GitHub からオンデマンド取得してキャッシュする
 */
export function useMediaAssetUrl(
  item: MediaAssetRecord | null | undefined,
  options?: { priority?: 'high' | 'normal' }
): MediaAssetUrlState {
  const priority = options?.priority ?? 'normal';
  const blobUrl = useBlobUrl(item?.blob);
  const [fetchState, setFetchState] = useState<{
    assetId: string | null;
    loading: boolean;
    error: string | null;
  }>({ assetId: null, loading: false, error: null });

  const assetId = item?.id ?? null;
  const remoteSha = item?.remoteSha ?? null;
  const remotePath = item?.remotePath ?? null;
  const hasBlob = Boolean(item?.blob);
  const hasRemote = Boolean(remoteSha || remotePath);
  const itemRef = useRef<MediaAssetRecord | null | undefined>(item);
  itemRef.current = item;

  const runDownload = useCallback(
    (target: MediaAssetRecord, isCancelled: () => boolean) => {
      setFetchState({ assetId: target.id, loading: true, error: null });
      void ensureMediaAssetBlob(target, { priority })
        .then(() => {
          if (!isCancelled()) {
            setFetchState({ assetId: target.id, loading: false, error: null });
          }
        })
        .catch((err) => {
          if (!isCancelled()) {
            setFetchState({
              assetId: target.id,
              loading: false,
              error: err instanceof Error ? err.message : '写真の取得に失敗しました',
            });
          }
        });
    },
    [priority]
  );

  useEffect(() => {
    const current = itemRef.current;
    if (!current || !assetId || hasBlob || !hasRemote) {
      return;
    }

    let cancelled = false;
    runDownload(
      {
        ...current,
        ...(remoteSha ? { remoteSha } : {}),
        ...(remotePath ? { remotePath } : {}),
      },
      () => cancelled
    );

    return () => {
      cancelled = true;
    };
  }, [assetId, remoteSha, remotePath, hasBlob, hasRemote, runDownload]);

  const retry = useCallback(() => {
    const current = itemRef.current;
    if (!current || current.blob || (!current.remoteSha && !current.remotePath)) {
      return;
    }
    runDownload(current, () => false);
  }, [runDownload]);

  if (!item) {
    return { url: null, status: 'empty', error: null, retry };
  }
  if (blobUrl) {
    return { url: blobUrl, status: 'ready', error: null, retry };
  }
  if (hasBlob) {
    return { url: null, status: 'loading', error: null, retry };
  }
  if (!hasRemote) {
    return { url: null, status: 'empty', error: null, retry };
  }
  if (fetchState.assetId === assetId && fetchState.error && !fetchState.loading) {
    return { url: null, status: 'error', error: fetchState.error, retry };
  }
  return { url: null, status: 'loading', error: null, retry };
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
