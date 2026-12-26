import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';

interface UseDragReorderOptions {
  ids: readonly string[];
  enabled: boolean;
  onCommitOrder: (nextIds: string[]) => void;
}

export interface LongPressDragOptions {
  isReorderMode: boolean;
  holdMs?: number;
  onTap: () => void;
  onEnterReorderMode: () => void;
}

function findScrollContainer(el: HTMLElement | null): HTMLElement | null {
  let cur = el?.parentElement ?? null;
  while (cur) {
    const style = window.getComputedStyle(cur);
    if (
      (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
      cur.scrollHeight > cur.clientHeight
    ) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return null;
}

/**
 * Pointer Events ベースの軽量ドラッグ＆ドロップ並び替えフック（iOS PWA / PC 両対応）。
 * - getHandleProps(id): 従来の並び替えハンドル（≡）用
 * - getLongPressDragProps(id, opts): iPhoneホーム画面風の長押し直接ドラッグ＆並び替えモード用
 * - getDragItemStyle(id): 指追従オフセットと他アイテムの滑らかなアニメーション用スタイル
 */
export function useDragReorder<T extends HTMLElement = HTMLUListElement>({
  ids,
  enabled,
  onCommitOrder,
}: UseDragReorderOptions) {
  const listRef = useRef<T | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [draftIds, setDraftIds] = useState<string[] | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  const activePointerIdRef = useRef<number | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const draftRef = useRef<string[] | null>(null);
  const lastClientYRef = useRef(0);
  const dragOffsetYRef = useRef(0);
  const prevItemTopRef = useRef<number | null>(null);

  // 長押しタイマー関連
  const holdTimerRef = useRef<number | null>(null);
  const holdOriginRef = useRef<{ x: number; y: number } | null>(null);
  const holdTargetRef = useRef<HTMLElement | null>(null);
  const holdPointerIdRef = useRef<number | null>(null);
  const holdTriggeredRef = useRef(false);

  // 画面端オートスクロール用
  const autoScrollRafRef = useRef<number | null>(null);
  const latestPointerYForScrollRef = useRef<number | null>(null);

  const orderedIds = useMemo(() => draftIds ?? [...ids], [draftIds, ids]);

  const stopAutoScroll = useCallback(() => {
    if (autoScrollRafRef.current !== null) {
      window.cancelAnimationFrame(autoScrollRafRef.current);
      autoScrollRafRef.current = null;
    }
    latestPointerYForScrollRef.current = null;
  }, []);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    holdOriginRef.current = null;
    holdTargetRef.current = null;
    holdPointerIdRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      clearHoldTimer();
      stopAutoScroll();
    };
  }, [clearHoldTimer, stopAutoScroll]);

  const getItemElement = useCallback((id: string): HTMLElement | null => {
    const container = listRef.current;
    if (!container) return null;
    const children = container.querySelectorAll<HTMLElement>('[data-reorder-item-id]');
    for (const el of children) {
      if (el.dataset.reorderItemId === id) return el;
    }
    return null;
  }, []);

  // 順位入替直後にドラッグ中カードのDOM位置差分を補正し、指の下に吸い付き続けるようにする
  useLayoutEffect(() => {
    const id = draggingIdRef.current;
    const prevTop = prevItemTopRef.current;
    if (!id || prevTop === null || orderedIds.length === 0) return;
    const el = getItemElement(id);
    if (!el) return;
    const currentOffset = dragOffsetYRef.current;
    const rawTop = el.getBoundingClientRect().top - currentOffset;
    const delta = rawTop - prevTop;
    if (Math.abs(delta) > 0.5) {
      const adjusted = currentOffset - delta;
      dragOffsetYRef.current = adjusted;
      setDragOffsetY(adjusted);
    }
    prevItemTopRef.current = rawTop;
  }, [orderedIds, getItemElement]);

  const startAutoScrollLoop = useCallback(() => {
    if (autoScrollRafRef.current !== null) return;
    const step = () => {
      const pointerY = latestPointerYForScrollRef.current;
      const dragging = draggingIdRef.current;
      if (pointerY === null || !dragging) {
        autoScrollRafRef.current = null;
        return;
      }
      const scroller = findScrollContainer(listRef.current);
      if (scroller) {
        const rect = scroller.getBoundingClientRect();
        const edge = 68;
        let delta = 0;
        if (pointerY < rect.top + edge) {
          delta = -Math.ceil(((rect.top + edge - pointerY) / edge) * 10);
        } else if (pointerY > rect.bottom - edge) {
          delta = Math.ceil(((pointerY - (rect.bottom - edge)) / edge) * 10);
        }
        if (delta !== 0) {
          scroller.scrollTop += delta;
        }
      }
      autoScrollRafRef.current = window.requestAnimationFrame(step);
    };
    autoScrollRafRef.current = window.requestAnimationFrame(step);
  }, []);

  const beginDrag = useCallback(
    (id: string, pointerId: number, clientY: number, captureTarget: HTMLElement | null) => {
      if (captureTarget) {
        try {
          captureTarget.setPointerCapture(pointerId);
        } catch {
          // 無視
        }
      }
      const initial = [...ids];
      const el = getItemElement(id);
      prevItemTopRef.current = el ? el.getBoundingClientRect().top : null;
      activePointerIdRef.current = pointerId;
      draggingIdRef.current = id;
      draftRef.current = initial;
      lastClientYRef.current = clientY;
      dragOffsetYRef.current = 0;
      latestPointerYForScrollRef.current = clientY;
      setDraggingId(id);
      setDraftIds(initial);
      setDragOffsetY(0);
      startAutoScrollLoop();
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(14);
      }
    },
    [ids, getItemElement, startAutoScrollLoop]
  );

  const moveDrag = useCallback((pointerId: number, clientY: number) => {
    const currentDraggingId = draggingIdRef.current;
    if (activePointerIdRef.current !== pointerId || !currentDraggingId) return;

    const dy = clientY - lastClientYRef.current;
    lastClientYRef.current = clientY;
    latestPointerYForScrollRef.current = clientY;
    const nextOffset = dragOffsetYRef.current + dy;
    dragOffsetYRef.current = nextOffset;
    setDragOffsetY(nextOffset);

    const container = listRef.current;
    const current = draftRef.current;
    if (!container || !current) return;

    const elements = Array.from(
      container.querySelectorAll<HTMLElement>('[data-reorder-item-id]')
    );
    if (elements.length < 2) return;

    let targetId: string | null = null;
    for (const el of elements) {
      const rect = el.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if (clientY < midY) {
        targetId = el.dataset.reorderItemId ?? null;
        break;
      }
    }
    if (!targetId) {
      targetId = elements[elements.length - 1]?.dataset.reorderItemId ?? null;
    }
    if (!targetId || targetId === currentDraggingId) return;

    const fromIdx = current.indexOf(currentDraggingId);
    const toIdx = current.indexOf(targetId);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;

    const next = [...current];
    const [moved] = next.splice(fromIdx, 1);
    if (!moved) return;
    next.splice(toIdx, 0, moved);
    draftRef.current = next;
    setDraftIds(next);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(8);
    }
  }, []);

  const finishDrag = useCallback(() => {
    stopAutoScroll();
    const finalIds = draftRef.current;
    const changed =
      finalIds !== null &&
      (finalIds.length !== ids.length || finalIds.some((id, idx) => id !== ids[idx]));
    activePointerIdRef.current = null;
    draggingIdRef.current = null;
    draftRef.current = null;
    prevItemTopRef.current = null;
    dragOffsetYRef.current = 0;
    setDraggingId(null);
    setDraftIds(null);
    setDragOffsetY(0);
    if (changed && finalIds) {
      onCommitOrder(finalIds);
    }
  }, [ids, onCommitOrder, stopAutoScroll]);

  const getHandleProps = (id: string) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (!enabled || e.button > 0) return;
      e.preventDefault();
      e.stopPropagation();
      beginDrag(id, e.pointerId, e.clientY, e.currentTarget);
    },
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      if (!enabled) return;
      moveDrag(e.pointerId, e.clientY);
    },
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // 無視
      }
      finishDrag();
    },
    onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      finishDrag();
    },
  });

  const getLongPressDragProps = (id: string, opts: LongPressDragOptions) => {
    const { isReorderMode, holdMs = 380, onTap, onEnterReorderMode } = opts;
    return {
      onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
        if (e.button > 0) return;
        if (isReorderMode && enabled) {
          e.preventDefault();
          beginDrag(id, e.pointerId, e.clientY, e.currentTarget);
          return;
        }
        clearHoldTimer();
        holdTriggeredRef.current = false;
        holdOriginRef.current = { x: e.clientX, y: e.clientY };
        holdTargetRef.current = e.currentTarget;
        holdPointerIdRef.current = e.pointerId;
        if (!enabled) return;

        holdTimerRef.current = window.setTimeout(() => {
          holdTimerRef.current = null;
          holdTriggeredRef.current = true;
          const originY = holdOriginRef.current?.y ?? e.clientY;
          const targetEl = holdTargetRef.current;
          const pId = holdPointerIdRef.current ?? e.pointerId;
          onEnterReorderMode();
          beginDrag(id, pId, originY, targetEl);
        }, holdMs);
      },
      onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
        if (draggingIdRef.current === id && activePointerIdRef.current === e.pointerId) {
          moveDrag(e.pointerId, e.clientY);
          return;
        }
        const origin = holdOriginRef.current;
        if (!origin) return;
        if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 10) {
          clearHoldTimer();
        }
      },
      onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
        if (draggingIdRef.current === id && activePointerIdRef.current === e.pointerId) {
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // 無視
          }
          clearHoldTimer();
          finishDrag();
          return;
        }
        const wasPending = holdTimerRef.current !== null || holdOriginRef.current !== null;
        const alreadyTriggered = holdTriggeredRef.current;
        clearHoldTimer();
        if (!alreadyTriggered && !isReorderMode && wasPending) {
          onTap();
        }
      },
      onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => {
        clearHoldTimer();
        if (activePointerIdRef.current === e.pointerId) {
          finishDrag();
        }
      },
      onContextMenu: (e: { preventDefault: () => void }) => {
        if (enabled) e.preventDefault();
      },
    };
  };

  const getDragItemStyle = (id: string): CSSProperties | undefined => {
    if (draggingId === id) {
      return {
        transform: `translate3d(0, ${dragOffsetY}px, 0) scale(1.025)`,
        zIndex: 30,
        position: 'relative',
      };
    }
    if (draggingId !== null) {
      return {
        transition: 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
      };
    }
    return undefined;
  };

  return {
    listRef,
    orderedIds,
    draggingId,
    getHandleProps,
    getLongPressDragProps,
    getDragItemStyle,
  };
}
