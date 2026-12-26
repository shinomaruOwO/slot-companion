import { db, createId } from '../database';
import {
  canonicalizeMachineName,
  mergeCounterDefLists,
  normalizeCompareKey,
} from '../normalize';
import { clearTombstone, recordTombstone } from '../syncMerge';
import { scheduleAutoRepoSync } from '../cloudSyncScheduler';
import type { CatalogMachineEntry } from '../presetCatalog';
import type {
  MachineCategory,
  MachineCounterDef,
  MachinePreset,
  MachineTierRank,
} from '../types';

export async function createMachinePreset(input: {
  catalogId?: string;
  name: string;
  category?: MachineCategory;
  memo?: string;
  counterDefs?: MachineCounterDef[];
  catalogCustomized?: boolean;
  isFavorite?: boolean;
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
      const nextCustomized =
        input.catalogCustomized !== undefined
          ? input.catalogCustomized
          : matched.catalogCustomized;
      const nextFavorite =
        input.isFavorite !== undefined ? input.isFavorite : matched.isFavorite;
      const updated: MachinePreset = {
        ...matched,
        ...(nextCatalogId ? { catalogId: nextCatalogId } : {}),
        name: canonicalName,
        ...(nextCategory ? { category: nextCategory } : {}),
        memo: (input.memo ?? '').trim() || matched.memo,
        counterDefs: mergedDefs,
        ...(nextFavorite ? { isFavorite: true } : { isFavorite: undefined }),
        ...(nextCustomized !== undefined ? { catalogCustomized: nextCustomized } : {}),
        updatedAt: now,
      };
      if (!nextFavorite) delete updated.isFavorite;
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
      ...(input.isFavorite ? { isFavorite: true } : {}),
      ...(input.catalogCustomized !== undefined
        ? { catalogCustomized: input.catalogCustomized }
        : {}),
      createdAt: now,
      updatedAt: now,
    };
    await db.machines.add(machine);

    const related = await db.sessions
      .filter((s) => normalizeCompareKey(canonicalizeMachineName(s.machineName)) === compareKey)
      .toArray();
    if (related.length > 0) {
      await db.sessions.bulkPut(
        related.map((s) => ({
          ...s,
          machineId: machine.id,
          machineName: machine.name,
          ...(machine.category ? { machineCategory: machine.category } : {}),
          updatedAt: s.status === 'active' ? s.updatedAt : now,
        }))
      );
    }
    return machine;
  });

  clearTombstone('machines', saved.id);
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
    catalogCustomized?: boolean;
    isFavorite?: boolean;
  }
): Promise<void> {
  const now = Date.now();
  const canonicalName = canonicalizeMachineName(input.name) || input.name.trim();
  const compareKey = normalizeCompareKey(canonicalName);
  let deletedDup: { id: string; updatedAt: number } | null = null;

  await db.transaction('rw', [db.machines, db.sessions, db.machineRankings], async () => {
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
      const resolvedCustomized =
        input.catalogCustomized !== undefined
          ? input.catalogCustomized
          : prev?.catalogCustomized ?? otherSameName.catalogCustomized;
      const resolvedFavorite =
        input.isFavorite !== undefined
          ? input.isFavorite
          : Boolean(prev?.isFavorite || otherSameName.isFavorite);
      targetMachine = {
        ...otherSameName,
        ...(mergedCatalogId ? { catalogId: mergedCatalogId } : {}),
        name: canonicalName,
        ...(mergedCat ? { category: mergedCat } : {}),
        memo: (input.memo ?? '').trim() || otherSameName.memo,
        counterDefs: mergedDefs,
        ...(resolvedFavorite ? { isFavorite: true } : {}),
        ...(resolvedCustomized !== undefined ? { catalogCustomized: resolvedCustomized } : {}),
        updatedAt: now,
      };
      if (!resolvedFavorite) delete targetMachine.isFavorite;
      await db.machines.put(targetMachine);
      await db.machines.delete(id);
      deletedDup = { id, updatedAt: prev?.updatedAt ?? 0 };
    } else {
      const resolvedCustomized =
        input.catalogCustomized !== undefined
          ? input.catalogCustomized
          : prev?.catalogCustomized;
      const resolvedFavorite =
        input.isFavorite !== undefined ? input.isFavorite : Boolean(prev?.isFavorite);
      targetMachine = {
        id,
        ...(prev?.catalogId ? { catalogId: prev.catalogId } : {}),
        name: canonicalName,
        ...(resolvedCategory ? { category: resolvedCategory } : {}),
        memo: (input.memo ?? '').trim(),
        counterDefs: input.counterDefs !== undefined ? input.counterDefs : prev?.counterDefs,
        ...(prev?.sortOrder !== undefined ? { sortOrder: prev.sortOrder } : {}),
        ...(resolvedFavorite ? { isFavorite: true } : {}),
        ...(resolvedCustomized !== undefined ? { catalogCustomized: resolvedCustomized } : {}),
        createdAt: prev?.createdAt ?? now,
        updatedAt: now,
      };
      await db.machines.put(targetMachine);
    }

    const [sessions, rankings] = await Promise.all([
      db.sessions.toArray(),
      db.machineRankings.toArray(),
    ]);
    const updatedSessions = [];
    for (const s of sessions) {
      const sKey = normalizeCompareKey(canonicalizeMachineName(s.machineName));
      if (
        s.machineId === id ||
        s.machineId === targetMachine.id ||
        (sKey && (sKey === compareKey || (oldCompareKey && sKey === oldCompareKey)))
      ) {
        updatedSessions.push({
          ...s,
          machineId: targetMachine.id,
          machineName: targetMachine.name,
          machineCategory: targetMachine.category,
          updatedAt: s.status === 'active' ? s.updatedAt : now,
        });
      }
    }
    if (updatedSessions.length > 0) {
      await db.sessions.bulkPut(updatedSessions);
    }

    const updatedRankings = [];
    for (const rk of rankings) {
      let changed = false;
      const nextItems = rk.items.map((item) => {
        const iKey = normalizeCompareKey(canonicalizeMachineName(item.machineName));
        if (
          item.machineId === id ||
          item.machineId === targetMachine.id ||
          (iKey && (iKey === compareKey || (oldCompareKey && iKey === oldCompareKey)))
        ) {
          changed = true;
          return {
            ...item,
            machineId: targetMachine.id,
            machineName: targetMachine.name,
            category: targetMachine.category,
          };
        }
        return item;
      });
      if (changed) {
        updatedRankings.push({ ...rk, items: nextItems, updatedAt: now });
      }
    }
    if (updatedRankings.length > 0) {
      await db.machineRankings.bulkPut(updatedRankings);
    }
  });

  if (deletedDup) {
    const d = deletedDup as { id: string; updatedAt: number };
    recordTombstone('machines', d.id, d.updatedAt);
  }
  scheduleAutoRepoSync();
}

export async function setMachineFavorite(id: string, isFavorite: boolean): Promise<boolean> {
  const now = Date.now();
  let changed = false;
  await db.transaction('rw', db.machines, async () => {
    const prev = await db.machines.get(id);
    if (!prev) return;
    if (Boolean(prev.isFavorite) === isFavorite) return;
    const next: MachinePreset = {
      ...prev,
      updatedAt: now,
    };
    if (isFavorite) {
      next.isFavorite = true;
    } else {
      delete next.isFavorite;
    }
    await db.machines.put(next);
    changed = true;
  });
  if (changed) {
    scheduleAutoRepoSync();
  }
  return changed;
}

export async function setMachineTier(
  id: string,
  tier: MachineTierRank | null
): Promise<boolean> {
  const now = Date.now();
  let changed = false;
  await db.transaction('rw', db.machines, async () => {
    const prev = await db.machines.get(id);
    if (!prev) return;
    if ((prev.tier ?? null) === tier) return;
    const next: MachinePreset = {
      ...prev,
      updatedAt: now,
    };
    if (tier) {
      next.tier = tier;
    } else {
      delete next.tier;
    }
    await db.machines.put(next);
    changed = true;
  });
  if (changed) {
    clearTombstone('machines', id);
    scheduleAutoRepoSync();
  }
  return changed;
}

export async function deleteMachinePreset(id: string): Promise<void> {
  const now = Date.now();
  let existingUpdatedAt = 0;
  await db.transaction('rw', [db.machines, db.sessions, db.machineRankings], async () => {
    const existing = await db.machines.get(id);
    existingUpdatedAt = existing?.updatedAt ?? 0;
    await db.machines.delete(id);

    const [relatedSessions, rankings] = await Promise.all([
      db.sessions.where('machineId').equals(id).toArray(),
      db.machineRankings.toArray(),
    ]);
    if (relatedSessions.length > 0) {
      await db.sessions.bulkPut(
        relatedSessions.map((s) => ({
          ...s,
          machineId: null,
          updatedAt: s.status === 'active' ? s.updatedAt : now,
        }))
      );
    }

    const updatedRankings = [];
    for (const rk of rankings) {
      if (!rk.items.some((item) => item.machineId === id)) continue;
      updatedRankings.push({
        ...rk,
        items: rk.items.map((item) =>
          item.machineId === id ? { ...item, machineId: undefined } : item
        ),
        updatedAt: now,
      });
    }
    if (updatedRankings.length > 0) {
      await db.machineRankings.bulkPut(updatedRankings);
    }
  });
  recordTombstone('machines', id, existingUpdatedAt);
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

  await db.transaction('rw', [db.sessions, db.machines, db.machineRankings], async () => {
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
      .filter((s) => s.machineName.trim() === src || (srcPreset !== undefined && s.machineId === srcPreset.id))
      .toArray();
    for (const s of targets) {
      await db.sessions.update(s.id, {
        machineId: dstPreset ? dstPreset.id : (s.machineId ?? null),
        machineName: dstPreset ? dstPreset.name : dst,
        updatedAt: s.status === 'active' ? s.updatedAt : now,
      });
      count += 1;
    }

    const rankings = await db.machineRankings.toArray();
    const updatedRankings = [];
    for (const rk of rankings) {
      let rkChanged = false;
      const nextItems = rk.items.map((item) => {
        const matchById = srcPreset && item.machineId === srcPreset.id;
        const matchByName = item.machineName.trim() === src;
        if (!matchById && !matchByName) return item;
        rkChanged = true;
        return {
          ...item,
          ...(dstPreset ? { machineId: dstPreset.id } : {}),
          machineName: dstPreset ? dstPreset.name : dst,
        };
      });
      if (rkChanged) {
        updatedRankings.push({ ...rk, items: nextItems, updatedAt: now });
      }
    }
    if (updatedRankings.length > 0) {
      await db.machineRankings.bulkPut(updatedRankings);
    }
  });

  if (removedDup) {
    const d = removedDup as { id: string; updatedAt: number };
    recordTombstone('machines', d.id, d.updatedAt);
  }
  if (count > 0 || removedDup) scheduleAutoRepoSync();
  return count;
}

/**
 * 指定したマイリスト機種を最新の共通カタログ内容で上書き同期し、
 * 機種名・カテゴリーが変わった場合は紐づく実戦記録・ランキングも連動更新する。
 */
export async function applyCatalogSyncToMachines(
  targets: readonly { machineId: string; entry: CatalogMachineEntry }[]
): Promise<number> {
  if (targets.length === 0) return 0;

  const now = Date.now();
  let updatedCount = 0;

  await db.transaction('rw', [db.machines, db.sessions, db.machineRankings], async () => {
    const updatedMap = new Map<
      string,
      { machine: MachinePreset; oldCompareKey: string; newCompareKey: string }
    >();

    for (const { machineId, entry } of targets) {
      const prev = await db.machines.get(machineId);
      if (!prev) continue;

      const canonicalName = canonicalizeMachineName(entry.name) || entry.name.trim();
      const oldCompareKey = normalizeCompareKey(canonicalizeMachineName(prev.name));
      const newCompareKey = normalizeCompareKey(canonicalName);

      const nextMachine: MachinePreset = {
        ...prev,
        catalogId: entry.catalogId,
        name: canonicalName,
        category: entry.category,
        memo: entry.memo.trim(),
        counterDefs: entry.counterDefs.map((d) => ({ ...d, id: d.id || createId() })),
        catalogCustomized: false,
        updatedAt: now,
      };

      await db.machines.put(nextMachine);
      updatedMap.set(machineId, { machine: nextMachine, oldCompareKey, newCompareKey });
      updatedCount += 1;
    }

    if (updatedMap.size === 0) return;

    const [sessions, rankings] = await Promise.all([
      db.sessions.toArray(),
      db.machineRankings.toArray(),
    ]);

    const updatedSessions = [];
    for (const s of sessions) {
      const sKey = normalizeCompareKey(canonicalizeMachineName(s.machineName));
      let matched: MachinePreset | null = null;
      const directEntry = s.machineId ? updatedMap.get(s.machineId) : undefined;
      if (directEntry) {
        matched = directEntry.machine;
      } else if (sKey) {
        for (const info of updatedMap.values()) {
          if (sKey === info.oldCompareKey || sKey === info.newCompareKey) {
            matched = info.machine;
            break;
          }
        }
      }
      if (!matched) continue;

      const needsSessionUpdate =
        s.machineId !== matched.id ||
        s.machineName !== matched.name ||
        s.machineCategory !== matched.category;
      if (needsSessionUpdate) {
        updatedSessions.push({
          ...s,
          machineId: matched.id,
          machineName: matched.name,
          ...(matched.category ? { machineCategory: matched.category } : {}),
          updatedAt: s.status === 'active' ? s.updatedAt : now,
        });
      }
    }
    if (updatedSessions.length > 0) {
      await db.sessions.bulkPut(updatedSessions);
    }

    const updatedRankings = [];
    for (const rk of rankings) {
      let changed = false;
      const nextItems = rk.items.map((item) => {
        const iKey = normalizeCompareKey(canonicalizeMachineName(item.machineName));
        let matched: MachinePreset | null = null;
        const directEntry = item.machineId ? updatedMap.get(item.machineId) : undefined;
        if (directEntry) {
          matched = directEntry.machine;
        } else if (iKey) {
          for (const info of updatedMap.values()) {
            if (iKey === info.oldCompareKey || iKey === info.newCompareKey) {
              matched = info.machine;
              break;
            }
          }
        }
        if (!matched) return item;
        if (
          item.machineId === matched.id &&
          item.machineName === matched.name &&
          item.category === matched.category &&
          item.catalogId === matched.catalogId
        ) {
          return item;
        }
        changed = true;
        return {
          ...item,
          catalogId: matched.catalogId,
          machineId: matched.id,
          machineName: matched.name,
          category: matched.category,
        };
      });
      if (changed) {
        updatedRankings.push({ ...rk, items: nextItems, updatedAt: now });
      }
    }
    if (updatedRankings.length > 0) {
      await db.machineRankings.bulkPut(updatedRankings);
    }
  });

  if (updatedCount > 0) {
    scheduleAutoRepoSync();
  }
  return updatedCount;
}

/**
 * 共通カタログに未連携の自由記載機種（マイリスト・実戦記録・ランキング）を
 * 指定したカタログ機種へ一括正規化・統合する。
 * 変更先のカタログ機種がマイリストに未登録の場合、自動登録は行わない。
 */
export async function migrateUnlinkedMachineToCatalog(params: {
  sourceMachineNames: readonly string[];
  sourcePresetId?: string | null;
  targetEntry: CatalogMachineEntry;
}): Promise<{
  updatedSessions: number;
  updatedRankings: number;
  updatedPreset: boolean;
  mergedPreset: boolean;
}> {
  const { sourceMachineNames, sourcePresetId = null, targetEntry } = params;
  const canonicalName = canonicalizeMachineName(targetEntry.name) || targetEntry.name.trim();
  const targetKey = normalizeCompareKey(canonicalName);
  const now = Date.now();

  let updatedSessions = 0;
  let updatedRankings = 0;
  let updatedPreset = false;
  let mergedPreset = false;
  let removedDup: { id: string; updatedAt: number } | null = null;

  await db.transaction('rw', [db.machines, db.sessions, db.machineRankings], async () => {
    const [allMachines, allSessions, allRankings] = await Promise.all([
      db.machines.toArray(),
      db.sessions.toArray(),
      db.machineRankings.toArray(),
    ]);

    const sourceNameKeys = new Set<string>();
    for (const name of sourceMachineNames) {
      const k = normalizeCompareKey(name);
      if (k) sourceNameKeys.add(k);
    }

    const srcPreset =
      (sourcePresetId ? allMachines.find((m) => m.id === sourcePresetId) : undefined) ??
      allMachines.find((m) => sourceNameKeys.has(normalizeCompareKey(m.name)));

    if (srcPreset) {
      const presetKey = normalizeCompareKey(srcPreset.name);
      if (presetKey) sourceNameKeys.add(presetKey);
    }

    const existingTargetPreset = allMachines.find(
      (m) =>
        m.id !== srcPreset?.id &&
        (m.catalogId === targetEntry.catalogId ||
          normalizeCompareKey(canonicalizeMachineName(m.name)) === targetKey)
    );

    let resolvedMachineId: string | null = null;

    if (srcPreset && existingTargetPreset) {
      const mergedDefs = mergeCounterDefLists(
        existingTargetPreset.counterDefs ?? [],
        srcPreset.counterDefs ?? []
      );
      const nextTarget: MachinePreset = {
        ...existingTargetPreset,
        catalogId: targetEntry.catalogId,
        name: canonicalName,
        category: targetEntry.category,
        memo: existingTargetPreset.memo || srcPreset.memo || targetEntry.memo.trim(),
        counterDefs: mergedDefs,
        isFavorite: Boolean(existingTargetPreset.isFavorite || srcPreset.isFavorite),
        updatedAt: now,
      };
      await db.machines.put(nextTarget);
      await db.machines.delete(srcPreset.id);
      removedDup = { id: srcPreset.id, updatedAt: srcPreset.updatedAt };
      resolvedMachineId = existingTargetPreset.id;
      mergedPreset = true;
    } else if (srcPreset && !existingTargetPreset) {
      const mergedDefs = mergeCounterDefLists(
        targetEntry.counterDefs.map((d) => ({ ...d, id: d.id || createId() })),
        srcPreset.counterDefs ?? []
      );
      const nextPreset: MachinePreset = {
        ...srcPreset,
        catalogId: targetEntry.catalogId,
        name: canonicalName,
        category: targetEntry.category,
        memo: srcPreset.memo?.trim() ? srcPreset.memo : targetEntry.memo.trim(),
        counterDefs: mergedDefs,
        catalogCustomized: Boolean(srcPreset.counterDefs?.length || srcPreset.memo?.trim()),
        updatedAt: now,
      };
      await db.machines.put(nextPreset);
      resolvedMachineId = srcPreset.id;
      updatedPreset = true;
    } else if (!srcPreset && existingTargetPreset) {
      // マイリストに既に変更先がある場合はIDのみ参照（改変・新規追加なし）
      resolvedMachineId = existingTargetPreset.id;
    } else {
      // 変更先カタログ機種がマイリストにない場合は自動登録しない
      resolvedMachineId = null;
    }

    const sessionsToPut = [];
    for (const s of allSessions) {
      const matchById = Boolean(srcPreset && s.machineId === srcPreset.id);
      const matchByName = sourceNameKeys.has(normalizeCompareKey(s.machineName));
      if (!matchById && !matchByName) continue;
      sessionsToPut.push({
        ...s,
        machineId: resolvedMachineId,
        machineName: canonicalName,
        machineCategory: targetEntry.category,
        updatedAt: s.status === 'active' ? s.updatedAt : now,
      });
    }
    if (sessionsToPut.length > 0) {
      await db.sessions.bulkPut(sessionsToPut);
      updatedSessions = sessionsToPut.length;
    }

    const rankingsToPut = [];
    for (const rk of allRankings) {
      let changed = false;
      const nextItems = rk.items.map((item) => {
        const matchById = Boolean(srcPreset && item.machineId === srcPreset.id);
        const matchByName = sourceNameKeys.has(normalizeCompareKey(item.machineName));
        if (!matchById && !matchByName) return item;
        changed = true;
        const nextItem = {
          ...item,
          catalogId: targetEntry.catalogId,
          machineName: canonicalName,
          category: targetEntry.category,
          ...(targetEntry.maker ? { maker: targetEntry.maker } : {}),
          ...(targetEntry.releaseMonth ? { releaseMonth: targetEntry.releaseMonth } : {}),
        };
        if (resolvedMachineId) {
          nextItem.machineId = resolvedMachineId;
        } else {
          delete nextItem.machineId;
        }
        return nextItem;
      });
      if (changed) {
        rankingsToPut.push({ ...rk, items: nextItems, updatedAt: now });
        updatedRankings += 1;
      }
    }
    if (rankingsToPut.length > 0) {
      await db.machineRankings.bulkPut(rankingsToPut);
    }
  });

  if (removedDup) {
    const dup = removedDup as { id: string; updatedAt: number };
    recordTombstone('machines', dup.id, dup.updatedAt);
  }
  if (updatedSessions > 0 || updatedRankings > 0 || updatedPreset || mergedPreset) {
    scheduleAutoRepoSync();
  }
  return { updatedSessions, updatedRankings, updatedPreset, mergedPreset };
}
