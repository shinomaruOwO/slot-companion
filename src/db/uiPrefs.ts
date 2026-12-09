const TOP_INSET_PREF_KEY = 'slot-companion:top-inset-extra';
export const DEFAULT_STANDALONE_TOP_EXTRA_PX = 22;

export type TopInsetExtraOption = 'auto' | 0 | 16 | 24 | 36;

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function getTopInsetExtraPref(): TopInsetExtraOption {
  try {
    const raw = window.localStorage.getItem(TOP_INSET_PREF_KEY);
    if (raw === null || raw === 'auto') return 'auto';
    const n = Number.parseInt(raw, 10);
    if (n === 0 || n === 16 || n === 24 || n === 36) return n;
    return 'auto';
  } catch {
    return 'auto';
  }
}

export function applyTopInsetExtraPref(pref: TopInsetExtraOption = getTopInsetExtraPref()): void {
  if (typeof document === 'undefined') return;
  const px =
    pref === 'auto'
      ? isStandalonePwa()
        ? DEFAULT_STANDALONE_TOP_EXTRA_PX
        : 0
      : pref;
  document.documentElement.style.setProperty('--safe-top-extra', `${px}px`);
}

export function setTopInsetExtraPref(pref: TopInsetExtraOption): void {
  try {
    window.localStorage.setItem(TOP_INSET_PREF_KEY, String(pref));
  } catch {
    // 無視
  }
  applyTopInsetExtraPref(pref);
}
