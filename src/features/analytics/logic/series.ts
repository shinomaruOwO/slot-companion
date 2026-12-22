import type { DayGroupSettlement, SessionRecord } from '../../../db/types';
import type { EffectiveDayResult } from '../../session/calculations';
import {
  enumerateMonthKeys,
  formatMonthKey,
  normalizeMonthRange,
  parseMonthKey,
} from './dateScope';
import {
  filterEffectiveDays,
  getDayMetricsForBasis,
  getSessionPersonalProfit,
} from './summary';
import type {
  AnalyticsScope,
  AnalyticsScopeParams,
  CumulativePoint,
  DailyBucket,
  MonthlyBucket,
  MonthPickerStatus,
  ProfitBasis,
} from './types';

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

  const firstDay = sorted[0];
  const lastDay = sorted[sorted.length - 1];
  const spansMultiYear =
    firstDay !== undefined &&
    lastDay !== undefined &&
    firstDay.dateKey.slice(0, 4) !== lastDay.dateKey.slice(0, 4);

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
    const existingKeys = Array.from(new Set(days.map((d) => d.dateKey.slice(0, 7)))).sort();
    if (existingKeys.length === 0) return [];
    const first = existingKeys[0];
    const last = existingKeys[existingKeys.length - 1];
    if (!first || !last) return [];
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
      if (!target) continue;
      target.activeDays += 1;
      target.profit += getDayMetricsForBasis(d, basis).profit;
    }
  }

  return list;
}
