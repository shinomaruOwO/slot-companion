import { readStorageItem, writeStorageItem } from './storage';
import { STORAGE_KEYS } from './storageKeys';
import type { MachineInfoUrls } from './types';

const TOP_INSET_PREF_KEY = STORAGE_KEYS.TOP_INSET_EXTRA;
const THEME_PREF_KEY = STORAGE_KEYS.THEME_PREF;
const UI_STYLE_PREF_KEY = STORAGE_KEYS.UI_STYLE_PREF;
const HOME_VIEW_PREF_KEY = STORAGE_KEYS.HOME_VIEW_MODE;
const COUNTER_VIEW_PREF_KEY = STORAGE_KEYS.COUNTER_VIEW_MODE;
const MACHINE_INFO_SITE_KEY = STORAGE_KEYS.MACHINE_INFO_SITE;
const MACHINE_INFO_OPEN_MODE_KEY = STORAGE_KEYS.MACHINE_INFO_OPEN_MODE;
const SHOW_WHATS_NEW_BANNER_KEY = STORAGE_KEYS.SHOW_WHATS_NEW_BANNER;
export const DEFAULT_STANDALONE_TOP_EXTRA_PX = 22;

export type TopInsetExtraOption = 'auto' | 0 | 16 | 24 | 36;
export type ThemePref = 'system' | 'dark' | 'light';
export type UiStylePref = 'classic' | 'liquid-glass' | 'm3-expressive';
export type HomeViewMode = 'calendar' | 'events';
export type CounterViewMode = 'tile' | 'list';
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
  const raw = readStorageItem(TOP_INSET_PREF_KEY);
  if (raw === null || raw === 'auto') return 'auto';
  const n = Number.parseInt(raw, 10);
  if (n === 0 || n === 16 || n === 24 || n === 36) return n;
  return 'auto';
}

export function applyTopInsetExtraPref(pref: TopInsetExtraOption = getTopInsetExtraPref()): void {
  if (typeof document === 'undefined') return;
  const isMobileWidth = typeof window === 'undefined' || window.innerWidth < 1024;
  const px =
    pref === 'auto'
      ? isStandalonePwa() && isMobileWidth
        ? DEFAULT_STANDALONE_TOP_EXTRA_PX
        : 0
      : pref;
  document.documentElement.style.setProperty('--safe-top-extra', `${px}px`);
}

export function setTopInsetExtraPref(pref: TopInsetExtraOption): void {
  writeStorageItem(TOP_INSET_PREF_KEY, String(pref));
  applyTopInsetExtraPref(pref);
}

export function getThemePref(): ThemePref {
  const raw = readStorageItem(THEME_PREF_KEY);
  if (raw === 'dark' || raw === 'light' || raw === 'system') return raw;
  return 'system';
}

export function resolveTheme(pref: ThemePref = getThemePref()): 'dark' | 'light' {
  if (pref === 'dark' || pref === 'light') return pref;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}

function updateThemeColorMeta(
  resolvedTheme: 'dark' | 'light',
  uiStyle: UiStylePref = getUiStylePref()
): void {
  if (typeof document === 'undefined') return;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const content =
    uiStyle === 'm3-expressive'
      ? resolvedTheme === 'light'
        ? '#F4F6FB'
        : '#0E1117'
      : resolvedTheme === 'light'
        ? '#F2F2F7'
        : '#000000';
  meta.setAttribute('content', content);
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
  writeStorageItem(THEME_PREF_KEY, pref);
  return applyThemePref(pref);
}

export function getUiStylePref(): UiStylePref {
  const raw = readStorageItem(UI_STYLE_PREF_KEY);
  if (raw === 'liquid-glass' || raw === 'm3-expressive') return raw;
  return 'classic';
}

export function applyUiStylePref(pref: UiStylePref = getUiStylePref()): UiStylePref {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.uiStyle = pref;
    updateThemeColorMeta(resolveTheme(), pref);
  }
  return pref;
}

export function setUiStylePref(pref: UiStylePref): UiStylePref {
  writeStorageItem(UI_STYLE_PREF_KEY, pref);
  return applyUiStylePref(pref);
}

export function getUiStyleLabel(pref: UiStylePref): string {
  if (pref === 'liquid-glass') return 'Liquid Glass';
  if (pref === 'm3-expressive') return 'M3 Expressive';
  return '標準';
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
  const raw = readStorageItem(HOME_VIEW_PREF_KEY);
  if (raw === 'events' || raw === 'board') return 'events';
  return 'calendar';
}

export function setHomeViewMode(mode: HomeViewMode): void {
  writeStorageItem(HOME_VIEW_PREF_KEY, mode);
}

function getMachineInfoSite(): MachineInfoSite {
  const raw = readStorageItem(MACHINE_INFO_SITE_KEY);
  if (raw === 'chonborista' || raw === 'dmm' || raw === 'google') return raw;
  return 'chonborista';
}

export function getMachineInfoOpenMode(): MachineInfoOpenMode {
  return readStorageItem(MACHINE_INFO_OPEN_MODE_KEY) === 'chrome' ? 'chrome' : 'default';
}

export function setMachineInfoOpenMode(mode: MachineInfoOpenMode): void {
  writeStorageItem(MACHINE_INFO_OPEN_MODE_KEY, mode);
}

export function getMachineInfoOpenModeLabel(
  mode: MachineInfoOpenMode = getMachineInfoOpenMode()
): string {
  return mode === 'chrome' ? 'Chromeで開く（要Chromeアプリ）' : 'アプリ内表示（標準）';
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
  const raw = readStorageItem(SHOW_WHATS_NEW_BANNER_KEY);
  if (raw === '0' || raw === 'false') return false;
  return true;
}

export function setShowWhatsNewBannerPref(enabled: boolean): void {
  writeStorageItem(SHOW_WHATS_NEW_BANNER_KEY, enabled ? '1' : '0');
}

export function getCounterViewMode(): CounterViewMode {
  return readStorageItem(COUNTER_VIEW_PREF_KEY) === 'list' ? 'list' : 'tile';
}

export function setCounterViewMode(mode: CounterViewMode): void {
  writeStorageItem(COUNTER_VIEW_PREF_KEY, mode);
}

export function getVisitPrefectureFilter(): string {
  const raw = readStorageItem(STORAGE_KEYS.VISIT_PREFECTURE_FILTER);
  return raw?.trim() ? raw.trim() : 'all';
}

export function setVisitPrefectureFilter(prefecture: string): void {
  writeStorageItem(STORAGE_KEYS.VISIT_PREFECTURE_FILTER, prefecture.trim() || 'all');
}

export const DEFAULT_ACTIVITY_AREAS = ['東京都', '神奈川県', '埼玉県'] as const;
export const USER_PROFILE_CHANGED_EVENT = 'slotlog:user-profile-changed';

function notifyUserProfileChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(USER_PROFILE_CHANGED_EVENT));
  }
}

export function getActivityAreas(): string[] {
  const raw = readStorageItem(STORAGE_KEYS.MY_ACTIVITY_AREAS);
  if (raw !== null) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const cleaned = Array.from(
          new Set(
            parsed
              .filter((item): item is string => typeof item === 'string')
              .map((s) => s.trim())
              .filter(Boolean)
          )
        );
        return cleaned;
      }
    } catch {
      // パース失敗時はデフォルトへフォールバック
    }
  }
  const legacyPref = getVisitPrefectureFilter();
  if (legacyPref && legacyPref !== 'all') {
    return [legacyPref];
  }
  return [...DEFAULT_ACTIVITY_AREAS];
}

export function setActivityAreas(areas: string[]): void {
  const cleaned = Array.from(
    new Set(areas.map((s) => s.trim()).filter(Boolean))
  );
  writeStorageItem(STORAGE_KEYS.MY_ACTIVITY_AREAS, JSON.stringify(cleaned));
  notifyUserProfileChanged();
}

export function formatActivityAreasSummary(areas: readonly string[]): string {
  if (areas.length === 0) return '全国すべて';
  return areas
    .map((p) => p.replace(/[都府県]$/, ''))
    .join('・');
}

export function getMyNickname(): string {
  const raw = readStorageItem(STORAGE_KEYS.MY_NICKNAME);
  return raw ? raw.trim().slice(0, 24) : '';
}

export function setMyNickname(name: string): void {
  const trimmed = name.trim().slice(0, 24);
  writeStorageItem(STORAGE_KEYS.MY_NICKNAME, trimmed);
  notifyUserProfileChanged();
}
