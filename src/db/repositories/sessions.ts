import { db, createId } from '../database';
import {
  buildHallSnapshotFromPreset,
  canonicalizeHallName,
  canonicalizeMachineName,
  normalizeCompareKey,
  normalizeExchangeRateFields,
} from '../normalize';
import { recordTombstone } from '../syncMerge';
import { scheduleAutoRepoSync } from '../cloudSync';
import type {
  ConfirmedSettingTag,
  EstimatedSetting,
  GroupSettlement,
  HallSnapshot,
  MachineCategory,
  PlayStyle,
  SessionRecord,
} from '../types';
import { toDateKey } from '../../features/session/calculations';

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
  const matchedMachine =
    (input.machineId ? machines.find((m) => m.id === input.machineId) : undefined) ??
    machines.find(
      (m) =>
        normalizeCompareKey(canonicalizeMachineName(m.name)) ===
        normalizeCompareKey(canonicalMachine)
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

export async function startNewSession(input: {
  hallId: string | null;
  hallSnapshot: HallSnapshot;
  machineId?: string | null;
  machineName: string;
  machineCategory?: MachineCategory;
  playStyle: PlayStyle;
  dateKey?: string;
  carryInMedals?: number | null;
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
  await db.sessions.add(session);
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

export async function adjustSessionInvestment(sessionId: string, delta: number): Promise<void> {
  await db.transaction('rw', db.sessions, async () => {
    const current = await db.sessions.get(sessionId);
    if (!current) return;

    const nextInvestment = Math.max(0, current.myInvestment + delta);
    const actualDelta = nextInvestment - current.myInvestment;
    if (actualDelta === 0) return;

    const nextLogs = [
      ...current.investmentLogs,
      { id: createId(), amount: actualDelta, at: Date.now() },
    ];

    await db.sessions.update(sessionId, {
      myInvestment: nextInvestment,
      investmentLogs: nextLogs,
      netProfit: current.status === 'active' ? -nextInvestment : current.netProfit,
      updatedAt: Date.now(),
    });
  });
}

/**
 * 直前の投資打刻を1回分取り消す（例：+10k の直後なら1タップで10,000円戻す）
 * ログが無いが投資額が残っている場合は -1000 へフォールバックする
 */
export async function undoLastSessionInvestment(sessionId: string): Promise<number> {
  let undoneAmount = 0;
  await db.transaction('rw', db.sessions, async () => {
    const current = await db.sessions.get(sessionId);
    if (!current || current.myInvestment <= 0) return;

    const logs = [...current.investmentLogs];
    if (logs.length > 0) {
      const last = logs[logs.length - 1];
      if (last && last.amount > 0) {
        logs.pop();
        const nextInvestment = Math.max(0, current.myInvestment - last.amount);
        undoneAmount = current.myInvestment - nextInvestment;
        await db.sessions.update(sessionId, {
          myInvestment: nextInvestment,
          investmentLogs: logs,
          netProfit: current.status === 'active' ? -nextInvestment : current.netProfit,
          updatedAt: Date.now(),
        });
        return;
      }
    }

    const nextInvestment = Math.max(0, current.myInvestment - 1000);
    undoneAmount = current.myInvestment - nextInvestment;
    if (undoneAmount <= 0) return;
    await db.sessions.update(sessionId, {
      myInvestment: nextInvestment,
      investmentLogs: [
        ...current.investmentLogs,
        { id: createId(), amount: -undoneAmount, at: Date.now() },
      ],
      netProfit: current.status === 'active' ? -nextInvestment : current.netProfit,
      updatedAt: Date.now(),
    });
  });
  return undoneAmount;
}

export async function updateActiveSessionMeta(
  sessionId: string,
  patch: Partial<
    Pick<
      SessionRecord,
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
    const canonical = canonicalizeMachineName(nextPatch.machineName) || nextPatch.machineName.trim();
    const machines = await db.machines.toArray();
    const matched = machines.find(
      (m) => normalizeCompareKey(canonicalizeMachineName(m.name)) === normalizeCompareKey(canonical)
    );
    nextPatch.machineName = matched ? matched.name : canonical;
    nextPatch.machineId = matched ? matched.id : null;
    if (matched?.category) {
      nextPatch.machineCategory = matched.category;
    }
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
    myRecovery: number;
    recoveryMedals?: number | null;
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
  await db.sessions.update(sessionId, {
    status: 'completed',
    endedAt: now,
    myInvestment: input.myInvestment,
    myRecovery: input.myRecovery,
    recoveryMedals: normalizeOptionalMedals(input.recoveryMedals),
    carriedOutToNext: Boolean(input.carriedOutToNext),
    playStyle: input.playStyle,
    groupSettlement: input.groupSettlement,
    netProfit: input.netProfit,
    confirmedSetting: input.confirmedSetting ?? null,
    estimatedSetting: input.estimatedSetting ?? null,
    memo: input.memo.trim(),
    updatedAt: now,
  });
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
    playStyle: PlayStyle;
    myInvestment: number;
    myRecovery: number;
    carryInMedals?: number | null;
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
  await db.sessions.update(sessionId, {
    ...patch,
    hallId: resolved.hallId,
    hallSnapshot: resolved.hallSnapshot,
    machineId: resolved.machineId,
    machineName: resolved.machineName,
    machineCategory: resolved.machineCategory,
    carryInMedals: normalizedCarryIn && normalizedCarryIn > 0 ? normalizedCarryIn : null,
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
  playStyle: PlayStyle;
  myInvestment: number;
  myRecovery: number;
  carryInMedals?: number | null;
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
    ...(normalizedCarryIn && normalizedCarryIn > 0 ? { carryInMedals: normalizedCarryIn } : {}),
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
  await db.transaction('rw', [db.sessions, db.counterRecords], async () => {
    const existingSession = await db.sessions.get(sessionId);
    sessionUpdatedAt = existingSession?.updatedAt ?? 0;
    const related = await db.counterRecords.where('sessionId').equals(sessionId).toArray();
    for (const c of related) counterEntries.push({ id: c.id, updatedAt: c.updatedAt });
    await db.counterRecords.where('sessionId').equals(sessionId).delete();
    await db.sessions.delete(sessionId);
  });
  recordTombstone('sessions', sessionId, sessionUpdatedAt);
  for (const c of counterEntries) {
    recordTombstone('counterRecords', c.id, c.updatedAt);
  }
  scheduleAutoRepoSync();
}
