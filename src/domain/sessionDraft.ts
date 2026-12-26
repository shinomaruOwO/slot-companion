import type { GroupMemberResult, GroupSettlement, HallSnapshot, PlayStyle, SessionRecord } from '../db/types';
import { calcSessionProfitWithMedals, convertMedalsToYen } from './calculations';
import { SESSION_FORM_POLICY } from './policies';

export type RoundingUnit = 500 | 100;

export type GroupEditMode = 'detailed' | 'rough_total' | 'rough_mine';

export function parseNonNegativeInt(text: string): number {
  const digits = text.replace(/[^\d]/g, '');
  if (!digits) return 0;
  return Number.parseInt(digits, 10) || 0;
}

export function parseOptionalNonNegativeInt(text: string): number | null {
  const digits = text.replace(/[^\d]/g, '');
  if (!digits) return null;
  return Number.parseInt(digits, 10) || 0;
}

export function parseExchangeRate(
  text: string,
  fallback: number = SESSION_FORM_POLICY.defaultExchangeMedalsPer1000Yen
): number {
  const n = Number.parseFloat(text.trim());
  if (!Number.isFinite(n) || n <= 0) {
    return fallback;
  }
  return n;
}

export function buildUnsetHallSnapshot(): HallSnapshot {
  return {
    name: '店舗未設定',
    exchangeRateType: 'none',
    loanMedals: null,
    exchangeMedals: null,
    exchangeRateLabel: '',
    replayMemo: '',
  };
}

/**
 * 指定日（targetDateKey）のデフォルト店舗IDを解決する。
 * 1. 同日の完了済み実戦のうち最新に打った有効店舗
 * 2. 全期間の完了済み実戦のうち最新に打った有効店舗
 * 3. いずれも無ければ 'none'
 */
export function resolveDefaultHallIdForDate(
  sessions: readonly Pick<SessionRecord, 'status' | 'dateKey' | 'startedAt' | 'hallId'>[],
  hallIds: ReadonlySet<string>,
  targetDateKey: string
): string {
  const completed = sessions
    .filter((s) => s.status === 'completed' && Boolean(s.hallId))
    .sort((a, b) => b.startedAt - a.startedAt);

  const sameDay = completed.find(
    (s) => s.dateKey === targetDateKey && s.hallId !== null && hallIds.has(s.hallId)
  );
  if (sameDay?.hallId) {
    return sameDay.hallId;
  }

  const latest = completed.find((s) => s.hallId !== null && hallIds.has(s.hallId));
  if (latest?.hallId) {
    return latest.hallId;
  }

  return 'none';
}

export interface ManualSessionPreview {
  myInvestment: number;
  myRecovery: number;
  netProfit: number;
  exchangeRate: number;
  convertedMedalYen: number;
}

export function computeManualSessionPreview(params: {
  investmentText: string;
  recoveryText: string;
  medalsText: string;
  ratePer1000Text: string;
  roundUnit: RoundingUnit;
}): ManualSessionPreview {
  const myInvestment = parseNonNegativeInt(params.investmentText);
  const myRecovery = parseNonNegativeInt(params.recoveryText);
  const medals = parseNonNegativeInt(params.medalsText);
  const exchangeRate = parseExchangeRate(params.ratePer1000Text);
  const convertedMedalYen = convertMedalsToYen(medals, exchangeRate, params.roundUnit);
  return {
    myInvestment,
    myRecovery,
    netProfit: myRecovery - myInvestment,
    exchangeRate,
    convertedMedalYen,
  };
}

export interface FinishSessionPreview {
  cashInvestment: number;
  storedMedalInvestment: number;
  myRecovery: number;
  storedOutMedals: number;
  parsedMedals: number | null;
  exchangeRate: number;
  isCarryOutCandidate: boolean;
  normalProfitResult: ReturnType<typeof calcSessionProfitWithMedals>;
  carryOutNetProfit: number;
  convertedMedalYen: number;
}

export function computeFinishSessionPreview(params: {
  cashInvestText: string;
  storedInvestMedalsText: string;
  recoveryText: string;
  storedOutMedalsText: string;
  medalsText: string;
  ratePer1000Text: string;
  roundUnit: RoundingUnit;
  carryInMedals: number | null;
}): FinishSessionPreview {
  const cashInvestment = parseNonNegativeInt(params.cashInvestText);
  const storedMedalInvestment = parseNonNegativeInt(params.storedInvestMedalsText);
  const myRecovery = parseNonNegativeInt(params.recoveryText);
  const storedOutMedals = parseNonNegativeInt(params.storedOutMedalsText);
  const parsedMedals = parseOptionalNonNegativeInt(params.medalsText);
  const exchangeRate = parseExchangeRate(params.ratePer1000Text);

  const isCarryOutCandidate =
    parsedMedals !== null && parsedMedals > 0 && myRecovery === 0 && storedOutMedals === 0;

  const normalProfitResult = calcSessionProfitWithMedals({
    cashInvestment,
    storedMedalInvestment,
    carryInMedals: params.carryInMedals ?? 0,
    cashRecovery: myRecovery,
    storedOutMedals,
    carryOutMedals: 0,
    exchangeMedalsPerThousand: exchangeRate,
  });

  const carryOutNetProfit =
    isCarryOutCandidate && parsedMedals !== null
      ? calcSessionProfitWithMedals({
          cashInvestment,
          storedMedalInvestment,
          carryInMedals: params.carryInMedals ?? 0,
          cashRecovery: 0,
          storedOutMedals: 0,
          carryOutMedals: parsedMedals,
          exchangeMedalsPerThousand: exchangeRate,
        }).netProfit
      : normalProfitResult.netProfit;

  const convertedMedalYen = convertMedalsToYen(parsedMedals ?? 0, exchangeRate, params.roundUnit);

  return {
    cashInvestment,
    storedMedalInvestment,
    myRecovery,
    storedOutMedals,
    parsedMedals,
    exchangeRate,
    isCarryOutCandidate,
    normalProfitResult,
    carryOutNetProfit,
    convertedMedalYen,
  };
}

export interface EditedSessionSettlementResult {
  groupSettlement: GroupSettlement | null;
  finalNetProfit: number;
  finalRecovery: number;
}

export function resolveEditedSessionSettlement(params: {
  playStyle: PlayStyle;
  groupMode: GroupEditMode;
  myInvestment: number;
  myRecovery: number;
  detailedCalc: {
    parsedMembers: GroupMemberResult[];
    groupTotalProfit: number;
    perPersonProfit: number;
    myTransferAmount: number;
  };
  roughTotalCalc: {
    groupTotalProfit: number;
    headcount: number;
    perPersonProfit: number;
  };
  roughMineProfit: number;
}): EditedSessionSettlementResult {
  if (params.playStyle !== 'group') {
    return {
      groupSettlement: null,
      finalNetProfit: params.myRecovery - params.myInvestment,
      finalRecovery: params.myRecovery,
    };
  }

  if (params.groupMode === 'detailed') {
    return {
      groupSettlement: {
        mode: 'detailed',
        members: params.detailedCalc.parsedMembers,
        groupTotalProfit: params.detailedCalc.groupTotalProfit,
        perPersonProfit: params.detailedCalc.perPersonProfit,
        myTransferAmount: params.detailedCalc.myTransferAmount,
      },
      finalNetProfit: params.detailedCalc.perPersonProfit,
      finalRecovery: params.myRecovery,
    };
  }

  if (params.groupMode === 'rough_total') {
    const finalNetProfit = params.roughTotalCalc.perPersonProfit;
    return {
      groupSettlement: {
        mode: 'rough_total',
        groupTotalProfit: params.roughTotalCalc.groupTotalProfit,
        headcount: params.roughTotalCalc.headcount,
        perPersonProfit: params.roughTotalCalc.perPersonProfit,
      },
      finalNetProfit,
      finalRecovery: Math.max(0, params.myInvestment + finalNetProfit),
    };
  }

  const finalNetProfit = params.roughMineProfit;
  return {
    groupSettlement: {
      mode: 'rough_mine',
      myFinalProfit: params.roughMineProfit,
    },
    finalNetProfit,
    finalRecovery: Math.max(0, params.myInvestment + finalNetProfit),
  };
}
