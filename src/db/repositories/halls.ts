import { db, createId } from '../database';
import {
  buildHallSnapshotFromPreset,
  canonicalizeHallName,
  formatStructuredExchangeRateLabel,
  normalizeCompareKey,
  normalizeExchangeRateFields,
} from '../normalize';
import { clearTombstone, recordTombstone } from '../syncMerge';
import { scheduleAutoRepoSync } from '../cloudSyncScheduler';
import type {
  ExchangeRateType,
  HallPreset,
  HallScheduledEvent,
  HallSnapshot,
  HallSpecialDayRule,
} from '../types';

export function formatExchangeRateLabel(
  type: ExchangeRateType,
  loanMedals?: number | null,
  exchangeMedals?: number | null
): string {
  return formatStructuredExchangeRateLabel(type, loanMedals, exchangeMedals);
}

function normalizeStoredMedalsValue(val?: number | null): number | undefined {
  if (val === undefined || val === null || !Number.isFinite(val)) return undefined;
  return Math.max(0, Math.round(val));
}

export async function createHallPreset(input: {
  name: string;
  exchangeRateType: ExchangeRateType;
  loanMedals?: number | null;
  exchangeMedals?: number | null;
  replayMemo: string;
  storedMedals?: number | null;
  specialDayRules?: HallSpecialDayRule[];
  tendencyMemo?: string;
  scheduledEvents?: HallScheduledEvent[];
}): Promise<HallPreset> {
  const now = Date.now();
  const canonicalName = canonicalizeHallName(input.name) || input.name.trim();
  const compareKey = normalizeCompareKey(canonicalName);
  const rate = normalizeExchangeRateFields({
    exchangeRateType: input.exchangeRateType,
    loanMedals: input.loanMedals,
    exchangeMedals: input.exchangeMedals,
  });
  const storedMedals = normalizeStoredMedalsValue(input.storedMedals);
  const tendencyMemo = input.tendencyMemo?.trim();
  const specialDayRules =
    input.specialDayRules && input.specialDayRules.length > 0 ? input.specialDayRules : undefined;
  const scheduledEvents =
    input.scheduledEvents && input.scheduledEvents.length > 0 ? input.scheduledEvents : undefined;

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
        ...(storedMedals !== undefined
          ? { storedMedals }
          : matched.storedMedals !== undefined
            ? { storedMedals: matched.storedMedals }
            : {}),
        ...(specialDayRules
          ? { specialDayRules }
          : matched.specialDayRules
            ? { specialDayRules: matched.specialDayRules }
            : {}),
        ...(tendencyMemo
          ? { tendencyMemo }
          : matched.tendencyMemo
            ? { tendencyMemo: matched.tendencyMemo }
            : {}),
        ...(scheduledEvents
          ? { scheduledEvents }
          : matched.scheduledEvents
            ? { scheduledEvents: matched.scheduledEvents }
            : {}),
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
      ...(storedMedals !== undefined ? { storedMedals } : {}),
      ...(specialDayRules ? { specialDayRules } : {}),
      ...(tendencyMemo ? { tendencyMemo } : {}),
      ...(scheduledEvents ? { scheduledEvents } : {}),
      createdAt: now,
      updatedAt: now,
    };
    await db.halls.add(hall);

    const snap = buildHallSnapshotFromPreset(hall);
    const related = await db.sessions
      .filter((s) => normalizeCompareKey(canonicalizeHallName(s.hallSnapshot.name)) === compareKey)
      .toArray();
    if (related.length > 0) {
      await db.sessions.bulkPut(
        related.map((s) => ({
          ...s,
          hallId: hall.id,
          hallSnapshot: snap,
          updatedAt: s.status === 'active' ? s.updatedAt : now,
        }))
      );
    }
    return hall;
  });

  clearTombstone('halls', saved.id);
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
    storedMedals?: number | null;
    specialDayRules?: HallSpecialDayRule[];
    tendencyMemo?: string;
    scheduledEvents?: HallScheduledEvent[];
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
  const hasStoredMedalsInput = input.storedMedals !== undefined;
  const nextStoredMedals = normalizeStoredMedalsValue(input.storedMedals);
  const hasRulesInput = input.specialDayRules !== undefined;
  const nextRules =
    input.specialDayRules && input.specialDayRules.length > 0 ? input.specialDayRules : undefined;
  const hasTendencyInput = input.tendencyMemo !== undefined;
  const nextTendency = input.tendencyMemo?.trim() || undefined;
  const hasEventsInput = input.scheduledEvents !== undefined;
  const nextEvents =
    input.scheduledEvents && input.scheduledEvents.length > 0 ? input.scheduledEvents : undefined;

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
        ...(hasStoredMedalsInput
          ? { storedMedals: nextStoredMedals }
          : otherSameName.storedMedals !== undefined
            ? { storedMedals: otherSameName.storedMedals }
            : {}),
        ...(hasRulesInput
          ? nextRules
            ? { specialDayRules: nextRules }
            : {}
          : otherSameName.specialDayRules
            ? { specialDayRules: otherSameName.specialDayRules }
            : {}),
        ...(hasTendencyInput
          ? nextTendency
            ? { tendencyMemo: nextTendency }
            : {}
          : otherSameName.tendencyMemo
            ? { tendencyMemo: otherSameName.tendencyMemo }
            : {}),
        ...(hasEventsInput
          ? nextEvents
            ? { scheduledEvents: nextEvents }
            : {}
          : otherSameName.scheduledEvents
            ? { scheduledEvents: otherSameName.scheduledEvents }
            : {}),
        updatedAt: now,
      };
      if (hasStoredMedalsInput && nextStoredMedals === undefined) {
        delete targetHall.storedMedals;
      }
      if (hasRulesInput && !nextRules) delete targetHall.specialDayRules;
      if (hasTendencyInput && !nextTendency) delete targetHall.tendencyMemo;
      if (hasEventsInput && !nextEvents) delete targetHall.scheduledEvents;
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
        ...(hasStoredMedalsInput
          ? nextStoredMedals !== undefined
            ? { storedMedals: nextStoredMedals }
            : {}
          : prev?.storedMedals !== undefined
            ? { storedMedals: prev.storedMedals }
            : {}),
        ...(hasRulesInput
          ? nextRules
            ? { specialDayRules: nextRules }
            : {}
          : prev?.specialDayRules
            ? { specialDayRules: prev.specialDayRules }
            : {}),
        ...(hasTendencyInput
          ? nextTendency
            ? { tendencyMemo: nextTendency }
            : {}
          : prev?.tendencyMemo
            ? { tendencyMemo: prev.tendencyMemo }
            : {}),
        ...(hasEventsInput
          ? nextEvents
            ? { scheduledEvents: nextEvents }
            : {}
          : prev?.scheduledEvents
            ? { scheduledEvents: prev.scheduledEvents }
            : {}),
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
    const d = deletedDupId as { id: string; updatedAt: number };
    recordTombstone('halls', d.id, d.updatedAt);
  }
  scheduleAutoRepoSync();
}

export async function deleteHallPreset(id: string): Promise<void> {
  const now = Date.now();
  let existingUpdatedAt = 0;
  await db.transaction('rw', [db.halls, db.sessions], async () => {
    const existing = await db.halls.get(id);
    existingUpdatedAt = existing?.updatedAt ?? 0;
    await db.halls.delete(id);

    const related = await db.sessions.where('hallId').equals(id).toArray();
    if (related.length > 0) {
      await db.sessions.bulkPut(
        related.map((s) => ({
          ...s,
          hallId: null,
          updatedAt: s.status === 'active' ? s.updatedAt : now,
        }))
      );
    }
  });
  recordTombstone('halls', id, existingUpdatedAt);
  scheduleAutoRepoSync();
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
          (srcHall !== undefined && s.hallId === srcHall.id)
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
        updatedAt: s.status === 'active' ? s.updatedAt : now,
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

/**
 * 店舗の貯メダル残高を増減する（0未満にはならない）
 */
export async function adjustHallStoredMedals(hallId: string, deltaMedals: number): Promise<void> {
  if (!hallId || !Number.isFinite(deltaMedals) || deltaMedals === 0) return;
  let updated = false;
  await db.transaction('rw', db.halls, async () => {
    const hall = await db.halls.get(hallId);
    if (!hall) return;
    const current = Math.max(0, Math.round(hall.storedMedals ?? 0));
    const next = Math.max(0, Math.round(current + deltaMedals));
    if (next === current && hall.storedMedals !== undefined) return;
    await db.halls.update(hallId, {
      storedMedals: next,
      updatedAt: Date.now(),
    });
    updated = true;
  });
  if (updated) {
    scheduleAutoRepoSync();
  }
}

export async function addHallScheduledEvent(
  hallId: string,
  event: { dateKey: string; title: string; memo?: string }
): Promise<HallScheduledEvent | null> {
  const title = event.title.trim();
  if (!hallId || !event.dateKey || !title) return null;

  const created: HallScheduledEvent = {
    id: createId(),
    dateKey: event.dateKey,
    title,
    ...(event.memo?.trim() ? { memo: event.memo.trim() } : {}),
  };

  let saved = false;
  await db.transaction('rw', db.halls, async () => {
    const hall = await db.halls.get(hallId);
    if (!hall) return;
    const nextEvents = [...(hall.scheduledEvents ?? []), created].sort((a, b) =>
      a.dateKey.localeCompare(b.dateKey)
    );
    await db.halls.update(hallId, {
      scheduledEvents: nextEvents,
      updatedAt: Date.now(),
    });
    saved = true;
  });

  if (saved) scheduleAutoRepoSync();
  return saved ? created : null;
}

export async function deleteHallScheduledEvent(hallId: string, eventId: string): Promise<void> {
  if (!hallId || !eventId) return;
  let removed = false;
  await db.transaction('rw', db.halls, async () => {
    const hall = await db.halls.get(hallId);
    if (!hall?.scheduledEvents?.length) return;
    const nextEvents = hall.scheduledEvents.filter((e) => e.id !== eventId);
    if (nextEvents.length === hall.scheduledEvents.length) return;
    await db.halls.update(hallId, {
      scheduledEvents: nextEvents.length > 0 ? nextEvents : undefined,
      updatedAt: Date.now(),
    });
    removed = true;
  });
  if (removed) scheduleAutoRepoSync();
}

function isAutoCreatedEmptyHall(hall: HallPreset, relatedSessionCount: number): boolean {
  return (
    relatedSessionCount === 0 &&
    hall.exchangeRateType === 'none' &&
    !hall.replayMemo.trim() &&
    !hall.tendencyMemo?.trim() &&
    (hall.specialDayRules?.length ?? 0) === 0 &&
    (hall.scheduledEvents?.length ?? 0) === 0 &&
    (hall.storedMedals ?? 0) === 0
  );
}

export async function addScheduledEventForHallName(input: {
  hallId?: string;
  hallName?: string;
  dateKey: string;
  title: string;
  memo?: string;
}): Promise<{ hall: HallPreset; event: HallScheduledEvent; createdHall: boolean } | null> {
  const title = input.title.trim();
  if (!input.dateKey || !title) return null;

  if (input.hallId) {
    const hall = await db.halls.get(input.hallId);
    if (!hall) return null;
    const event = await addHallScheduledEvent(hall.id, {
      dateKey: input.dateKey,
      title,
      memo: input.memo,
    });
    if (!event) return null;
    return { hall, event, createdHall: false };
  }

  const rawName = input.hallName?.trim() ?? '';
  if (!rawName) return null;
  const canonicalName = canonicalizeHallName(rawName) || rawName;
  const targetKey = normalizeCompareKey(canonicalName);

  const existingList = await db.halls.toArray();
  const matched = existingList.find((h) => normalizeCompareKey(canonicalizeHallName(h.name)) === targetKey);

  let targetHall: HallPreset;
  let createdHall = false;
  if (matched) {
    targetHall = matched;
  } else {
    targetHall = await createHallPreset({
      name: canonicalName,
      exchangeRateType: 'none',
      replayMemo: '',
    });
    createdHall = true;
  }

  const event = await addHallScheduledEvent(targetHall.id, {
    dateKey: input.dateKey,
    title,
    memo: input.memo,
  });
  if (!event) return null;
  return { hall: targetHall, event, createdHall };
}

export async function deleteHallScheduledEventWithCleanup(
  hallId: string,
  eventId: string
): Promise<{ deleted: boolean; removedEmptyHall: boolean }> {
  if (!hallId || !eventId) return { deleted: false, removedEmptyHall: false };

  let deleted = false;
  let deletedHallInfo: { id: string; updatedAt: number } | null = null;

  await db.transaction('rw', [db.halls, db.sessions], async () => {
    const hall = await db.halls.get(hallId);
    if (!hall?.scheduledEvents?.length) return;
    const nextEvents = hall.scheduledEvents.filter((e) => e.id !== eventId);
    if (nextEvents.length === hall.scheduledEvents.length) return;

    deleted = true;
    const updatedHall: HallPreset = {
      ...hall,
      scheduledEvents: nextEvents.length > 0 ? nextEvents : undefined,
      updatedAt: Date.now(),
    };

    if (nextEvents.length === 0) {
      const hallKey = normalizeCompareKey(canonicalizeHallName(hall.name));
      const relatedCount = await db.sessions
        .filter(
          (s) =>
            s.hallId === hallId ||
            (Boolean(hallKey) &&
              normalizeCompareKey(canonicalizeHallName(s.hallSnapshot.name)) === hallKey)
        )
        .count();

      if (isAutoCreatedEmptyHall(updatedHall, relatedCount)) {
        await db.halls.delete(hallId);
        deletedHallInfo = { id: hallId, updatedAt: hall.updatedAt };
        return;
      }
    }

    await db.halls.update(hallId, {
      scheduledEvents: nextEvents.length > 0 ? nextEvents : undefined,
      updatedAt: updatedHall.updatedAt,
    });
  });

  if (deletedHallInfo) {
    const info = deletedHallInfo as { id: string; updatedAt: number };
    recordTombstone('halls', info.id, info.updatedAt);
  }
  if (deleted) {
    scheduleAutoRepoSync();
  }
  return { deleted, removedEmptyHall: deletedHallInfo !== null };
}
