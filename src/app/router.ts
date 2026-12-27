/**
 * スロログ v6 単一・型安全な宣言的ハッシュルーター
 *
 * URL ハッシュ（例: `#/settings/sync`, `#/mylist/catalog?id=xxx`, `#/overlay/news`）を
 * 純粋関数で解釈・構築し、タブ切替時のハッシュ残留クリア判定を一元管理する。
 */

export type MainTab = 'home' | 'analytics' | 'info' | 'halls' | 'settings';

export type OverlayPage = 'news' | 'album' | 'changelog';

export type HashPrefix = 'mylist' | 'info' | 'settings' | 'overlay';

export interface ParsedHashRoute {
  tab: MainTab | null;
  prefix: HashPrefix | null;
  subPage: string | null;
  query: Record<string, string>;
}

const VALID_PREFIXES = new Set<string>(['mylist', 'info', 'settings', 'overlay']);

function mapPrefixToTab(prefix: HashPrefix): MainTab | null {
  switch (prefix) {
    case 'mylist':
      return 'halls';
    case 'info':
      return 'info';
    case 'settings':
      return 'settings';
    case 'overlay':
      return null;
  }
}

/**
 * URLハッシュ文字列を構造化ルートへパースする。
 */
export function parseHashRoute(hash: string): ParsedHashRoute {
  if (!hash?.startsWith('#/')) {
    return { tab: null, prefix: null, subPage: null, query: {} };
  }

  const withoutHash = hash.slice(2); // remove "#/"
  const qIndex = withoutHash.indexOf('?');
  const pathPart = qIndex >= 0 ? withoutHash.slice(0, qIndex) : withoutHash;
  const queryPart = qIndex >= 0 ? withoutHash.slice(qIndex + 1) : '';

  const segments = pathPart.split('/').filter((s) => s.length > 0);
  const rawPrefix = segments[0] ?? '';
  if (!VALID_PREFIXES.has(rawPrefix)) {
    return { tab: null, prefix: null, subPage: null, query: {} };
  }

  const prefix = rawPrefix as HashPrefix;
  const subPage = segments[1] ?? null;
  const query: Record<string, string> = {};

  if (queryPart) {
    const params = new URLSearchParams(queryPart);
    params.forEach((value, key) => {
      query[key] = value;
    });
  }

  return {
    tab: mapPrefixToTab(prefix),
    prefix,
    subPage,
    query,
  };
}

/**
 * 初回起動時のURLハッシュからメインタブを解決する。
 */
export function resolveInitialTabFromHash(hash: string): MainTab {
  const parsed = parseHashRoute(hash);
  if (parsed.tab) return parsed.tab;
  return 'home';
}

/**
 * サブ画面・オーバーレイ用のURLハッシュ文字列を構築する。
 */
export function buildSubRouteHash(
  prefix: HashPrefix,
  subPage: string,
  query?: Record<string, string>
): string {
  const base = `#/${prefix}/${subPage}`;
  if (!query) return base;
  const entries = Object.entries(query).filter(([, v]) => v !== '');
  if (entries.length === 0) return base;
  const params = new URLSearchParams();
  for (const [k, v] of entries) {
    params.set(k, v);
  }
  return `${base}?${params.toString()}`;
}

/**
 * メインタブ切替時に、別タブに属するハッシュ残留をクリアすべきか判定する。
 */
export function clearForeignTabHash(targetTab: MainTab, currentHash: string): boolean {
  const parsed = parseHashRoute(currentHash);
  if (!parsed.prefix) return false;
  if (parsed.prefix === 'overlay') return true;
  if (parsed.prefix === 'info') return targetTab !== 'info';
  if (parsed.prefix === 'settings') return targetTab !== 'settings';
  if (parsed.prefix === 'mylist') return targetTab !== 'halls';
  return false;
}
