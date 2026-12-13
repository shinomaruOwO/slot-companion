import { db, createId } from './database';
import {
  buildHallSnapshotFromPreset,
  canonicalizeHallName,
  canonicalizeMachineName,
  formatStructuredExchangeRateLabel,
  mergeCounterDefLists,
  normalizeCompareKey,
  normalizeExchangeRateFields,
} from './normalize';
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
  MachineCategory,
  MachineCounterDef,
  MachinePreset,
  MachineRankingItem,
  MachineRankingList,
  MemberPreset,
  PlayStyle,
  RankingEraKey,
  RankingMediaKind,
  SessionCounterPayload,
  SessionRecord,
} from './types';
import { toDateKey } from '../features/session/calculations';
import {
  mergeCounterDefsWithPayload,
  parseSessionCounterPayload,
} from '../features/counter/counterHelpers';

export function formatExchangeRateLabel(
  type: ExchangeRateType,
  loanMedals?: number | null,
  exchangeMedals?: number | null
): string {
  return formatStructuredExchangeRateLabel(type, loanMedals, exchangeMedals);
}

export async function createHallPreset(input: {
  name: string;
  exchangeRateType: ExchangeRateType;
  loanMedals?: number | null;
  exchangeMedals?: number | null;
  replayMemo: string;
}): Promise<HallPreset> {
  const now = Date.now();
  const canonicalName = canonicalizeHallName(input.name) || input.name.trim();
  const compareKey = normalizeCompareKey(canonicalName);
  const rate = normalizeExchangeRateFields({
    exchangeRateType: input.exchangeRateType,
    loanMedals: input.loanMedals,
    exchangeMedals: input.exchangeMedals,
  });

  const saved = await db.transaction('rw', [db.halls, db.sessions], async () => {
    const existingList = await db.halls.toArray();
    const matched = existingList.find((h) => normalizeCompareKey(h.name) === compareKey);
    if (matched) {
      const updated: HallPreset = {
        ...matched,
        name: canonicalName,
        exchangeRateType:
          rate.exchangeRateType !== 'none' ? rate.exchangeRateType : matched.exchangeRateType,
        loanMedals: rate.exchangeRateType !== 'none' ? rate.loanMedals : (matched.loanMedals ?? null),
        exchangeMedals:
          rate.exchangeRateType !== 'none' ? rate.exchangeMedals : (matched.exchangeMedals ?? null),
        exchangeRateLabel:
          rate.exchangeRateType !== 'none' ? rate.exchangeRateLabel : matched.exchangeRateLabel,
        replayMemo: input.replayMemo.trim() || matched.replayMemo,
        updatedAt: now,
      };
      await db.halls.put(updated);
      const snap = buildHallSnapshotFromPreset(updated);
      const related = await db.sessions
        .filter(
          (s) =>
            s.hallId === updated.id ||
            normalizeCompareKey(canonicalizeHallName(s.hallSnapshot.name)) === compareKey
        )
        .toArray();
      for (const s of related) {
        await db.sessions.update(s.id, {
          hallId: updated.id,
          hallSnapshot: snap,
          updatedAt: s.status === 'active' ? s.updatedAt : now,
        });
      }
      return updated;
    }

    const newId = createId();
    const hall: HallPreset = {
      id: newId,
      name: canonicalName,
      exchangeRateType: rate.exchangeRateType,
      loanMedals: rate.loanMedals,
      exchangeMedals: rate.exchangeMedals,
      exchangeRateLabel: rate.exchangeRateLabel,
      replayMemo: input.replayMemo.trim(),
      createdAt: now,
      updatedAt: now,
    };
    await db.halls.add(hall);
    clearTombstone('halls', newId);

    const snap = buildHallSnapshotFromPreset(hall);
    const related = await db.sessions
      .filter((s) => normalizeCompareKey(canonicalizeHallName(s.hallSnapshot.name)) === compareKey)
      .toArray();
    for (const s of related) {
      await db.sessions.update(s.id, {
        hallId: hall.id,
        hallSnapshot: snap,
        updatedAt: s.status === 'active' ? s.updatedAt : now,
      });
    }
    return hall;
  });

  scheduleAutoRepoSync();
  return saved;
}

export async function updateHallPreset(
  id: string,
  input: {
    name: string;
    exchangeRateType: ExchangeRateType;
    loanMedals?: number | null;
    exchangeMedals?: number | null;
    replayMemo: string;
  }
): Promise<void> {
  const now = Date.now();
  const canonicalName = canonicalizeHallName(input.name) || input.name.trim();
  const compareKey = normalizeCompareKey(canonicalName);
  const rate = normalizeExchangeRateFields({
    exchangeRateType: input.exchangeRateType,
    loanMedals: input.loanMedals,
    exchangeMedals: input.exchangeMedals,
  });

  let deletedDupId: { id: string; updatedAt: number } | null = null;

  await db.transaction('rw', [db.halls, db.sessions], async () => {
    const prev = await db.halls.get(id);
    const oldCompareKey = prev ? normalizeCompareKey(canonicalizeHallName(prev.name)) : '';
    const allHalls = await db.halls.toArray();
    const otherSameName = allHalls.find(
      (h) => h.id !== id && normalizeCompareKey(canonicalizeHallName(h.name)) === compareKey
    );

    let targetHall: HallPreset;
    if (otherSameName) {
      // 同名の別店舗が既にあればそちらへ統合して重複を防ぐ
      targetHall = {
        ...otherSameName,
        name: canonicalName,
        exchangeRateType: rate.exchangeRateType,
        loanMedals: rate.loanMedals,
        exchangeMedals: rate.exchangeMedals,
        exchangeRateLabel: rate.exchangeRateLabel,
        replayMemo: input.replayMemo.trim() || otherSameName.replayMemo,
        updatedAt: now,
      };
      await db.halls.put(targetHall);
      await db.halls.delete(id);
      deletedDupId = { id, updatedAt: prev?.updatedAt ?? 0 };
    } else {
      targetHall = {
        id,
        name: canonicalName,
        exchangeRateType: rate.exchangeRateType,
        loanMedals: rate.loanMedals,
        exchangeMedals: rate.exchangeMedals,
        exchangeRateLabel: rate.exchangeRateLabel,
        replayMemo: input.replayMemo.trim(),
        ...(prev?.sortOrder !== undefined ? { sortOrder: prev.sortOrder } : {}),
        createdAt: prev?.createdAt ?? now,
        updatedAt: now,
      };
      await db.halls.put(targetHall);
    }

    const snap = buildHallSnapshotFromPreset(targetHall);
    const sessions = await db.sessions.toArray();
    for (const s of sessions) {
      const sKey = normalizeCompareKey(canonicalizeHallName(s.hallSnapshot.name));
      if (
        s.hallId === id ||
        s.hallId === targetHall.id ||
        (sKey && (sKey === compareKey || (oldCompareKey && sKey === oldCompareKey)))
      ) {
        await db.sessions.update(s.id, {
          hallId: targetHall.id,
          hallSnapshot: snap,
          updatedAt: s.status === 'active' ? s.updatedAt : now,
        });
      }
    }
  });

  if (deletedDupId) {
    recordTombstone('halls', (deletedDupId as { id: string; updatedAt: number }).id, (deletedDupId as { id: string; updatedAt: number }).updatedAt);
  }
  scheduleAutoRepoSync();
}

export async function deleteHallPreset(id: string): Promise<void> {
  const existing = await db.halls.get(id);
  await db.halls.delete(id);
  recordTombstone('halls', id, existing?.updatedAt ?? 0);
  scheduleAutoRepoSync();
}

export async function createMachinePreset(input: {
  catalogId?: string;
  name: string;
  category?: MachineCategory;
  memo?: string;
  counterDefs?: MachineCounterDef[];
}): Promise<MachinePreset> {
  const now = Date.now();
  const canonicalName = canonicalizeMachineName(input.name) || input.name.trim();
  const compareKey = normalizeCompareKey(canonicalName);

  const saved = await db.transaction('rw', [db.machines, db.sessions], async () => {
    const existingList = await db.machines.toArray();
    const matched =
      (input.catalogId
        ? existingList.find((m) => m.catalogId === input.catalogId)
        : undefined) ??
      existingList.find(
        (m) => normalizeCompareKey(canonicalizeMachineName(m.name)) === compareKey
      );
    if (matched) {
      const mergedDefs = mergeCounterDefLists(matched.counterDefs ?? [], input.counterDefs ?? []);
      const nextCatalogId = input.catalogId ?? matched.catalogId;
      const nextCategory = input.category ?? matched.category;
      const updated: MachinePreset = {
        ...matched,
        ...(nextCatalogId ? { catalogId: nextCatalogId } : {}),
        name: canonicalName,
        ...(nextCategory ? { category: nextCategory } : {}),
        memo: (input.memo ?? '').trim() || matched.memo,
        counterDefs: mergedDefs,
        updatedAt: now,
      };
      await db.machines.put(updated);
      const related = await db.sessions
        .filter(
          (s) =>
            s.machineId === updated.id ||
            normalizeCompareKey(canonicalizeMachineName(s.machineName)) === compareKey
        )
        .toArray();
      for (const s of related) {
        await db.sessions.update(s.id, {
          machineId: updated.id,
          machineName: updated.name,
          ...(updated.category ? { machineCategory: updated.category } : {}),
          updatedAt: s.status === 'active' ? s.updatedAt : now,
        });
      }
      return updated;
    }

    const newId = createId();
    const initialDefs = input.counterDefs ? input.counterDefs.map((d) => ({ ...d })) : [];
    const machine: MachinePreset = {
      id: newId,
      ...(input.catalogId ? { catalogId: input.catalogId } : {}),
      name: canonicalName,
      ...(input.category ? { category: input.category } : {}),
      memo: (input.memo ?? '').trim(),
      counterDefs: initialDefs,
      createdAt: now,
      updatedAt: now,
    };
    await db.machines.add(machine);
    clearTombstone('machines', newId);

    const related = await db.sessions
      .filter((s) => normalizeCompareKey(canonicalizeMachineName(s.machineName)) === compareKey)
      .toArray();
    for (const s of related) {
      await db.sessions.update(s.id, {
        machineId: machine.id,
        machineName: machine.name,
        ...(machine.category ? { machineCategory: machine.category } : {}),
        updatedAt: s.status === 'active' ? s.updatedAt : now,
      });
    }
    return machine;
  });

  scheduleAutoRepoSync();
  return saved;
}

export async function updateMachinePreset(
  id: string,
  input: {
    name: string;
    category?: MachineCategory | null;
    memo?: string;
    counterDefs?: MachineCounterDef[];
  }
): Promise<void> {
  const now = Date.now();
  const canonicalName = canonicalizeMachineName(input.name) || input.name.trim();
  const compareKey = normalizeCompareKey(canonicalName);
  let deletedDup: { id: string; updatedAt: number } | null = null;

  await db.transaction('rw', [db.machines, db.sessions], async () => {
    const prev = await db.machines.get(id);
    const oldCompareKey = prev ? normalizeCompareKey(canonicalizeMachineName(prev.name)) : '';
    const allMachines = await db.machines.toArray();
    const otherSameName = allMachines.find(
      (m) => m.id !== id && normalizeCompareKey(canonicalizeMachineName(m.name)) === compareKey
    );

    const resolvedCategory =
      input.category === null
        ? undefined
        : input.category !== undefined
          ? input.category
          : prev?.category;

    let targetMachine: MachinePreset;
    if (otherSameName) {
      const mergedDefs = mergeCounterDefLists(
        input.counterDefs ?? prev?.counterDefs ?? [],
        otherSameName.counterDefs ?? []
      );
      const mergedCatalogId = prev?.catalogId ?? otherSameName.catalogId;
      const mergedCat = resolvedCategory ?? otherSameName.category;
      targetMachine = {
        ...otherSameName,
        ...(mergedCatalogId ? { catalogId: mergedCatalogId } : {}),
        name: canonicalName,
        ...(mergedCat ? { category: mergedCat } : {}),
        memo: (input.memo ?? '').trim() || otherSameName.memo,
        counterDefs: mergedDefs,
        updatedAt: now,
      };
      await db.machines.put(targetMachine);
      await db.machines.delete(id);
      deletedDup = { id, updatedAt: prev?.updatedAt ?? 0 };
    } else {
      targetMachine = {
        id,
        ...(prev?.catalogId ? { catalogId: prev.catalogId } : {}),
        name: canonicalName,
        ...(resolvedCategory ? { category: resolvedCategory } : {}),
        memo: (input.memo ?? '').trim(),
        counterDefs: input.counterDefs !== undefined ? input.counterDefs : prev?.counterDefs,
        ...(prev?.sortOrder !== undefined ? { sortOrder: prev.sortOrder } : {}),
        createdAt: prev?.createdAt ?? now,
        updatedAt: now,
      };
      await db.machines.put(targetMachine);
    }

    const sessions = await db.sessions.toArray();
    for (const s of sessions) {
      const sKey = normalizeCompareKey(canonicalizeMachineName(s.machineName));
      if (
        s.machineId === id ||
        s.machineId === targetMachine.id ||
        (sKey && (sKey === compareKey || (oldCompareKey && sKey === oldCompareKey)))
      ) {
        await db.sessions.update(s.id, {
          machineId: targetMachine.id,
          machineName: targetMachine.name,
          ...(targetMachine.category ? { machineCategory: targetMachine.category } : {}),
          updatedAt: s.status === 'active' ? s.updatedAt : now,
        });
      }
    }
  });

  if (deletedDup) {
    const d = deletedDup as { id: string; updatedAt: number };
    recordTombstone('machines', d.id, d.updatedAt);
  }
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

export async function reorderPresets(
  entity: 'halls' | 'machines' | 'members',
  orderedIds: string[]
): Promise<void> {
  const now = Date.now();
  const table = entity === 'halls' ? db.halls : entity === 'machines' ? db.machines : db.members;
  await db.transaction('rw', table, async () => {
    for (let i = 0; i < orderedIds.length; i += 1) {
      await table.update(orderedIds[i], { sortOrder: i, updatedAt: now });
    }
  });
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

export async function startNewSession(input: {
  hallId: string | null;
  hallSnapshot: HallSnapshot;
  machineId?: string | null;
  machineName: string;
  machineCategory?: MachineCategory;
  playStyle: PlayStyle;
  dateKey?: string;
}): Promise<SessionRecord> {
  const now = Date.now();
  const resolved = await resolveSessionHallAndMachine(input);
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
    machineId?: string | null;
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
  const resolved = await resolveSessionHallAndMachine(patch);
  await db.sessions.update(sessionId, {
    ...patch,
    hallId: resolved.hallId,
    hallSnapshot: resolved.hallSnapshot,
    machineId: resolved.machineId,
    machineName: resolved.machineName,
    ...(resolved.machineCategory ? { machineCategory: resolved.machineCategory } : {}),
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
  const resolved = await resolveSessionHallAndMachine(input);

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
  const dst = canonicalizeMachineName(toName) || toName.trim();
  if (!src || !dst) return 0;

  let count = 0;
  let removedDup: { id: string; updatedAt: number } | null = null;
  const now = Date.now();
  const dstKey = normalizeCompareKey(dst);

  await db.transaction('rw', [db.sessions, db.machines], async () => {
    const allMachines = await db.machines.toArray();
    const srcPreset = allMachines.find((m) => m.name.trim() === src);
    let dstPreset = allMachines.find(
      (m) => m.id !== srcPreset?.id && normalizeCompareKey(canonicalizeMachineName(m.name)) === dstKey
    );

    if (srcPreset && dstPreset) {
      const mergedDefs = mergeCounterDefLists(dstPreset.counterDefs ?? [], srcPreset.counterDefs ?? []);
      dstPreset = {
        ...dstPreset,
        name: dst,
        memo: dstPreset.memo || srcPreset.memo,
        counterDefs: mergedDefs,
        updatedAt: now,
      };
      await db.machines.put(dstPreset);
      await db.machines.delete(srcPreset.id);
      removedDup = { id: srcPreset.id, updatedAt: srcPreset.updatedAt };
    } else if (srcPreset && !dstPreset) {
      dstPreset = { ...srcPreset, name: dst, updatedAt: now };
      await db.machines.put(dstPreset);
    }

    const targets = await db.sessions
      .filter((s) => s.machineName.trim() === src || (Boolean(srcPreset) && s.machineId === srcPreset!.id))
      .toArray();
    for (const s of targets) {
      await db.sessions.update(s.id, {
        machineId: dstPreset ? dstPreset.id : (s.machineId ?? null),
        machineName: dstPreset ? dstPreset.name : dst,
        updatedAt: now,
      });
      count += 1;
    }
  });

  if (removedDup) {
    const d = removedDup as { id: string; updatedAt: number };
    recordTombstone('machines', d.id, d.updatedAt);
  }
  if (count > 0 || removedDup) scheduleAutoRepoSync();
  return count;
}

export async function renameHallAcrossSessions(
  fromName: string,
  toName: string
): Promise<number> {
  const src = fromName.trim();
  const dst = canonicalizeHallName(toName) || toName.trim();
  if (!src || !dst) return 0;

  let count = 0;
  let removedDup: { id: string; updatedAt: number } | null = null;
  const now = Date.now();
  const dstKey = normalizeCompareKey(dst);

  await db.transaction('rw', [db.sessions, db.halls], async () => {
    const allHalls = await db.halls.toArray();
    const srcHall = allHalls.find((h) => h.name.trim() === src);
    let dstHall = allHalls.find(
      (h) => h.id !== srcHall?.id && normalizeCompareKey(canonicalizeHallName(h.name)) === dstKey
    );

    if (srcHall && dstHall) {
      const srcRate = normalizeExchangeRateFields(srcHall);
      const dstRate = normalizeExchangeRateFields(dstHall);
      const useSrcRate = dstRate.exchangeRateType === 'none' && srcRate.exchangeRateType !== 'none';
      const chosenRate = useSrcRate ? srcRate : dstRate;
      dstHall = {
        ...dstHall,
        name: dst,
        exchangeRateType: chosenRate.exchangeRateType,
        loanMedals: chosenRate.loanMedals,
        exchangeMedals: chosenRate.exchangeMedals,
        exchangeRateLabel: chosenRate.exchangeRateLabel,
        replayMemo: dstHall.replayMemo || srcHall.replayMemo,
        updatedAt: now,
      };
      await db.halls.put(dstHall);
      await db.halls.delete(srcHall.id);
      removedDup = { id: srcHall.id, updatedAt: srcHall.updatedAt };
    } else if (srcHall && !dstHall) {
      dstHall = { ...srcHall, name: dst, updatedAt: now };
      await db.halls.put(dstHall);
    }

    const targets = await db.sessions
      .filter(
        (s) =>
          (s.hallSnapshot.name.trim() || '店舗未設定') === src ||
          (Boolean(srcHall) && s.hallId === srcHall!.id)
      )
      .toArray();
    for (const s of targets) {
      const nextSnap: HallSnapshot = dstHall
        ? buildHallSnapshotFromPreset(dstHall)
        : {
            ...s.hallSnapshot,
            name: dst,
          };
      await db.sessions.update(s.id, {
        hallId: dstHall ? dstHall.id : null,
        hallSnapshot: nextSnap,
        updatedAt: now,
      });
      count += 1;
    }
  });

  if (removedDup) {
    const d = removedDup as { id: string; updatedAt: number };
    recordTombstone('halls', d.id, d.updatedAt);
  }
  if (count > 0 || removedDup) scheduleAutoRepoSync();
  return count;
}

export const MACHINE_RANKING_MAX_ITEMS = 5;

export function makeMachineRankingListId(
  mediaKind: RankingMediaKind,
  era: RankingEraKey
): string {
  return `${mediaKind}:${era}`;
}

export async function saveMachineRankingList(
  mediaKind: RankingMediaKind,
  era: RankingEraKey,
  items: MachineRankingItem[]
): Promise<MachineRankingList> {
  const id = makeMachineRankingListId(mediaKind, era);
  const now = Date.now();
  const sanitizedItems: MachineRankingItem[] = items
    .slice(0, MACHINE_RANKING_MAX_ITEMS)
    .map((item) => ({
      id: item.id || createId(),
      ...(item.catalogId ? { catalogId: item.catalogId } : {}),
      ...(item.machineId ? { machineId: item.machineId } : {}),
      machineName: item.machineName.trim(),
      ...(item.category ? { category: item.category } : {}),
      ...(item.maker ? { maker: item.maker.trim() } : {}),
      ...(item.releaseMonth ? { releaseMonth: item.releaseMonth } : {}),
      comment: item.comment.trim(),
    }))
    .filter((item) => item.machineName.length > 0);

  const record: MachineRankingList = {
    id,
    mediaKind,
    era,
    items: sanitizedItems,
    updatedAt: now,
  };

  await db.machineRankings.put(record);
  clearTombstone('machineRankings', id);
  scheduleAutoRepoSync();
  return record;
}
