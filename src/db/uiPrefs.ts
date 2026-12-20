import { STORAGE_KEYS } from './storageKeys';
import type { MachineInfoUrls } from './types';

const TOP_INSET_PREF_KEY = STORAGE_KEYS.TOP_INSET_EXTRA;
const THEME_PREF_KEY = STORAGE_KEYS.THEME_PREF;
const DESIGN_PREF_KEY = STORAGE_KEYS.DESIGN_PREF;
const DESIGN_CHANGE_EVENT = 'slot-companion:design-change';
const HOME_VIEW_PREF_KEY = STORAGE_KEYS.HOME_VIEW_MODE;
const MACHINE_INFO_SITE_KEY = STORAGE_KEYS.MACHINE_INFO_SITE;
const MACHINE_INFO_OPEN_MODE_KEY = STORAGE_KEYS.MACHINE_INFO_OPEN_MODE;
const SHOW_WHATS_NEW_BANNER_KEY = STORAGE_KEYS.SHOW_WHATS_NEW_BANNER;
export const DEFAULT_STANDALONE_TOP_EXTRA_PX = 22;

export type TopInsetExtraOption = 'auto' | 0 | 16 | 24 | 36;
export type ThemePref = 'system' | 'dark' | 'light';
export type DesignPref = 'classic' | 'refined';
export type HomeViewMode = 'calendar' | 'board';
export type MachineInfoSite = 'chonborista' | 'dmm' | 'google';
export type MachineInfoOpenMode = 'default' | 'chrome';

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

export function getDesignPref(): DesignPref {
  try {
    const raw = window.localStorage.getItem(DESIGN_PREF_KEY);
    if (raw === 'refined' || raw === 'classic') return raw;
    return 'classic';
  } catch {
    return 'classic';
  }
}

function updateThemeColorMeta(
  resolvedTheme: 'dark' | 'light',
  designPref: DesignPref = getDesignPref()
): void {
  if (typeof document === 'undefined') return;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  if (designPref === 'refined') {
    meta.setAttribute('content', resolvedTheme === 'light' ? '#F2F2F7' : '#000000');
    return;
  }
  meta.setAttribute('content', resolvedTheme === 'light' ? '#F4F6F9' : '#141619');
}

export function applyDesignPref(pref: DesignPref = getDesignPref()): DesignPref {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.design = pref;
    updateThemeColorMeta(resolveTheme(), pref);
  }
  return pref;
}

export function setDesignPref(pref: DesignPref): DesignPref {
  try {
    window.localStorage.setItem(DESIGN_PREF_KEY, pref);
  } catch {
    // 無視
  }
  const applied = applyDesignPref(pref);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<DesignPref>(DESIGN_CHANGE_EVENT, { detail: applied }));
  }
  return applied;
}

export function subscribeDesignPref(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onDesignChange = () => listener();
  const onStorage = (e: StorageEvent) => {
    if (e.key === DESIGN_PREF_KEY) listener();
  };
  window.addEventListener(DESIGN_CHANGE_EVENT, onDesignChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(DESIGN_CHANGE_EVENT, onDesignChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function applyThemePref(pref: ThemePref = getThemePref()): 'dark' | 'light' {
  const resolved = resolveTheme(pref);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = resolved;
    updateThemeColorMeta(resolved);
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
    if (raw === 'chonborista' || raw === 'dmm' || raw === 'google') return raw;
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
  if (site === 'dmm') return 'DMMぱちタウン';
  if (site === 'google') return 'Google検索';
  return 'ちょんぼりすた';
}

export function getMachineInfoOpenMode(): MachineInfoOpenMode {
  try {
    const raw = window.localStorage.getItem(MACHINE_INFO_OPEN_MODE_KEY);
    if (raw === 'chrome') return 'chrome';
    return 'default';
  } catch {
    return 'default';
  }
}

export function setMachineInfoOpenMode(mode: MachineInfoOpenMode): void {
  try {
    window.localStorage.setItem(MACHINE_INFO_OPEN_MODE_KEY, mode);
  } catch {
    // 無視
  }
}

export function getMachineInfoOpenModeLabel(
  mode: MachineInfoOpenMode = getMachineInfoOpenMode()
): string {
  return mode === 'chrome' ? 'Chromeで直接開く' : 'アプリ内表示（標準）';
}

export function applyMachineInfoOpenMode(
  url: string,
  openMode: MachineInfoOpenMode = 'default'
): string {
  if (openMode === 'chrome') {
    if (url.startsWith('https://')) {
      return `googlechromes://${url.slice('https://'.length)}`;
    }
    if (url.startsWith('http://')) {
      return `googlechrome://${url.slice('http://'.length)}`;
    }
  }
  return url;
}

export function buildMachineInfoUrl(
  machineName: string,
  site: MachineInfoSite = getMachineInfoSite(),
  infoUrls?: MachineInfoUrls,
  openMode: MachineInfoOpenMode = 'default'
): string {
  const trimmed = machineName.trim();
  let url: string;
  if (site === 'google') {
    url = trimmed
      ? `https://www.google.com/search?q=${encodeURIComponent(`${trimmed} 解析`)}`
      : 'https://www.google.com/';
  } else if (site === 'dmm') {
    if (infoUrls?.dmm?.startsWith('https://')) {
      url = infoUrls.dmm;
    } else {
      url = trimmed
        ? `https://p-town.dmm.com/machines/search?keyword=${encodeURIComponent(trimmed)}`
        : 'https://p-town.dmm.com/';
    }
  } else if (infoUrls?.chonborista?.startsWith('https://')) {
    url = infoUrls.chonborista;
  } else {
    url = trimmed
      ? `https://chonborista.com/?s=${encodeURIComponent(trimmed)}`
      : 'https://chonborista.com/';
  }
  return applyMachineInfoOpenMode(url, openMode);
}

export function getShowWhatsNewBannerPref(): boolean {
  try {
    const raw = window.localStorage.getItem(SHOW_WHATS_NEW_BANNER_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function setShowWhatsNewBannerPref(enabled: boolean): void {
  try {
    window.localStorage.setItem(SHOW_WHATS_NEW_BANNER_KEY, enabled ? '1' : '0');
  } catch {
    // 無視
  }
}
