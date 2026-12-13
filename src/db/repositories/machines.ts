import { db, createId } from '../database';
import {
  canonicalizeMachineName,
  mergeCounterDefLists,
  normalizeCompareKey,
} from '../normalize';
import { clearTombstone, recordTombstone } from '../syncMerge';
import { scheduleAutoRepoSync } from '../cloudSync';
import type { MachineCategory, MachineCounterDef, MachinePreset } from '../types';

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
