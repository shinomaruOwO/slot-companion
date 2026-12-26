import { normalizeMachineCategory } from './catalogCategories';
import type { CatalogMachineEntry } from './catalogTypes';
import { isMachineNameSet, normalizeCompareKey } from './normalize';
import type {
  MachineCounterDef,
  MachinePreset,
  MachineRankingList,
  SessionRecord,
} from './types';

export type CatalogDiffKind = 'name' | 'category' | 'memo' | 'counterDefs';

export interface CatalogSyncCandidate {
  machine: MachinePreset;
  catalogEntry: CatalogMachineEntry;
  changes: CatalogDiffKind[];
  needsConfirmation: boolean;
  confirmationReason: 'customized' | 'legacy' | null;
  summaryLabels: string[];
}

export interface CatalogSyncPlan {
  autoUpdate: CatalogSyncCandidate[];
  needsConfirm: CatalogSyncCandidate[];
  upToDateCount: number;
  unmatchedCount: number;
}

function normalizeCounterDefForCompare(d: MachineCounterDef) {
  const kind = d.kind === 'rate' ? 'rate' : 'count';
  return {
    id: (d.id ?? '').trim(),
    label: (d.label ?? '').trim(),
    kind,
    icon: d.icon ?? '',
    rarity: d.rarity ?? 'normal',
    combineGroup: (d.combineGroup ?? '').trim(),
    denomLabel: kind === 'rate' ? (d.denomLabel ?? '').trim() || '試行' : '',
    numerLabel: kind === 'rate' ? (d.numerLabel ?? '').trim() || '当選' : '',
    showPerGame: kind === 'count' ? d.showPerGame !== false : false,
    referenceText: (d.referenceText ?? '').trim(),
  };
}

function areCounterDefsEqual(
  a: readonly MachineCounterDef[] | undefined,
  b: readonly MachineCounterDef[] | undefined
): boolean {
  const listA = a ?? [];
  const listB = b ?? [];
  if (listA.length !== listB.length) return false;
  for (let i = 0; i < listA.length; i += 1) {
    const itemA = listA[i];
    const itemB = listB[i];
    if (!itemA || !itemB) return false;
    const na = normalizeCounterDefForCompare(itemA);
    const nb = normalizeCounterDefForCompare(itemB);
    if (
      na.id !== nb.id ||
      na.label !== nb.label ||
      na.kind !== nb.kind ||
      na.icon !== nb.icon ||
      na.rarity !== nb.rarity ||
      na.combineGroup !== nb.combineGroup ||
      na.denomLabel !== nb.denomLabel ||
      na.numerLabel !== nb.numerLabel ||
      na.showPerGame !== nb.showPerGame ||
      na.referenceText !== nb.referenceText
    ) {
      return false;
    }
  }
  return true;
}

/**
 * マイリスト機種に対応する共通カタログエントリを検索する
 * 1) catalogId 一致を最優先
 * 2) 機種名の正規化キー一致（カタログの正式名または略称）
 */
export function findMatchingCatalogEntry(
  machine: Pick<MachinePreset, 'catalogId' | 'name'>,
  catalogMachines: readonly CatalogMachineEntry[]
): CatalogMachineEntry | null {
  if (machine.catalogId) {
    const byId = catalogMachines.find((c) => c.catalogId === machine.catalogId);
    if (byId) return byId;
  }
  const key = normalizeCompareKey(machine.name);
  if (!key) return null;
  const byName = catalogMachines.find((c) => normalizeCompareKey(c.name) === key);
  if (byName) return byName;
  const byAlias = catalogMachines.find((c) =>
    c.aliases.some((alias) => normalizeCompareKey(alias) === key)
  );
  return byAlias ?? null;
}

/**
 * マイリスト機種と共通カタログエントリの差分を抽出する
 */
export function diffMachineWithCatalogEntry(
  machine: Pick<MachinePreset, 'name' | 'category' | 'memo' | 'counterDefs'>,
  entry: CatalogMachineEntry
): { changes: CatalogDiffKind[]; summaryLabels: string[] } {
  const changes: CatalogDiffKind[] = [];
  const summaryLabels: string[] = [];

  if (machine.name.trim() !== entry.name.trim()) {
    changes.push('name');
    summaryLabels.push('機種名');
  }

  const prevCat = machine.category ? normalizeMachineCategory(machine.category) : null;
  const nextCat = normalizeMachineCategory(entry.category);
  if (prevCat !== nextCat) {
    changes.push('category');
    summaryLabels.push('カテゴリー');
  }

  if ((machine.memo ?? '').trim() !== (entry.memo ?? '').trim()) {
    changes.push('memo');
    summaryLabels.push('解析メモ');
  }

  if (!areCounterDefsEqual(machine.counterDefs, entry.counterDefs)) {
    changes.push('counterDefs');
    const prevLen = machine.counterDefs?.length ?? 0;
    const nextLen = entry.counterDefs.length;
    if (prevLen !== nextLen) {
      summaryLabels.push(`判別項目 (${prevLen}→${nextLen}件)`);
    } else {
      summaryLabels.push('判別項目');
    }
  }

  return { changes, summaryLabels };
}

/**
 * マイリスト全機種と共通カタログを比較し、自動反映対象と要確認対象に分類する
 */
export function planCatalogSync(
  machines: readonly MachinePreset[],
  catalogMachines: readonly CatalogMachineEntry[]
): CatalogSyncPlan {
  const autoUpdate: CatalogSyncCandidate[] = [];
  const needsConfirm: CatalogSyncCandidate[] = [];
  let upToDateCount = 0;
  let unmatchedCount = 0;

  for (const machine of machines) {
    const entry = findMatchingCatalogEntry(machine, catalogMachines);
    if (!entry) {
      unmatchedCount += 1;
      continue;
    }

    const { changes, summaryLabels } = diffMachineWithCatalogEntry(machine, entry);
    if (changes.length === 0) {
      upToDateCount += 1;
      continue;
    }

    const needsConfirmation = machine.catalogCustomized !== false;
    const confirmationReason = needsConfirmation
      ? machine.catalogCustomized === true
        ? 'customized'
        : 'legacy'
      : null;

    const candidate: CatalogSyncCandidate = {
      machine,
      catalogEntry: entry,
      changes,
      needsConfirmation,
      confirmationReason,
      summaryLabels,
    };

    if (needsConfirmation) {
      needsConfirm.push(candidate);
    } else {
      autoUpdate.push(candidate);
    }
  }

  return {
    autoUpdate,
    needsConfirm,
    upToDateCount,
    unmatchedCount,
  };
}

export interface UnlinkedMachineGroup {
  key: string;
  displayName: string;
  machineNames: string[];
  preset: MachinePreset | null;
  sessionCount: number;
  latestDateKey: string | null;
  rankingItemCount: number;
}

/**
 * 機種名が共通カタログに未連携（自由記載）かどうかを判定する。
 * カタログ未読込時、および空欄・「機種名未登録」・精算ダミー等は false を返す。
 */
export function isMachineNameUnlinked(
  machineName: string | null | undefined,
  catalogMachines: readonly CatalogMachineEntry[],
  machinePreset?: Pick<MachinePreset, 'catalogId' | 'name'> | null
): boolean {
  if (catalogMachines.length === 0) return false;
  if (!isMachineNameSet(machineName)) return false;
  if (machinePreset && findMatchingCatalogEntry(machinePreset, catalogMachines)) {
    return false;
  }
  if (findMatchingCatalogEntry({ name: machineName ?? '' }, catalogMachines)) {
    return false;
  }
  return true;
}

/**
 * マイリスト機種・実戦記録・ランキングから、共通カタログに未連携の自由記載機種を抽出・集約する。
 * カタログ未読込時、および空欄・「機種名未登録」等は除外する。
 */
export function findUnlinkedMachines(params: {
  machines: readonly MachinePreset[];
  sessions: readonly SessionRecord[];
  rankings?: readonly MachineRankingList[];
  catalogMachines: readonly CatalogMachineEntry[];
}): UnlinkedMachineGroup[] {
  const { machines, sessions, rankings = [], catalogMachines } = params;
  if (catalogMachines.length === 0) return [];

  const presetById = new Map<string, MachinePreset>();
  const matchedPresetIds = new Set<string>();
  const groups = new Map<
    string,
    {
      displayName: string;
      machineNames: Set<string>;
      preset: MachinePreset | null;
      sessionCount: number;
      latestDateKey: string | null;
      rankingItemCount: number;
    }
  >();

  const getOrCreateGroup = (rawName: string) => {
    const trimmed = rawName.trim();
    const key = normalizeCompareKey(trimmed);
    let entry = groups.get(key);
    if (!entry) {
      entry = {
        displayName: trimmed,
        machineNames: new Set<string>(),
        preset: null,
        sessionCount: 0,
        latestDateKey: null,
        rankingItemCount: 0,
      };
      groups.set(key, entry);
    }
    entry.machineNames.add(trimmed);
    return entry;
  };

  for (const m of machines) {
    presetById.set(m.id, m);
    if (findMatchingCatalogEntry(m, catalogMachines)) {
      matchedPresetIds.add(m.id);
      continue;
    }
    if (!isMachineNameSet(m.name)) continue;
    const g = getOrCreateGroup(m.name);
    if (!g.preset) {
      g.preset = m;
      g.displayName = m.name.trim();
    }
  }

  for (const s of sessions) {
    if (s.machineId && matchedPresetIds.has(s.machineId)) continue;
    if (!isMachineNameSet(s.machineName)) continue;
    const linkedPreset = s.machineId ? presetById.get(s.machineId) ?? null : null;
    if (linkedPreset && findMatchingCatalogEntry(linkedPreset, catalogMachines)) {
      continue;
    }
    if (findMatchingCatalogEntry({ name: s.machineName }, catalogMachines)) {
      continue;
    }
    const g = getOrCreateGroup(linkedPreset?.name ?? s.machineName);
    g.machineNames.add(s.machineName.trim());
    g.sessionCount += 1;
    if (!g.latestDateKey || s.dateKey > g.latestDateKey) {
      g.latestDateKey = s.dateKey;
    }
  }

  for (const rk of rankings) {
    for (const item of rk.items) {
      if (item.machineId && matchedPresetIds.has(item.machineId)) continue;
      if (item.catalogId && catalogMachines.some((c) => c.catalogId === item.catalogId)) {
        continue;
      }
      if (!isMachineNameSet(item.machineName)) continue;
      const linkedPreset = item.machineId ? presetById.get(item.machineId) ?? null : null;
      if (linkedPreset && findMatchingCatalogEntry(linkedPreset, catalogMachines)) {
        continue;
      }
      if (findMatchingCatalogEntry({ name: item.machineName }, catalogMachines)) {
        continue;
      }
      const g = getOrCreateGroup(linkedPreset?.name ?? item.machineName);
      g.machineNames.add(item.machineName.trim());
      g.rankingItemCount += 1;
    }
  }

  return Array.from(groups.entries())
    .map(([key, g]) => ({
      key,
      displayName: g.displayName,
      machineNames: Array.from(g.machineNames),
      preset: g.preset,
      sessionCount: g.sessionCount,
      latestDateKey: g.latestDateKey,
      rankingItemCount: g.rankingItemCount,
    }))
    .sort((a, b) => {
      const presetDiff = Number(Boolean(b.preset)) - Number(Boolean(a.preset));
      if (presetDiff !== 0) return presetDiff;
      if (b.sessionCount !== a.sessionCount) return b.sessionCount - a.sessionCount;
      const dateA = a.latestDateKey ?? '';
      const dateB = b.latestDateKey ?? '';
      if (dateA !== dateB) return dateB.localeCompare(dateA);
      return a.displayName.localeCompare(b.displayName, 'ja');
    });
}

/**
 * 未連携機種のカタログ一括変更結果からトースト通知メッセージを生成する
 */
export function formatCatalogMigrationMessage(
  sourceName: string,
  targetName: string,
  res: {
    updatedSessions: number;
    updatedRankings: number;
    updatedPreset: boolean;
    mergedPreset: boolean;
  }
): string {
  const details: string[] = [];
  if (res.updatedSessions > 0) details.push(`実戦${res.updatedSessions}件`);
  if (res.updatedRankings > 0) details.push(`ランキング${res.updatedRankings}件`);
  if (res.mergedPreset) details.push('マイページ統合');
  else if (res.updatedPreset) details.push('マイページ更新');
  const suffix = details.length > 0 ? `（${details.join('・')}）` : '';
  return `「${sourceName}」を「${targetName}」に変更しました${suffix}`;
}
