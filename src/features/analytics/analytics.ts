import type { PlayStyle, SessionRecord } from '../../db/types';

export type AnalyticsScope = 'year' | 'all';
export type PlayStyleFilter = 'all' | PlayStyle;

export interface AnalyticsSummary {
  totalProfit: number;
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
}

const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'] as const;

export function getAvailableYears(sessions: SessionRecord[], currentYear: number): number[] {
  const years = new Set<number>([currentYear]);
  for (const s of sessions) {
    if (s.status !== 'completed') continue;
    const y = Number.parseInt(s.dateKey.slice(0, 4), 10);
    if (!Number.isNaN(y) && y > 1990 && y < 2200) {
      years.add(y);
    }
  }
  return Array.from(years).sort((a, b) => b - a);
}

export function filterCompletedSessions(
  sessions: SessionRecord[],
  scope: AnalyticsScope,
  year: number,
  styleFilter: PlayStyleFilter
): SessionRecord[] {
  const yearPrefix = `${year}-`;
  return sessions.filter((s) => {
    if (s.status !== 'completed') return false;
    if (scope === 'year' && !s.dateKey.startsWith(yearPrefix)) return false;
    if (styleFilter !== 'all' && s.playStyle !== styleFilter) return false;
    return true;
  });
}

export function calcAnalyticsSummary(sessions: SessionRecord[]): AnalyticsSummary {
  let totalProfit = 0;
  let totalInvestment = 0;
  let totalRecovery = 0;
  let wins = 0;
  let losses = 0;
  let draws = 0;
  const days = new Set<string>();
  let bestSession: AnalyticsSummary['bestSession'] = null;
  let worstSession: AnalyticsSummary['worstSession'] = null;

  for (const s of sessions) {
    totalProfit += s.netProfit;
    totalInvestment += s.myInvestment;
    totalRecovery += s.myInvestment + s.netProfit;
    days.add(s.dateKey);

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

  const count = sessions.length;
  const activeDays = days.size;
  const winRate = count > 0 ? Math.round((wins / count) * 100) : 0;
  const returnRate =
    totalInvestment > 0 ? Math.round((totalRecovery / totalInvestment) * 1000) / 10 : null;

  return {
    totalProfit,
    totalInvestment,
    totalRecovery,
    returnRate,
    avgProfitPerSession: count > 0 ? Math.round(totalProfit / count) : 0,
    avgProfitPerDay: activeDays > 0 ? Math.round(totalProfit / activeDays) : 0,
    wins,
    losses,
    draws,
    count,
    activeDays,
    winRate,
    bestSession,
    worstSession,
  };
}

export function buildCumulativeSeries(
  sessions: SessionRecord[],
  scope: AnalyticsScope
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

  const sortedDays = Array.from(byDay.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  let cumulative = 0;

  return sortedDays.map(([dateKey, agg]) => {
    cumulative += agg.profit;
    const [y, m, d] = dateKey.split('-').map(Number);
    const label = scope === 'all' ? `${y}/${m}/${d}` : `${m}/${d}`;
    return {
      key: dateKey,
      label,
      dailyProfit: agg.profit,
      cumulativeProfit: cumulative,
      sessionCount: agg.count,
    };
  });
}

export function buildMonthlyBuckets(
  sessions: SessionRecord[],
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

    for (const s of sessions) {
      const month = Number.parseInt(s.dateKey.slice(5, 7), 10);
      if (month >= 1 && month <= 12) {
        const b = buckets[month - 1];
        b.profit += s.netProfit;
        b.investment += s.myInvestment;
        b.recovery += s.myInvestment + s.netProfit;
        b.count += 1;
        if (s.netProfit > 0) b.wins += 1;
        else if (s.netProfit < 0) b.losses += 1;
        else b.draws += 1;
      }
    }

    for (const b of buckets) {
      b.winRate = b.count > 0 ? Math.round((b.wins / b.count) * 100) : 0;
    }
    return buckets;
  }

  // 全期間の場合はデータがある月を古い順に集計（棒グラフでは直近12ヶ月を使用）
  const map = new Map<string, MonthlyBucket>();
  for (const s of sessions) {
    const monthKey = s.dateKey.slice(0, 7);
    const [y, m] = monthKey.split('-').map(Number);
    let b = map.get(monthKey);
    if (!b) {
      b = {
        month: m || 1,
        monthKey,
        label: `${String(y).slice(-2)}/${m}`,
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
    b.profit += s.netProfit;
    b.investment += s.myInvestment;
    b.recovery += s.myInvestment + s.netProfit;
    b.count += 1;
    if (s.netProfit > 0) b.wins += 1;
    else if (s.netProfit < 0) b.losses += 1;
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
  }
  return list;
}

export function buildMachineBreakdown(sessions: SessionRecord[]): BreakdownItem[] {
  return buildBreakdown(sessions, (s) => s.machineName);
}

export function buildHallBreakdown(sessions: SessionRecord[]): BreakdownItem[] {
  return buildBreakdown(sessions, (s) => s.hallSnapshot.name || '店舗未設定');
}

export function buildWeekdayBreakdown(sessions: SessionRecord[]): BreakdownItem[] {
  // 月曜始まりで表示（月〜日）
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
    });
  }

  for (const s of sessions) {
    const [y, m, d] = s.dateKey.split('-').map(Number);
    if (!y || !m || !d) continue;
    const dow = new Date(y, m - 1, d).getDay();
    const item = buckets.get(dow);
    if (!item) continue;
    item.profit += s.netProfit;
    item.investment += s.myInvestment;
    item.recovery += s.myInvestment + s.netProfit;
    item.count += 1;
    if (s.netProfit > 0) item.wins += 1;
    else if (s.netProfit < 0) item.losses += 1;
    else item.draws += 1;
  }

  return order.map((dow) => {
    const item = buckets.get(dow)!;
    item.winRate = item.count > 0 ? Math.round((item.wins / item.count) * 100) : 0;
    item.avgProfit = item.count > 0 ? Math.round(item.profit / item.count) : 0;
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
