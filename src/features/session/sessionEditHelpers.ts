import { normalizeCompareKey } from '../../db/normalize';
import type { CatalogMachineEntry } from '../../db/presetCatalog';
import type {
  HallPreset,
  MachineCounterDef,
  MachinePreset,
  SessionCounterItem,
  SessionRecord,
} from '../../db/types';
import { inferCounterIcon, inferCounterRarity } from '../../domain/counterIconMeta';

export type MachineSourceTab = 'favorites' | 'catalog';

export function resolveInitialHallSelectValue(
  session: Pick<SessionRecord, 'hallId' | 'hallSnapshot'>,
  halls: readonly HallPreset[]
): string {
  if (session.hallId && halls.some((h) => h.id === session.hallId)) {
    return session.hallId;
  }
  const snapName = session.hallSnapshot.name?.trim() ?? '';
  if (!snapName || snapName === '店舗未設定') {
    return 'none';
  }
  return 'keep';
}

export function buildEditHallOptions(
  session: Pick<SessionRecord, 'hallId' | 'hallSnapshot'>,
  halls: readonly HallPreset[]
): { value: string; label: string }[] {
  const initialVal = resolveInitialHallSelectValue(session, halls);
  return [
    ...(initialVal === 'keep'
      ? [{ value: 'keep', label: `${session.hallSnapshot.name}（現在）` }]
      : []),
    { value: 'none', label: '店舗を指定しない' },
    ...halls.map((h) => ({
      value: h.id,
      label: h.exchangeRateLabel ? `${h.name}（${h.exchangeRateLabel}）` : h.name,
    })),
  ];
}

export function resolveInitialMachinePickerTarget(params: {
  initialMachineId?: string | null;
  initialMachineName?: string;
  machines: readonly MachinePreset[];
  catalogItems: readonly CatalogMachineEntry[];
}): { itemKey: string; tab: MachineSourceTab; customName: string | null } {
  const { initialMachineId, initialMachineName, machines, catalogItems } = params;
  const trimmedName = initialMachineName?.trim() ?? '';
  const nameKey = normalizeCompareKey(trimmedName);

  const favoriteMachines = machines.filter((m) => Boolean(m.isFavorite) || !m.catalogId);
  const fallbackTab: MachineSourceTab = favoriteMachines.length > 0 ? 'favorites' : 'catalog';

  const byId = initialMachineId ? machines.find((m) => m.id === initialMachineId) : undefined;
  const byIdMatchesName =
    byId !== undefined &&
    (!nameKey || normalizeCompareKey(byId.name) === nameKey);
  const matchedMachine =
    (byIdMatchesName ? byId : undefined) ??
    (nameKey ? machines.find((m) => normalizeCompareKey(m.name) === nameKey) : undefined);

  if (matchedMachine && (Boolean(matchedMachine.isFavorite) || !matchedMachine.catalogId)) {
    return {
      itemKey: `preset:${matchedMachine.id}`,
      tab: 'favorites',
      customName: null,
    };
  }

  const matchedCatalog =
    (matchedMachine?.catalogId
      ? catalogItems.find((c) => c.catalogId === matchedMachine.catalogId)
      : undefined) ??
    (nameKey ? catalogItems.find((c) => normalizeCompareKey(c.name) === nameKey) : undefined);

  if (matchedCatalog) {
    return {
      itemKey: `catalog:${matchedCatalog.catalogId}`,
      tab: 'catalog',
      customName: null,
    };
  }

  return {
    itemKey: '',
    tab: fallbackTab,
    customName: trimmedName || null,
  };
}

export function hasAnyCounterActivity(items: readonly SessionCounterItem[]): boolean {
  return items.some((i) => i.count > 0 || i.hits > 0);
}

function buildZeroedCounterItems(defs: readonly MachineCounterDef[]): SessionCounterItem[] {
  return defs.map((def) => ({
    defId: def.id,
    label: def.label,
    kind: def.kind,
    icon: def.icon ?? inferCounterIcon(def.label),
    rarity: def.rarity ?? inferCounterRarity(def.label),
    combineGroup: def.combineGroup?.trim() || undefined,
    denomLabel: def.denomLabel,
    numerLabel: def.numerLabel,
    showPerGame: def.showPerGame,
    referenceText: def.referenceText,
    count: 0,
    hits: 0,
  }));
}

export function applyMachineCounterDefsForEdit(
  currentItems: readonly SessionCounterItem[],
  nextDefs: readonly MachineCounterDef[]
): { items: SessionCounterItem[]; replaced: boolean } {
  if (!hasAnyCounterActivity(currentItems)) {
    return {
      items: buildZeroedCounterItems(nextDefs),
      replaced: true,
    };
  }
  return {
    items: currentItems.map((item) => ({ ...item })),
    replaced: false,
  };
}

export function mergeMissingCounterDefsForEdit(
  currentItems: readonly SessionCounterItem[],
  nextDefs: readonly MachineCounterDef[]
): SessionCounterItem[] {
  const existingIds = new Set(currentItems.map((i) => i.defId));
  const existingLabels = new Set(
    currentItems.map((i) => normalizeCompareKey(i.label)).filter(Boolean)
  );
  const additions: SessionCounterItem[] = [];
  for (const def of nextDefs) {
    const labelKey = normalizeCompareKey(def.label);
    if (existingIds.has(def.id) || (labelKey && existingLabels.has(labelKey))) {
      continue;
    }
    existingIds.add(def.id);
    if (labelKey) existingLabels.add(labelKey);
    additions.push({
      defId: def.id,
      label: def.label,
      kind: def.kind,
      icon: def.icon ?? inferCounterIcon(def.label),
      rarity: def.rarity ?? inferCounterRarity(def.label),
      combineGroup: def.combineGroup?.trim() || undefined,
      denomLabel: def.denomLabel,
      numerLabel: def.numerLabel,
      showPerGame: def.showPerGame,
      referenceText: def.referenceText,
      count: 0,
      hits: 0,
    });
  }
  return [...currentItems.map((item) => ({ ...item })), ...additions];
}
