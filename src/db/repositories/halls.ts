import { db, createId } from '../database';
import {
  buildHallSnapshotFromPreset,
  canonicalizeHallName,
  formatStructuredExchangeRateLabel,
  normalizeCompareKey,
  normalizeExchangeRateFields,
} from '../normalize';
import { clearTombstone, recordTombstone } from '../syncMerge';
import { scheduleAutoRepoSync } from '../cloudSync';
import type { ExchangeRateType, HallPreset, HallSnapshot } from '../types';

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
