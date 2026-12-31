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

/**
 * 編集画面・手動登録画面で持ち込みメダル／次台移動／貯メダル預入を考慮した台単体収支を算出する
 */
export function calcEditableSessionNetProfit(params: {
  myInvestment: number;
  myRecovery: number;
  carryInMedals?: number | null;
  recoveryMedals?: number | null;
  carriedOutToNext?: boolean;
  storedOutMedals?: number | null;
  exchangeMedalsPerThousand: number;
}): number {
  const carryIn = Math.max(0, Math.round(params.carryInMedals ?? 0));
  const storedOut = Math.max(0, Math.round(params.storedOutMedals ?? 0));
  const carryOut =
    params.carriedOutToNext && params.recoveryMedals && params.recoveryMedals > 0
      ? Math.round(params.recoveryMedals)
      : 0;

  if (carryIn === 0 && storedOut === 0 && carryOut === 0) {
    return Math.round(params.myRecovery) - Math.round(params.myInvestment);
  }

  return calcSessionProfitWithMedals({
    cashInvestment: params.myInvestment,
    storedMedalInvestment: 0,
    carryInMedals: carryIn,
    cashRecovery: params.myRecovery,
    storedOutMedals: storedOut,
    carryOutMedals: carryOut,
    exchangeMedalsPerThousand: params.exchangeMedalsPerThousand,
  }).netProfit;
}

export function computeManualSessionPreview(params: {
  investmentText: string;
  recoveryText: string;
  medalsText: string;
  ratePer1000Text: string;
  roundUnit: RoundingUnit;
  carryInMedalsText?: string;
  carriedOutToNext?: boolean;
}): ManualSessionPreview {
  const myInvestment = parseNonNegativeInt(params.investmentText);
  const myRecovery = parseNonNegativeInt(params.recoveryText);
  const medals = parseNonNegativeInt(params.medalsText);
  const carryInMedals = params.carryInMedalsText
    ? parseNonNegativeInt(params.carryInMedalsText)
    : 0;
  const exchangeRate = parseExchangeRate(params.ratePer1000Text);
  const convertedMedalYen = convertMedalsToYen(medals, exchangeRate, params.roundUnit);
  const netProfit = calcEditableSessionNetProfit({
    myInvestment,
    myRecovery,
    carryInMedals,
    recoveryMedals: medals > 0 ? medals : null,
    carriedOutToNext: Boolean(params.carriedOutToNext),
    exchangeMedalsPerThousand: exchangeRate,
  });
  return {
    myInvestment,
    myRecovery,
    netProfit,
    exchangeRate,
    convertedMedalYen,
  };
}

export interface PooledGroupMemberInput {
  id: string;
  memberId?: string;
  name: string;
  investment: number;
}

export interface PooledGroupSettlementResult {
  headcount: number;
  groupTotalInvestment: number;
  totalPoolRecovery: number;
  groupTotalProfit: number;
  perPersonProfit: number;
  /** 実際の現金やり取り（プラス: 自分が受け取る / マイナス: 自分が渡す） */
  actualCashTransferAmount: number;
  /** 日収支データ上の調整額（perPersonProfit - myRawProfit） */
  ledgerTransferAmount: number;
  /** detailed 形式で整合保存できるか（myRawProfit と一括換金時の自分手元収支が一致するか） */
  canSaveAsDetailed: boolean;
  resolvedMembers: GroupMemberResult[];
}

/**
 * 一括換金（共同財布）ノリ打ち精算を算出する
 * - 全員の投資額合計と、まとめて換金した合計回収額から1人あたり収支を確定
 * - 誰が一括換金したか（collector = 'me' または メンバーID）に応じて現金の受け渡し額を算出
 */
export function calcPooledGroupSettlement(params: {
  myTotalInvestment: number;
  myRawProfit: number;
  members: PooledGroupMemberInput[];
  totalPoolRecovery: number;
  collector: 'me' | string;
}): PooledGroupSettlementResult {
  const myInv = Math.max(0, Math.round(params.myTotalInvestment));
  const poolRec = Math.max(0, Math.round(params.totalPoolRecovery));
  const safeMembers = params.members.map((m) => ({
    ...m,
    investment: Math.max(0, Math.round(m.investment)),
  }));
  const headcount = 1 + safeMembers.length;
  const membersInv = safeMembers.reduce((sum, m) => sum + m.investment, 0);
  const groupTotalInvestment = myInv + membersInv;
  const groupTotalProfit = poolRec - groupTotalInvestment;
  const perPersonProfit = Math.round(groupTotalProfit / headcount);

  const collectorIsMember =
    params.collector !== 'me' && safeMembers.some((m) => m.id === params.collector);
  const actualMyHandProfit = collectorIsMember ? -myInv : poolRec - myInv;
  const actualCashTransferAmount = perPersonProfit - actualMyHandProfit;
  const ledgerTransferAmount = perPersonProfit - params.myRawProfit;

  const resolvedMembers: GroupMemberResult[] = safeMembers.map((m) => ({
    id: m.id,
    ...(m.memberId ? { memberId: m.memberId } : {}),
    name: m.name,
    netProfit: collectorIsMember && m.id === params.collector ? poolRec - m.investment : -m.investment,
  }));

  const canSaveAsDetailed = Math.round(params.myRawProfit) === Math.round(actualMyHandProfit);

  return {
    headcount,
    groupTotalInvestment,
    totalPoolRecovery: poolRec,
    groupTotalProfit,
    perPersonProfit,
    actualCashTransferAmount,
    ledgerTransferAmount,
    canSaveAsDetailed,
    resolvedMembers,
  };
}

/**
 * 回収／持ち玉枚数が入力されているのに、換金・貯メダル預入・台移動のいずれにも反映されていない状態かを判定する
 */
export function hasUnresolvedRecoveryMedals(params: {
  recoveryMedals: number | null | undefined;
  myRecovery: number;
  storedOutMedals?: number | null;
  carriedOutToNext?: boolean;
}): boolean {
  const recMedals = Math.max(0, Math.round(params.recoveryMedals ?? 0));
  const storedOut = Math.max(0, Math.round(params.storedOutMedals ?? 0));
  const cashRec = Math.max(0, Math.round(params.myRecovery));
  return recMedals > 0 && cashRec === 0 && storedOut === 0 && !params.carriedOutToNext;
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
  /** 持込メダルのうち台へ移した投資枚数（未指定時は null） */
  carryInUsedMedals: number | null;
  /** カード上に残った未使用持込枚数 */
  unusedCarryInMedals: number;
  /** この台へ新規投入した枚数（現金分＋貯メダル分） */
  newInputMedals: number;
  /** 持込＋新規投入の合計枚数 */
  totalInMedals: number;
  /** この台で実際に使った投資枚数（持込使用分＋新規投入。持込使用未指定時は totalInMedals） */
  machineInvestMedals: number;
  /** この台で獲得した出玉枚数（最終持ち玉 − 未使用持込） */
  machineWonMedals: number | null;
  /** この台の差枚（最終持ち玉 − 総投入枚数 ＝ 獲得 − 投資） */
  diffMedals: number | null;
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
  carryInUsedMedals?: number | null;
  loanMedalsPerPush?: number;
}): FinishSessionPreview {
  const cashInvestment = parseNonNegativeInt(params.cashInvestText);
  const storedMedalInvestment = parseNonNegativeInt(params.storedInvestMedalsText);
  const myRecovery = parseNonNegativeInt(params.recoveryText);
  const storedOutMedals = parseNonNegativeInt(params.storedOutMedalsText);
  const parsedMedals = parseOptionalNonNegativeInt(params.medalsText);
  const exchangeRate = parseExchangeRate(params.ratePer1000Text);
  const loanMedals =
    params.loanMedalsPerPush && Number.isFinite(params.loanMedalsPerPush) && params.loanMedalsPerPush > 0
      ? params.loanMedalsPerPush
      : 50;

  const carryIn = Math.max(0, Math.round(params.carryInMedals ?? 0));
  const isCarryOutCandidate = hasUnresolvedRecoveryMedals({
    recoveryMedals: parsedMedals,
    myRecovery,
    storedOutMedals,
    carriedOutToNext: false,
  });

  const normalProfitResult = calcSessionProfitWithMedals({
    cashInvestment,
    storedMedalInvestment,
    carryInMedals: carryIn,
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
          carryInMedals: carryIn,
          cashRecovery: 0,
          storedOutMedals: 0,
          carryOutMedals: parsedMedals,
          exchangeMedalsPerThousand: exchangeRate,
        }).netProfit
      : normalProfitResult.netProfit;

  const convertedMedalYen = convertMedalsToYen(parsedMedals ?? 0, exchangeRate, params.roundUnit);

  const cashInMedals = cashInvestment > 0 ? Math.round((cashInvestment / 1000) * loanMedals) : 0;
  const newInputMedals = cashInMedals + storedMedalInvestment;
  const totalInMedals = carryIn + newInputMedals;

  const hasCarryUsed =
    carryIn > 0 &&
    params.carryInUsedMedals !== null &&
    params.carryInUsedMedals !== undefined &&
    Number.isFinite(params.carryInUsedMedals);
  let carryInUsedMedals: number | null = hasCarryUsed
    ? Math.min(carryIn, Math.max(0, Math.round(params.carryInUsedMedals as number)))
    : null;
  if (carryInUsedMedals !== null && parsedMedals !== null) {
    const minUsedFromOut = Math.max(0, carryIn - parsedMedals);
    if (minUsedFromOut > carryInUsedMedals) {
      carryInUsedMedals = Math.min(carryIn, minUsedFromOut);
    }
  }
  const unusedCarryInMedals =
    carryInUsedMedals !== null ? Math.max(0, carryIn - carryInUsedMedals) : 0;
  const machineInvestMedals =
    carryInUsedMedals !== null ? carryInUsedMedals + newInputMedals : totalInMedals;
  const machineWonMedals =
    parsedMedals !== null
      ? carryInUsedMedals !== null
        ? Math.max(0, parsedMedals - unusedCarryInMedals)
        : parsedMedals
      : null;
  const diffMedals = parsedMedals !== null ? parsedMedals - totalInMedals : null;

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
    carryInUsedMedals,
    unusedCarryInMedals,
    newInputMedals,
    totalInMedals,
    machineInvestMedals,
    machineWonMedals,
    diffMedals,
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
  /** 持ち込みメダル・台移動・貯メダル預入を考慮した台単体収支（省略時は myRecovery - myInvestment） */
  soloNetProfit?: number;
  /** playStyle === 'group' でも日単位ノリ打ち用（台ごとの個別精算を持たない）場合 true */
  useDayGroupSettlementOnly?: boolean;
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
  const baseProfit =
    params.soloNetProfit !== undefined ? params.soloNetProfit : params.myRecovery - params.myInvestment;

  if (params.playStyle !== 'group' || params.useDayGroupSettlementOnly) {
    return {
      groupSettlement: null,
      finalNetProfit: baseProfit,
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
