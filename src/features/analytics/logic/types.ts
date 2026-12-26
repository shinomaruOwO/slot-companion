import type { PlayStyle } from '../../../db/types';

export type AnalyticsScope = 'month' | 'range' | 'year' | 'all';
export type PlayStyleFilter = 'all' | PlayStyle;
export type ProfitBasis = 'personal' | 'settled';
export type BreakdownMediaFilter = 'all' | 'slot' | 'pachinko';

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
