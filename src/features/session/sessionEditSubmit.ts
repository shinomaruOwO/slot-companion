import { buildHallSnapshotFromPreset } from '../../db/normalize';
import {
  createHallPreset,
  saveSessionCounterPayload,
  updateCompletedSession,
} from '../../db/repositories';
import type {
  ConfirmedSettingTag,
  EstimatedSetting,
  GroupMemberResult,
  HallPreset,
  HitLogEntry,
  MachineCategory,
  PlayStyle,
  SessionCounterItem,
  SessionCounterPayload,
  SessionRecord,
} from '../../db/types';
import {
  buildUnsetHallSnapshot,
  calcEditableSessionNetProfit,
  resolveEditedSessionSettlement,
} from '../../domain/sessionDraft';
import { resolveExchangeMedalsPerThousandValue } from '../../domain/calculations';
import type { ExchangeRateDraft } from './SessionEditBasicSection';
import type { GroupEditMode, MemberDraft } from './SessionEditFinanceSection';
import { parseNonNegativeInt, parseOptionalNonNegativeInt } from './formParsers';

export function serializeCounterState(items: readonly SessionCounterItem[]): string {
  return JSON.stringify(items.map((i) => [i.defId, i.label, i.kind, i.count, i.hits]));
}

export function serializeHitLogs(logs: readonly HitLogEntry[]): string {
  return JSON.stringify(logs.map((h) => [h.id, h.games, h.hitType, h.trigger, h.medals, h.memo]));
}

export function serializeMembers(list: readonly MemberDraft[]): string {
  return JSON.stringify(list.map((m) => [m.id, m.memberId ?? '', m.name, m.sign, m.amountText]));
}

export async function createQuickHallFromEdit(params: {
  name: string;
  rateDraft: ExchangeRateDraft;
  replayMemo: string;
}): Promise<HallPreset> {
  const parseMedal = (raw: string): number | null => {
    const n = Number.parseFloat(raw.trim());
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const loanMedals = parseMedal(params.rateDraft.loanText);
  const exchangeMedals =
    params.rateDraft.type === 'equal' ? loanMedals : parseMedal(params.rateDraft.exchangeText);
  return createHallPreset({
    name: params.name,
    exchangeRateType: params.rateDraft.type,
    loanMedals,
    exchangeMedals,
    replayMemo: params.replayMemo,
  });
}

export async function submitCompletedSessionEdit(params: {
  session: SessionRecord;
  savedCounterPayload: SessionCounterPayload | null;
  halls: readonly HallPreset[];
  dateKey: string;
  hallId: string;
  isEditGroupAdjustment: boolean;
  machineId: string | null;
  machineName: string;
  machineCategory: MachineCategory | undefined;
  playStyle: PlayStyle;
  groupMode: GroupEditMode;
  myInvestment: number;
  myRecovery: number;
  carryInMedalsText: string;
  carryInUsedMedalsText?: string;
  recoveryMedalsText: string;
  carriedOutToNext: boolean;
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
  confirmedSetting: ConfirmedSettingTag | null;
  estimatedSetting: EstimatedSetting | null;
  memo: string;
  editTotalGamesText: string;
  editCounterItems: readonly SessionCounterItem[];
  editHitLogs: readonly HitLogEntry[];
}): Promise<void> {
  const { session, savedCounterPayload, halls } = params;

  let nextHallId = session.hallId;
  let nextSnapshot = session.hallSnapshot;
  if (params.isEditGroupAdjustment) {
    nextHallId = null;
    nextSnapshot = { name: '', exchangeRateLabel: '', replayMemo: '' };
  } else if (params.hallId === 'none') {
    nextHallId = null;
    nextSnapshot = buildUnsetHallSnapshot();
  } else if (params.hallId !== 'keep') {
    const found = halls.find((h) => h.id === params.hallId);
    if (found) {
      nextHallId = found.id;
      nextSnapshot = buildHallSnapshotFromPreset(found);
    }
  }

  const parsedCarryIn = parseOptionalNonNegativeInt(params.carryInMedalsText);
  const parsedCarryInUsed =
    params.carryInUsedMedalsText !== undefined
      ? parseOptionalNonNegativeInt(params.carryInUsedMedalsText)
      : session.carryInUsedMedals ?? null;
  const parsedRecoveryMedals = parseOptionalNonNegativeInt(params.recoveryMedalsText);
  const exchangeRate = resolveExchangeMedalsPerThousandValue(nextSnapshot);
  const soloNetProfit = calcEditableSessionNetProfit({
    myInvestment: params.myInvestment,
    myRecovery: params.myRecovery,
    carryInMedals: parsedCarryIn,
    recoveryMedals: parsedRecoveryMedals,
    carriedOutToNext: params.carriedOutToNext,
    storedOutMedals: session.storedOutMedals ?? null,
    exchangeMedalsPerThousand: exchangeRate,
  });

  const useDayGroupSettlementOnly =
    params.playStyle === 'group' && !session.groupSettlement && !params.isEditGroupAdjustment;

  const { groupSettlement, finalNetProfit, finalRecovery } = resolveEditedSessionSettlement({
    playStyle: params.playStyle,
    groupMode: params.groupMode,
    myInvestment: params.myInvestment,
    myRecovery: params.myRecovery,
    soloNetProfit,
    useDayGroupSettlementOnly,
    detailedCalc: params.detailedCalc,
    roughTotalCalc: params.roughTotalCalc,
    roughMineProfit: params.roughMineProfit,
  });

  await updateCompletedSession(session.id, {
    dateKey: params.dateKey || session.dateKey,
    hallId: nextHallId,
    hallSnapshot: nextSnapshot,
    machineId: params.machineId,
    machineName: params.machineName,
    machineCategory: params.machineCategory,
    playStyle: params.playStyle,
    myInvestment: params.myInvestment,
    myRecovery: finalRecovery,
    carryInMedals: parsedCarryIn,
    carryInUsedMedals: parsedCarryInUsed,
    recoveryMedals: parsedRecoveryMedals,
    carriedOutToNext: params.carriedOutToNext,
    groupSettlement,
    netProfit: finalNetProfit,
    confirmedSetting: params.confirmedSetting,
    estimatedSetting: params.estimatedSetting,
    memo: params.memo,
  });

  const parsedGames =
    params.editTotalGamesText.trim() === ''
      ? null
      : parseNonNegativeInt(params.editTotalGamesText);
  const cleanedHitLogs = params.editHitLogs
    .map((h) => ({
      ...h,
      hitType: h.hitType.trim(),
      trigger: h.trigger.trim(),
      memo: h.memo.trim(),
    }))
    .filter((h) => h.games !== null || h.hitType || h.trigger || h.memo);
  const hasAnyCounterInput =
    parsedGames !== null ||
    params.editCounterItems.length > 0 ||
    cleanedHitLogs.length > 0 ||
    Boolean(savedCounterPayload);
  if (hasAnyCounterInput) {
    const prevStart = savedCounterPayload?.startGames ?? null;
    const nextCurrent =
      parsedGames !== null
        ? prevStart !== null
          ? prevStart + parsedGames
          : savedCounterPayload?.totalGames === parsedGames
            ? (savedCounterPayload?.currentGames ?? null)
            : parsedGames
        : null;
    await saveSessionCounterPayload(session.id, {
      totalGames: parsedGames,
      startGames: parsedGames !== null ? prevStart : null,
      currentGames: nextCurrent,
      items: params.editCounterItems.map((i) => ({
        ...i,
        count: Math.max(0, i.count),
        hits: i.kind === 'rate' ? Math.min(Math.max(0, i.hits), Math.max(0, i.count)) : 0,
      })),
      hitLogs: cleanedHitLogs,
    });
  }
}
