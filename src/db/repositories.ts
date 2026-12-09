import { db, createId } from './database';
import { clearTombstone, recordTombstone } from './syncMerge';
import { scheduleAutoRepoSync } from './cloudSync';
import type {
  ConfirmedSettingTag,
  CounterRecord,
  DayGroupSettlement,
  EstimatedSetting,
  ExchangeRateType,
  GroupMemberResult,
  GroupSettlement,
  HallPreset,
  HallSnapshot,
  MachineCounterDef,
  MachinePreset,
  MemberPreset,
  PlayStyle,
  SessionCounterPayload,
  SessionRecord,
} from './types';
import { toDateKey } from '../features/session/calculations';
import {
  mergeCounterDefsWithPayload,
  parseSessionCounterPayload,
} from '../features/counter/counterHelpers';

export function formatExchangeRateLabel(type: ExchangeRateType, customLabel: string): string {
  if (type === 'none') return '';
  if (type === 'equal') return '等価';
  if (type === '5.6') return '5.6枚';
  return customLabel.trim() || '自由設定';
}

export async function createHallPreset(input: {
  name: string;
  exchangeRateType: ExchangeRateType;
  customExchangeRate?: string;
  replayMemo: string;
}): Promise<HallPreset> {
  const now = Date.now();
  const hall: HallPreset = {
    id: createId(),
    name: input.name.trim(),
    exchangeRateType: input.exchangeRateType,
    exchangeRateLabel: formatExchangeRateLabel(input.exchangeRateType, input.customExchangeRate ?? ''),
    replayMemo: input.replayMemo.trim(),
    createdAt: now,
    updatedAt: now,
  };
  await db.halls.add(hall);
  scheduleAutoRepoSync();
  return hall;
}

export async function updateHallPreset(
  id: string,
  input: {
    name: string;
    exchangeRateType: ExchangeRateType;
    customExchangeRate?: string;
    replayMemo: string;
  }
): Promise<void> {
  await db.halls.update(id, {
    name: input.name.trim(),
    exchangeRateType: input.exchangeRateType,
    exchangeRateLabel: formatExchangeRateLabel(input.exchangeRateType, input.customExchangeRate ?? ''),
    replayMemo: input.replayMemo.trim(),
    updatedAt: Date.now(),
  });
  scheduleAutoRepoSync();
}

export async function deleteHallPreset(id: string): Promise<void> {
  const existing = await db.halls.get(id);
  await db.halls.delete(id);
  recordTombstone('halls', id, existing?.updatedAt ?? 0);
  scheduleAutoRepoSync();
}

export async function createMachinePreset(input: {
  name: string;
  memo?: string;
  counterDefs?: MachineCounterDef[];
}): Promise<MachinePreset> {
  const now = Date.now();
  const machine: MachinePreset = {
    id: createId(),
    name: input.name.trim(),
    memo: (input.memo ?? '').trim(),
    counterDefs: input.counterDefs ?? [],
    createdAt: now,
    updatedAt: now,
  };
  await db.machines.add(machine);
  scheduleAutoRepoSync();
  return machine;
}

export async function updateMachinePreset(
  id: string,
  input: {
    name: string;
    memo?: string;
    counterDefs?: MachineCounterDef[];
  }
): Promise<void> {
  const patch: Partial<MachinePreset> = {
    name: input.name.trim(),
    memo: (input.memo ?? '').trim(),
    updatedAt: Date.now(),
  };
  if (input.counterDefs !== undefined) {
    patch.counterDefs = input.counterDefs;
  }
  await db.machines.update(id, patch);
  scheduleAutoRepoSync();
}

export async function deleteMachinePreset(id: string): Promise<void> {
  const existing = await db.machines.get(id);
  await db.machines.delete(id);
  recordTombstone('machines', id, existing?.updatedAt ?? 0);
  scheduleAutoRepoSync();
}

export async function createMemberPreset(input: {
  name: string;
  memo?: string;
}): Promise<MemberPreset> {
  const now = Date.now();
  const member: MemberPreset = {
    id: createId(),
    name: input.name.trim(),
    memo: (input.memo ?? '').trim(),
    createdAt: now,
    updatedAt: now,
  };
  await db.members.add(member);
  scheduleAutoRepoSync();
  return member;
}

export async function updateMemberPreset(
  id: string,
  input: {
    name: string;
    memo?: string;
  }
): Promise<void> {
  const trimmedName = input.name.trim();
  const now = Date.now();
  await db.transaction('rw', [db.members, db.dayGroupSettlements], async () => {
    const prev = await db.members.get(id);
    await db.members.update(id, {
      name: trimmedName,
      memo: (input.memo ?? '').trim(),
      updatedAt: now,
    });
    // メンバー名変更時は、memberId一致または旧名一致の過去精算レコードも追従させる
    if (prev && prev.name.trim() !== trimmedName) {
      const oldName = prev.name.trim();
      const settlements = await db.dayGroupSettlements.toArray();
      for (const st of settlements) {
        let changed = false;
        const nextMembers = st.members.map((m) => {
          if (m.memberId === id || (!m.memberId && m.name.trim() === oldName)) {
            changed = true;
            return { ...m, memberId: id, name: trimmedName };
          }
          return m;
        });
        if (changed) {
          await db.dayGroupSettlements.update(st.id, {
            members: nextMembers,
            updatedAt: now,
          });
        }
      }
    }
  });
  scheduleAutoRepoSync();
}

export async function deleteMemberPreset(id: string): Promise<void> {
  const existing = await db.members.get(id);
  await db.members.delete(id);
  recordTombstone('members', id, existing?.updatedAt ?? 0);
  scheduleAutoRepoSync();
}

export const CUSTOM_COUNTER_PLUGIN_ID = 'custom-counter-v1';

export async function saveSessionCounterPayload(
  sessionId: string,
  payload: SessionCounterPayload
): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.counterRecords, async () => {
    const existing = await db.counterRecords
      .where('[sessionId+pluginId]')
      .equals([sessionId, CUSTOM_COUNTER_PLUGIN_ID])
      .first();

    if (existing) {
      await db.counterRecords.update(existing.id, {
        payload: payload as unknown as Record<string, unknown>,
        updatedAt: now,
      });
    } else {
      const record: CounterRecord = {
        id: createId(),
        sessionId,
        pluginId: CUSTOM_COUNTER_PLUGIN_ID,
        schemaVersion: 1,
        payload: payload as unknown as Record<string, unknown>,
        updatedAt: now,
      };
      await db.counterRecords.add(record);
    }
  });
}

/**
 * 連打によるカウント欠落を防ぐため、Dexieトランザクション内で最新レコードを読み取って更新する
 */
export async function mutateSessionCounterPayload(
  sessionId: string,
  fallbackDefs: MachineCounterDef[],
  mutator: (current: SessionCounterPayload) => SessionCounterPayload
): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.counterRecords, async () => {
    const existing = await db.counterRecords
      .where('[sessionId+pluginId]')
      .equals([sessionId, CUSTOM_COUNTER_PLUGIN_ID])
      .first();

    const parsed = parseSessionCounterPayload(existing);
    const current = mergeCounterDefsWithPayload(fallbackDefs, parsed);
    const next = mutator(current);

    if (existing) {
      await db.counterRecords.update(existing.id, {
        payload: next as unknown as Record<string, unknown>,
        updatedAt: now,
      });
    } else {
      const record: CounterRecord = {
        id: createId(),
        sessionId,
        pluginId: CUSTOM_COUNTER_PLUGIN_ID,
        schemaVersion: 1,
        payload: next as unknown as Record<string, unknown>,
        updatedAt: now,
      };
      await db.counterRecords.add(record);
    }
  });
}

export async function startNewSession(input: {
  hallId: string | null;
  hallSnapshot: HallSnapshot;
  machineName: string;
  playStyle: PlayStyle;
  dateKey?: string;
}): Promise<SessionRecord> {
  const now = Date.now();
  const session: SessionRecord = {
    id: createId(),
    status: 'active',
    dateKey: input.dateKey ?? toDateKey(new Date(now)),
    startedAt: now,
    endedAt: null,
    hallId: input.hallId,
    hallSnapshot: input.hallSnapshot,
    machineName: input.machineName.trim(),
    playStyle: input.playStyle,
    myInvestment: 0,
    investmentLogs: [],
    myRecovery: 0,
    groupSettlement: null,
    netProfit: 0,
    memo: '',
    createdAt: now,
    updatedAt: now,
  };
  await db.sessions.add(session);
  return session;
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
      if (last.amount > 0) {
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
      'machineName' | 'playStyle' | 'memo' | 'confirmedSetting' | 'estimatedSetting'
    >
  >
): Promise<void> {
  await db.sessions.update(sessionId, {
    ...patch,
    updatedAt: Date.now(),
  });
}

export async function completeSession(
  sessionId: string,
  input: {
    myInvestment: number;
    myRecovery: number;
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
    machineName: string;
    playStyle: PlayStyle;
    myInvestment: number;
    myRecovery: number;
    groupSettlement: GroupSettlement | null;
    netProfit: number;
    confirmedSetting?: ConfirmedSettingTag | null;
    estimatedSetting?: EstimatedSetting | null;
    memo: string;
  }
): Promise<void> {
  await db.sessions.update(sessionId, {
    ...patch,
    machineName: patch.machineName.trim(),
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
  machineName: string;
  playStyle: PlayStyle;
  myInvestment: number;
  myRecovery: number;
  groupSettlement: GroupSettlement | null;
  netProfit: number;
  confirmedSetting?: ConfirmedSettingTag | null;
  estimatedSetting?: EstimatedSetting | null;
  memo: string;
}): Promise<SessionRecord> {
  const now = Date.now();
  const [y, m, d] = input.dateKey.split('-').map(Number);
  const baseDate = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
  const sessionTimestamp = Number.isNaN(baseDate.getTime()) ? now : baseDate.getTime() + (now % 60000);

  const session: SessionRecord = {
    id: createId(),
    status: 'completed',
    dateKey: input.dateKey,
    startedAt: sessionTimestamp,
    endedAt: sessionTimestamp,
    hallId: input.hallId,
    hallSnapshot: input.hallSnapshot,
    machineName: input.machineName.trim(),
    playStyle: input.playStyle,
    myInvestment: input.myInvestment,
    investmentLogs: [],
    myRecovery: input.myRecovery,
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

export async function upsertDayGroupSettlement(input: {
  dateKey: string;
  mode: 'detailed' | 'rough_total' | 'rough_mine';
  members: GroupMemberResult[];
  myRawProfit: number;
  groupTotalProfit: number;
  headcount: number;
  perPersonProfit: number;
  myTransferAmount: number;
  memo: string;
}): Promise<DayGroupSettlement> {
  const now = Date.now();
  const saved = await db.transaction('rw', db.dayGroupSettlements, async () => {
    const existing = await db.dayGroupSettlements.where('dateKey').equals(input.dateKey).first();
    if (existing) {
      const updated: DayGroupSettlement = {
        ...existing,
        mode: input.mode,
        members: input.members,
        myRawProfit: input.myRawProfit,
        groupTotalProfit: input.groupTotalProfit,
        headcount: input.headcount,
        perPersonProfit: input.perPersonProfit,
        myTransferAmount: input.myTransferAmount,
        memo: input.memo.trim(),
        updatedAt: now,
      };
      await db.dayGroupSettlements.put(updated);
      return updated;
    }
    const created: DayGroupSettlement = {
      id: createId(),
      dateKey: input.dateKey,
      mode: input.mode,
      members: input.members,
      myRawProfit: input.myRawProfit,
      groupTotalProfit: input.groupTotalProfit,
      headcount: input.headcount,
      perPersonProfit: input.perPersonProfit,
      myTransferAmount: input.myTransferAmount,
      memo: input.memo.trim(),
      createdAt: now,
      updatedAt: now,
    };
    await db.dayGroupSettlements.add(created);
    return created;
  });
  clearTombstone('dayGroupSettlements', input.dateKey);
  scheduleAutoRepoSync();
  return saved;
}

export async function deleteDayGroupSettlement(dateKey: string): Promise<void> {
  const existing = await db.dayGroupSettlements.where('dateKey').equals(dateKey).first();
  await db.dayGroupSettlements.where('dateKey').equals(dateKey).delete();
  recordTombstone('dayGroupSettlements', dateKey, existing?.updatedAt ?? 0);
  scheduleAutoRepoSync();
}

export async function renameMachineAcrossSessions(
  fromName: string,
  toName: string
): Promise<number> {
  const src = fromName.trim();
  const dst = toName.trim();
  if (!src || !dst || src === dst) return 0;

  let count = 0;
  const now = Date.now();
  await db.transaction('rw', [db.sessions, db.machines], async () => {
    const targets = await db.sessions.filter((s) => s.machineName.trim() === src).toArray();
    for (const s of targets) {
      await db.sessions.update(s.id, { machineName: dst, updatedAt: now });
      count += 1;
    }
    const existingPreset = await db.machines.filter((m) => m.name.trim() === src).first();
    const dstPreset = await db.machines.filter((m) => m.name.trim() === dst).first();
    if (existingPreset && !dstPreset) {
      await db.machines.update(existingPreset.id, { name: dst, updatedAt: now });
    }
  });
  if (count > 0) scheduleAutoRepoSync();
  return count;
}

export async function renameHallAcrossSessions(
  fromName: string,
  toName: string
): Promise<number> {
  const src = fromName.trim();
  const dst = toName.trim();
  if (!src || !dst || src === dst) return 0;

  let count = 0;
  const now = Date.now();
  await db.transaction('rw', [db.sessions, db.halls], async () => {
    const dstHall = await db.halls.filter((h) => h.name.trim() === dst).first();
    const targets = await db.sessions
      .filter((s) => (s.hallSnapshot.name.trim() || '店舗未設定') === src)
      .toArray();
    for (const s of targets) {
      await db.sessions.update(s.id, {
        hallId: dstHall ? dstHall.id : s.hallId,
        hallSnapshot: {
          ...s.hallSnapshot,
          name: dst,
          exchangeRateLabel: dstHall ? dstHall.exchangeRateLabel : s.hallSnapshot.exchangeRateLabel,
          replayMemo: dstHall ? dstHall.replayMemo : s.hallSnapshot.replayMemo,
        },
        updatedAt: now,
      });
      count += 1;
    }
    const existingHall = await db.halls.filter((h) => h.name.trim() === src).first();
    if (existingHall && !dstHall) {
      await db.halls.update(existingHall.id, { name: dst, updatedAt: now });
    }
  });
  if (count > 0) scheduleAutoRepoSync();
  return count;
}
