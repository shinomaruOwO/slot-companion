import type { SessionRecord } from '../../../db/types';
import {
  calcSessionEffectiveMetrics,
  type EffectiveDayResult,
} from '../../session/calculations';
import { getDayMetricsForBasis, getSessionPersonalProfit } from './summary';
import type { ProfitBasis } from './types';

export interface ProfitRangeBucket {
  key: string;
  label: string;
  tone: 'jade' | 'crimson' | 'neutral';
  count: number;
  ratio: number; // 0..100
}

export function buildProfitDistribution(
  sessions: SessionRecord[],
  basis: ProfitBasis = 'personal'
): ProfitRangeBucket[] {
  const defs: {
    key: string;
    label: string;
    tone: 'jade' | 'crimson' | 'neutral';
    match: (p: number) => boolean;
  }[] = [
    { key: 'p50', label: '+5万以上', tone: 'jade', match: (p) => p >= 50000 },
    { key: 'p20', label: '+2万〜+5万', tone: 'jade', match: (p) => p >= 20000 && p < 50000 },
    { key: 'p0', label: '0〜+2万', tone: 'jade', match: (p) => p >= 0 && p < 20000 },
    { key: 'm20', label: '-2万〜0', tone: 'crimson', match: (p) => p > -20000 && p < 0 },
    { key: 'm50', label: '-5万〜-2万', tone: 'crimson', match: (p) => p > -50000 && p <= -20000 },
    { key: 'm50plus', label: '-5万以下', tone: 'crimson', match: (p) => p <= -50000 },
  ];

  const counts = defs.map(() => 0);
  for (const s of sessions) {
    const p = basis === 'personal' ? getSessionPersonalProfit(s) : s.netProfit;
    const idx = defs.findIndex((d) => d.match(p));
    if (idx >= 0) counts[idx] = (counts[idx] ?? 0) + 1;
  }
  const total = sessions.length;
  return defs.map((d, idx) => {
    const count = counts[idx] ?? 0;
    return {
      key: d.key,
      label: d.label,
      tone: d.tone,
      count,
      ratio: total > 0 ? Math.round((count / total) * 100) : 0,
    };
  });
}

export interface InvestmentBandStat {
  key: string;
  label: string;
  count: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  totalProfit: number;
  avgProfit: number;
}

export function buildInvestmentBandStats(
  sessions: SessionRecord[],
  basis: ProfitBasis = 'personal'
): InvestmentBandStat[] {
  const bands: { key: string; label: string; match: (inv: number) => boolean }[] = [
    { key: 'u10', label: '〜1万円', match: (inv) => inv <= 10000 },
    { key: 'u30', label: '1〜3万円', match: (inv) => inv > 10000 && inv <= 30000 },
    { key: 'u50', label: '3〜5万円', match: (inv) => inv > 30000 && inv <= 50000 },
    { key: 'o50', label: '5万円超', match: (inv) => inv > 50000 },
  ];

  const stats: InvestmentBandStat[] = bands.map((b) => ({
    key: b.key,
    label: b.label,
    count: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    winRate: 0,
    totalProfit: 0,
    avgProfit: 0,
  }));

  for (const s of sessions) {
    const sp = basis === 'personal' ? getSessionPersonalProfit(s) : s.netProfit;
    const effectiveInv = calcSessionEffectiveMetrics(s, sp).effectiveInvestment;
    const idx = bands.findIndex((b) => b.match(effectiveInv));
    if (idx < 0) continue;
    const item = stats[idx];
    if (!item) continue;
    item.count += 1;
    item.totalProfit += sp;
    if (sp > 0) item.wins += 1;
    else if (sp < 0) item.losses += 1;
    else item.draws += 1;
  }

  for (const item of stats) {
    item.winRate = item.count > 0 ? Math.round((item.wins / item.count) * 100) : 0;
    item.avgProfit = item.count > 0 ? Math.round(item.totalProfit / item.count) : 0;
  }
  return stats;
}

export interface StreakAndDrawdownStats {
  maxDayWinStreak: number;
  maxDayLossStreak: number;
  currentDayStreak: { type: 'win' | 'loss' | 'none'; count: number };
  maxSessionWinStreak: number;
  maxSessionLossStreak: number;
  maxDrawdown: number; // ピークからの最大下落幅（0以下の負数）
}

export function calcStreakAndDrawdown(
  days: EffectiveDayResult[],
  sessions: SessionRecord[],
  basis: ProfitBasis = 'personal'
): StreakAndDrawdownStats {
  const sortedDays = [...days].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  let maxDayWinStreak = 0;
  let maxDayLossStreak = 0;
  let curDayWin = 0;
  let curDayLoss = 0;

  let cumulative = 0;
  let peak = 0;
  let maxDrawdown = 0;

  for (const d of sortedDays) {
    const p = getDayMetricsForBasis(d, basis).profit;
    cumulative += p;
    if (cumulative > peak) peak = cumulative;
    const dd = cumulative - peak;
    if (dd < maxDrawdown) maxDrawdown = dd;

    if (p > 0) {
      curDayWin += 1;
      curDayLoss = 0;
      if (curDayWin > maxDayWinStreak) maxDayWinStreak = curDayWin;
    } else if (p < 0) {
      curDayLoss += 1;
      curDayWin = 0;
      if (curDayLoss > maxDayLossStreak) maxDayLossStreak = curDayLoss;
    } else {
      curDayWin = 0;
      curDayLoss = 0;
    }
  }

  const currentDayStreak: StreakAndDrawdownStats['currentDayStreak'] =
    curDayWin > 0
      ? { type: 'win', count: curDayWin }
      : curDayLoss > 0
        ? { type: 'loss', count: curDayLoss }
        : { type: 'none', count: 0 };

  const sortedSessions = [...sessions].sort(
    (a, b) => a.dateKey.localeCompare(b.dateKey) || a.startedAt - b.startedAt
  );
  let maxSessionWinStreak = 0;
  let maxSessionLossStreak = 0;
  let curSW = 0;
  let curSL = 0;
  for (const s of sortedSessions) {
    const sp = basis === 'personal' ? getSessionPersonalProfit(s) : s.netProfit;
    if (sp > 0) {
      curSW += 1;
      curSL = 0;
      if (curSW > maxSessionWinStreak) maxSessionWinStreak = curSW;
    } else if (sp < 0) {
      curSL += 1;
      curSW = 0;
      if (curSL > maxSessionLossStreak) maxSessionLossStreak = curSL;
    } else {
      curSW = 0;
      curSL = 0;
    }
  }

  return {
    maxDayWinStreak,
    maxDayLossStreak,
    currentDayStreak,
    maxSessionWinStreak,
    maxSessionLossStreak,
    maxDrawdown,
  };
}
