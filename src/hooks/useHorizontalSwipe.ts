import { useRef, useState, type TouchEvent } from 'react';

interface UseHorizontalSwipeOptions {
  enabled?: boolean;
  onSwipeLeft?: () => void; // 指を右→左へ（次へ）
  onSwipeRight?: () => void; // 指を左→右へ（前へ）
  edgeGuardPx?: number;
  thresholdPx?: number;
  maxDragPx?: number;
}

export function useHorizontalSwipe({
  enabled = true,
  onSwipeLeft,
  onSwipeRight,
  edgeGuardPx = 22,
  thresholdPx = 56,
  maxDragPx = 24,
}: UseHorizontalSwipeOptions) {
  const [dragOffset, setDragOffset] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);

  const stateRef = useRef<{
    startX: number;
    startY: number;
    lastDx: number;
    startTime: number;
    locked: 'none' | 'horizontal' | 'vertical';
  } | null>(null);

  const onTouchStart = (e: TouchEvent<HTMLElement>) => {
    if (!enabled || e.touches.length !== 1) return;
    const t = e.touches[0];
    if (!t) return;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 480;
    // iOS 画面端の戻る／進むスワイプとの競合を防止
    if (t.clientX < edgeGuardPx || t.clientX > vw - edgeGuardPx) {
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
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    if (st.locked === 'none') {
      if (absDx < 14 && absDy < 10) return;
      // 明確な水平操作のときのみ横ロック（斜めスクロールでの誤反応・縦横同時移動を防止）
      if (absDx >= 14 && absDx > absDy * 1.85) {
        st.locked = 'horizontal';
        setIsSwiping(true);
      } else {
        st.locked = 'vertical';
        return;
      }
    }

    if (st.locked === 'horizontal') {
      // 横ロック後に縦方向へ大きくズレた場合は縦スクロールを優先して解除
      if (absDy > 28 && absDy > absDx * 0.85) {
        st.locked = 'vertical';
        st.lastDx = 0;
        setIsSwiping(false);
        setDragOffset(0);
        return;
      }
      st.lastDx = dx;
      // 控えめな視覚フィードバック（画面が横に大きく動きすぎないように制限）
      const sign = dx >= 0 ? 1 : -1;
      const damped = Math.min(maxDragPx, absDx * 0.22);
      setDragOffset(sign * damped);
    }
  };

  const finish = () => {
    const st = stateRef.current;
    stateRef.current = null;
    if (!st || st.locked !== 'horizontal') {
      setIsSwiping(false);
      setDragOffset(0);
      return;
    }

    const dx = st.lastDx;
    const elapsed = Math.max(1, Date.now() - st.startTime);
    const velocity = Math.abs(dx) / elapsed; // px/ms
    const triggered = Math.abs(dx) >= thresholdPx || (Math.abs(dx) >= 28 && velocity >= 0.42);

    setIsSwiping(false);
    setDragOffset(0);

    if (triggered) {
      if (dx > 0) {
        onSwipeRight?.();
      } else {
        onSwipeLeft?.();
      }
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
