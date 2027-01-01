import { useEffect } from 'react';

function isTextInputFocused(): boolean {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return false;
  const tag = active.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (active as HTMLInputElement).type;
    return type !== 'checkbox' && type !== 'radio' && type !== 'range';
  }
  return active.isContentEditable;
}

function resetRootScroll() {
  if (isTextInputFocused()) return;
  if (
    window.scrollY !== 0 ||
    window.scrollX !== 0 ||
    document.documentElement.scrollTop !== 0 ||
    document.body.scrollTop !== 0
  ) {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }
}

/**
 * iOS Safari / PWA でソフトキーボード閉鎖後やバックグラウンド復帰後に
 * ビューポートが上へ押し上げられたまま固定される現象を自動で補正する。
 */
export function useIosViewportGuard() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const timers = new Set<number>();

    const scheduleReset = (delayMs: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        resetRootScroll();
      }, delayMs);
      timers.add(id);
    };

    const handleFocusOut = () => {
      scheduleReset(80);
      scheduleReset(300);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        resetRootScroll();
        scheduleReset(120);
      }
    };

    const handlePageShow = () => {
      resetRootScroll();
      scheduleReset(120);
    };

    const handleVisualViewportChange = () => {
      resetRootScroll();
    };

    document.addEventListener('focusout', handleFocusOut, true);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pageshow', handlePageShow);
    window.visualViewport?.addEventListener('resize', handleVisualViewportChange);
    window.visualViewport?.addEventListener('scroll', handleVisualViewportChange);

    return () => {
      for (const id of timers) {
        window.clearTimeout(id);
      }
      timers.clear();
      document.removeEventListener('focusout', handleFocusOut, true);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pageshow', handlePageShow);
      window.visualViewport?.removeEventListener('resize', handleVisualViewportChange);
      window.visualViewport?.removeEventListener('scroll', handleVisualViewportChange);
    };
  }, []);
}
