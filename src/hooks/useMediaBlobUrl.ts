import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import {
  getLocalMediaByteSize,
  hasLocalMediaBinary,
  isNonEmptyArrayBuffer,
  materializeMediaBlob,
} from '../db/mediaBinary';
import { clearLocalMediaBlobCache, ensureMediaAssetBlob } from '../db/mediaSync';
import { resolveSessionMediaKey } from '../db/repositories/mediaAssets';
import type { MediaAssetRecord } from '../db/types';

interface CachedObjectUrlEntry {
  url: string;
  signature: string;
  refCount: number;
  revokeTimer: ReturnType<typeof globalThis.setTimeout> | null;
}

const OBJECT_URL_REVOKE_DELAY_MS = 1500;
const objectUrlCache = new Map<string, CachedObjectUrlEntry>();

function buildBinarySignature(record: MediaAssetRecord | null | undefined): string {
  if (!record) return '';
  const size = getLocalMediaByteSize(record);
  if (size <= 0) return '';
  const kindFlag = isNonEmptyArrayBuffer(record.bytes) ? 'buf' : 'blob';
  return `${kindFlag}:${size}:${record.mimeType || ''}`;
}

function scheduleRevokeUrl(url: string): ReturnType<typeof globalThis.setTimeout> {
  return globalThis.setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // 無視
    }
  }, OBJECT_URL_REVOKE_DELAY_MS);
}

/**
 * assetId 単位で ObjectURL を安定キャッシュする。
 * useLiveQuery が DB 更新のたびに新しい ArrayBuffer / Blob インスタンスを返しても、
 * サイズと MIME が同じであれば既存の blob: URL を再利用してデコード中断・グレー固着を防ぐ。
 */
function acquireCachedObjectUrl(
  assetId: string,
  record: MediaAssetRecord,
  signature: string,
  forceRecreate = false
): string | null {
  const existing = objectUrlCache.get(assetId);

  if (existing && !forceRecreate && existing.signature === signature) {
    if (existing.revokeTimer !== null) {
      globalThis.clearTimeout(existing.revokeTimer);
      existing.revokeTimer = null;
    }
    existing.refCount += 1;
    return existing.url;
  }

  const blob = materializeMediaBlob(record);
  if (!blob) return null;

  if (existing) {
    if (existing.revokeTimer !== null) {
      globalThis.clearTimeout(existing.revokeTimer);
    }
    scheduleRevokeUrl(existing.url);
    objectUrlCache.delete(assetId);
  }

  const nextUrl = URL.createObjectURL(blob);
  objectUrlCache.set(assetId, {
    url: nextUrl,
    signature,
    refCount: 1,
    revokeTimer: null,
  });
  return nextUrl;
}

function releaseCachedObjectUrl(assetId: string, url: string): void {
  const existing = objectUrlCache.get(assetId);
  if (!existing || existing.url !== url) return;
  existing.refCount = Math.max(0, existing.refCount - 1);
  if (existing.refCount === 0 && existing.revokeTimer === null) {
    existing.revokeTimer = globalThis.setTimeout(() => {
      const current = objectUrlCache.get(assetId);
      if (current && current.url === url && current.refCount === 0) {
        objectUrlCache.delete(assetId);
        try {
          URL.revokeObjectURL(url);
        } catch {
          // 無視
        }
      }
    }, OBJECT_URL_REVOKE_DELAY_MS);
  }
}

export function invalidateCachedObjectUrl(assetId: string): void {
  const existing = objectUrlCache.get(assetId);
  if (!existing) return;
  if (existing.revokeTimer !== null) {
    globalThis.clearTimeout(existing.revokeTimer);
  }
  objectUrlCache.delete(assetId);
  scheduleRevokeUrl(existing.url);
}

function useStableAssetBlobUrl(
  item: MediaAssetRecord | null | undefined,
  recreateNonce: number
): string | null {
  const assetId = item?.id ?? null;
  const binarySignature = buildBinarySignature(item);
  const itemRef = useRef<MediaAssetRecord | null | undefined>(item);
  itemRef.current = item;
  const lastRecreateNonceRef = useRef<number>(recreateNonce);

  const [url, setUrl] = useState<string | null>(() => {
    if (!assetId || !binarySignature) return null;
    const cached = objectUrlCache.get(assetId);
    if (cached && cached.signature === binarySignature) {
      return cached.url;
    }
    return null;
  });

  useEffect(() => {
    const currentItem = itemRef.current;
    const shouldForceRecreate = recreateNonce !== lastRecreateNonceRef.current;
    lastRecreateNonceRef.current = recreateNonce;

    if (!assetId || !currentItem || !binarySignature) {
      setUrl(null);
      return;
    }

    const acquiredUrl = acquireCachedObjectUrl(
      assetId,
      currentItem,
      binarySignature,
      shouldForceRecreate
    );
    setUrl(acquiredUrl);

    if (!acquiredUrl) return;
    return () => {
      releaseCachedObjectUrl(assetId, acquiredUrl);
    };
  }, [assetId, binarySignature, recreateNonce]);

  return url;
}

export type MediaAssetUrlStatus = 'ready' | 'loading' | 'error' | 'empty';

export interface MediaAssetUrlState {
  url: string | null;
  status: MediaAssetUrlStatus;
  error: string | null;
  retry: () => void;
  reportRenderError: () => void;
}

/**
 * MediaAssetRecord の表示URLを解決するフック
 * - ローカルに有効なバイナリ（ArrayBuffer または旧 Blob）があれば安定キャッシュされた ObjectURL を返す
 * - 未取得だが remoteSha / remotePath がある場合は GitHub からオンデマンド取得してキャッシュする
 * - <img> デコード失敗時は reportRenderError() により破損キャッシュを破棄し、リモートから自動再取得を試みる
 */
export function useMediaAssetUrl(
  item: MediaAssetRecord | null | undefined,
  options?: { priority?: 'high' | 'normal' }
): MediaAssetUrlState {
  const priority = options?.priority ?? 'normal';
  const assetId = item?.id ?? null;
  const remoteSha = item?.remoteSha ?? null;
  const remotePath = item?.remotePath ?? null;
  const hasBinary = hasLocalMediaBinary(item);
  const hasRemote = Boolean(remoteSha || remotePath);

  const [recreateNonce, setRecreateNonce] = useState(0);
  const blobUrl = useStableAssetBlobUrl(item, recreateNonce);
  const [fetchState, setFetchState] = useState<{
    assetId: string | null;
    loading: boolean;
    error: string | null;
  }>({ assetId: null, loading: false, error: null });
  const [renderFailedKey, setRenderFailedKey] = useState<string | null>(null);
  const autoRecoveryTriedRef = useRef<Set<string>>(new Set());
  const itemRef = useRef<MediaAssetRecord | null | undefined>(item);
  itemRef.current = item;
  const currentRenderKey = assetId && blobUrl ? `${assetId}:${blobUrl}` : null;
  const currentRenderKeyRef = useRef<string | null>(currentRenderKey);
  currentRenderKeyRef.current = currentRenderKey;

  const runDownload = useCallback(
    (target: MediaAssetRecord, isCancelled: () => boolean, forceRefresh = false) => {
      setFetchState({ assetId: target.id, loading: true, error: null });
      void ensureMediaAssetBlob(target, { priority: forceRefresh ? 'high' : priority, forceRefresh })
        .then(() => {
          if (!isCancelled()) {
            setRenderFailedKey(null);
            setRecreateNonce((n) => n + 1);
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
    if (!current || !assetId || hasBinary || !hasRemote) {
      return;
    }

    let cancelled = false;
    runDownload(
      {
        ...current,
        ...(remoteSha ? { remoteSha } : {}),
        ...(remotePath ? { remotePath } : {}),
      },
      () => cancelled,
      false
    );

    return () => {
      cancelled = true;
    };
  }, [assetId, remoteSha, remotePath, hasBinary, hasRemote, runDownload]);

  const reportRenderError = useCallback(() => {
    const current = itemRef.current;
    if (!current) return;
    invalidateCachedObjectUrl(current.id);

    const canRecoverFromRemote = Boolean(current.remoteSha || current.remotePath);
    if (canRecoverFromRemote && !autoRecoveryTriedRef.current.has(current.id)) {
      autoRecoveryTriedRef.current.add(current.id);
      setRenderFailedKey(null);
      setFetchState({ assetId: current.id, loading: true, error: null });
      void clearLocalMediaBlobCache(current.id)
        .catch(() => {
          // キャッシュクリア失敗時も再取得を続行
        })
        .finally(() => {
          runDownload(
            { ...current, bytes: null, blob: null },
            () => itemRef.current?.id !== current.id,
            true
          );
        });
      return;
    }

    setRenderFailedKey(currentRenderKeyRef.current ?? current.id);
    setFetchState({
      assetId: current.id,
      loading: false,
      error: '画像の読み込みに失敗しました',
    });
  }, [runDownload]);

  const retry = useCallback(() => {
    const current = itemRef.current;
    if (!current) return;
    invalidateCachedObjectUrl(current.id);
    setRenderFailedKey(null);

    if (current.remoteSha || current.remotePath) {
      void clearLocalMediaBlobCache(current.id)
        .catch(() => {
          // 無視
        })
        .finally(() => {
          runDownload(
            { ...current, bytes: null, blob: null },
            () => itemRef.current?.id !== current.id,
            true
          );
        });
      return;
    }

    if (hasLocalMediaBinary(current)) {
      setFetchState({ assetId: current.id, loading: false, error: null });
      setRecreateNonce((n) => n + 1);
    }
  }, [runDownload]);

  if (!item) {
    return { url: null, status: 'empty', error: null, retry, reportRenderError };
  }
  if (fetchState.assetId === assetId && fetchState.loading) {
    return { url: null, status: 'loading', error: null, retry, reportRenderError };
  }
  if (renderFailedKey !== null && (renderFailedKey === currentRenderKey || renderFailedKey === assetId)) {
    return {
      url: null,
      status: 'error',
      error: fetchState.error ?? '画像の読み込みに失敗しました',
      retry,
      reportRenderError,
    };
  }
  if (blobUrl) {
    return { url: blobUrl, status: 'ready', error: null, retry, reportRenderError };
  }
  if (hasBinary) {
    return { url: null, status: 'loading', error: null, retry, reportRenderError };
  }
  if (!hasRemote) {
    return { url: null, status: 'empty', error: null, retry, reportRenderError };
  }
  if (fetchState.assetId === assetId && fetchState.error && !fetchState.loading) {
    return { url: null, status: 'error', error: fetchState.error, retry, reportRenderError };
  }
  return { url: null, status: 'loading', error: null, retry, reportRenderError };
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
