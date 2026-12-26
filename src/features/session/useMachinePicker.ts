import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { createId, db } from '../../db/database';
import {
  extractCatalogSpecMetrics,
  filterAndSortCatalogMachines,
} from '../../db/catalogSearch';
import {
  normalizeCompareKey,
  normalizeSearchKey,
  sortPresetsByOrder,
} from '../../db/normalize';
import {
  fetchMachineCatalog,
  findMatchingCatalogEntry,
  getCachedMachineCatalog,
  getCatalogCategoryGroup,
  type CatalogMachineEntry,
  type CatalogMachineGroup,
} from '../../db/presetCatalog';
import { createMachinePreset, setMachineFavorite } from '../../db/repositories';
import type { MachineCategory, MachineCounterDef, MachinePreset } from '../../db/types';
import {
  resolveInitialMachinePickerTarget,
  type MachineSourceTab,
} from './sessionEditHelpers';

export type { MachineSourceTab } from './sessionEditHelpers';

export interface SelectedMachineItem {
  key: string;
  name: string;
  category?: MachineCategory;
  preset?: MachinePreset;
  catalogEntry?: CatalogMachineEntry;
  counterCount: number;
  coinPriceNum: number | null;
  firstHitDenom: number | null;
  isFavorite: boolean;
}

export interface MachineSelectionResult {
  machineId: string | null;
  machineName: string;
  machineCategory?: MachineCategory;
  counterDefs?: MachineCounterDef[];
  catalogEntry?: CatalogMachineEntry;
}

export interface UseMachinePickerOptions {
  active: boolean;
  initialMachineId?: string | null;
  initialMachineName?: string;
  catalogOnly?: boolean;
  autoFocusSearch?: boolean;
  onNotify?: (text: string, tone?: 'neutral' | 'error') => void;
}

export function useMachinePicker({
  active,
  initialMachineId,
  initialMachineName,
  catalogOnly = false,
  onNotify,
}: UseMachinePickerOptions) {
  const rawMachines = useLiveQuery(() => db.machines.toArray(), []) ?? [];
  const machines = useMemo(() => sortPresetsByOrder(rawMachines), [rawMachines]);
  const favoriteMachinesAll = useMemo(
    () => machines.filter((m) => Boolean(m.isFavorite) || !m.catalogId),
    [machines]
  );

  const [machineTab, setMachineTab] = useState<MachineSourceTab>(
    catalogOnly ? 'catalog' : 'favorites'
  );
  const [machineGroupFilter, setMachineGroupFilter] = useState<'all' | CatalogMachineGroup>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [machineQuery, setMachineQuery] = useState('');
  const [selectedItemKey, setSelectedItemKey] = useState('');
  const [selectedCustomName, setSelectedCustomName] = useState<string | null>(null);

  const [catalogItems, setCatalogItems] = useState<CatalogMachineEntry[]>(
    () => getCachedMachineCatalog()?.machines ?? []
  );
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [togglingFavKey, setTogglingFavKey] = useState<string | null>(null);
  const [machineError, setMachineError] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const wasActiveRef = useRef(false);
  const userTouchedRef = useRef(false);
  const syncedCatalogRef = useRef(false);
  const syncedMachinesRef = useRef(false);

  const loadCatalog = useCallback(async (forceReload = false) => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const payload = await fetchMachineCatalog(forceReload);
      setCatalogItems(payload.machines);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : '機種一覧の読み込みに失敗しました');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!active || catalogItems.length > 0 || catalogLoading || catalogError) return;
    void loadCatalog(false);
  }, [active, catalogItems.length, catalogLoading, catalogError, loadCatalog]);

  // active が false -> true になったときだけ初期状態へリセット
  useEffect(() => {
    if (active && !wasActiveRef.current) {
      wasActiveRef.current = true;
      userTouchedRef.current = false;
      syncedCatalogRef.current = catalogItems.length > 0;
      syncedMachinesRef.current = rawMachines.length > 0;
      setMachineGroupFilter('all');
      setSearchOpen(false);
      setMachineQuery('');
      setMachineError(null);

      if (catalogOnly) {
        setMachineTab('catalog');
        setSelectedItemKey('');
        setSelectedCustomName(null);
      } else {
        const hasInitial = Boolean(initialMachineId || initialMachineName?.trim());
        if (hasInitial) {
          const target = resolveInitialMachinePickerTarget({
            initialMachineId,
            initialMachineName,
            machines,
            catalogItems,
          });
          setMachineTab(target.tab);
          setSelectedItemKey(target.itemKey);
          setSelectedCustomName(target.customName);
        } else {
          setMachineTab(favoriteMachinesAll.length > 0 ? 'favorites' : 'catalog');
          setSelectedItemKey('');
          setSelectedCustomName(null);
        }
      }
    } else if (!active && wasActiveRef.current) {
      wasActiveRef.current = false;
    }
  }, [
    active,
    catalogOnly,
    initialMachineId,
    initialMachineName,
    machines,
    catalogItems,
    rawMachines.length,
    favoriteMachinesAll.length,
  ]);

  // カタログやマイリストが遅れて読み込まれた場合、ユーザーがまだ触っていなければ初期選択を再解決
  useEffect(() => {
    if (!active || userTouchedRef.current || catalogOnly) return;
    const newlyLoadedCatalog = !syncedCatalogRef.current && catalogItems.length > 0;
    const newlyLoadedMachines = !syncedMachinesRef.current && rawMachines.length > 0;
    if (!newlyLoadedCatalog && !newlyLoadedMachines) return;

    if (catalogItems.length > 0) syncedCatalogRef.current = true;
    if (rawMachines.length > 0) syncedMachinesRef.current = true;

    const hasInitial = Boolean(initialMachineId || initialMachineName?.trim());
    if (hasInitial) {
      const target = resolveInitialMachinePickerTarget({
        initialMachineId,
        initialMachineName,
        machines,
        catalogItems,
      });
      setMachineTab(target.tab);
      setSelectedItemKey(target.itemKey);
      setSelectedCustomName(target.customName);
    } else if (newlyLoadedMachines) {
      setMachineTab(favoriteMachinesAll.length > 0 ? 'favorites' : 'catalog');
    }
  }, [
    active,
    catalogOnly,
    initialMachineId,
    initialMachineName,
    machines,
    catalogItems,
    rawMachines.length,
    favoriteMachinesAll.length,
  ]);

  const registeredByCatalogId = useMemo(() => {
    const map = new Map<string, MachinePreset>();
    for (const m of machines) {
      if (m.catalogId) map.set(m.catalogId, m);
    }
    return map;
  }, [machines]);

  const registeredByKey = useMemo(() => {
    const map = new Map<string, MachinePreset>();
    for (const m of machines) {
      map.set(normalizeCompareKey(m.name), m);
    }
    return map;
  }, [machines]);

  const findRegisteredForEntry = useCallback(
    (entry: CatalogMachineEntry): MachinePreset | undefined =>
      registeredByCatalogId.get(entry.catalogId) ??
      registeredByKey.get(normalizeCompareKey(entry.name)),
    [registeredByCatalogId, registeredByKey]
  );

  const favoriteDisplayItems = useMemo<SelectedMachineItem[]>(() => {
    const qTokens = machineQuery
      .trim()
      .split(/[\s\u3000]+/)
      .map((t) => normalizeSearchKey(t))
      .filter(Boolean);

    const matched: SelectedMachineItem[] = [];
    for (const m of favoriteMachinesAll) {
      if (
        machineGroupFilter !== 'all' &&
        (!m.category || getCatalogCategoryGroup(m.category) !== machineGroupFilter)
      ) {
        continue;
      }
      const catalogEntry = findMatchingCatalogEntry(m, catalogItems) ?? undefined;
      if (qTokens.length > 0) {
        if (catalogEntry) {
          const hit = filterAndSortCatalogMachines([catalogEntry], { query: machineQuery });
          if (hit.length === 0) {
            const nameKey = normalizeSearchKey(m.name);
            const memoKey = normalizeSearchKey(m.memo ?? '');
            const allMatch = qTokens.every((t) => nameKey.includes(t) || memoKey.includes(t));
            if (!allMatch) continue;
          }
        } else {
          const nameKey = normalizeSearchKey(m.name);
          const memoKey = normalizeSearchKey(m.memo ?? '');
          const allMatch = qTokens.every((t) => nameKey.includes(t) || memoKey.includes(t));
          if (!allMatch) continue;
        }
      }
      const metrics = catalogEntry ? extractCatalogSpecMetrics(catalogEntry) : null;
      matched.push({
        key: `preset:${m.id}`,
        name: m.name,
        category: m.category,
        preset: m,
        catalogEntry,
        counterCount: m.counterDefs?.length ?? catalogEntry?.counterDefs.length ?? 0,
        coinPriceNum: metrics?.coinPriceNum ?? null,
        firstHitDenom: metrics?.firstHitDenom ?? null,
        isFavorite: Boolean(m.isFavorite),
      });
    }
    return matched;
  }, [favoriteMachinesAll, machineGroupFilter, machineQuery, catalogItems]);

  const catalogDisplayItems = useMemo<SelectedMachineItem[]>(() => {
    const filtered = filterAndSortCatalogMachines(catalogItems, {
      query: machineQuery,
      group: machineGroupFilter,
      sortBy: 'newest',
    });
    return filtered.map((entry) => {
      const preset = findRegisteredForEntry(entry);
      const metrics = extractCatalogSpecMetrics(entry);
      return {
        key: `catalog:${entry.catalogId}`,
        name: entry.name,
        category: entry.category,
        preset,
        catalogEntry: entry,
        counterCount: preset?.counterDefs?.length ?? entry.counterDefs.length,
        coinPriceNum: metrics.coinPriceNum,
        firstHitDenom: metrics.firstHitDenom,
        isFavorite: Boolean(preset?.isFavorite),
      };
    });
  }, [catalogItems, machineQuery, machineGroupFilter, findRegisteredForEntry]);

  const activeListItems = machineTab === 'favorites' ? favoriteDisplayItems : catalogDisplayItems;

  const selectedItem = useMemo<SelectedMachineItem | null>(() => {
    if (!selectedItemKey) return null;
    if (selectedItemKey.startsWith('preset:')) {
      const id = selectedItemKey.slice('preset:'.length);
      const preset = machines.find((m) => m.id === id);
      if (!preset) return null;
      const catalogEntry = findMatchingCatalogEntry(preset, catalogItems) ?? undefined;
      const metrics = catalogEntry ? extractCatalogSpecMetrics(catalogEntry) : null;
      return {
        key: selectedItemKey,
        name: preset.name,
        category: preset.category,
        preset,
        catalogEntry,
        counterCount: preset.counterDefs?.length ?? catalogEntry?.counterDefs.length ?? 0,
        coinPriceNum: metrics?.coinPriceNum ?? null,
        firstHitDenom: metrics?.firstHitDenom ?? null,
        isFavorite: Boolean(preset.isFavorite),
      };
    }
    if (selectedItemKey.startsWith('catalog:')) {
      const cid = selectedItemKey.slice('catalog:'.length);
      const entry = catalogItems.find((c) => c.catalogId === cid);
      if (!entry) return null;
      const preset = findRegisteredForEntry(entry);
      const metrics = extractCatalogSpecMetrics(entry);
      return {
        key: selectedItemKey,
        name: entry.name,
        category: entry.category,
        preset,
        catalogEntry: entry,
        counterCount: preset?.counterDefs?.length ?? entry.counterDefs.length,
        coinPriceNum: metrics.coinPriceNum,
        firstHitDenom: metrics.firstHitDenom,
        isFavorite: Boolean(preset?.isFavorite),
      };
    }
    return null;
  }, [selectedItemKey, machines, catalogItems, findRegisteredForEntry]);

  const hasExactMatchInAll = useMemo(() => {
    const qKey = normalizeCompareKey(machineQuery.trim());
    if (!qKey) return true;
    return (
      machines.some((m) => normalizeCompareKey(m.name) === qKey) ||
      catalogItems.some((c) => normalizeCompareKey(c.name) === qKey)
    );
  }, [machineQuery, machines, catalogItems]);

  const selectTab = useCallback((nextTab: MachineSourceTab) => {
    userTouchedRef.current = true;
    setMachineTab(nextTab);
    setMachineError(null);
  }, []);

  const changeGroupFilter = useCallback((group: 'all' | CatalogMachineGroup) => {
    userTouchedRef.current = true;
    setMachineGroupFilter(group);
  }, []);

  const changeQuery = useCallback((value: string) => {
    userTouchedRef.current = true;
    setMachineQuery(value);
  }, []);

  const toggleSearchOpen = useCallback(() => {
    setSearchOpen((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => searchInputRef.current?.focus(), 30);
      }
      return next;
    });
  }, []);

  const selectItemKey = useCallback((key: string) => {
    userTouchedRef.current = true;
    setSelectedItemKey(key);
    setSelectedCustomName(null);
    setMachineError(null);
  }, []);

  const selectCustomName = useCallback((name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    userTouchedRef.current = true;
    setSelectedItemKey('');
    setSelectedCustomName(trimmed);
    setMachineError(null);
  }, []);

  const clearSelection = useCallback(() => {
    userTouchedRef.current = true;
    setSelectedItemKey('');
    setSelectedCustomName(null);
  }, []);

  const toggleFavoriteItem = useCallback(
    async (item: SelectedMachineItem) => {
      if (togglingFavKey === item.key) return;
      if (item.preset?.isFavorite) {
        onNotify?.('お気に入りの解除はマイページから機種を開いて行えます');
        return;
      }
      setTogglingFavKey(item.key);
      try {
        if (item.preset) {
          await setMachineFavorite(item.preset.id, true);
          onNotify?.(`「${item.name}」をお気に入りに登録しました`);
          return;
        }
        if (item.catalogEntry) {
          const entry = item.catalogEntry;
          const defs = entry.counterDefs.map((d) => ({ ...d, id: d.id || createId() }));
          await createMachinePreset({
            catalogId: entry.catalogId,
            name: entry.name,
            category: entry.category,
            memo: entry.memo,
            counterDefs: defs,
            catalogCustomized: false,
            isFavorite: true,
          });
          onNotify?.(`「${entry.name}」をお気に入りに登録しました`);
        }
      } catch {
        onNotify?.('お気に入りの更新に失敗しました', 'error');
      } finally {
        setTogglingFavKey(null);
      }
    },
    [togglingFavKey, onNotify]
  );

  const resolveSelection = useCallback((): MachineSelectionResult | null => {
    if (selectedItem) {
      return {
        machineId: selectedItem.preset?.id ?? null,
        machineName: selectedItem.name,
        machineCategory: selectedItem.category,
        counterDefs: selectedItem.preset?.counterDefs ?? selectedItem.catalogEntry?.counterDefs,
        catalogEntry: selectedItem.catalogEntry,
      };
    }
    if (catalogOnly) return null;
    const customTrimmed = selectedCustomName?.trim() ?? '';
    if (customTrimmed) {
      return {
        machineId: null,
        machineName: customTrimmed,
        machineCategory: undefined,
        counterDefs: undefined,
      };
    }
    return null;
  }, [selectedItem, selectedCustomName, catalogOnly]);

  const resolvedMachineName = selectedItem?.name ?? selectedCustomName?.trim() ?? '';

  return {
    machines,
    catalogItems,
    favoriteCount: favoriteMachinesAll.length,
    catalogCount: catalogItems.length,
    machineTab,
    machineGroupFilter,
    searchOpen,
    machineQuery,
    searchInputRef,
    selectedItem,
    selectedItemKey,
    selectedCustomName,
    resolvedMachineName,
    hasExactMatchInAll,
    togglingFavKey,
    machineError,
    setMachineError,
    catalogLoading,
    catalogError,
    activeListItems,
    selectTab,
    changeGroupFilter,
    toggleSearchOpen,
    changeQuery,
    selectItemKey,
    selectCustomName,
    clearSelection,
    toggleFavoriteItem,
    reloadCatalog: () => void loadCatalog(true),
    resolveSelection,
  };
}
