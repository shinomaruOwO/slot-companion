import { useRef, useState, type TouchEvent } from 'react';

interface UseEdgeSwipeBackOptions {
  enabled?: boolean;
  onBack: () => void;
  edgePx?: number;
  thresholdPx?: number;
}

/**
 * 画面左端（0..24px）からの右スワイプで前画面へ戻るジェスチャーフック。
 * 画面中央の横スワイプ（useHorizontalSwipe）とは開始ゾーンを分離し競合を防ぐ。
 */
export function useEdgeSwipeBack({
  enabled = true,
  onBack,
  edgePx = 24,
  thresholdPx = 72,
}: UseEdgeSwipeBackOptions) {
  const [dragOffset, setDragOffset] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);

  const stateRef = useRef<{
    startX: number;
    startY: number;
    lastDx: number;
    startTime: number;
    locked: 'none' | 'back' | 'vertical';
  } | null>(null);

  const onTouchStart = (e: TouchEvent<HTMLElement>) => {
    if (!enabled || e.touches.length !== 1) return;
    const t = e.touches[0];
    if (!t || t.clientX > edgePx) {
      stateRef.current = null;
      return;
    }
    stateRef.current = {
      startX: t.clientX,
      startY: t.clientY,
      lastDx: 0,
      startTime: Date.now(),
      locked: 'none',
    };
  };

  const onTouchMove = (e: TouchEvent<HTMLElement>) => {
    const st = stateRef.current;
    if (!enabled || !st || e.touches.length !== 1) return;
    const t = e.touches[0];
    if (!t) return;
    const dx = t.clientX - st.startX;
    const dy = t.clientY - st.startY;
    const absDy = Math.abs(dy);

    if (st.locked === 'none') {
      if (dx < 12 && absDy < 10) return;
      if (dx >= 12 && dx > absDy * 1.6) {
        st.locked = 'back';
        setIsSwiping(true);
      } else {
        st.locked = 'vertical';
        return;
      }
    }

    if (st.locked === 'back') {
      if (absDy > 36 && absDy > dx * 0.9) {
        st.locked = 'vertical';
        st.lastDx = 0;
        setIsSwiping(false);
        setDragOffset(0);
        return;
      }
      const clampedDx = Math.max(0, dx);
      st.lastDx = clampedDx;
      setDragOffset(Math.min(88, clampedDx * 0.45));
    }
  };

  const finish = () => {
    const st = stateRef.current;
    stateRef.current = null;
    if (st?.locked !== 'back') {
      setIsSwiping(false);
      setDragOffset(0);
      return;
    }

    const dx = st.lastDx;
    const elapsed = Math.max(1, Date.now() - st.startTime);
    const velocity = dx / elapsed;
    const triggered = dx >= thresholdPx || (dx >= 36 && velocity >= 0.45);

    setIsSwiping(false);
    setDragOffset(0);

    if (triggered) {
      onBack();
    }
  };

  return {
    dragOffset,
    isSwiping,
    handlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd: finish,
      onTouchCancel: finish,
    },
  };
}
