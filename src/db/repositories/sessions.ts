import { db, createId } from '../database';
import {
  buildHallSnapshotFromPreset,
  canonicalizeHallName,
  canonicalizeMachineName,
  normalizeCompareKey,
  normalizeExchangeRateFields,
} from '../normalize';
import { recordTombstone } from '../syncMerge';
import { scheduleAutoRepoSync } from '../cloudSyncScheduler';
import type {
  ConfirmedSettingTag,
  EstimatedSetting,
  GroupSettlement,
  HallSnapshot,
  InvestmentSource,
  MachineCategory,
  PlayStyle,
  SessionRecord,
} from '../types';
import {
  calcMedalsExactYen,
  calcSessionProfitWithMedals,
  resolveExchangeMedalsPerThousandValue,
  toDateKey,
} from '../../domain/calculations';
import { adjustHallStoredMedals } from './halls';

async function resolveSessionHallAndMachine(input: {
  hallId: string | null;
  hallSnapshot: HallSnapshot;
  machineId?: string | null;
  machineName: string;
  machineCategory?: MachineCategory;
}): Promise<{
  hallId: string | null;
  hallSnapshot: HallSnapshot;
  machineId: string | null;
  machineName: string;
  machineCategory?: MachineCategory;
}> {
  const [halls, machines] = await Promise.all([db.halls.toArray(), db.machines.toArray()]);

  const rawHallName = input.hallSnapshot.name?.trim() ?? '';
  const isUnsetHall = !rawHallName || rawHallName === '店舗未設定';
  const canonicalSnapHall = isUnsetHall ? rawHallName : canonicalizeHallName(rawHallName);
  const matchedHall =
    (input.hallId ? halls.find((h) => h.id === input.hallId) : undefined) ??
    (!isUnsetHall
      ? halls.find(
          (h) =>
            normalizeCompareKey(canonicalizeHallName(h.name)) ===
            normalizeCompareKey(canonicalSnapHall)
        )
      : undefined);

  let hallId: string | null = null;
  let hallSnapshot: HallSnapshot;
  if (matchedHall) {
    hallId = matchedHall.id;
    hallSnapshot = buildHallSnapshotFromPreset(matchedHall);
  } else if (isUnsetHall) {
    hallSnapshot = {
      name: rawHallName || '店舗未設定',
      exchangeRateType: 'none',
      loanMedals: null,
      exchangeMedals: null,
      exchangeRateLabel: '',
      replayMemo: '',
    };
  } else {
    const rate = normalizeExchangeRateFields(input.hallSnapshot);
    hallSnapshot = {
      name: canonicalSnapHall,
      exchangeRateType: rate.exchangeRateType,
      loanMedals: rate.loanMedals,
      exchangeMedals: rate.exchangeMedals,
      exchangeRateLabel: rate.exchangeRateLabel,
      replayMemo: input.hallSnapshot.replayMemo?.trim() ?? '',
    };
  }

  const canonicalMachine = canonicalizeMachineName(input.machineName) || input.machineName.trim();
  const canonicalMachineKey = normalizeCompareKey(canonicalMachine);
  const byId = input.machineId ? machines.find((m) => m.id === input.machineId) : undefined;
  const byIdMatchesName =
    byId !== undefined &&
    (!canonicalMachineKey ||
      normalizeCompareKey(canonicalizeMachineName(byId.name)) === canonicalMachineKey);
  const matchedMachine =
    (byIdMatchesName ? byId : undefined) ??
    machines.find(
      (m) => normalizeCompareKey(canonicalizeMachineName(m.name)) === canonicalMachineKey
    );

  return {
    hallId,
    hallSnapshot,
    machineId: matchedMachine ? matchedMachine.id : null,
    machineName: matchedMachine ? matchedMachine.name : canonicalMachine,
    machineCategory: matchedMachine?.category ?? input.machineCategory,
  };
}

function normalizeOptionalMedals(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  const rounded = Math.max(0, Math.round(value));
  return rounded;
}

function normalizeCarryInUsedMedals(
  carryInMedals: number | null | undefined,
  carryInUsedMedals: number | null | undefined
): number | null {
  const carryIn = normalizeOptionalMedals(carryInMedals);
  if (carryIn === null || carryIn <= 0) return null;
  const used = normalizeOptionalMedals(carryInUsedMedals);
  if (used === null) return null;
  return Math.min(carryIn, used);
}

function buildCarryOutUpdatePatch(
  existing: SessionRecord,
  nextMedals: number,
  now: number
): Partial<SessionRecord> {
  const exchangeRate = resolveExchangeMedalsPerThousandValue(existing.hallSnapshot);
  const storedIn = Math.max(0, Math.round(existing.storedMedalInvestment ?? 0));
  const storedInYen = calcMedalsExactYen(storedIn, exchangeRate);
  const cashInv =
    typeof existing.cashInvestment === 'number' && Number.isFinite(existing.cashInvestment)
      ? Math.max(0, Math.round(existing.cashInvestment))
      : Math.max(0, existing.myInvestment - storedInYen);
  const profitResult = calcSessionProfitWithMedals({
    cashInvestment: cashInv,
    storedMedalInvestment: storedIn,
    carryInMedals: existing.carryInMedals ?? 0,
    cashRecovery: 0,
    storedOutMedals: 0,
    carryOutMedals: nextMedals,
    exchangeMedalsPerThousand: exchangeRate,
  });
  return {
    myRecovery: 0,
    recoveryMedals: nextMedals,
    storedOutMedals: null,
    carriedOutToNext: nextMedals > 0,
    netProfit: profitResult.netProfit,
    updatedAt: now,
  };
}

export async function startNewSession(input: {
  hallId: string | null;
  hallSnapshot: HallSnapshot;
  machineId?: string | null;
  machineName: string;
  machineCategory?: MachineCategory;
  playStyle: PlayStyle;
  dateKey?: string;
  carryInMedals?: number | null;
  syncPrevCarryOutSessionId?: string | null;
}): Promise<SessionRecord> {
  const now = Date.now();
  const resolved = await resolveSessionHallAndMachine(input);
  const carryIn = normalizeOptionalMedals(input.carryInMedals);
  const effectiveCarryIn = carryIn !== null && carryIn > 0 ? carryIn : null;
  const session: SessionRecord = {
    id: createId(),
    status: 'active',
    dateKey: input.dateKey ?? toDateKey(new Date(now)),
    startedAt: now,
    endedAt: null,
    hallId: resolved.hallId,
    hallSnapshot: resolved.hallSnapshot,
    machineId: resolved.machineId,
    machineName: resolved.machineName,
    ...(resolved.machineCategory ? { machineCategory: resolved.machineCategory } : {}),
    playStyle: input.playStyle,
    myInvestment: 0,
    investmentLogs: [],
    myRecovery: 0,
    ...(effectiveCarryIn !== null
      ? { carryInMedals: effectiveCarryIn, recoveryMedals: effectiveCarryIn }
      : {}),
    groupSettlement: null,
    netProfit: 0,
    memo: '',
    createdAt: now,
    updatedAt: now,
  };
  let syncedPrev = false;
  await db.transaction('rw', db.sessions, async () => {
    if (input.syncPrevCarryOutSessionId && effectiveCarryIn !== null) {
      const prev = await db.sessions.get(input.syncPrevCarryOutSessionId);
      if (prev && prev.status === 'completed') {
        await db.sessions.update(prev.id, buildCarryOutUpdatePatch(prev, effectiveCarryIn, now));
        syncedPrev = true;
      }
    }
    await db.sessions.add(session);
  });
  if (syncedPrev) {
    scheduleAutoRepoSync();
  }
  return session;
}

export async function updateSessionMedals(
  sessionId: string,
  recoveryMedals: number | null
): Promise<void> {
  const normalized = normalizeOptionalMedals(recoveryMedals);
  await db.sessions.update(sessionId, {
    recoveryMedals: normalized,
    updatedAt: Date.now(),
  });
}

/**
 * 進行中セッションの持込メダル・使用持込枚数を更新し、必要に応じ同日直前台の台移動枚数も連動同期する
 */
export async function updateSessionCarryIn(
  sessionId: string,
  input: {
    carryInMedals: number | null;
    carryInUsedMedals?: number | null;
    syncPrevSessionId?: string | null;
  }
): Promise<void> {
  let syncedPrev = false;
  await db.transaction('rw', db.sessions, async () => {
    const current = await db.sessions.get(sessionId);
    if (!current) return;
    const now = Date.now();
    const rawCarryIn = normalizeOptionalMedals(input.carryInMedals);
    const nextCarryIn = rawCarryIn !== null && rawCarryIn > 0 ? rawCarryIn : null;
    const nextUsed =
      input.carryInUsedMedals !== undefined
        ? normalizeCarryInUsedMedals(nextCarryIn, input.carryInUsedMedals)
        : normalizeCarryInUsedMedals(nextCarryIn, current.carryInUsedMedals);

    const prevCarryIn = Math.max(0, Math.round(current.carryInMedals ?? 0));
    const prevUsed = Math.max(0, Math.round(current.carryInUsedMedals ?? 0));
    const nextUnused =
      nextCarryIn !== null ? Math.max(0, nextCarryIn - (nextUsed ?? 0)) : null;
    const prevUnused = Math.max(0, prevCarryIn - prevUsed);

    let nextRecoveryMedals = current.recoveryMedals;
    if (nextCarryIn !== null) {
      if (current.recoveryMedals === null || current.recoveryMedals === undefined) {
        nextRecoveryMedals = nextUnused;
      } else if (current.recoveryMedals === prevUnused) {
        nextRecoveryMedals = nextUnused;
      }
    }

    await db.sessions.update(sessionId, {
      carryInMedals: nextCarryIn,
      carryInUsedMedals: nextUsed,
      recoveryMedals: nextRecoveryMedals,
      updatedAt: now,
    });

    if (input.syncPrevSessionId && nextCarryIn !== null) {
      const prev = await db.sessions.get(input.syncPrevSessionId);
      if (prev && prev.status === 'completed') {
        await db.sessions.update(prev.id, buildCarryOutUpdatePatch(prev, nextCarryIn, now));
        syncedPrev = true;
      }
    }
  });
  if (syncedPrev) {
    scheduleAutoRepoSync();
  }
}

export type AdjustSessionInvestmentInput =
  | number
  | {
      source: InvestmentSource;
      pushes: number;
      loanMedals: number;
      exchangeMedals: number;
      /** source === 'carry' で残り全部など任意枚数を直接移す場合に使用 */
      exactMedals?: number;
    };

export async function adjustSessionInvestment(
  sessionId: string,
  deltaOrInput: AdjustSessionInvestmentInput
): Promise<{ actualMedals: number; remainingCarryMedals: number | null }> {
  let outcome: { actualMedals: number; remainingCarryMedals: number | null } = {
    actualMedals: 0,
    remainingCarryMedals: null,
  };
  await db.transaction('rw', db.sessions, async () => {
    const current = await db.sessions.get(sessionId);
    if (!current) return;

    let source: InvestmentSource = 'cash';
    let deltaYen = 0;
    let deltaMedals: number | undefined;

    if (typeof deltaOrInput === 'number') {
      deltaYen = deltaOrInput;
    } else {
      source = deltaOrInput.source;
      if (source === 'carry') {
        const carryIn = Math.max(0, Math.round(current.carryInMedals ?? 0));
        const currentUsed = Math.max(0, Math.round(current.carryInUsedMedals ?? 0));
        const remaining = Math.max(0, carryIn - currentUsed);
        const requested =
          deltaOrInput.exactMedals !== undefined
            ? Math.max(0, Math.round(deltaOrInput.exactMedals))
            : Math.round(Math.max(0, deltaOrInput.pushes) * deltaOrInput.loanMedals);
        const actualMedals = Math.min(remaining, requested);
        if (actualMedals <= 0) {
          outcome = { actualMedals: 0, remainingCarryMedals: remaining };
          return;
        }
        const nextUsed = currentUsed + actualMedals;
        const nextRemaining = Math.max(0, carryIn - nextUsed);
        const nextRecoveryMedals =
          current.recoveryMedals !== null && current.recoveryMedals !== undefined
            ? Math.max(0, current.recoveryMedals - actualMedals)
            : nextRemaining;
        const nextLogs = [
          ...current.investmentLogs,
          {
            id: createId(),
            amount: 0,
            source: 'carry' as const,
            medals: actualMedals,
            at: Date.now(),
          },
        ];
        await db.sessions.update(sessionId, {
          carryInUsedMedals: nextUsed,
          recoveryMedals: nextRecoveryMedals,
          investmentLogs: nextLogs,
          updatedAt: Date.now(),
        });
        outcome = { actualMedals, remainingCarryMedals: nextRemaining };
        return;
      }

      const pushes = Math.max(0, deltaOrInput.pushes);
      const medals = Math.round(pushes * deltaOrInput.loanMedals);
      deltaMedals = medals;
      deltaYen =
        source === 'stored'
          ? calcMedalsExactYen(medals, deltaOrInput.exchangeMedals)
          : Math.round(pushes * 1000);
    }

    const nextInvestment = Math.max(0, current.myInvestment + deltaYen);
    const actualDeltaYen = nextInvestment - current.myInvestment;
    if (actualDeltaYen === 0 && (!deltaMedals || deltaMedals === 0)) return;

    const currentCash = current.cashInvestment ?? current.myInvestment;
    const currentStoredMedals = current.storedMedalInvestment ?? 0;

    const nextCash =
      source === 'cash' ? Math.max(0, currentCash + actualDeltaYen) : currentCash;
    const nextStoredMedals =
      source === 'stored' && deltaMedals !== undefined
        ? Math.max(0, currentStoredMedals + deltaMedals)
        : currentStoredMedals;

    const nextLogs = [
      ...current.investmentLogs,
      {
        id: createId(),
        amount: actualDeltaYen,
        source,
        ...(deltaMedals !== undefined ? { medals: deltaMedals } : {}),
        at: Date.now(),
      },
    ];

    await db.sessions.update(sessionId, {
      myInvestment: nextInvestment,
      cashInvestment: nextCash,
      storedMedalInvestment: nextStoredMedals,
      investmentLogs: nextLogs,
      netProfit: current.status === 'active' ? -nextInvestment : current.netProfit,
      updatedAt: Date.now(),
    });
    outcome = { actualMedals: deltaMedals ?? 0, remainingCarryMedals: null };
  });
  return outcome;
}

/**
 * 直前の投資打刻を1回分取り消す（現金・貯メダル・持ち玉投資すべて対応）
 */
export async function undoLastSessionInvestment(
  sessionId: string
): Promise<{ amount: number; source: InvestmentSource; medals: number }> {
  let result: { amount: number; source: InvestmentSource; medals: number } = {
    amount: 0,
    source: 'cash',
    medals: 0,
  };
  await db.transaction('rw', db.sessions, async () => {
    const current = await db.sessions.get(sessionId);
    if (
      !current ||
      (current.myInvestment <= 0 &&
        (current.storedMedalInvestment ?? 0) <= 0 &&
        (current.carryInUsedMedals ?? 0) <= 0)
    ) {
      return;
    }

    const logs = [...current.investmentLogs];
    if (logs.length > 0) {
      const last = logs[logs.length - 1];
      if (last && (last.amount > 0 || (last.medals ?? 0) > 0)) {
        logs.pop();
        const source: InvestmentSource = last.source ?? 'cash';
        if (source === 'carry') {
          const currentUsed = Math.max(0, Math.round(current.carryInUsedMedals ?? 0));
          const lastMedals = Math.max(0, Math.round(last.medals ?? 0));
          const nextUsed = Math.max(0, currentUsed - lastMedals);
          const undoneMedals = currentUsed - nextUsed;
          const nextRecoveryMedals =
            current.recoveryMedals !== null && current.recoveryMedals !== undefined
              ? current.recoveryMedals + undoneMedals
              : current.recoveryMedals;
          result = { amount: 0, source: 'carry', medals: undoneMedals };
          await db.sessions.update(sessionId, {
            carryInUsedMedals: nextUsed,
            recoveryMedals: nextRecoveryMedals,
            investmentLogs: logs,
            updatedAt: Date.now(),
          });
          return;
        }
        const nextInvestment = Math.max(0, current.myInvestment - last.amount);
        const undoneYen = current.myInvestment - nextInvestment;
        const currentCash = current.cashInvestment ?? current.myInvestment;
        const currentStoredMedals = current.storedMedalInvestment ?? 0;
        const lastMedals = last.medals ?? 0;
        const nextCash =
          source === 'cash' ? Math.max(0, currentCash - undoneYen) : currentCash;
        const nextStoredMedals =
          source === 'stored' ? Math.max(0, currentStoredMedals - lastMedals) : currentStoredMedals;
        const undoneMedals = currentStoredMedals - nextStoredMedals;

        result = { amount: undoneYen, source, medals: undoneMedals };
        await db.sessions.update(sessionId, {
          myInvestment: nextInvestment,
          cashInvestment: nextCash,
          storedMedalInvestment: nextStoredMedals,
          investmentLogs: logs,
          netProfit: current.status === 'active' ? -nextInvestment : current.netProfit,
          updatedAt: Date.now(),
        });
        return;
      }
    }

    const nextInvestment = Math.max(0, current.myInvestment - 1000);
    const undoneAmount = current.myInvestment - nextInvestment;
    if (undoneAmount <= 0) return;
    const currentCash = current.cashInvestment ?? current.myInvestment;
    result = { amount: undoneAmount, source: 'cash', medals: 0 };
    await db.sessions.update(sessionId, {
      myInvestment: nextInvestment,
      cashInvestment: Math.max(0, currentCash - undoneAmount),
      investmentLogs: [
        ...current.investmentLogs,
        { id: createId(), amount: -undoneAmount, source: 'cash', at: Date.now() },
      ],
      netProfit: current.status === 'active' ? -nextInvestment : current.netProfit,
      updatedAt: Date.now(),
    });
  });
  return result;
}

export async function updateActiveSessionMeta(
  sessionId: string,
  patch: Partial<
    Pick<
      SessionRecord,
      | 'hallId'
      | 'hallSnapshot'
      | 'machineId'
      | 'machineName'
      | 'machineCategory'
      | 'playStyle'
      | 'memo'
      | 'confirmedSetting'
      | 'estimatedSetting'
    >
  >
): Promise<void> {
  const nextPatch = { ...patch };
  if (typeof nextPatch.machineName === 'string') {
    const canonical =
      canonicalizeMachineName(nextPatch.machineName) || nextPatch.machineName.trim();
    const canonicalKey = normalizeCompareKey(canonical);
    const machines = await db.machines.toArray();
    const byId = nextPatch.machineId
      ? machines.find((m) => m.id === nextPatch.machineId)
      : undefined;
    const byIdMatchesName =
      byId !== undefined &&
      (!canonicalKey || normalizeCompareKey(canonicalizeMachineName(byId.name)) === canonicalKey);
    const matched =
      (byIdMatchesName ? byId : undefined) ??
      machines.find((m) => normalizeCompareKey(canonicalizeMachineName(m.name)) === canonicalKey);
    nextPatch.machineName = matched ? matched.name : canonical;
    nextPatch.machineId = matched ? matched.id : null;
    nextPatch.machineCategory = matched?.category ?? patch.machineCategory;
  }
  await db.sessions.update(sessionId, {
    ...nextPatch,
    updatedAt: Date.now(),
  });
}

export async function completeSession(
  sessionId: string,
  input: {
    myInvestment: number;
    cashInvestment?: number;
    storedMedalInvestment?: number;
    carryInUsedMedals?: number | null;
    myRecovery: number;
    recoveryMedals?: number | null;
    storedOutMedals?: number | null;
    carriedOutToNext?: boolean;
    playStyle: PlayStyle;
    groupSettlement: GroupSettlement | null;
    netProfit: number;
    confirmedSetting?: ConfirmedSettingTag | null;
    estimatedSetting?: EstimatedSetting | null;
    memo: string;
  }
): Promise<void> {
  const now = Date.now();
  const existing = await db.sessions.get(sessionId);
  const storedOut = normalizeOptionalMedals(input.storedOutMedals);
  const storedIn = Math.max(0, Math.round(input.storedMedalInvestment ?? existing?.storedMedalInvestment ?? 0));
  const cashInv =
    input.cashInvestment !== undefined
      ? Math.max(0, Math.round(input.cashInvestment))
      : existing?.cashInvestment;
  const carryInUsed =
    input.carryInUsedMedals !== undefined
      ? normalizeCarryInUsedMedals(existing?.carryInMedals, input.carryInUsedMedals)
      : normalizeCarryInUsedMedals(existing?.carryInMedals, existing?.carryInUsedMedals);

  await db.sessions.update(sessionId, {
    status: 'completed',
    endedAt: now,
    myInvestment: input.myInvestment,
    ...(cashInv !== undefined ? { cashInvestment: cashInv } : {}),
    ...(storedIn > 0 || existing?.storedMedalInvestment !== undefined
      ? { storedMedalInvestment: storedIn }
      : {}),
    ...(carryInUsed !== null || existing?.carryInUsedMedals !== undefined
      ? { carryInUsedMedals: carryInUsed }
      : {}),
    myRecovery: input.myRecovery,
    recoveryMedals: normalizeOptionalMedals(input.recoveryMedals),
    storedOutMedals: storedOut,
    carriedOutToNext: Boolean(input.carriedOutToNext),
    playStyle: input.playStyle,
    groupSettlement: input.groupSettlement,
    netProfit: input.netProfit,
    confirmedSetting: input.confirmedSetting ?? null,
    estimatedSetting: input.estimatedSetting ?? null,
    memo: input.memo.trim(),
    updatedAt: now,
  });

  if (existing?.hallId) {
    const deltaMedals = (storedOut ?? 0) - storedIn;
    if (deltaMedals !== 0) {
      await adjustHallStoredMedals(existing.hallId, deltaMedals);
    }
  }
  scheduleAutoRepoSync();
}

/**
 * 完了済みセッションを「次の台へ持ち玉移動（carriedOutToNext = true）」へ1タップ修復し、収支を再計算する
 */
export async function markSessionAsCarryOut(
  sessionId: string,
  carryOutMedals?: number | null
): Promise<void> {
  const existing = await db.sessions.get(sessionId);
  if (!existing) return;
  const nextMedals = Math.max(0, Math.round(carryOutMedals ?? existing.recoveryMedals ?? 0));
  if (nextMedals <= 0) return;

  const now = Date.now();
  const prevStoredOut = Math.max(0, Math.round(existing.storedOutMedals ?? 0));
  await db.sessions.update(sessionId, buildCarryOutUpdatePatch(existing, nextMedals, now));

  if (existing.hallId && prevStoredOut > 0) {
    await adjustHallStoredMedals(existing.hallId, -prevStoredOut);
  }
  scheduleAutoRepoSync();
}

/**
 * 持ちメダル移動（carriedOutToNext）でキープ中の完了済みセッションを、
 * 換金または貯メダル預入で最終確定する
 */
export async function settleCarryOutSession(
  sessionId: string,
  input: {
    myRecovery: number;
    recoveryMedals: number | null;
    storedOutMedals: number | null;
    exchangeMedalsPerThousand?: number;
  }
): Promise<void> {
  const existing = await db.sessions.get(sessionId);
  if (!existing) return;

  const now = Date.now();
  const prevStoredOut = Math.max(0, Math.round(existing.storedOutMedals ?? 0));
  const nextStoredOut = normalizeOptionalMedals(input.storedOutMedals) ?? 0;
  const nextCashRecovery = Math.max(0, Math.round(input.myRecovery));
  const exchangeRate =
    input.exchangeMedalsPerThousand && input.exchangeMedalsPerThousand > 0
      ? input.exchangeMedalsPerThousand
      : resolveExchangeMedalsPerThousandValue(existing.hallSnapshot);

  const storedIn = Math.max(0, Math.round(existing.storedMedalInvestment ?? 0));
  const storedInYen = calcMedalsExactYen(storedIn, exchangeRate);
  const cashInv =
    typeof existing.cashInvestment === 'number' && Number.isFinite(existing.cashInvestment)
      ? Math.max(0, Math.round(existing.cashInvestment))
      : Math.max(0, existing.myInvestment - storedInYen);

  const profitResult = calcSessionProfitWithMedals({
    cashInvestment: cashInv,
    storedMedalInvestment: storedIn,
    carryInMedals: existing.carryInMedals ?? 0,
    cashRecovery: nextCashRecovery,
    storedOutMedals: nextStoredOut,
    carryOutMedals: 0,
    exchangeMedalsPerThousand: exchangeRate,
  });

  await db.sessions.update(sessionId, {
    myRecovery: nextCashRecovery,
    recoveryMedals: normalizeOptionalMedals(input.recoveryMedals),
    storedOutMedals: nextStoredOut > 0 ? nextStoredOut : null,
    carriedOutToNext: false,
    netProfit: profitResult.netProfit,
    updatedAt: now,
  });

  if (existing.hallId) {
    const deltaStoredOut = nextStoredOut - prevStoredOut;
    if (deltaStoredOut !== 0) {
      await adjustHallStoredMedals(existing.hallId, deltaStoredOut);
    }
  }
  scheduleAutoRepoSync();
}

export async function updateCompletedSession(
  sessionId: string,
  patch: {
    dateKey: string;
    hallId: string | null;
    hallSnapshot: HallSnapshot;
    machineId?: string | null;
    machineName: string;
    machineCategory?: MachineCategory;
    playStyle: PlayStyle;
    myInvestment: number;
    myRecovery: number;
    carryInMedals?: number | null;
    carryInUsedMedals?: number | null;
    recoveryMedals?: number | null;
    carriedOutToNext?: boolean;
    groupSettlement: GroupSettlement | null;
    netProfit: number;
    confirmedSetting?: ConfirmedSettingTag | null;
    estimatedSetting?: EstimatedSetting | null;
    memo: string;
  }
): Promise<void> {
  const resolved = await resolveSessionHallAndMachine(patch);
  const normalizedCarryIn = normalizeOptionalMedals(patch.carryInMedals);
  const effectiveCarryIn = normalizedCarryIn && normalizedCarryIn > 0 ? normalizedCarryIn : null;
  const normalizedCarryInUsed = normalizeCarryInUsedMedals(
    effectiveCarryIn,
    patch.carryInUsedMedals
  );
  await db.sessions.update(sessionId, {
    ...patch,
    hallId: resolved.hallId,
    hallSnapshot: resolved.hallSnapshot,
    machineId: resolved.machineId,
    machineName: resolved.machineName,
    machineCategory: resolved.machineCategory,
    carryInMedals: effectiveCarryIn,
    carryInUsedMedals: normalizedCarryInUsed,
    recoveryMedals: normalizeOptionalMedals(patch.recoveryMedals),
    carriedOutToNext: Boolean(patch.carriedOutToNext),
    confirmedSetting: patch.confirmedSetting ?? null,
    estimatedSetting: patch.estimatedSetting ?? null,
    memo: patch.memo.trim(),
    updatedAt: Date.now(),
  });
  scheduleAutoRepoSync();
}

export async function createCompletedSession(input: {
  dateKey: string;
  hallId: string | null;
  hallSnapshot: HallSnapshot;
  machineId?: string | null;
  machineName: string;
  machineCategory?: MachineCategory;
  playStyle: PlayStyle;
  myInvestment: number;
  myRecovery: number;
  carryInMedals?: number | null;
  carryInUsedMedals?: number | null;
  recoveryMedals?: number | null;
  carriedOutToNext?: boolean;
  groupSettlement: GroupSettlement | null;
  netProfit: number;
  confirmedSetting?: ConfirmedSettingTag | null;
  estimatedSetting?: EstimatedSetting | null;
  memo: string;
}): Promise<SessionRecord> {
  const now = Date.now();
  const [y = 2026, m = 1, d = 1] = input.dateKey.split('-').map(Number);
  const baseDate = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
  const sessionTimestamp = Number.isNaN(baseDate.getTime()) ? now : baseDate.getTime() + (now % 60000);
  const resolved = await resolveSessionHallAndMachine(input);
  const normalizedCarryIn = normalizeOptionalMedals(input.carryInMedals);
  const effectiveCarryIn = normalizedCarryIn && normalizedCarryIn > 0 ? normalizedCarryIn : null;
  const normalizedCarryInUsed = normalizeCarryInUsedMedals(
    effectiveCarryIn,
    input.carryInUsedMedals
  );
  const normalizedRecoveryMedals = normalizeOptionalMedals(input.recoveryMedals);

  const session: SessionRecord = {
    id: createId(),
    status: 'completed',
    dateKey: input.dateKey,
    startedAt: sessionTimestamp,
    endedAt: sessionTimestamp,
    hallId: resolved.hallId,
    hallSnapshot: resolved.hallSnapshot,
    machineId: resolved.machineId,
    machineName: resolved.machineName,
    ...(resolved.machineCategory ? { machineCategory: resolved.machineCategory } : {}),
    playStyle: input.playStyle,
    myInvestment: input.myInvestment,
    investmentLogs: [],
    myRecovery: input.myRecovery,
    ...(effectiveCarryIn !== null ? { carryInMedals: effectiveCarryIn } : {}),
    ...(normalizedCarryInUsed !== null ? { carryInUsedMedals: normalizedCarryInUsed } : {}),
    ...(normalizedRecoveryMedals !== null ? { recoveryMedals: normalizedRecoveryMedals } : {}),
    ...(input.carriedOutToNext ? { carriedOutToNext: true } : {}),
    groupSettlement: input.groupSettlement,
    netProfit: input.netProfit,
    confirmedSetting: input.confirmedSetting ?? null,
    estimatedSetting: input.estimatedSetting ?? null,
    memo: input.memo.trim(),
    createdAt: now,
    updatedAt: now,
  };
  await db.sessions.add(session);
  scheduleAutoRepoSync();
  return session;
}

export async function deleteSession(sessionId: string): Promise<void> {
  let sessionUpdatedAt = 0;
  const counterEntries: { id: string; updatedAt: number }[] = [];
  const mediaEntries: { id: string; updatedAt: number }[] = [];
  const ownerKey = `session:${sessionId}`;

  await db.transaction('rw', [db.sessions, db.counterRecords, db.mediaAssets], async () => {
    const existingSession = await db.sessions.get(sessionId);
    sessionUpdatedAt = existingSession?.updatedAt ?? 0;
    const related = await db.counterRecords.where('sessionId').equals(sessionId).toArray();
    for (const c of related) counterEntries.push({ id: c.id, updatedAt: c.updatedAt });
    const relatedMedia = await db.mediaAssets
      .where('[ownerKey+kind]')
      .equals([ownerKey, 'session_photo'])
      .toArray();
    for (const m of relatedMedia) mediaEntries.push({ id: m.id, updatedAt: m.updatedAt });

    await db.counterRecords.where('sessionId').equals(sessionId).delete();
    if (mediaEntries.length > 0) {
      await db.mediaAssets.bulkDelete(mediaEntries.map((m) => m.id));
    }
    await db.sessions.delete(sessionId);
  });

  recordTombstone('sessions', sessionId, sessionUpdatedAt);
  for (const c of counterEntries) {
    recordTombstone('counterRecords', c.id, c.updatedAt);
  }
  for (const m of mediaEntries) {
    recordTombstone('mediaAssets', m.id, m.updatedAt);
  }
  scheduleAutoRepoSync();
}
