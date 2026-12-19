import { normalizeSearchKey } from './normalize';
import {
  getCatalogCategoryGroup,
  getCatalogReleaseEra,
  isRecentNewMachine,
  normalizeMachineCategory,
  type CatalogEraFilter,
  type CatalogMachineCategory,
  type CatalogMachineEntry,
  type CatalogMachineGroup,
} from './presetCatalog';

export type CatalogCoinPriceFilter = 'all' | 'mild' | 'standard' | 'high' | 'extreme';
export type CatalogFirstHitFilter = 'all' | 'light' | 'medium' | 'heavy';
export type CatalogSortOption =
  | 'default'
  | 'newest'
  | 'coin-desc'
  | 'coin-asc'
  | 'first-hit-asc'
  | 'payout-desc';

export const CATALOG_COIN_PRICE_OPTIONS: readonly {
  id: CatalogCoinPriceFilter;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'all', label: 'すべての単価', shortLabel: 'すべて' },
  { id: 'mild', label: 'マイルド（〜2.9円）', shortLabel: '〜2.9円' },
  { id: 'standard', label: '標準（3.0〜3.5円）', shortLabel: '3.0〜3.5円' },
  { id: 'high', label: '荒波（3.6円〜）', shortLabel: '3.6円〜' },
  { id: 'extreme', label: '超荒波（4.0円〜）', shortLabel: '4.0円〜' },
] as const;

export const CATALOG_FIRST_HIT_OPTIONS: readonly {
  id: CatalogFirstHitFilter;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'all', label: 'すべての初当り', shortLabel: 'すべて' },
  { id: 'light', label: '軽め（〜1/250）', shortLabel: '〜1/250' },
  { id: 'medium', label: '標準（1/251〜350）', shortLabel: '1/251〜350' },
  { id: 'heavy', label: '重め（1/351〜）', shortLabel: '1/351〜' },
] as const;

export const CATALOG_SORT_OPTIONS: readonly {
  id: CatalogSortOption;
  label: string;
}[] = [
  { id: 'default', label: '標準順' },
  { id: 'newest', label: '導入が新しい順' },
  { id: 'coin-desc', label: 'コイン単価が高い順' },
  { id: 'coin-asc', label: 'コイン単価が低い順' },
  { id: 'first-hit-asc', label: '初当りが軽い順' },
  { id: 'payout-desc', label: '設定6機械割が高い順' },
] as const;

export const CATALOG_QUERY_EXAMPLES: readonly { label: string; query: string }[] = [
  { label: '単価>=3.8', query: '単価>=3.8' },
  { label: '単価<=3.0', query: '単価<=3.0' },
  { label: '初当り<=250', query: '初当り<=250' },
  { label: '割>=114', query: '割>=114' },
] as const;

export interface CatalogSpecMetrics {
  coinPriceNum: number | null;
  firstHitDenom: number | null;
  maxPayoutPct: number | null;
}

const metricsCache = new WeakMap<CatalogMachineEntry, CatalogSpecMetrics>();

function parseCoinPrice(raw: string | undefined): number | null {
  if (!raw) return null;
  const m = raw.match(/(\d+(?:\.\d+)?)\s*円/);
  if (!m?.[1]) return null;
  const n = Number.parseFloat(m[1]);
  return Number.isFinite(n) && n > 0 && n < 20 ? n : null;
}

function parseFirstHitDenom(raw: string | undefined): number | null {
  if (!raw) return null;
  // AT初当り / AT が明記されていればそちらを優先（CZ確率と混ざるのを防ぐ）
  const atMatch = raw.match(/AT(?:初当り|初当たり|確率)?[^1]*?1\s*\/\s*(\d+(?:\.\d+)?)/i);
  if (atMatch?.[1]) {
    const n = Number.parseFloat(atMatch[1]);
    if (Number.isFinite(n) && n >= 10 && n <= 2000) return n;
  }
  const firstMatch = raw.match(/1\s*\/\s*(\d+(?:\.\d+)?)/);
  if (firstMatch?.[1]) {
    const n = Number.parseFloat(firstMatch[1]);
    if (Number.isFinite(n) && n >= 10 && n <= 2000) return n;
  }
  return null;
}

function parseMaxPayoutPct(raw: string | undefined): number | null {
  if (!raw) return null;
  const matches = raw.matchAll(/(\d{2,3}(?:\.\d+)?)\s*%/g);
  let max: number | null = null;
  for (const m of matches) {
    if (!m[1]) continue;
    const n = Number.parseFloat(m[1]);
    if (Number.isFinite(n) && n >= 80 && n <= 130) {
      if (max === null || n > max) max = n;
    }
  }
  return max;
}

/** カタログ機種の quickSpec から検索・ソート用の数値を抽出（WeakMap でメモ化） */
export function extractCatalogSpecMetrics(entry: CatalogMachineEntry): CatalogSpecMetrics {
  const cached = metricsCache.get(entry);
  if (cached) return cached;

  const qs = entry.quickSpec;
  const metrics: CatalogSpecMetrics = {
    coinPriceNum: parseCoinPrice(qs?.coinPrice),
    firstHitDenom: parseFirstHitDenom(qs?.firstHit),
    maxPayoutPct: parseMaxPayoutPct(qs?.payoutOrBorder),
  };
  metricsCache.set(entry, metrics);
  return metrics;
}

type CompareOp = '>=' | '<=' | '>' | '<' | '=';

interface NumericCondition {
  field: 'coin' | 'firstHit' | 'payout';
  op: CompareOp;
  value: number;
}

interface ParsedCatalogQuery {
  conditions: NumericCondition[];
  specialFlags: Set<'new' | 'high-coin' | 'extreme-coin' | 'mild-coin'>;
  textTokens: string[];
}

function compareNumber(actual: number | null, op: CompareOp, target: number): boolean {
  if (actual === null) return false;
  switch (op) {
    case '>=':
      return actual >= target;
    case '<=':
      return actual <= target;
    case '>':
      return actual > target;
    case '<':
      return actual < target;
    case '=':
      return Math.abs(actual - target) < 0.05;
  }
}

function normalizeQueryOperators(token: string): string {
  return token
    .replaceAll('＞＝', '>=')
    .replaceAll('＜＝', '<=')
    .replaceAll('≧', '>=')
    .replaceAll('≦', '<=')
    .replaceAll('＞', '>')
    .replaceAll('＜', '<')
    .replaceAll('＝', '=')
    .replaceAll('．', '.');
}

export function parseCatalogQuery(rawQuery: string): ParsedCatalogQuery {
  const conditions: NumericCondition[] = [];
  const specialFlags = new Set<'new' | 'high-coin' | 'extreme-coin' | 'mild-coin'>();
  const textTokens: string[] = [];

  const trimmed = rawQuery.trim();
  if (!trimmed) return { conditions, specialFlags, textTokens };

  const tokens = trimmed.split(/[\s\u3000]+/).filter(Boolean);
  for (const rawToken of tokens) {
    const norm = normalizeQueryOperators(rawToken);

    // 数値条件パターン：単価>=3.8 / 初当り<=250 / 割>=114 等
    const condMatch = norm.match(
      /^(単価|コイン単価|coin|初当り|初当たり|初当|at|確率|割|機械割|出玉率)\s*(>=|<=|>|<|=)\s*(?:1\/)?(\d+(?:\.\d+)?)(?:円|%)?$/i
    );
    if (condMatch?.[1] && condMatch[2] && condMatch[3]) {
      const key = condMatch[1].toLowerCase();
      const op = condMatch[2] as CompareOp;
      const val = Number.parseFloat(condMatch[3]);
      if (Number.isFinite(val)) {
        if (key === '単価' || key === 'コイン単価' || key === 'coin') {
          conditions.push({ field: 'coin', op, value: val });
          continue;
        }
        if (key === '初当り' || key === '初当たり' || key === '初当' || key === 'at' || key === '確率') {
          conditions.push({ field: 'firstHit', op, value: val });
          continue;
        }
        if (key === '割' || key === '機械割' || key === '出玉率') {
          conditions.push({ field: 'payout', op, value: val });
          continue;
        }
      }
    }

    // 自然語ショートカット
    if (norm === '超荒波') {
      specialFlags.add('extreme-coin');
      continue;
    }
    if (norm === '荒波' || norm === '高単価') {
      specialFlags.add('high-coin');
      continue;
    }
    if (norm === 'マイルド' || norm === '低単価') {
      specialFlags.add('mild-coin');
      continue;
    }
    if (norm === '新台') {
      specialFlags.add('new');
      continue;
    }

    const qKey = normalizeSearchKey(rawToken);
    if (qKey) textTokens.push(qKey);
  }

  return { conditions, specialFlags, textTokens };
}

function matchesTextToken(entry: CatalogMachineEntry, token: string): boolean {
  if (normalizeSearchKey(entry.name).includes(token)) return true;
  if (entry.maker && normalizeSearchKey(entry.maker).includes(token)) return true;
  if (entry.aliases.some((alias) => normalizeSearchKey(alias).includes(token))) return true;
  if ((entry.tags ?? []).some((tag) => normalizeSearchKey(tag).includes(token))) return true;
  if (entry.releaseMonth && entry.releaseMonth.startsWith(token)) return true;
  if (entry.quickSpec?.specType && normalizeSearchKey(entry.quickSpec.specType).includes(token)) {
    return true;
  }
  if (entry.memo && normalizeSearchKey(entry.memo).includes(token)) return true;
  if (entry.counterDefs.some((d) => normalizeSearchKey(d.label).includes(token))) return true;
  return false;
}

export interface CatalogAdvancedFilterOptions {
  query?: string;
  group?: 'all' | CatalogMachineGroup;
  category?: 'all' | CatalogMachineCategory;
  era?: CatalogEraFilter;
  maker?: string;
  coinPrice?: CatalogCoinPriceFilter;
  firstHit?: CatalogFirstHitFilter;
  favoriteOnly?: boolean;
  excludeFavorites?: boolean;
  sortBy?: CatalogSortOption;
  isFavorite?: (entry: CatalogMachineEntry) => boolean;
  referenceDate?: Date;
}

export function filterAndSortCatalogMachines(
  machines: readonly CatalogMachineEntry[],
  options: CatalogAdvancedFilterOptions
): CatalogMachineEntry[] {
  const {
    query = '',
    group = 'all',
    category = 'all',
    era = 'all',
    maker = 'all',
    coinPrice = 'all',
    firstHit = 'all',
    favoriteOnly = false,
    excludeFavorites = false,
    sortBy = 'default',
    isFavorite,
    referenceDate = new Date(),
  } = options;

  const parsedQuery = parseCatalogQuery(query);
  const normalizedTargetCategory =
    category === 'all' ? 'all' : normalizeMachineCategory(category);

  const filtered = machines.filter((m) => {
    if (favoriteOnly && (!isFavorite || !isFavorite(m))) return false;
    if (excludeFavorites && isFavorite && isFavorite(m)) return false;
    if (group !== 'all' && getCatalogCategoryGroup(m.category) !== group) return false;
    if (
      normalizedTargetCategory !== 'all' &&
      normalizeMachineCategory(m.category) !== normalizedTargetCategory
    ) {
      return false;
    }
    if (era === 'new') {
      if (!isRecentNewMachine(m.releaseMonth, referenceDate)) return false;
    } else if (era !== 'all') {
      if (getCatalogReleaseEra(m.releaseMonth) !== era) return false;
    }
    if (maker !== 'all' && (m.maker ?? 'その他') !== maker) return false;

    const metrics = extractCatalogSpecMetrics(m);

    if (coinPrice !== 'all') {
      const cp = metrics.coinPriceNum;
      if (cp === null) return false;
      if (coinPrice === 'mild' && cp > 2.95) return false;
      if (coinPrice === 'standard' && (cp < 2.95 || cp >= 3.6)) return false;
      if (coinPrice === 'high' && cp < 3.6) return false;
      if (coinPrice === 'extreme' && cp < 4.0) return false;
    }

    if (firstHit !== 'all') {
      const fh = metrics.firstHitDenom;
      if (fh === null) return false;
      if (firstHit === 'light' && fh > 250.9) return false;
      if (firstHit === 'medium' && (fh <= 250.9 || fh > 350.9)) return false;
      if (firstHit === 'heavy' && fh <= 350.9) return false;
    }

    if (parsedQuery.specialFlags.has('new') && !isRecentNewMachine(m.releaseMonth, referenceDate)) {
      return false;
    }
    if (parsedQuery.specialFlags.has('extreme-coin')) {
      if (metrics.coinPriceNum === null || metrics.coinPriceNum < 4.0) return false;
    }
    if (parsedQuery.specialFlags.has('high-coin')) {
      if (metrics.coinPriceNum === null || metrics.coinPriceNum < 3.6) return false;
    }
    if (parsedQuery.specialFlags.has('mild-coin')) {
      if (metrics.coinPriceNum === null || metrics.coinPriceNum > 2.95) return false;
    }

    for (const cond of parsedQuery.conditions) {
      const actual =
        cond.field === 'coin'
          ? metrics.coinPriceNum
          : cond.field === 'firstHit'
            ? metrics.firstHitDenom
            : metrics.maxPayoutPct;
      if (!compareNumber(actual, cond.op, cond.value)) return false;
    }

    for (const token of parsedQuery.textTokens) {
      if (!matchesTextToken(m, token)) return false;
    }

    return true;
  });

  if (sortBy === 'default') {
    if (!isFavorite) return filtered;
    return [...filtered].sort((a, b) => Number(isFavorite(b)) - Number(isFavorite(a)));
  }

  return [...filtered].sort((a, b) => {
    const ma = extractCatalogSpecMetrics(a);
    const mb = extractCatalogSpecMetrics(b);

    switch (sortBy) {
      case 'newest': {
        const ra = a.releaseMonth ?? '0000-00';
        const rb = b.releaseMonth ?? '0000-00';
        if (ra !== rb) return rb.localeCompare(ra);
        return 0;
      }
      case 'coin-desc': {
        if (ma.coinPriceNum === null && mb.coinPriceNum === null) return 0;
        if (ma.coinPriceNum === null) return 1;
        if (mb.coinPriceNum === null) return -1;
        return mb.coinPriceNum - ma.coinPriceNum;
      }
      case 'coin-asc': {
        if (ma.coinPriceNum === null && mb.coinPriceNum === null) return 0;
        if (ma.coinPriceNum === null) return 1;
        if (mb.coinPriceNum === null) return -1;
        return ma.coinPriceNum - mb.coinPriceNum;
      }
      case 'first-hit-asc': {
        if (ma.firstHitDenom === null && mb.firstHitDenom === null) return 0;
        if (ma.firstHitDenom === null) return 1;
        if (mb.firstHitDenom === null) return -1;
        return ma.firstHitDenom - mb.firstHitDenom;
      }
      case 'payout-desc': {
        if (ma.maxPayoutPct === null && mb.maxPayoutPct === null) return 0;
        if (ma.maxPayoutPct === null) return 1;
        if (mb.maxPayoutPct === null) return -1;
        return mb.maxPayoutPct - ma.maxPayoutPct;
      }
      default:
        return 0;
    }
  });
}
