import { isMachineNameSet } from '../../../db/normalize';
import type { SessionRecord } from '../../../db/types';
import {
  calcSessionEffectiveMetrics,
  type EffectiveDayResult,
} from '../../session/calculations';
import { getDayMetricsForBasis, getSessionPersonalProfit } from './summary';
import type { BreakdownItem, ProfitBasis } from './types';

export { isMachineNameSet };

export interface DayExtremeRecord {
  dateKey: string;
  profit: number;
  playCount: number;
}

export interface SessionExtremeRecord {
  session: SessionRecord;
  dateKey: string;
  profit: number;
  machineName: string;
  hallName: string;
}

export interface BestWorstRecords {
  bestDayWin: DayExtremeRecord | null;
  worstDayLoss: DayExtremeRecord | null;
  bestSessionWin: SessionExtremeRecord | null;
  worstSessionLoss: SessionExtremeRecord | null;
}

/**
 * 1台単位の最高勝ち（> 0）と最大負け（< 0）を算出する（機種別・店舗別ドリルダウン兼用）
 */
export function calcSessionBestWorst(
  sessions: SessionRecord[],
  basis: ProfitBasis = 'personal'
): {
  bestSessionWin: SessionExtremeRecord | null;
  worstSessionLoss: SessionExtremeRecord | null;
} {
  let bestSessionWin: SessionExtremeRecord | null = null;
  let worstSessionLoss: SessionExtremeRecord | null = null;

  for (const s of sessions) {
    const p = basis === 'personal' ? getSessionPersonalProfit(s) : s.netProfit;
    if (p > 0 && (!bestSessionWin || p > bestSessionWin.profit)) {
      bestSessionWin = {
        session: s,
        dateKey: s.dateKey,
        profit: p,
        machineName: s.machineName,
        hallName: s.hallSnapshot.name || '店舗未設定',
      };
    }
    if (p < 0 && (!worstSessionLoss || p < worstSessionLoss.profit)) {
      worstSessionLoss = {
        session: s,
        dateKey: s.dateKey,
        profit: p,
        machineName: s.machineName,
        hallName: s.hallSnapshot.name || '店舗未設定',
      };
    }
  }

  return { bestSessionWin, worstSessionLoss };
}

/**
 * 1日単位・1台単位の最高勝ち額（> 0）と最大負け額（< 0）を算出する
 */
export function calcBestWorstRecords(
  days: EffectiveDayResult[],
  sessions: SessionRecord[],
  basis: ProfitBasis = 'personal'
): BestWorstRecords {
  let bestDayWin: DayExtremeRecord | null = null;
  let worstDayLoss: DayExtremeRecord | null = null;

  for (const d of days) {
    const p = getDayMetricsForBasis(d, basis).profit;
    if (p > 0 && (!bestDayWin || p > bestDayWin.profit)) {
      bestDayWin = {
        dateKey: d.dateKey,
        profit: p,
        playCount: d.playCount,
      };
    }
    if (p < 0 && (!worstDayLoss || p < worstDayLoss.profit)) {
      worstDayLoss = {
        dateKey: d.dateKey,
        profit: p,
        playCount: d.playCount,
      };
    }
  }

  const { bestSessionWin, worstSessionLoss } = calcSessionBestWorst(sessions, basis);

  return {
    bestDayWin,
    worstDayLoss,
    bestSessionWin,
    worstSessionLoss,
  };
}

export interface RankedSessionEntry {
  rank: number;
  session: SessionRecord;
  dateKey: string;
  machineName: string;
  hallName: string;
  investment: number;
  recovery: number;
  profit: number;
}

export interface RankedDayEntry {
  rank: number;
  dateKey: string;
  playCount: number;
  isGroupDay: boolean;
  leadMachineNames: string;
  investment: number;
  recovery: number;
  profit: number;
}

export interface RankedBreakdownEntry {
  rank: number;
  item: BreakdownItem;
}

export function buildSessionProfitRankings(
  sessions: SessionRecord[],
  basis: ProfitBasis = 'personal'
): {
  wins: RankedSessionEntry[];
  losses: RankedSessionEntry[];
} {
  const entries = sessions
    .filter((s) => isMachineNameSet(s.machineName))
    .map((s) => {
      const profit = basis === 'personal' ? getSessionPersonalProfit(s) : s.netProfit;
      const metrics = calcSessionEffectiveMetrics(s, profit);
      return {
        session: s,
        dateKey: s.dateKey,
        machineName: s.machineName.trim(),
        hallName: s.hallSnapshot.name?.trim() || '店舗未設定',
        investment: metrics.effectiveInvestment,
        recovery: metrics.effectiveRecovery,
        profit,
      };
    });

  const wins = entries
    .filter((e) => e.profit > 0)
    .sort(
      (a, b) =>
        b.profit - a.profit ||
        b.dateKey.localeCompare(a.dateKey) ||
        b.session.startedAt - a.session.startedAt
    )
    .map((e, idx) => ({ ...e, rank: idx + 1 }));

  const losses = entries
    .filter((e) => e.profit < 0)
    .sort(
      (a, b) =>
        a.profit - b.profit ||
        b.dateKey.localeCompare(a.dateKey) ||
        b.session.startedAt - a.session.startedAt
    )
    .map((e, idx) => ({ ...e, rank: idx + 1 }));

  return { wins, losses };
}

export function buildDayProfitRankings(
  days: EffectiveDayResult[],
  basis: ProfitBasis = 'personal'
): {
  wins: RankedDayEntry[];
  losses: RankedDayEntry[];
} {
  const entries: Omit<RankedDayEntry, 'rank'>[] = [];

  for (const d of days) {
    const validSessions = d.playSessions.filter((s) => isMachineNameSet(s.machineName));
    if (validSessions.length === 0) continue;

    const uniqueMachines = Array.from(new Set(validSessions.map((s) => s.machineName.trim())));
    const leadMachineNames =
      uniqueMachines.length <= 2
        ? uniqueMachines.join(' / ')
        : `${uniqueMachines.slice(0, 2).join(' / ')} ほか`;

    let profit: number;
    let investment: number;
    let recovery: number;
    if (validSessions.length === d.playSessions.length) {
      const m = getDayMetricsForBasis(d, basis);
      profit = m.profit;
      investment = m.investment;
      recovery = m.recovery;
    } else {
      const personalProfit = validSessions.reduce(
        (sum, s) => sum + getSessionPersonalProfit(s),
        0
      );
      investment = validSessions.reduce((sum, s) => sum + s.myInvestment, 0);
      profit = basis === 'personal' ? personalProfit : personalProfit + d.transferAmount;
      recovery = investment + profit;
    }

    entries.push({
      dateKey: d.dateKey,
      playCount: validSessions.length,
      isGroupDay: d.isGroupDay,
      leadMachineNames,
      investment,
      recovery,
      profit,
    });
  }

  const wins = entries
    .filter((e) => e.profit > 0)
    .sort((a, b) => b.profit - a.profit || b.dateKey.localeCompare(a.dateKey))
    .map((e, idx) => ({ ...e, rank: idx + 1 }));

  const losses = entries
    .filter((e) => e.profit < 0)
    .sort((a, b) => a.profit - b.profit || b.dateKey.localeCompare(a.dateKey))
    .map((e, idx) => ({ ...e, rank: idx + 1 }));

  return { wins, losses };
}

export function buildBreakdownRankings(
  items: BreakdownItem[],
  options?: { excludeUnsetMachine?: boolean }
): {
  wins: RankedBreakdownEntry[];
  losses: RankedBreakdownEntry[];
} {
  const targetItems = options?.excludeUnsetMachine
    ? items.filter((i) => isMachineNameSet(i.label))
    : items;

  const wins = targetItems
    .filter((i) => i.count > 0 && i.profit > 0)
    .sort((a, b) => b.profit - a.profit || b.count - a.count)
    .map((item, idx) => ({ rank: idx + 1, item }));

  const losses = targetItems
    .filter((i) => i.count > 0 && i.profit < 0)
    .sort((a, b) => a.profit - b.profit || b.count - a.count)
    .map((item, idx) => ({ rank: idx + 1, item }));

  return { wins, losses };
}
