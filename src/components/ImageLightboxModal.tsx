import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, RefreshCw, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { MediaAssetRecord } from '../db/types';
import { useMediaAssetUrl } from '../hooks/useMediaBlobUrl';
import { isTopOverlay, pushOverlay, removeOverlay } from './overlayStack';

interface ImageLightboxModalProps {
  items: MediaAssetRecord[];
  initialIndex: number;
  open: boolean;
  onClose: () => void;
}

/**
 * ゲームフロー・解析表などを全画面で拡大確認できるライトボックスモーダル
 */
export function ImageLightboxModal({
  items,
  initialIndex,
  open,
  onClose,
}: ImageLightboxModalProps) {
  const [index, setIndex] = useState(initialIndex);
  const [zoomed, setZoomed] = useState(false);
  const overlayTokenRef = useRef<symbol>(Symbol('lightbox'));
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const clamped = Math.max(0, Math.min(items.length - 1, initialIndex));
    setIndex(clamped);
    setZoomed(false);
  }, [open, initialIndex, items.length]);

  useEffect(() => {
    if (!open) return;
    const token = overlayTokenRef.current;
    pushOverlay(token);
    const handleKey = (e: KeyboardEvent) => {
      if (!isTopOverlay(token)) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      } else if (e.key === 'ArrowLeft' && items.length > 1) {
        setIndex((prev) => (prev - 1 + items.length) % items.length);
        setZoomed(false);
      } else if (e.key === 'ArrowRight' && items.length > 1) {
        setIndex((prev) => (prev + 1) % items.length);
        setZoomed(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      removeOverlay(token);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, items.length]);

  const currentItem = open ? (items[index] ?? null) : null;
  const { url: blobUrl, status, error, retry } = useMediaAssetUrl(currentItem, {
    priority: 'high',
  });

  if (!open || !currentItem) return null;

  const hasMultiple = items.length > 1;
  const isReady = status === 'ready' && Boolean(blobUrl);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={currentItem.label || '画像プレビュー'}
      className="fixed inset-0 z-50 flex flex-col bg-black/92 text-chalk"
    >
      {/* 上部バー */}
      <div className="safe-top flex items-center justify-between gap-2 border-b border-white/10 bg-black/60 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold text-white">
            {currentItem.label || '参考画像'}
          </div>
          {hasMultiple && (
            <div className="font-num text-[11px] text-white/65">
              {index + 1} / {items.length}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isReady && (
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              aria-label={zoomed ? '画面に合わせる' : '拡大して細部を見る'}
              className={`inline-flex h-9 items-center gap-1 rounded-[8px] border px-2.5 text-[12px] font-semibold ${
                zoomed
                  ? 'border-brass bg-brass/25 text-brass'
                  : 'border-white/20 bg-white/10 text-white active:bg-white/20'
              }`}
            >
              {zoomed ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
              <span>{zoomed ? '全体表示' : '拡大'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-white/20 bg-white/10 text-white active:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* 画像本体（フィット表示 ⇄ 2倍拡大スクロール） */}
      <div
        className={`relative min-h-0 flex-1 ${
          zoomed && isReady ? 'overflow-auto' : 'flex items-center justify-center overflow-hidden p-3'
        }`}
      >
        {isReady && blobUrl ? (
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            aria-label={zoomed ? '全体表示に戻す' : '画像を拡大する'}
            className={
              zoomed
                ? 'block min-w-full cursor-zoom-out p-2 text-left'
                : 'flex h-full w-full cursor-zoom-in items-center justify-center'
            }
          >
            <img
              src={blobUrl}
              alt={currentItem.label || '参考画像'}
              className={
                zoomed
                  ? 'h-auto w-[180vw] max-w-none rounded-[6px] sm:w-[1300px]'
                  : 'max-h-full max-w-full rounded-[6px] object-contain'
              }
            />
          </button>
        ) : status === 'error' ? (
          <div className="flex flex-col items-center gap-3 px-6 text-center text-white/85">
            <p className="text-[13px]">{error || '写真を取得できませんでした'}</p>
            <button
              type="button"
              onClick={retry}
              className="inline-flex h-10 items-center gap-1.5 rounded-[8px] border border-brass bg-brass/20 px-4 text-[12.5px] font-semibold text-brass active:bg-brass/30"
            >
              <RefreshCw className="h-4 w-4" />
              <span>再試行</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 text-white/75">
            <Loader2 className="h-7 w-7 animate-spin text-brass" />
            <span className="text-[12.5px]">
              {status === 'loading' ? 'GitHubから写真を取得中...' : '画像データがありません'}
            </span>
          </div>
        )}

        {hasMultiple && !zoomed && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIndex((prev) => (prev - 1 + items.length) % items.length);
              }}
              aria-label="前の画像"
              className="absolute top-1/2 left-2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white active:bg-black/80"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIndex((prev) => (prev + 1) % items.length);
              }}
              aria-label="次の画像"
              className="absolute top-1/2 right-2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white active:bg-black/80"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>

      {/* 下部ヒント */}
      <div className="safe-bottom border-t border-white/10 bg-black/60 px-3 py-2 text-center text-[11px] text-white/60">
        画像をタップすると「全体表示 ⇄ 拡大」を切り替えられます
      </div>
    </div>
  );
}
