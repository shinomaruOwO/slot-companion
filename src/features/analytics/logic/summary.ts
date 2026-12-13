import type { DayGroupSettlement, SessionRecord } from '../../../db/types';
import {
  groupSessionsByEffectiveDay,
  type EffectiveDayResult,
} from '../../session/calculations';
import { getScopeDatePredicate } from './dateScope';
import type {
  AnalyticsScopeParams,
  AnalyticsSummary,
  PlayStyleFilter,
  ProfitBasis,
} from './types';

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

  const safeTotalRecovery = Math.max(0, totalRecovery);
  const activeDays = days.length;
  const winRate = count > 0 ? Math.round((wins / count) * 100) : 0;
  const dayWinRate = activeDays > 0 ? Math.round((dayWins / activeDays) * 100) : 0;
  const returnRate =
    totalInvestment > 0 ? Math.round((safeTotalRecovery / totalInvestment) * 1000) / 10 : null;

  return {
    totalProfit,
    personalTotalProfit,
    settledTotalProfit,
    totalRawPlayProfit: personalTotalProfit,
    totalTransferAmount,
    totalInvestment,
    totalRecovery: safeTotalRecovery,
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
