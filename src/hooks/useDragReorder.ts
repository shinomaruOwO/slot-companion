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
  /** 指定時、同じグループキーの要素間でのみ入れ替えを許可する */
  getGroupKey?: (id: string) => string;
}

export interface LongPressDragOptions {
  isReorderMode: boolean;
  holdMs?: number;
  onTap: () => void;
  onEnterReorderMode: () => void;
}

const SWAP_COOLDOWN_MS = 70;
const HOLD_CANCEL_DISTANCE_PX = 12;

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
  getGroupKey,
}: UseDragReorderOptions) {
  const listRef = useRef<T | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [draftIds, setDraftIds] = useState<string[] | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  const idsRef = useRef(ids);
  idsRef.current = ids;
  const onCommitOrderRef = useRef(onCommitOrder);
  onCommitOrderRef.current = onCommitOrder;
  const getGroupKeyRef = useRef(getGroupKey);
  getGroupKeyRef.current = getGroupKey;

  const activePointerIdRef = useRef<number | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const draftRef = useRef<string[] | null>(null);
  const lastClientYRef = useRef(0);
  const dragOffsetYRef = useRef(0);
  const prevItemTopRef = useRef<number | null>(null);
  const lastSwapAtRef = useRef(0);

  // 長押しタイマー関連
  const holdTimerRef = useRef<number | null>(null);
  const holdOriginRef = useRef<{ x: number; y: number } | null>(null);
  const holdLatestYRef = useRef<number>(0);
  const holdTargetRef = useRef<HTMLElement | null>(null);
  const holdPointerIdRef = useRef<number | null>(null);
  const holdTriggeredRef = useRef(false);

  // 画面端オートスクロール＆windowリスナー解除用
  const autoScrollRafRef = useRef<number | null>(null);
  const latestPointerYForScrollRef = useRef<number | null>(null);
  const detachWindowListenersRef = useRef<(() => void) | null>(null);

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

  const detachWindowListeners = useCallback(() => {
    if (detachWindowListenersRef.current) {
      detachWindowListenersRef.current();
      detachWindowListenersRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearHoldTimer();
      stopAutoScroll();
      detachWindowListeners();
    };
  }, [clearHoldTimer, stopAutoScroll, detachWindowListeners]);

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

  const evaluateSwap = useCallback((clientY: number) => {
    const currentDraggingId = draggingIdRef.current;
    const container = listRef.current;
    const current = draftRef.current;
    if (!currentDraggingId || !container || !current) return;

    const now = performance.now();
    if (now - lastSwapAtRef.current < SWAP_COOLDOWN_MS) return;

    const fromIdx = current.indexOf(currentDraggingId);
    if (fromIdx < 0) return;

    const groupFn = getGroupKeyRef.current;
    const draggingGroup = groupFn ? groupFn(currentDraggingId) : null;

    const elements = Array.from(
      container.querySelectorAll<HTMLElement>('[data-reorder-item-id]')
    );
    if (elements.length < 2) return;

    let targetId: string | null = null;

    // 上方向への移動（ヒステリシス：対象カードの45%より上に来たら入れ替え）
    for (const el of elements) {
      const elId = el.dataset.reorderItemId;
      if (!elId || elId === currentDraggingId) continue;
      if (groupFn && groupFn(elId) !== draggingGroup) continue;
      const elIdx = current.indexOf(elId);
      if (elIdx < 0 || elIdx >= fromIdx) continue;
      const rect = el.getBoundingClientRect();
      if (clientY < rect.top + rect.height * 0.45) {
        targetId = elId;
        break;
      }
    }

    // 下方向への移動（ヒステリシス：対象カードの55%より下に来たら入れ替え）
    if (!targetId) {
      for (let i = elements.length - 1; i >= 0; i -= 1) {
        const el = elements[i];
        const elId = el?.dataset.reorderItemId;
        if (!elId || elId === currentDraggingId) continue;
        if (groupFn && groupFn(elId) !== draggingGroup) continue;
        const elIdx = current.indexOf(elId);
        if (elIdx <= fromIdx) continue;
        const rect = el.getBoundingClientRect();
        if (clientY > rect.top + rect.height * 0.55) {
          targetId = elId;
          break;
        }
      }
    }

    if (!targetId || targetId === currentDraggingId) return;
    const toIdx = current.indexOf(targetId);
    if (toIdx < 0 || fromIdx === toIdx) return;

    const next = [...current];
    const [moved] = next.splice(fromIdx, 1);
    if (!moved) return;
    next.splice(toIdx, 0, moved);
    lastSwapAtRef.current = now;
    draftRef.current = next;
    setDraftIds(next);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(8);
    }
  }, []);

  const moveDrag = useCallback(
    (pointerId: number, clientY: number) => {
      if (activePointerIdRef.current !== pointerId || !draggingIdRef.current) return;

      const dy = clientY - lastClientYRef.current;
      lastClientYRef.current = clientY;
      latestPointerYForScrollRef.current = clientY;
      const nextOffset = dragOffsetYRef.current + dy;
      dragOffsetYRef.current = nextOffset;
      setDragOffsetY(nextOffset);

      evaluateSwap(clientY);
    },
    [evaluateSwap]
  );

  const finishDrag = useCallback(() => {
    detachWindowListeners();
    stopAutoScroll();
    const finalIds = draftRef.current;
    const prevIds = idsRef.current;
    const changed =
      finalIds !== null &&
      (finalIds.length !== prevIds.length || finalIds.some((id, idx) => id !== prevIds[idx]));
    activePointerIdRef.current = null;
    draggingIdRef.current = null;
    draftRef.current = null;
    prevItemTopRef.current = null;
    dragOffsetYRef.current = 0;
    lastSwapAtRef.current = 0;
    setDraggingId(null);
    setDraftIds(null);
    setDragOffsetY(0);
    if (changed && finalIds) {
      onCommitOrderRef.current(finalIds);
    }
  }, [detachWindowListeners, stopAutoScroll]);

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
          const before = scroller.scrollTop;
          scroller.scrollTop += delta;
          const actualDelta = scroller.scrollTop - before;
          if (actualDelta !== 0) {
            const nextOffset = dragOffsetYRef.current + actualDelta;
            dragOffsetYRef.current = nextOffset;
            setDragOffsetY(nextOffset);
            evaluateSwap(pointerY);
          }
        }
      }
      autoScrollRafRef.current = window.requestAnimationFrame(step);
    };
    autoScrollRafRef.current = window.requestAnimationFrame(step);
  }, [evaluateSwap]);

  const attachWindowListeners = useCallback(
    (pointerId: number) => {
      detachWindowListeners();
      const handleWindowMove = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        moveDrag(e.pointerId, e.clientY);
      };
      const handleWindowUp = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        clearHoldTimer();
        finishDrag();
      };
      const handleWindowBlur = () => {
        clearHoldTimer();
        finishDrag();
      };
      const preventTouchScroll = (e: TouchEvent) => {
        if (draggingIdRef.current) {
          e.preventDefault();
        }
      };

      window.addEventListener('pointermove', handleWindowMove);
      window.addEventListener('pointerup', handleWindowUp);
      window.addEventListener('pointercancel', handleWindowUp);
      window.addEventListener('blur', handleWindowBlur);
      window.addEventListener('touchmove', preventTouchScroll, { passive: false });

      detachWindowListenersRef.current = () => {
        window.removeEventListener('pointermove', handleWindowMove);
        window.removeEventListener('pointerup', handleWindowUp);
        window.removeEventListener('pointercancel', handleWindowUp);
        window.removeEventListener('blur', handleWindowBlur);
        window.removeEventListener('touchmove', preventTouchScroll);
      };
    },
    [clearHoldTimer, detachWindowListeners, finishDrag, moveDrag]
  );

  const beginDrag = useCallback(
    (id: string, pointerId: number, clientY: number, captureTarget: HTMLElement | null) => {
      if (captureTarget) {
        try {
          captureTarget.setPointerCapture(pointerId);
        } catch {
          // 無視（windowリスナーで補完される）
        }
      }
      const initial = [...idsRef.current];
      const el = getItemElement(id);
      prevItemTopRef.current = el ? el.getBoundingClientRect().top : null;
      activePointerIdRef.current = pointerId;
      draggingIdRef.current = id;
      draftRef.current = initial;
      lastClientYRef.current = clientY;
      dragOffsetYRef.current = 0;
      lastSwapAtRef.current = 0;
      latestPointerYForScrollRef.current = clientY;
      setDraggingId(id);
      setDraftIds(initial);
      setDragOffsetY(0);
      attachWindowListeners(pointerId);
      startAutoScrollLoop();
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(14);
      }
    },
    [attachWindowListeners, getItemElement, startAutoScrollLoop]
  );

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
        holdLatestYRef.current = e.clientY;
        holdTargetRef.current = e.currentTarget;
        holdPointerIdRef.current = e.pointerId;
        if (!enabled) return;

        holdTimerRef.current = window.setTimeout(() => {
          holdTimerRef.current = null;
          holdTriggeredRef.current = true;
          const latestY = holdLatestYRef.current;
          const targetEl = holdTargetRef.current;
          const pId = holdPointerIdRef.current ?? e.pointerId;
          onEnterReorderMode();
          beginDrag(id, pId, latestY, targetEl);
        }, holdMs);
      },
      onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
        if (draggingIdRef.current === id && activePointerIdRef.current === e.pointerId) {
          moveDrag(e.pointerId, e.clientY);
          return;
        }
        const origin = holdOriginRef.current;
        if (!origin) return;
        holdLatestYRef.current = e.clientY;
        if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > HOLD_CANCEL_DISTANCE_PX) {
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
