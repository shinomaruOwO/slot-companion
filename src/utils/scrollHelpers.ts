/**
 * スクロール復帰・見切れ解消・モーション軽減対応の共通ユーティリティ
 */

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * スクロールコンテナが閾値より下にスクロールしている場合のみ最上部へ戻す。
 * 戻す操作を実行したときは true、すでに最上部付近のときは false を返す。
 */
export function scrollElementToTop(el: HTMLElement | null, thresholdPx = 12): boolean {
  if (!el || el.scrollTop <= thresholdPx) return false;
  el.scrollTo({
    top: 0,
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
  });
  return true;
}

/**
 * 対象要素の先頭がビューポートの安全領域（固定ヘッダー〜下部ナビ間）から見切れている場合のみ
 * 画面内へ穏やかにスクロール誘導する。すでに見えている場合は何もしない。
 */
export function scrollElementIntoSafeView(
  el: HTMLElement | null,
  options?: { topMarginPx?: number; bottomMarginPx?: number }
): void {
  if (!el || typeof window === 'undefined') return;
  const topMargin = options?.topMarginPx ?? 64;
  const bottomMargin = options?.bottomMarginPx ?? 116;
  const rect = el.getBoundingClientRect();
  const safeBottom = window.innerHeight - bottomMargin;
  if (rect.top >= topMargin && rect.top <= safeBottom) {
    return;
  }
  el.scrollIntoView({
    block: 'nearest',
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
  });
}
