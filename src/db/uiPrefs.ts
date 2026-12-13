import { STORAGE_KEYS } from './storageKeys';

const TOP_INSET_PREF_KEY = STORAGE_KEYS.TOP_INSET_EXTRA;
const THEME_PREF_KEY = STORAGE_KEYS.THEME_PREF;
const HOME_VIEW_PREF_KEY = STORAGE_KEYS.HOME_VIEW_MODE;
const MACHINE_INFO_SITE_KEY = STORAGE_KEYS.MACHINE_INFO_SITE;
export const DEFAULT_STANDALONE_TOP_EXTRA_PX = 22;

export type TopInsetExtraOption = 'auto' | 0 | 16 | 24 | 36;
export type ThemePref = 'system' | 'dark' | 'light';
export type HomeViewMode = 'calendar' | 'board';
export type MachineInfoSite = 'chonborista' | 'dmm';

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

export function getThemePref(): ThemePref {
  try {
    const raw = window.localStorage.getItem(THEME_PREF_KEY);
    if (raw === 'dark' || raw === 'light' || raw === 'system') return raw;
    return 'system';
  } catch {
    return 'system';
  }
}

export function resolveTheme(pref: ThemePref = getThemePref()): 'dark' | 'light' {
  if (pref === 'dark' || pref === 'light') return pref;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}

export function applyThemePref(pref: ThemePref = getThemePref()): 'dark' | 'light' {
  const resolved = resolveTheme(pref);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = resolved;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', resolved === 'light' ? '#F4F6F9' : '#141619');
    }
  }
  return resolved;
}

export function setThemePref(pref: ThemePref): 'dark' | 'light' {
  try {
    window.localStorage.setItem(THEME_PREF_KEY, pref);
  } catch {
    // 無視
  }
  return applyThemePref(pref);
}

/**
 * OS側のダーク／ライト設定変化を監視し、「端末に合わせる」設定中はリアルタイムで反映する
 */
export function watchSystemTheme(): () => void {
  applyThemePref();
  if (typeof window === 'undefined' || !window.matchMedia) {
    return () => {};
  }
  const mq = window.matchMedia('(prefers-color-scheme: light)');
  const onChange = () => {
    if (getThemePref() === 'system') {
      applyThemePref('system');
    }
  };
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

export function getHomeViewMode(): HomeViewMode {
  try {
    const raw = window.localStorage.getItem(HOME_VIEW_PREF_KEY);
    if (raw === 'board' || raw === 'calendar') return raw;
    return 'calendar';
  } catch {
    return 'calendar';
  }
}

export function setHomeViewMode(mode: HomeViewMode): void {
  try {
    window.localStorage.setItem(HOME_VIEW_PREF_KEY, mode);
  } catch {
    // 無視
  }
}

export function getMachineInfoSite(): MachineInfoSite {
  try {
    const raw = window.localStorage.getItem(MACHINE_INFO_SITE_KEY);
    if (raw === 'chonborista' || raw === 'dmm') return raw;
    return 'chonborista';
  } catch {
    return 'chonborista';
  }
}

export function setMachineInfoSite(site: MachineInfoSite): void {
  try {
    window.localStorage.setItem(MACHINE_INFO_SITE_KEY, site);
  } catch {
    // 無視
  }
}

export function getMachineInfoSiteLabel(site: MachineInfoSite = getMachineInfoSite()): string {
  return site === 'dmm' ? 'DMMぱちタウン' : 'ちょんぼりすた';
}

export function buildMachineInfoUrl(
  machineName: string,
  site: MachineInfoSite = getMachineInfoSite()
): string {
  const trimmed = machineName.trim();
  if (site === 'dmm') {
    if (!trimmed) return 'https://p-town.dmm.com/machines';
    return `https://www.google.com/search?q=${encodeURIComponent(`site:p-town.dmm.com/machines ${trimmed}`)}`;
  }
  if (!trimmed) return 'https://chonborista.com/';
  return `https://chonborista.com/?s=${encodeURIComponent(trimmed)}`;
}
