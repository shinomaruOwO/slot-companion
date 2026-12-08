import type { DayGroupSettlement, PlayStyle, SessionRecord } from '../../db/types';
import {
  getMonthPrefix,
  groupSessionsByEffectiveDay,
  type EffectiveDayResult,
} from '../session/calculations';

export type AnalyticsScope = 'this_month' | 'last_month' | 'last_3m' | 'year' | 'all';
export type PlayStyleFilter = 'all' | PlayStyle;

export interface AnalyticsSummary {
  totalProfit: number;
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
  bestSession: { profit: number; dateKey: string; machineName: string } | null;
  worstSession: { profit: number; dateKey: string; machineName: string } | null;
}

export interface CumulativePoint {
  key: string; // YYYY-MM-DD
  label: string; // M/D or YYYY/M/D
  dailyProfit: number;
  cumulativeProfit: number;
  sessionCount: number;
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

const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'] as const;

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

function getScopeDatePredicate(
  scope: AnalyticsScope,
  selectedYear: number,
  now: Date
): (dateKey: string) => boolean {
  if (scope === 'all') return () => true;
  if (scope === 'year') {
    const prefix = `${selectedYear}-`;
    return (dateKey) => dateKey.startsWith(prefix);
  }
  if (scope === 'this_month') {
    const prefix = getMonthPrefix(now.getFullYear(), now.getMonth());
    return (dateKey) => dateKey.startsWith(prefix);
  }
  if (scope === 'last_month') {
    const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prefix = getMonthPrefix(last.getFullYear(), last.getMonth());
    return (dateKey) => dateKey.startsWith(prefix);
  }
  // last_3m: 当月を含む直近3ヶ月
  const start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  const startKey = `${getMonthPrefix(start.getFullYear(), start.getMonth())}-01`;
  return (dateKey) => dateKey >= startKey;
}

export function filterEffectiveDays(
  sessions: SessionRecord[],
  settlements: DayGroupSettlement[],
  scope: AnalyticsScope,
  year: number,
  styleFilter: PlayStyleFilter,
  now = new Date()
): EffectiveDayResult[] {
  const allDays = groupSessionsByEffectiveDay(sessions, settlements);
  const inScope = getScopeDatePredicate(scope, year, now);

  return allDays.filter((d) => {
    if (!inScope(d.dateKey)) return false;
    if (styleFilter === 'group' && !d.isGroupDay) return false;
    if (styleFilter === 'solo' && d.isGroupDay) return false;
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

export function calcAnalyticsSummaryFromDays(days: EffectiveDayResult[]): AnalyticsSummary {
  let totalProfit = 0;
  let totalRawPlayProfit = 0;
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
  let bestSession: AnalyticsSummary['bestSession'] = null;
  let worstSession: AnalyticsSummary['worstSession'] = null;

  for (const d of days) {
    totalProfit += d.finalProfit;
    totalRawPlayProfit += d.rawProfit;
    totalTransferAmount += d.transferAmount;
    totalInvestment += d.totalInvestment;
    totalRecovery += d.finalRecovery;

    if (d.finalProfit > 0) dayWins += 1;
    else if (d.finalProfit < 0) dayLosses += 1;
    else dayDraws += 1;

    for (const s of d.playSessions) {
      count += 1;
      if (s.netProfit > 0) wins += 1;
      else if (s.netProfit < 0) losses += 1;
      else draws += 1;

      if (!bestSession || s.netProfit > bestSession.profit) {
        bestSession = {
          profit: s.netProfit,
          dateKey: s.dateKey,
          machineName: s.machineName,
        };
      }
      if (!worstSession || s.netProfit < worstSession.profit) {
        worstSession = {
          profit: s.netProfit,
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
    totalRawPlayProfit,
    totalTransferAmount,
    totalInvestment,
    totalRecovery,
    returnRate,
    avgProfitPerSession: count > 0 ? Math.round(totalRawPlayProfit / count) : 0,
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
    bestSession,
    worstSession,
  };
}

export function buildCumulativeSeriesFromDays(
  days: EffectiveDayResult[],
  scope: AnalyticsScope
): CumulativePoint[] {
  const sorted = [...days].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  let cumulative = 0;

  return sorted.map((d) => {
    cumulative += d.finalProfit;
    const [y, m, day] = d.dateKey.split('-').map(Number);
    const label = scope === 'all' ? `${y}/${m}/${day}` : `${m}/${day}`;
    return {
      key: d.dateKey,
      label,
      dailyProfit: d.finalProfit,
      cumulativeProfit: cumulative,
      sessionCount: d.playCount,
    };
  });
}

export function buildCumulativeSeriesFromSessions(
  sessions: SessionRecord[]
): CumulativePoint[] {
  const byDay = new Map<string, { profit: number; count: number }>();
  for (const s of sessions) {
    const prev = byDay.get(s.dateKey);
    if (prev) {
      prev.profit += s.netProfit;
      prev.count += 1;
    } else {
      byDay.set(s.dateKey, { profit: s.netProfit, count: 1 });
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
  scope: AnalyticsScope,
  year: number
): MonthlyBucket[] {
  if (scope === 'year') {
    const buckets: MonthlyBucket[] = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      return {
        month: m,
        monthKey: `${year}-${String(m).padStart(2, '0')}`,
        label: `${m}月`,
        profit: 0,
        investment: 0,
        recovery: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        count: 0,
        winRate: 0,
      };
    });

    for (const d of days) {
      const month = Number.parseInt(d.dateKey.slice(5, 7), 10);
      if (month >= 1 && month <= 12) {
        const b = buckets[month - 1];
        b.profit += d.finalProfit;
        b.investment += d.totalInvestment;
        b.recovery += d.finalRecovery;
        b.count += 1;
        if (d.finalProfit > 0) b.wins += 1;
        else if (d.finalProfit < 0) b.losses += 1;
        else b.draws += 1;
      }
    }

    for (const b of buckets) {
      b.winRate = b.count > 0 ? Math.round((b.wins / b.count) * 100) : 0;
    }
    return buckets;
  }

  const map = new Map<string, MonthlyBucket>();
  for (const d of days) {
    const monthKey = d.dateKey.slice(0, 7);
    const [y, m] = monthKey.split('-').map(Number);
    let b = map.get(monthKey);
    if (!b) {
      b = {
        month: m || 1,
        monthKey,
        label: scope === 'all' ? `${String(y).slice(-2)}/${m}` : `${m}月`,
        profit: 0,
        investment: 0,
        recovery: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        count: 0,
        winRate: 0,
      };
      map.set(monthKey, b);
    }
    b.profit += d.finalProfit;
    b.investment += d.totalInvestment;
    b.recovery += d.finalRecovery;
    b.count += 1;
    if (d.finalProfit > 0) b.wins += 1;
    else if (d.finalProfit < 0) b.losses += 1;
    else b.draws += 1;
  }

  const list = Array.from(map.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey));
  for (const b of list) {
    b.winRate = b.count > 0 ? Math.round((b.wins / b.count) * 100) : 0;
  }
  return list;
}

function buildBreakdown(
  sessions: SessionRecord[],
  keyFn: (s: SessionRecord) => string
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
    item.profit += s.netProfit;
    item.investment += s.myInvestment;
    item.recovery += s.myInvestment + s.netProfit;
    item.count += 1;
    if (s.netProfit > 0) item.wins += 1;
    else if (s.netProfit < 0) item.losses += 1;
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

export function buildMachineBreakdown(sessions: SessionRecord[]): BreakdownItem[] {
  return buildBreakdown(sessions, (s) => s.machineName);
}

export function buildHallBreakdown(sessions: SessionRecord[]): BreakdownItem[] {
  return buildBreakdown(sessions, (s) => s.hallSnapshot.name || '店舗未設定');
}

export function buildWeekdayBreakdownFromDays(days: EffectiveDayResult[]): BreakdownItem[] {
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
    item.profit += d.finalProfit;
    item.investment += d.totalInvestment;
    item.recovery += d.finalRecovery;
    item.count += 1;
    if (d.finalProfit > 0) item.wins += 1;
    else if (d.finalProfit < 0) item.losses += 1;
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
