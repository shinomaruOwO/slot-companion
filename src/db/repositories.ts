import { db, createId } from './database';
import type {
  CounterRecord,
  ExchangeRateType,
  GroupSettlement,
  HallPreset,
  HallSnapshot,
  MachineCounterDef,
  MachinePreset,
  PlayStyle,
  SessionCounterPayload,
  SessionRecord,
} from './types';
import { toDateKey } from '../features/session/calculations';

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
}

export async function deleteHallPreset(id: string): Promise<void> {
  await db.halls.delete(id);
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
}

export async function deleteMachinePreset(id: string): Promise<void> {
  await db.machines.delete(id);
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

export async function updateActiveSessionMeta(
  sessionId: string,
  patch: Partial<Pick<SessionRecord, 'machineName' | 'playStyle' | 'memo'>>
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
    memo: input.memo.trim(),
    updatedAt: now,
  });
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
    memo: string;
  }
): Promise<void> {
  await db.sessions.update(sessionId, {
    ...patch,
    machineName: patch.machineName.trim(),
    memo: patch.memo.trim(),
    updatedAt: Date.now(),
  });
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
    memo: input.memo.trim(),
    createdAt: now,
    updatedAt: now,
  };
  await db.sessions.add(session);
  return session;
}

export async function deleteSession(sessionId: string): Promise<void> {
  await db.transaction('rw', [db.sessions, db.counterRecords], async () => {
    await db.counterRecords.where('sessionId').equals(sessionId).delete();
    await db.sessions.delete(sessionId);
  });
}
