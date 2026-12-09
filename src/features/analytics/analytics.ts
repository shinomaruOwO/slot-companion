import type { DayGroupSettlement, PlayStyle, SessionRecord } from '../../db/types';
import {
  getMonthPrefix,
  groupSessionsByEffectiveDay,
  type EffectiveDayResult,
} from '../session/calculations';

export type AnalyticsScope = 'month' | 'range' | 'year' | 'all';
export type PlayStyleFilter = 'all' | PlayStyle;
export type ProfitBasis = 'personal' | 'settled';

export interface AnalyticsScopeParams {
  scope: AnalyticsScope;
  selectedMonthKey: string; // YYYY-MM
  rangeStartMonthKey: string; // YYYY-MM
  rangeEndMonthKey: string; // YYYY-MM
  selectedYear: number;
}

export interface AnalyticsSummary {
  totalProfit: number;
  personalTotalProfit: number;
  settledTotalProfit: number;
  totalRawPlayProfit: number;
  totalTransferAmount: number;
  totalInvestment: number;
  totalRecovery: number;
  returnRate: number | null; // 回収率（%・小数1桁）
  avgProfitPerSession: number;
  avgProfitPerDay: number;
  wins: number;
  losses: number;
  draws: number;
  count: number;
  activeDays: number;
  winRate: number;
  dayWins: number;
  dayLosses: number;
  dayDraws: number;
  dayWinRate: number;
  hasGroupAdjustment: boolean;
  bestSession: { profit: number; dateKey: string; machineName: string } | null;
  worstSession: { profit: number; dateKey: string; machineName: string } | null;
}

export interface CumulativePoint {
  key: string; // YYYY-MM-DD
  label: string; // M/D or YYYY/M/D
  dailyProfit: number;
  cumulativeProfit: number;
  sessionCount: number;
  comparisonDailyProfit?: number;
  comparisonCumulativeProfit?: number;
}

export interface MonthlyBucket {
  month: number; // 1..12
  monthKey: string; // YYYY-MM
  label: string; // 1月..12月 or YY/M
  profit: number;
  investment: number;
  recovery: number;
  wins: number;
  losses: number;
  draws: number;
  count: number;
  winRate: number;
}

export interface DailyBucket {
  dateKey: string; // YYYY-MM-DD
  day: number;
  label: string; // 例: 3日
  fullLabel: string; // 例: 12/3
  profit: number;
  investment: number;
  recovery: number;
  playCount: number;
  isGroupDay: boolean;
}

export interface BreakdownItem {
  key: string;
  label: string;
  profit: number;
  investment: number;
  recovery: number;
  wins: number;
  losses: number;
  draws: number;
  count: number;
  winRate: number;
  avgProfit: number;
  returnRate: number | null;
}

export interface MonthPickerStatus {
  month: number; // 1..12
  monthKey: string;
  activeDays: number;
  profit: number;
}

const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'] as const;

export function parseMonthKey(monthKey: string): { year: number; month: number } {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number.parseInt(yStr ?? '', 10);
  const m = Number.parseInt(mStr ?? '', 10);
  const now = new Date();
  return {
    year: Number.isFinite(y) && y > 1990 && y < 2200 ? y : now.getFullYear(),
    month: Number.isFinite(m) && m >= 1 && m <= 12 ? m : now.getMonth() + 1,
  };
}

export function formatMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const { year, month } = parseMonthKey(monthKey);
  const d = new Date(year, month - 1 + deltaMonths, 1);
  return getMonthPrefix(d.getFullYear(), d.getMonth());
}

export function normalizeMonthRange(startKey: string, endKey: string): [string, string] {
  return startKey <= endKey ? [startKey, endKey] : [endKey, startKey];
}

export function enumerateMonthKeys(startKey: string, endKey: string, maxMonths = 120): string[] {
  const [fromKey, toKey] = normalizeMonthRange(startKey, endKey);
  const from = parseMonthKey(fromKey);
  const to = parseMonthKey(toKey);
  const list: string[] = [];
  let y = from.year;
  let m = from.month;
  while ((y < to.year || (y === to.year && m <= to.month)) && list.length < maxMonths) {
    list.push(formatMonthKey(y, m));
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return list;
}

export function formatMonthLabelJa(monthKey: string): string {
  const { year, month } = parseMonthKey(monthKey);
  return `${year}年${month}月`;
}

export function formatScopeTitle(params: AnalyticsScopeParams): string {
  if (params.scope === 'month') {
    return formatMonthLabelJa(params.selectedMonthKey);
  }
  if (params.scope === 'range') {
    const [fromKey, toKey] = normalizeMonthRange(
      params.rangeStartMonthKey,
      params.rangeEndMonthKey
    );
    const from = parseMonthKey(fromKey);
    const to = parseMonthKey(toKey);
    if (fromKey === toKey) {
      return `${from.year}年${from.month}月`;
    }
    if (from.year === to.year) {
      return `${from.year}年${from.month}月〜${to.month}月`;
    }
    return `${from.year}年${from.month}月〜${to.year}年${to.month}月`;
  }
  if (params.scope === 'year') {
    return `${params.selectedYear}年`;
  }
  return '全期間';
}

/**
 * セッション1件の「個人実収支」（ノリ打ち精算による合算・調整を除外した台単体収支）
 */
export function getSessionPersonalProfit(s: SessionRecord): number {
  if (s.groupSettlement) {
    return s.myRecovery - s.myInvestment;
  }
  return s.netProfit;
}

export function getDayMetricsForBasis(
  d: EffectiveDayResult,
  basis: ProfitBasis
): {
  profit: number;
  investment: number;
  recovery: number;
  personalProfit: number;
  settledProfit: number;
  transferAmount: number;
} {
  const personalProfit = d.playSessions.reduce(
    (sum, s) => sum + getSessionPersonalProfit(s),
    0
  );
  const personalInvestment = d.playSessions.reduce((sum, s) => sum + s.myInvestment, 0);
  const settledProfit = d.finalProfit;
  const transferAmount = settledProfit - personalProfit;

  if (basis === 'personal') {
    return {
      profit: personalProfit,
      investment: personalInvestment,
      recovery: personalInvestment + personalProfit,
      personalProfit,
      settledProfit,
      transferAmount,
    };
  }

  return {
    profit: settledProfit,
    investment: d.totalInvestment,
    recovery: d.finalRecovery,
    personalProfit,
    settledProfit,
    transferAmount,
  };
}

export function getAvailableYears(
  sessions: SessionRecord[],
  settlements: DayGroupSettlement[],
  currentYear: number
): number[] {
  const years = new Set<number>([currentYear]);
  for (const s of sessions) {
    if (s.status !== 'completed') continue;
    const y = Number.parseInt(s.dateKey.slice(0, 4), 10);
    if (!Number.isNaN(y) && y > 1990 && y < 2200) years.add(y);
  }
  for (const st of settlements) {
    const y = Number.parseInt(st.dateKey.slice(0, 4), 10);
    if (!Number.isNaN(y) && y > 1990 && y < 2200) years.add(y);
  }
  return Array.from(years).sort((a, b) => b - a);
}

function getScopeDatePredicate(params: AnalyticsScopeParams): (dateKey: string) => boolean {
  if (params.scope === 'all') return () => true;
  if (params.scope === 'year') {
    const prefix = `${params.selectedYear}-`;
    return (dateKey) => dateKey.startsWith(prefix);
  }
  if (params.scope === 'month') {
    const prefix = `${params.selectedMonthKey}-`;
    return (dateKey) => dateKey.startsWith(prefix);
  }
  // range: 開始月の1日 〜 終了月の31日
  const [fromKey, toKey] = normalizeMonthRange(
    params.rangeStartMonthKey,
    params.rangeEndMonthKey
  );
  const startDate = `${fromKey}-01`;
  const endDate = `${toKey}-31`;
  return (dateKey) => dateKey >= startDate && dateKey <= endDate;
}

export function filterEffectiveDays(
  sessions: SessionRecord[],
  settlements: DayGroupSettlement[],
  params: AnalyticsScopeParams,
  styleFilter: PlayStyleFilter,
  basis: ProfitBasis = 'personal'
): EffectiveDayResult[] {
  const allDays = groupSessionsByEffectiveDay(sessions, settlements);
  const inScope = getScopeDatePredicate(params);

  return allDays.filter((d) => {
    if (!inScope(d.dateKey)) return false;
    if (styleFilter === 'group' && !d.isGroupDay) return false;
    if (styleFilter === 'solo' && d.isGroupDay) return false;
    // 個人実収支モードでは、台実戦が0件の「精算のみの日」を除外する
    if (basis === 'personal' && d.playSessions.length === 0) return false;
    return true;
  });
}

export function flattenPlaySessions(days: EffectiveDayResult[]): SessionRecord[] {
  const list: SessionRecord[] = [];
  for (const d of days) {
    for (const s of d.playSessions) {
      list.push(s);
    }
  }
  return list;
}

export function calcAnalyticsSummaryFromDays(
  days: EffectiveDayResult[],
  basis: ProfitBasis = 'personal'
): AnalyticsSummary {
  let totalProfit = 0;
  let personalTotalProfit = 0;
  let settledTotalProfit = 0;
  let totalTransferAmount = 0;
  let totalInvestment = 0;
  let totalRecovery = 0;
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let count = 0;
  let dayWins = 0;
  let dayLosses = 0;
  let dayDraws = 0;
  let hasGroupAdjustment = false;
  let bestSession: AnalyticsSummary['bestSession'] = null;
  let worstSession: AnalyticsSummary['worstSession'] = null;

  for (const d of days) {
    const m = getDayMetricsForBasis(d, basis);
    totalProfit += m.profit;
    personalTotalProfit += m.personalProfit;
    settledTotalProfit += m.settledProfit;
    totalTransferAmount += m.transferAmount;
    totalInvestment += m.investment;
    totalRecovery += m.recovery;
    if (m.transferAmount !== 0) {
      hasGroupAdjustment = true;
    }

    if (m.profit > 0) dayWins += 1;
    else if (m.profit < 0) dayLosses += 1;
    else dayDraws += 1;

    for (const s of d.playSessions) {
      const sp = basis === 'personal' ? getSessionPersonalProfit(s) : s.netProfit;
      count += 1;
      if (sp > 0) wins += 1;
      else if (sp < 0) losses += 1;
      else draws += 1;

      if (!bestSession || sp > bestSession.profit) {
        bestSession = {
          profit: sp,
          dateKey: s.dateKey,
          machineName: s.machineName,
        };
      }
      if (!worstSession || sp < worstSession.profit) {
        worstSession = {
          profit: sp,
          dateKey: s.dateKey,
          machineName: s.machineName,
        };
      }
    }
  }

  const activeDays = days.length;
  const winRate = count > 0 ? Math.round((wins / count) * 100) : 0;
  const dayWinRate = activeDays > 0 ? Math.round((dayWins / activeDays) * 100) : 0;
  const returnRate =
    totalInvestment > 0 ? Math.round((totalRecovery / totalInvestment) * 1000) / 10 : null;

  return {
    totalProfit,
    personalTotalProfit,
    settledTotalProfit,
    totalRawPlayProfit: personalTotalProfit,
    totalTransferAmount,
    totalInvestment,
    totalRecovery,
    returnRate,
    avgProfitPerSession: count > 0 ? Math.round(personalTotalProfit / count) : 0,
    avgProfitPerDay: activeDays > 0 ? Math.round(totalProfit / activeDays) : 0,
    wins,
    losses,
    draws,
    count,
    activeDays,
    winRate,
    dayWins,
    dayLosses,
    dayDraws,
    dayWinRate,
    hasGroupAdjustment,
    bestSession,
    worstSession,
  };
}

export function buildCumulativeSeriesFromDays(
  days: EffectiveDayResult[],
  scope: AnalyticsScope,
  basis: ProfitBasis = 'personal',
  includeComparison = false
): CumulativePoint[] {
  const sorted = [...days].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  let cumulative = 0;
  let comparisonCumulative = 0;
  const compareBasis: ProfitBasis = basis === 'personal' ? 'settled' : 'personal';

  const spansMultiYear =
    sorted.length >= 2 && sorted[0].dateKey.slice(0, 4) !== sorted[sorted.length - 1].dateKey.slice(0, 4);

  return sorted.map((d) => {
    const primary = getDayMetricsForBasis(d, basis);
    cumulative += primary.profit;

    let comparisonDailyProfit: number | undefined;
    let comparisonCumulativeProfit: number | undefined;
    if (includeComparison) {
      const secondary = getDayMetricsForBasis(d, compareBasis);
      comparisonCumulative += secondary.profit;
      comparisonDailyProfit = secondary.profit;
      comparisonCumulativeProfit = comparisonCumulative;
    }

    const [y, m, day] = d.dateKey.split('-').map(Number);
    const label =
      scope === 'all' || (scope === 'range' && spansMultiYear)
        ? `${String(y).slice(-2)}/${m}/${day}`
        : `${m}/${day}`;

    return {
      key: d.dateKey,
      label,
      dailyProfit: primary.profit,
      cumulativeProfit: cumulative,
      sessionCount: d.playCount,
      comparisonDailyProfit,
      comparisonCumulativeProfit,
    };
  });
}

export function buildCumulativeSeriesFromSessions(
  sessions: SessionRecord[],
  basis: ProfitBasis = 'personal'
): CumulativePoint[] {
  const byDay = new Map<string, { profit: number; count: number }>();
  for (const s of sessions) {
    const sp = basis === 'personal' ? getSessionPersonalProfit(s) : s.netProfit;
    const prev = byDay.get(s.dateKey);
    if (prev) {
      prev.profit += sp;
      prev.count += 1;
    } else {
      byDay.set(s.dateKey, { profit: sp, count: 1 });
    }
  }
  const sorted = Array.from(byDay.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  let cumulative = 0;
  return sorted.map(([dateKey, agg]) => {
    cumulative += agg.profit;
    const [, m, d] = dateKey.split('-').map(Number);
    return {
      key: dateKey,
      label: `${m}/${d}`,
      dailyProfit: agg.profit,
      cumulativeProfit: cumulative,
      sessionCount: agg.count,
    };
  });
}

export function buildMonthlyBucketsFromDays(
  days: EffectiveDayResult[],
  params: AnalyticsScopeParams,
  basis: ProfitBasis = 'personal'
): MonthlyBucket[] {
  const makeEmptyBucket = (monthKey: string, showYearPrefix: boolean): MonthlyBucket => {
    const { year, month } = parseMonthKey(monthKey);
    return {
      month,
      monthKey,
      label: showYearPrefix ? `${String(year).slice(-2)}/${month}` : `${month}月`,
      profit: 0,
      investment: 0,
      recovery: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      count: 0,
      winRate: 0,
    };
  };

  let monthKeys: string[] = [];
  let showYearPrefix = false;

  if (params.scope === 'year') {
    monthKeys = Array.from({ length: 12 }, (_, idx) =>
      formatMonthKey(params.selectedYear, idx + 1)
    );
    showYearPrefix = false;
  } else if (params.scope === 'range') {
    const [fromKey, toKey] = normalizeMonthRange(
      params.rangeStartMonthKey,
      params.rangeEndMonthKey
    );
    monthKeys = enumerateMonthKeys(fromKey, toKey);
    showYearPrefix = fromKey.slice(0, 4) !== toKey.slice(0, 4);
  } else if (params.scope === 'month') {
    monthKeys = [params.selectedMonthKey];
    showYearPrefix = false;
  } else {
    // all
    const existingKeys = Array.from(new Set(days.map((d) => d.dateKey.slice(0, 7)))).sort();
    if (existingKeys.length === 0) return [];
    const first = existingKeys[0];
    const last = existingKeys[existingKeys.length - 1];
    const spanKeys = enumerateMonthKeys(first, last, 25);
    monthKeys = spanKeys.length <= 24 ? spanKeys : existingKeys;
    showYearPrefix = first.slice(0, 4) !== last.slice(0, 4);
  }

  const map = new Map<string, MonthlyBucket>();
  for (const mk of monthKeys) {
    map.set(mk, makeEmptyBucket(mk, showYearPrefix));
  }

  for (const d of days) {
    const mk = d.dateKey.slice(0, 7);
    let b = map.get(mk);
    if (!b) {
      b = makeEmptyBucket(mk, showYearPrefix);
      map.set(mk, b);
    }
    const m = getDayMetricsForBasis(d, basis);
    b.profit += m.profit;
    b.investment += m.investment;
    b.recovery += m.recovery;
    b.count += 1;
    if (m.profit > 0) b.wins += 1;
    else if (m.profit < 0) b.losses += 1;
    else b.draws += 1;
  }

  const list = Array.from(map.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey));
  for (const b of list) {
    b.winRate = b.count > 0 ? Math.round((b.wins / b.count) * 100) : 0;
  }
  return list;
}

export function buildDailyBucketsFromDays(
  days: EffectiveDayResult[],
  basis: ProfitBasis = 'personal'
): DailyBucket[] {
  return [...days]
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .map((d) => {
      const [, month, day] = d.dateKey.split('-').map(Number);
      const m = getDayMetricsForBasis(d, basis);
      return {
        dateKey: d.dateKey,
        day: day || 1,
        label: `${day || 1}日`,
        fullLabel: `${month || 1}/${day || 1}`,
        profit: m.profit,
        investment: m.investment,
        recovery: m.recovery,
        playCount: d.playCount,
        isGroupDay: d.isGroupDay,
      };
    });
}

export function getMonthlyStatusByYear(
  sessions: SessionRecord[],
  settlements: DayGroupSettlement[],
  year: number,
  basis: ProfitBasis = 'settled'
): MonthPickerStatus[] {
  const days = filterEffectiveDays(
    sessions,
    settlements,
    {
      scope: 'year',
      selectedYear: year,
      selectedMonthKey: formatMonthKey(year, 1),
      rangeStartMonthKey: formatMonthKey(year, 1),
      rangeEndMonthKey: formatMonthKey(year, 12),
    },
    'all',
    basis
  );

  const list: MonthPickerStatus[] = Array.from({ length: 12 }, (_, idx) => {
    const m = idx + 1;
    return {
      month: m,
      monthKey: formatMonthKey(year, m),
      activeDays: 0,
      profit: 0,
    };
  });

  for (const d of days) {
    const month = Number.parseInt(d.dateKey.slice(5, 7), 10);
    if (month >= 1 && month <= 12) {
      const target = list[month - 1];
      target.activeDays += 1;
      target.profit += getDayMetricsForBasis(d, basis).profit;
    }
  }

  return list;
}

function buildBreakdown(
  sessions: SessionRecord[],
  keyFn: (s: SessionRecord) => string,
  basis: ProfitBasis = 'personal'
): BreakdownItem[] {
  const map = new Map<string, BreakdownItem>();

  for (const s of sessions) {
    const label = keyFn(s).trim() || '未設定';
    let item = map.get(label);
    if (!item) {
      item = {
        key: label,
        label,
        profit: 0,
        investment: 0,
        recovery: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        count: 0,
        winRate: 0,
        avgProfit: 0,
        returnRate: null,
      };
      map.set(label, item);
    }
    const sp = basis === 'personal' ? getSessionPersonalProfit(s) : s.netProfit;
    item.profit += sp;
    item.investment += s.myInvestment;
    item.recovery += s.myInvestment + sp;
    item.count += 1;
    if (sp > 0) item.wins += 1;
    else if (sp < 0) item.losses += 1;
    else item.draws += 1;
  }

  const list = Array.from(map.values());
  for (const item of list) {
    item.winRate = item.count > 0 ? Math.round((item.wins / item.count) * 100) : 0;
    item.avgProfit = item.count > 0 ? Math.round(item.profit / item.count) : 0;
    item.returnRate =
      item.investment > 0 ? Math.round((item.recovery / item.investment) * 1000) / 10 : null;
  }
  return list;
}

export function buildMachineBreakdown(
  sessions: SessionRecord[],
  basis: ProfitBasis = 'personal'
): BreakdownItem[] {
  return buildBreakdown(sessions, (s) => s.machineName, basis);
}

export function buildHallBreakdown(
  sessions: SessionRecord[],
  basis: ProfitBasis = 'personal'
): BreakdownItem[] {
  return buildBreakdown(sessions, (s) => s.hallSnapshot.name || '店舗未設定', basis);
}

export function buildWeekdayBreakdownFromDays(
  days: EffectiveDayResult[],
  basis: ProfitBasis = 'personal'
): BreakdownItem[] {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const buckets = new Map<number, BreakdownItem>();
  for (const dow of order) {
    buckets.set(dow, {
      key: String(dow),
      label: `${WEEKDAY_LABELS[dow]}曜`,
      profit: 0,
      investment: 0,
      recovery: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      count: 0,
      winRate: 0,
      avgProfit: 0,
      returnRate: null,
    });
  }

  for (const d of days) {
    const [y, m, day] = d.dateKey.split('-').map(Number);
    if (!y || !m || !day) continue;
    const dow = new Date(y, m - 1, day).getDay();
    const item = buckets.get(dow);
    if (!item) continue;
    const metrics = getDayMetricsForBasis(d, basis);
    item.profit += metrics.profit;
    item.investment += metrics.investment;
    item.recovery += metrics.recovery;
    item.count += 1;
    if (metrics.profit > 0) item.wins += 1;
    else if (metrics.profit < 0) item.losses += 1;
    else item.draws += 1;
  }

  return order.map((dow) => {
    const item = buckets.get(dow)!;
    item.winRate = item.count > 0 ? Math.round((item.wins / item.count) * 100) : 0;
    item.avgProfit = item.count > 0 ? Math.round(item.profit / item.count) : 0;
    item.returnRate =
      item.investment > 0 ? Math.round((item.recovery / item.investment) * 1000) / 10 : null;
    return item;
  });
}

export function formatAxisYen(amount: number): string {
  if (amount === 0) return '0';
  const sign = amount > 0 ? '+' : '-';
  const abs = Math.abs(amount);
  if (abs >= 10000) {
    const man = abs / 10000;
    const text = Number.isInteger(man) ? String(man) : man.toFixed(1).replace(/\.0$/, '');
    return `${sign}${text}万`;
  }
  if (abs >= 1000) {
    const k = abs / 1000;
    const text = Number.isInteger(k) ? String(k) : k.toFixed(1).replace(/\.0$/, '');
    return `${sign}${text}k`;
  }
  return `${sign}${Math.round(abs)}`;
}
