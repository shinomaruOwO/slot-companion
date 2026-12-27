import { useCallback, useEffect, useRef, useState, type TouchEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ImageOff,
  Loader2,
  NotebookText,
  RefreshCw,
  Tag,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { MediaAssetRecord } from '../db/types';
import { useMediaAssetUrl } from '../hooks/useMediaBlobUrl';
import { isTopOverlay, pushOverlay, removeOverlay } from './overlayStack';

interface ImageLightboxModalProps {
  items: MediaAssetRecord[];
  initialIndex: number;
  open: boolean;
  onClose: () => void;
  getSubtitle?: (item: MediaAssetRecord) => string | undefined;
  onOpenSession?: (item: MediaAssetRecord) => void;
  onUpdateLabel?: (item: MediaAssetRecord, nextLabel: string) => Promise<void> | void;
  labelPresets?: readonly string[];
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * ゲームフロー・解析表・実戦写真を全画面で拡大確認できるライトボックスモーダル
 * 左右スワイプ送り・下スワイプ閉じ・前後1枚先読み・フォーカストラップに対応
 */
export function ImageLightboxModal({
  items,
  initialIndex,
  open,
  onClose,
  getSubtitle,
  onOpenSession,
  onUpdateLabel,
  labelPresets = [],
}: ImageLightboxModalProps) {
  const [index, setIndex] = useState(initialIndex);
  const [zoomed, setZoomed] = useState(false);
  const [tagEditing, setTagEditing] = useState(false);
  const [savingTag, setSavingTag] = useState(false);
  const [customTagInput, setCustomTagInput] = useState('');
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; axis: 'x' | 'y' | null } | null>(null);
  const overlayTokenRef = useRef<symbol>(Symbol('lightbox'));
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const clamped = Math.max(0, Math.min(items.length - 1, initialIndex));
    setIndex(clamped);
    setZoomed(false);
    setTagEditing(false);
    setDragOffset({ x: 0, y: 0 });
  }, [open, initialIndex, items.length]);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 10);

    const token = overlayTokenRef.current;
    pushOverlay(token);
    const handleKey = (e: KeyboardEvent) => {
      if (!isTopOverlay(token)) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (tagEditing) {
          setTagEditing(false);
        } else {
          onCloseRef.current();
        }
        return;
      }
      if (e.key === 'Tab') {
        const container = dialogRef.current;
        if (!container) return;
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
        return;
      }
      if (e.key === 'ArrowLeft' && items.length > 1 && !tagEditing) {
        setIndex((prev) => (prev - 1 + items.length) % items.length);
        setZoomed(false);
      } else if (e.key === 'ArrowRight' && items.length > 1 && !tagEditing) {
        setIndex((prev) => (prev + 1) % items.length);
        setZoomed(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.clearTimeout(focusTimer);
      removeOverlay(token);
      window.removeEventListener('keydown', handleKey);
      previousFocusRef.current?.focus?.();
    };
  }, [open, items.length, tagEditing]);

  const currentItem = open ? (items[index] ?? null) : null;
  const prevItem =
    open && items.length > 1 ? (items[(index - 1 + items.length) % items.length] ?? null) : null;
  const nextItem =
    open && items.length > 1 ? (items[(index + 1) % items.length] ?? null) : null;

  const {
    url: blobUrl,
    status,
    error,
    retry,
    reportRenderError,
  } = useMediaAssetUrl(currentItem, {
    priority: 'high',
  });
  // 前後1枚を先読みプリフェッチ
  useMediaAssetUrl(prevItem);
  useMediaAssetUrl(nextItem);

  const goPrev = useCallback(() => {
    if (items.length <= 1) return;
    setIndex((prev) => (prev - 1 + items.length) % items.length);
    setZoomed(false);
    setTagEditing(false);
  }, [items.length]);

  const goNext = useCallback(() => {
    if (items.length <= 1) return;
    setIndex((prev) => (prev + 1) % items.length);
    setZoomed(false);
    setTagEditing(false);
  }, [items.length]);

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (zoomed || tagEditing || e.touches.length !== 1) return;
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY, axis: null };
    setDragging(true);
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    if (!start || zoomed || tagEditing || e.touches.length !== 1) return;
    const t = e.touches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (!start.axis) {
      if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
        start.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      }
      return;
    }
    if (start.axis === 'x' && items.length > 1) {
      setDragOffset({ x: dx, y: 0 });
    } else if (start.axis === 'y' && dy > 0) {
      setDragOffset({ x: 0, y: dy });
    }
  };

  const handleTouchEnd = () => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    setDragging(false);
    if (!start) {
      setDragOffset({ x: 0, y: 0 });
      return;
    }
    const { x, y } = dragOffset;
    setDragOffset({ x: 0, y: 0 });
    if (start.axis === 'x' && items.length > 1) {
      if (x <= -60) goNext();
      else if (x >= 60) goPrev();
    } else if (start.axis === 'y' && y >= 90) {
      onClose();
    }
  };

  if (!open || !currentItem) return null;

  const hasMultiple = items.length > 1;
  const isReady = status === 'ready' && Boolean(blobUrl);
  const subtitle = getSubtitle?.(currentItem);
  const bgOpacity =
    dragOffset.y > 0 ? Math.max(0.35, 0.92 - (dragOffset.y / 320) * 0.55) : 0.92;

  const handleCommitTag = async (label: string) => {
    if (!onUpdateLabel || savingTag) return;
    const nextLabel = label.trim() || '実戦写真';
    setSavingTag(true);
    try {
      await onUpdateLabel(currentItem, nextLabel);
      setTagEditing(false);
      setCustomTagInput('');
    } catch {
      // 親コンポーネント側でエラー通知するためパネルは開いたまま維持
    } finally {
      setSavingTag(false);
    }
  };

  const modalNode = (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={currentItem.label || '画像プレビュー'}
      style={{ backgroundColor: `rgba(0, 0, 0, ${bgOpacity})` }}
      className="fixed inset-0 z-[60] flex flex-col text-chalk"
    >
      {/* 上部バー */}
      <div className="safe-top flex items-center justify-between gap-2 border-b border-white/10 bg-black/60 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold text-white">
            {currentItem.label || '参考画像'}
          </div>
          {(hasMultiple || subtitle) && (
            <div className="truncate font-num text-[11px] text-white/65">
              {hasMultiple ? `${index + 1} / ${items.length}` : ''}
              {hasMultiple && subtitle ? ' · ' : ''}
              {subtitle ?? ''}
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
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-white/20 bg-white/10 text-white active:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* 画像本体（フィット表示 ⇄ 2倍拡大スクロール、スワイプ操作対応） */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        className={`relative min-h-0 flex-1 ${
          zoomed && isReady ? 'overflow-auto' : 'flex items-center justify-center overflow-hidden p-3'
        }`}
      >
        <div
          style={{
            transform:
              dragOffset.x !== 0 || dragOffset.y !== 0
                ? `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`
                : undefined,
            transition: dragging ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className={zoomed && isReady ? 'min-w-full' : 'flex h-full w-full items-center justify-center'}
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
                onError={reportRenderError}
                className={
                  zoomed
                    ? 'h-auto w-[180vw] max-w-none rounded-[6px] sm:w-[1300px]'
                    : 'img-fade-in max-h-full max-w-full rounded-[6px] object-contain'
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
          ) : status === 'empty' ? (
            <div className="flex flex-col items-center gap-2 px-6 text-center text-white/75">
              <ImageOff className="h-7 w-7 text-white/55" />
              <span className="text-[12.5px]">この端末に画像データがありません</span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 text-white/75">
              <Loader2 className="h-7 w-7 animate-spin text-brass" />
              <span className="text-[12.5px]">GitHubから写真を取得中...</span>
            </div>
          )}
        </div>

        {hasMultiple && !zoomed && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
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
                goNext();
              }}
              aria-label="次の画像"
              className="absolute top-1/2 right-2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white active:bg-black/80"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>

      {/* タグ編集パネル（ライトボックス内インライン） */}
      {tagEditing && onUpdateLabel && (
        <div className="border-t border-white/15 bg-black/85 px-3.5 py-3">
          <div className="mx-auto max-w-[640px] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-white">写真のタグを変更</span>
              <button
                type="button"
                onClick={() => setTagEditing(false)}
                className="text-[12px] font-medium text-white/70 active:text-white"
              >
                キャンセル
              </button>
            </div>
            {labelPresets.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {labelPresets.map((preset) => {
                  const active = (currentItem.label || '実戦写真') === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      disabled={savingTag}
                      onClick={() => void handleCommitTag(preset)}
                      className={`inline-flex h-8 items-center gap-1 rounded-[7px] border px-2.5 text-[11.5px] font-medium disabled:opacity-50 ${
                        active
                          ? 'border-brass bg-brass/25 text-brass'
                          : 'border-white/20 bg-white/10 text-white active:bg-white/20'
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                      <span>{preset}</span>
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={customTagInput}
                onChange={(e) => setCustomTagInput(e.target.value)}
                placeholder="自由入力タグ（例：設定56確定）"
                className="h-9 min-w-0 flex-1 rounded-[8px] border border-white/20 bg-white/10 px-3 text-[13px] text-white placeholder:text-white/45 focus:border-brass focus:outline-none"
              />
              <button
                type="button"
                disabled={!customTagInput.trim() || savingTag}
                onClick={() => void handleCommitTag(customTagInput)}
                className="h-9 shrink-0 rounded-[8px] bg-brass px-3.5 text-[12px] font-bold text-on-brass disabled:opacity-40"
              >
                {savingTag ? '保存中' : '保存'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 下部アクションバー / ヒント */}
      <div className="safe-bottom border-t border-white/10 bg-black/65 px-3 py-2">
        {onOpenSession || onUpdateLabel ? (
          <div className="mx-auto flex max-w-[640px] items-center justify-center gap-2.5">
            {onOpenSession && (
              <button
                type="button"
                onClick={() => onOpenSession(currentItem)}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-white/20 bg-white/10 px-3 text-[12px] font-semibold text-white active:bg-white/20"
              >
                <NotebookText className="h-3.5 w-3.5 text-brass" />
                <span>当時の実戦を見る</span>
              </button>
            )}
            {onUpdateLabel && (
              <button
                type="button"
                onClick={() => {
                  setCustomTagInput('');
                  setTagEditing((v) => !v);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-white/20 bg-white/10 px-3 text-[12px] font-semibold text-white active:bg-white/20"
              >
                <Tag className="h-3.5 w-3.5 text-brass" />
                <span>タグ編集</span>
              </button>
            )}
          </div>
        ) : (
          <p className="text-center text-[11px] text-white/60">
            タップで拡大 · {hasMultiple ? '左右スワイプで送り · ' : ''}下スワイプで閉じる
          </p>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}
