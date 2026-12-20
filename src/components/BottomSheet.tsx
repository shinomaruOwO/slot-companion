import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { X } from 'lucide-react';
import { useDesignPref } from '../hooks/useDesignPref';

// 複数シートが重なった際に最前面シートだけ Escape で閉じるためのスタック
const openSheetStack: symbol[] = [];

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerAction?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  headerAction,
  children,
  footer,
}: BottomSheetProps) {
  const isRefined = useDesignPref() === 'refined';
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);

  const sheetTokenRef = useRef<symbol>(Symbol('sheet'));
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const dragYRef = useRef(0);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{
    y: number;
    x: number;
    time: number;
    fromHeader: boolean;
    locked: 'none' | 'drag' | 'scroll';
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    dragYRef.current = 0;
    setDragY(0);
    setDragging(false);

    const token = sheetTokenRef.current;
    openSheetStack.push(token);

    const isCoarsePointer =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;

    const previouslyFocused =
      !isCoarsePointer &&
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    if (!isCoarsePointer) {
      panelRef.current?.focus({ preventScroll: true });
    }

    const FOCUSABLE_SELECTOR =
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

    const handleKey = (e: KeyboardEvent) => {
      if (openSheetStack[openSheetStack.length - 1] !== token) return;

      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);

        if (focusables.length === 0) {
          e.preventDefault();
          panelRef.current.focus({ preventScroll: true });
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (!active || active === first || !panelRef.current.contains(active)) {
            e.preventDefault();
            last?.focus();
          }
        } else {
          if (!active || active === last || !panelRef.current.contains(active)) {
            e.preventDefault();
            first?.focus();
          }
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      const idx = openSheetStack.lastIndexOf(token);
      if (idx >= 0) openSheetStack.splice(idx, 1);
      window.removeEventListener('keydown', handleKey);
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  const beginTouch = (e: TouchEvent<HTMLDivElement>, fromHeader: boolean) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = {
      y: t.clientY,
      x: t.clientX,
      time: Date.now(),
      fromHeader,
      locked: 'none',
    };
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    if (!start || e.touches.length !== 1) return;
    const t = e.touches[0];
    if (!t) return;
    const dy = t.clientY - start.y;
    const dx = t.clientX - start.x;

    if (start.locked === 'none') {
      if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
      const bodyAtTop = !bodyRef.current || bodyRef.current.scrollTop <= 0;
      if (dy > 0 && Math.abs(dy) > Math.abs(dx) && (start.fromHeader || bodyAtTop)) {
        start.locked = 'drag';
        setDragging(true);
      } else {
        start.locked = 'scroll';
        return;
      }
    }

    if (start.locked === 'drag') {
      const nextY = Math.max(0, dy);
      dragYRef.current = nextY;
      setDragY(nextY);
    }
  };

  const handleTouchEnd = () => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || start.locked !== 'drag') {
      dragYRef.current = 0;
      setDragging(false);
      setDragY(0);
      return;
    }

    const latestDragY = dragYRef.current;
    const elapsed = Math.max(1, Date.now() - start.time);
    const velocity = latestDragY / elapsed; // px/ms
    const shouldClose = latestDragY >= 96 || (latestDragY >= 40 && velocity >= 0.45);

    dragYRef.current = 0;
    setDragging(false);
    setDragY(0);
    if (shouldClose) {
      onClose();
    }
  };

  const backdropOpacity = Math.max(0.2, 0.72 * (1 - dragY / 360));

  return (
    <div
      className="sheet-backdrop fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6"
      style={{ backgroundColor: `rgba(0, 0, 0, ${backdropOpacity.toFixed(3)})` }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`sheet-panel flex max-h-[92dvh] w-full max-w-[480px] flex-col border-t border-hairline bg-panel text-chalk shadow-2xl focus:outline-none md:max-h-[86dvh] md:max-w-[540px] md:overflow-hidden md:border ${
          isRefined ? 'rounded-t-[28px] md:rounded-[20px]' : 'rounded-t-[16px] md:rounded-[14px]'
        }`}
        style={{
          transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
          transition: dragging
            ? 'none'
            : isRefined
              ? 'transform 220ms cubic-bezier(0.32, 0.72, 0, 1)'
              : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        onClick={(e) => e.stopPropagation()}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        {/* ドラッグハンドル＋ヘッダー（下スワイプで閉じる） */}
        <div
          onTouchStart={(e) => beginTouch(e, true)}
          className="cursor-grab touch-none border-b border-hairline active:cursor-grabbing md:cursor-default"
        >
          <div className="flex justify-center pt-2 pb-1 md:hidden">
            <span
              aria-hidden="true"
              className={
                isRefined
                  ? 'h-[5px] w-9 rounded-full bg-pewter/35'
                  : 'h-1 w-10 rounded-full bg-pewter/35'
              }
            />
          </div>
          <div className="flex items-start justify-between gap-3 px-4 pt-1 pb-3 md:pt-3.5">
            <div className="min-w-0">
              <h2 className="text-[17px] font-semibold tracking-tight text-chalk">{title}</h2>
              {subtitle && (
                <p className="mt-0.5 truncate text-[12px] text-pewter">{subtitle}</p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {headerAction}
              <button
                type="button"
                onClick={onClose}
                aria-label="閉じる"
                className={
                  isRefined
                    ? 'hit-44 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-panel-raised text-pewter active:opacity-70'
                    : 'flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-obsidian text-pewter active:bg-panel-raised'
                }
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div
          ref={bodyRef}
          onTouchStart={(e) => beginTouch(e, false)}
          className="flex-1 overflow-y-auto px-4 py-4"
        >
          {children}
        </div>

        {footer && (
          <div className="safe-bottom border-t border-hairline bg-obsidian/90 px-4 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
