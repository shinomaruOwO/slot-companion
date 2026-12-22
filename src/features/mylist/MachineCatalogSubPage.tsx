import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ExternalLink,
  Loader2,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { CompactSelect } from '../../components/CompactSelect';
import { FavoriteStar } from '../../components/FavoriteStar';
import { createId } from '../../db/database';
import {
  applyCatalogSyncToMachines,
  createMachinePreset,
  setMachineFavorite,
} from '../../db/repositories';
import { normalizeCompareKey } from '../../db/normalize';
import type { MachinePreset } from '../../db/types';
import {
  CATALOG_COIN_PRICE_OPTIONS,
  CATALOG_FIRST_HIT_OPTIONS,
  CATALOG_SORT_OPTIONS,
  extractCatalogSpecMetrics,
  filterAndSortCatalogMachines,
  type CatalogCoinPriceFilter,
  type CatalogFirstHitFilter,
  type CatalogSortOption,
} from '../../db/catalogSearch';
import {
  CATALOG_ERA_OPTIONS,
  CATALOG_GROUP_OPTIONS,
  CATALOG_SUBCATEGORY_OPTIONS,
  extractCatalogMakers,
  fetchMachineCatalog,
  getCatalogCategoryGroup,
  getCatalogCategoryLabel,
  isRecentNewMachine,
  planCatalogSync,
  type CatalogEraFilter,
  type CatalogMachineCategory,
  type CatalogMachineEntry,
  type CatalogMachineGroup,
  type CatalogSyncCandidate,
  type CatalogSyncPlan,
} from '../../db/presetCatalog';
import { SubPageHeader } from '../../components/SubPageHeader';
import { BottomSheet } from '../../components/BottomSheet';
import { MachineQuickSpecCard } from '../../components/MachineQuickSpecCard';
import { buildMachineInfoUrl, getMachineInfoOpenMode } from '../../db/uiPrefs';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { CatalogSyncConfirmSheet } from './CatalogSyncConfirmSheet';

interface MachineCatalogSubPageProps {
  registeredMachines: MachinePreset[];
  onBack: () => void;
  onEditFromCatalog: (entry: CatalogMachineEntry) => void;
  onCatalogLoaded?: (entries: CatalogMachineEntry[]) => void;
  openMachineRequest?: { catalogId: string; nonce: number } | null;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

const DEFAULT_CATALOG_SORT: CatalogSortOption = 'newest';

export function MachineCatalogSubPage({
  registeredMachines,
  onBack,
  onEditFromCatalog,
  onCatalogLoaded,
  openMachineRequest,
  onNotify,
}: MachineCatalogSubPageProps) {
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogSyncing, setCatalogSyncing] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogItems, setCatalogItems] = useState<CatalogMachineEntry[]>([]);
  const [catalogUpdatedAt, setCatalogUpdatedAt] = useState('');
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogGroup, setCatalogGroup] = useState<'all' | CatalogMachineGroup>('all');
  const [catalogCategory, setCatalogCategory] = useState<'all' | CatalogMachineCategory>('all');
  const [catalogEra, setCatalogEra] = useState<CatalogEraFilter>('all');
  const [catalogMaker, setCatalogMaker] = useState<string>('all');
  const [catalogCoinPrice, setCatalogCoinPrice] = useState<CatalogCoinPriceFilter>('all');
  const [catalogFirstHit, setCatalogFirstHit] = useState<CatalogFirstHitFilter>('all');
  const [catalogSort, setCatalogSort] = useState<CatalogSortOption>(DEFAULT_CATALOG_SORT);
  const [showFavorites, setShowFavorites] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [catalogTogglingFavId, setCatalogTogglingFavId] = useState<string | null>(null);
  const [detailEntry, setDetailEntry] = useState<CatalogMachineEntry | null>(null);
  const [confirmPlan, setConfirmPlan] = useState<CatalogSyncPlan | null>(null);
  const [applyingConfirm, setApplyingConfirm] = useState(false);

  const onCatalogLoadedRef = useRef(onCatalogLoaded);
  onCatalogLoadedRef.current = onCatalogLoaded;
  const lastOpenedRequestNonceRef = useRef<number>(0);

  const loadCatalog = useCallback(async (forceReload = false) => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const payload = await fetchMachineCatalog(forceReload);
      setCatalogItems(payload.machines);
      setCatalogUpdatedAt(payload.updatedAt);
      onCatalogLoadedRef.current?.(payload.machines);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : '機種一覧の読み込みに失敗しました');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog(false);
  }, [loadCatalog]);

  useEffect(() => {
    if (!openMachineRequest || catalogItems.length === 0) return;
    if (openMachineRequest.nonce === lastOpenedRequestNonceRef.current) return;
    lastOpenedRequestNonceRef.current = openMachineRequest.nonce;
    const matched = catalogItems.find((e) => e.catalogId === openMachineRequest.catalogId);
    if (matched) {
      setDetailEntry(matched);
    } else {
      onNotify('該当する機種が機種一覧に見つかりませんでした', 'error');
    }
  }, [openMachineRequest, catalogItems, onNotify]);

  const registeredByCatalogId = useMemo(() => {
    const map = new Map<string, MachinePreset>();
    for (const m of registeredMachines) {
      if (m.catalogId) map.set(m.catalogId, m);
    }
    return map;
  }, [registeredMachines]);

  const registeredByNameKey = useMemo(() => {
    const map = new Map<string, MachinePreset>();
    for (const m of registeredMachines) {
      const key = normalizeCompareKey(m.name);
      if (key && !map.has(key)) map.set(key, m);
    }
    return map;
  }, [registeredMachines]);

  const findRegisteredForEntry = (entry: CatalogMachineEntry): MachinePreset | undefined =>
    registeredByCatalogId.get(entry.catalogId) ??
    registeredByNameKey.get(normalizeCompareKey(entry.name));

  const catalogFavoriteCount = useMemo(
    () =>
      catalogItems.filter((entry) => {
        const matched =
          registeredByCatalogId.get(entry.catalogId) ??
          registeredByNameKey.get(normalizeCompareKey(entry.name));
        return Boolean(matched?.isFavorite);
      }).length,
    [catalogItems, registeredByCatalogId, registeredByNameKey]
  );

  const catalogMakers = useMemo(() => extractCatalogMakers(catalogItems), [catalogItems]);

  const filteredCatalog = useMemo(() => {
    const isEntryFavorite = (entry: CatalogMachineEntry): boolean => {
      const matched =
        registeredByCatalogId.get(entry.catalogId) ??
        registeredByNameKey.get(normalizeCompareKey(entry.name));
      return Boolean(matched?.isFavorite);
    };
    return filterAndSortCatalogMachines(catalogItems, {
      query: catalogQuery,
      group: catalogGroup,
      category: catalogCategory,
      era: catalogEra,
      maker: catalogMaker,
      coinPrice: catalogCoinPrice,
      firstHit: catalogFirstHit,
      excludeFavorites: !showFavorites,
      sortBy: catalogSort,
      isFavorite: isEntryFavorite,
    });
  }, [
    catalogItems,
    catalogQuery,
    catalogGroup,
    catalogCategory,
    catalogEra,
    catalogMaker,
    catalogCoinPrice,
    catalogFirstHit,
    showFavorites,
    catalogSort,
    registeredByCatalogId,
    registeredByNameKey,
  ]);

  const activeAdvancedFilterCount =
    (showFavorites ? 1 : 0) +
    (catalogMaker !== 'all' ? 1 : 0) +
    (catalogCoinPrice !== 'all' ? 1 : 0) +
    (catalogFirstHit !== 'all' ? 1 : 0) +
    (catalogSort !== DEFAULT_CATALOG_SORT ? 1 : 0);

  const hasAnyFilter =
    Boolean(catalogQuery.trim()) ||
    catalogGroup !== 'all' ||
    catalogCategory !== 'all' ||
    catalogEra !== 'all' ||
    catalogMaker !== 'all' ||
    catalogCoinPrice !== 'all' ||
    catalogFirstHit !== 'all' ||
    catalogSort !== DEFAULT_CATALOG_SORT ||
    showFavorites;

  const resetAllFilters = () => {
    setCatalogQuery('');
    setCatalogGroup('all');
    setCatalogCategory('all');
    setCatalogEra('all');
    setCatalogMaker('all');
    setCatalogCoinPrice('all');
    setCatalogFirstHit('all');
    setCatalogSort(DEFAULT_CATALOG_SORT);
    setShowFavorites(false);
  };

  const { smartCatalogCount, medalCatalogCount, pachinkoCatalogCount, newCatalogCount } =
    useMemo(() => {
      let smart = 0;
      let medal = 0;
      let pachinko = 0;
      let recent = 0;
      for (const m of catalogItems) {
        const g = getCatalogCategoryGroup(m.category);
        if (g === 'smart') smart += 1;
        else if (g === 'medal') medal += 1;
        else if (g === 'pachinko') pachinko += 1;
        if (isRecentNewMachine(m.releaseMonth)) recent += 1;
      }
      return {
        smartCatalogCount: smart,
        medalCatalogCount: medal,
        pachinkoCatalogCount: pachinko,
        newCatalogCount: recent,
      };
    }, [catalogItems]);

  const handleToggleFavoriteFromCatalog = async (entry: CatalogMachineEntry) => {
    if (catalogTogglingFavId === entry.catalogId) return;
    const existing = findRegisteredForEntry(entry);
    // 誤タップ防止：すでにお気に入り登録済みの場合は一覧からは解除させない
    if (existing?.isFavorite) {
      onNotify('お気に入りの解除はマイリストから機種を開いて行えます');
      return;
    }
    setCatalogTogglingFavId(entry.catalogId);
    try {
      if (existing) {
        await setMachineFavorite(existing.id, true);
        onNotify(`「${entry.name}」をお気に入りに登録しました`);
        return;
      }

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
      onNotify(`「${entry.name}」をお気に入りに登録しました`);
    } catch {
      onNotify('お気に入りの更新に失敗しました', 'error');
    } finally {
      setCatalogTogglingFavId(null);
    }
  };

  const handleApplyConfirm = async (selected: CatalogSyncCandidate[]) => {
    if (selected.length === 0) {
      setConfirmPlan(null);
      return;
    }
    setApplyingConfirm(true);
    try {
      const count = await applyCatalogSyncToMachines(
        selected.map((c) => ({ machineId: c.machine.id, entry: c.catalogEntry }))
      );
      setConfirmPlan(null);
      onNotify(
        count === 1 && selected[0]
          ? `「${selected[0].catalogEntry.name}」を最新カタログの内容に更新しました`
          : `${count}件の機種を最新カタログの内容に更新しました`
      );
    } catch {
      onNotify('最新カタログの反映に失敗しました', 'error');
    } finally {
      setApplyingConfirm(false);
    }
  };

  const previewSyncPlan = useMemo(
    () =>
      catalogItems.length > 0 && registeredMachines.length > 0
        ? planCatalogSync(registeredMachines, catalogItems)
        : null,
    [registeredMachines, catalogItems]
  );
  const pendingUpdateCount = previewSyncPlan
    ? previewSyncPlan.autoUpdate.length + previewSyncPlan.needsConfirm.length
    : 0;

  const handleBulkCatalogSync = async () => {
    if (catalogSyncing) return;
    setCatalogSyncing(true);
    try {
      const payload = await fetchMachineCatalog(true);
      setCatalogItems(payload.machines);
      setCatalogUpdatedAt(payload.updatedAt);
      onCatalogLoaded?.(payload.machines);

      if (registeredMachines.length === 0) {
        onNotify('機種一覧を最新の内容に更新しました');
        return;
      }

      const plan = planCatalogSync(registeredMachines, payload.machines);
      const totalUpdates = plan.autoUpdate.length + plan.needsConfirm.length;
      if (totalUpdates === 0) {
        onNotify('お気に入り機種はすべて最新の機種一覧と一致しています');
        return;
      }

      if (plan.needsConfirm.length === 0) {
        const count = await applyCatalogSyncToMachines(
          plan.autoUpdate.map((c) => ({ machineId: c.machine.id, entry: c.catalogEntry }))
        );
        onNotify(`${count}件の機種を最新の機種一覧に反映しました`);
        return;
      }

      setConfirmPlan(plan);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : '機種一覧の読み込みに失敗しました',
        'error'
      );
    } finally {
      setCatalogSyncing(false);
    }
  };

  const eraSelectOptions = useMemo(
    () =>
      CATALOG_ERA_OPTIONS.map((era) => ({
        value: era.id,
        label:
          era.id === 'new' && newCatalogCount > 0
            ? `${era.label} (${newCatalogCount})`
            : era.label,
      })),
    [newCatalogCount]
  );

  const makerSelectOptions = useMemo(
    () => [
      { value: 'all', label: 'すべてのメーカー' },
      ...catalogMakers.map((mk) => ({ value: mk, label: mk })),
    ],
    [catalogMakers]
  );

  const sortSelectOptions = useMemo(() => {
    const newestOpt = CATALOG_SORT_OPTIONS.find((opt) => opt.id === 'newest');
    const rest = CATALOG_SORT_OPTIONS.filter((opt) => opt.id !== 'newest');
    const ordered = newestOpt ? [newestOpt, ...rest] : CATALOG_SORT_OPTIONS;
    return ordered.map((opt) => ({ value: opt.id, label: opt.label }));
  }, []);

  const catalogGroupOrder = CATALOG_GROUP_OPTIONS.map((opt) => opt.id);
  const catalogSwipe = useHorizontalSwipe({
    enabled: !detailEntry && !confirmPlan,
    onSwipeLeft: () => {
      const idx = catalogGroupOrder.indexOf(catalogGroup);
      if (idx >= 0 && idx < catalogGroupOrder.length - 1) {
        const next = catalogGroupOrder[idx + 1];
        if (next) {
          setCatalogGroup(next);
          setCatalogCategory('all');
        }
      }
    },
    onSwipeRight: () => {
      const idx = catalogGroupOrder.indexOf(catalogGroup);
      if (idx > 0) {
        const prev = catalogGroupOrder[idx - 1];
        if (prev) {
          setCatalogGroup(prev);
          setCatalogCategory('all');
        }
      }
    },
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubPageHeader
        title="機種一覧"
        subtitle={
          catalogUpdatedAt
            ? `更新日 ${catalogUpdatedAt} / 新台順・スペック絞り込み対応`
            : '新台・スペックで絞り込み、★でお気に入り登録できます'
        }
        onBack={onBack}
        maxWidthClass="max-w-[1040px]"
        rightSlot={
          <button
            type="button"
            disabled={catalogSyncing}
            onClick={() => void handleBulkCatalogSync()}
            title="最新の機種一覧を確認・お気に入り機種へ反映"
            className={`flex h-8 items-center gap-1 rounded-[7px] border px-2.5 text-[11.5px] font-semibold transition-colors disabled:opacity-60 ${
              pendingUpdateCount > 0
                ? 'border-jade/50 bg-jade/15 text-jade active:bg-jade/25'
                : 'border-hairline bg-obsidian text-pewter active:text-chalk'
            }`}
          >
            {catalogSyncing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span>
              {catalogSyncing
                ? '確認中'
                : pendingUpdateCount > 0
                  ? `反映 ${pendingUpdateCount}`
                  : '最新同期'}
            </span>
          </button>
        }
      />

      {/* 検索＆カテゴリ・スペックフィルタ（上部固定） */}
      <div className="shrink-0 border-b border-hairline bg-panel/70">
        <div className="mx-auto w-full max-w-[1040px] space-y-2 px-4 py-2.5 lg:px-6">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-pewter" />
            <input
              type="text"
              value={catalogQuery}
              onChange={(e) => setCatalogQuery(e.target.value)}
              placeholder="機種名・略称・メーカーで検索（例：サミー、リコリコ）"
              className="h-10 w-full rounded-[8px] border border-hairline bg-obsidian pl-9 pr-9 text-[16px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none sm:text-[13.5px]"
            />
            {catalogQuery && (
              <button
                type="button"
                aria-label="検索条件をクリア"
                onClick={() => setCatalogQuery('')}
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-pewter active:bg-panel-raised active:text-chalk"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-4 gap-1 rounded-[8px] border border-hairline bg-obsidian p-1">
            {CATALOG_GROUP_OPTIONS.map((opt) => {
              const count =
                opt.id === 'all'
                  ? catalogItems.length
                  : opt.id === 'smart'
                    ? smartCatalogCount
                    : opt.id === 'medal'
                      ? medalCatalogCount
                      : pachinkoCatalogCount;
              const active = catalogGroup === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setCatalogGroup(opt.id);
                    setCatalogCategory('all');
                  }}
                  className={`flex h-8 items-center justify-center gap-1 rounded-[6px] text-[11.5px] font-semibold transition-colors ${
                    active ? 'bg-brass text-on-brass' : 'text-pewter active:text-chalk'
                  }`}
                >
                  <span>{opt.label}</span>
                  {catalogItems.length > 0 && (
                    <span
                      className={`font-num text-[10px] ${
                        active ? 'text-on-brass/80' : 'text-pewter/70'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {catalogGroup !== 'all' && (
            <div className="flex flex-wrap gap-1.5">
              {CATALOG_SUBCATEGORY_OPTIONS[catalogGroup].map((sub) => {
                const subCount =
                  sub.id === 'all'
                    ? catalogGroup === 'smart'
                      ? smartCatalogCount
                      : catalogGroup === 'medal'
                        ? medalCatalogCount
                        : pachinkoCatalogCount
                    : catalogItems.filter((m) => m.category === sub.id).length;
                const active = catalogCategory === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setCatalogCategory(sub.id)}
                    className={`inline-flex h-7 items-center gap-1 rounded-[6px] border px-2.5 text-[11.5px] font-medium transition-colors ${
                      active
                        ? 'border-brass bg-brass/15 text-brass'
                        : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                    }`}
                  >
                    <span>{sub.label}</span>
                    {catalogItems.length > 0 && (
                      <span className="font-num text-[10px] opacity-75">{subCount}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* スリムな1行コントロールバー（詳細フィルタは折りたたみ内へ集約） */}
          <div className="flex items-center gap-1.5">
            <CompactSelect
              ariaLabel="年代・新台で絞り込み"
              value={catalogEra}
              onChange={(val) => setCatalogEra(val as CatalogEraFilter)}
              options={eraSelectOptions}
              className="h-8 w-[116px] shrink-0 rounded-[6px] border border-hairline bg-obsidian px-2 text-chalk"
              textClassName="text-[11.5px] font-medium"
            />

            <button
              type="button"
              onClick={() => setAdvancedOpen((prev) => !prev)}
              aria-expanded={advancedOpen}
              className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-[6px] border px-2.5 text-[11.5px] font-semibold transition-colors ${
                advancedOpen || activeAdvancedFilterCount > 0
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-obsidian text-pewter active:text-chalk'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>絞り込み</span>
              {activeAdvancedFilterCount > 0 && (
                <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brass px-1 font-num text-[10px] font-bold text-on-brass">
                  {activeAdvancedFilterCount}
                </span>
              )}
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${advancedOpen ? 'rotate-180' : ''}`}
              />
            </button>

            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              <span className="font-num text-[11px] text-pewter">
                {filteredCatalog.length}/{catalogItems.length}件
              </span>
            </div>
          </div>

          {/* 折りたたみ式：お気に入り表示・メーカー・並び替え・スペック絞り込み */}
          {advancedOpen && (
            <div className="space-y-2.5 rounded-[8px] border border-hairline bg-obsidian/90 p-2.5">
              {/* お気に入り表示 */}
              <div className="flex items-center justify-between gap-2">
                <span className="shrink-0 text-[11px] font-semibold text-pewter">
                  お気に入り機種
                </span>
                <button
                  type="button"
                  onClick={() => setShowFavorites((prev) => !prev)}
                  aria-pressed={showFavorites}
                  title={
                    showFavorites
                      ? 'お気に入り登録済みの機種も表示中（タップで非表示）'
                      : 'お気に入り登録済みの機種を非表示中（タップで表示）'
                  }
                  className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-[6px] border px-2.5 text-[11.5px] font-semibold transition-colors ${
                    showFavorites
                      ? 'favorite-machine-chip text-brass'
                      : 'border-hairline bg-panel text-pewter active:text-chalk'
                  }`}
                >
                  <FavoriteStar active={showFavorites} size="sm" tone="filter" />
                  <span>{showFavorites ? 'お気に入り表示中' : 'お気に入り表示'}</span>
                  <span className="font-num text-[10.5px] opacity-80">{catalogFavoriteCount}</span>
                </button>
              </div>

              {/* メーカー絞り込み */}
              {catalogMakers.length > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="shrink-0 text-[11px] font-semibold text-pewter">メーカー</span>
                  <CompactSelect
                    ariaLabel="メーカー絞り込み"
                    value={catalogMaker}
                    onChange={setCatalogMaker}
                    options={makerSelectOptions}
                    className="h-8 w-[190px] rounded-[6px] border border-hairline bg-panel px-2.5 text-chalk"
                    textClassName="text-[11.5px] font-medium"
                  />
                </div>
              )}

              {/* 並び替え */}
              <div className="flex items-center justify-between gap-2">
                <span className="shrink-0 text-[11px] font-semibold text-pewter">並び替え</span>
                <CompactSelect
                  ariaLabel="並び替え"
                  value={catalogSort}
                  onChange={(val) => setCatalogSort(val as CatalogSortOption)}
                  options={sortSelectOptions}
                  className="h-8 w-[190px] rounded-[6px] border border-hairline bg-panel px-2.5 text-chalk"
                  textClassName="text-[11.5px] font-medium"
                />
              </div>

              {/* コイン単価 */}
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-pewter">コイン単価（スロット）</div>
                <div className="flex flex-wrap gap-1">
                  {CATALOG_COIN_PRICE_OPTIONS.map((opt) => {
                    const active = catalogCoinPrice === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCatalogCoinPrice(opt.id)}
                        className={`h-7 rounded-[6px] border px-2 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-brass bg-brass/20 text-brass'
                            : 'border-hairline bg-panel text-pewter active:text-chalk'
                        }`}
                      >
                        {opt.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 初当たり確率 */}
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-pewter">
                  初当たり確率（AT/ボーナス目安）
                </div>
                <div className="flex flex-wrap gap-1">
                  {CATALOG_FIRST_HIT_OPTIONS.map((opt) => {
                    const active = catalogFirstHit === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCatalogFirstHit(opt.id)}
                        className={`h-7 rounded-[6px] border px-2 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-brass bg-brass/20 text-brass'
                            : 'border-hairline bg-panel text-pewter active:text-chalk'
                        }`}
                      >
                        {opt.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* リセット */}
              {hasAnyFilter && (
                <div className="flex justify-end border-t border-hairline/70 pt-2">
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="inline-flex items-center gap-1 rounded-[5px] px-2 py-1 text-[11px] font-semibold text-pewter active:text-chalk"
                  >
                    <RotateCcw className="h-3 w-3" />
                    条件をリセット
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 機種一覧（左右スワイプでカテゴリー切替） */}
      <div
        {...catalogSwipe.handlers}
        className="flex-1 overflow-x-clip overflow-y-auto px-3 py-3 pb-28 lg:px-6 lg:py-5 lg:pb-8"
      >
        <div
          style={{
            transform: catalogSwipe.dragOffset
              ? `translateX(${catalogSwipe.dragOffset}px)`
              : undefined,
            transition: catalogSwipe.isSwiping ? 'none' : 'transform 160ms ease-out',
          }}
          className="mx-auto w-full max-w-[1040px]"
        >
          {catalogLoading ? (
            <div className="flex items-center justify-center gap-2 px-4 py-12 text-[13px] text-pewter">
              <Loader2 className="h-4 w-4 animate-spin text-brass" />
              <span>機種一覧を読み込み中…</span>
            </div>
          ) : catalogError ? (
            <div className="rounded-[8px] border border-crimson/40 bg-crimson/10 p-4 text-center">
              <p className="text-[12.5px] text-crimson">{catalogError}</p>
              <button
                type="button"
                onClick={() => void loadCatalog(true)}
                className="mt-2.5 h-9 rounded-[6px] border border-hairline bg-obsidian px-4 text-[12px] font-medium text-chalk"
              >
                再読み込み
              </button>
            </div>
          ) : filteredCatalog.length === 0 ? (
            <div className="space-y-3 px-4 py-12 text-center">
              <p className="text-[13px] text-pewter">
                {!showFavorites && catalogFavoriteCount > 0
                  ? '条件に一致する未登録機種が見つかりませんでした（お気に入り機種は非表示中）'
                  : '条件に一致する機種が見つかりませんでした'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {!showFavorites && catalogFavoriteCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowFavorites(true)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-brass/50 bg-brass/15 px-4 text-[12px] font-semibold text-brass active:bg-brass/25"
                  >
                    <FavoriteStar active size="sm" />
                    お気に入りも表示する
                  </button>
                )}
                {hasAnyFilter && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-hairline bg-panel px-4 text-[12px] font-semibold text-chalk active:bg-panel-raised"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    絞り込みをリセット
                  </button>
                )}
              </div>
            </div>
          ) : (
            <ul className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
              {filteredCatalog.map((entry) => {
                const matchedRegistered = findRegisteredForEntry(entry);
                const isFavorite = Boolean(matchedRegistered?.isFavorite);
                const isTogglingFav = catalogTogglingFavId === entry.catalogId;
                const group = getCatalogCategoryGroup(entry.category);
                const metrics = extractCatalogSpecMetrics(entry);
                return (
                  <li
                    key={entry.catalogId}
                    className={`flex flex-col justify-between space-y-2.5 rounded-[11px] border p-3 transition-colors ${
                      isFavorite ? 'favorite-machine-card' : 'border-hairline bg-panel'
                    }`}
                  >
                    {/* 上段：★ボタン ＋ 機種名（1行省略）＋ サブ情報＆スペックバッジ */}
                    <div className="flex items-start gap-1.5">
                      <button
                        type="button"
                        disabled={isTogglingFav}
                        onClick={() => void handleToggleFavoriteFromCatalog(entry)}
                        aria-label={
                          isFavorite
                            ? `${entry.name}のお気に入りを解除`
                            : `${entry.name}をお気に入りに登録`
                        }
                        aria-pressed={isFavorite}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] transition-transform active:scale-90 disabled:opacity-50"
                      >
                        <FavoriteStar active={isFavorite} size="lg" glow />
                      </button>

                      <button
                        type="button"
                        onClick={() => setDetailEntry(entry)}
                        className="min-w-0 flex-1 space-y-1.5 text-left"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-4 w-1 shrink-0 rounded-full ${
                              group === 'pachinko' ? 'bg-jade' : 'bg-brass'
                            }`}
                          />
                          <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-chalk">
                            {entry.name}
                          </span>
                          {isRecentNewMachine(entry.releaseMonth) && (
                            <span className="shrink-0 rounded-[4px] border border-brass/50 bg-brass/15 px-1.5 py-0.5 text-[10px] font-semibold text-brass">
                              新台
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 pl-2.5 text-[11px] text-pewter">
                          {entry.maker && <span className="truncate">{entry.maker}</span>}
                          {entry.maker && <span className="opacity-50">·</span>}
                          <span className="shrink-0">{getCatalogCategoryLabel(entry.category)}</span>
                          {metrics.coinPriceNum !== null && (
                            <span className="rounded-[4px] border border-brass/35 bg-brass/10 px-1.5 py-0.2 font-num text-[10.5px] font-semibold text-brass">
                              単価 {metrics.coinPriceNum.toFixed(1)}円
                            </span>
                          )}
                          {metrics.firstHitDenom !== null && (
                            <span className="rounded-[4px] border border-hairline bg-obsidian px-1.5 py-0.2 font-num text-[10.5px] text-chalk/85">
                              1/{Math.round(metrics.firstHitDenom)}
                            </span>
                          )}
                          {entry.counterDefs.length > 0 && (
                            <span className="shrink-0 font-num text-[10.5px] text-pewter">
                              判別{entry.counterDefs.length}
                            </span>
                          )}
                        </div>
                      </button>
                    </div>

                    {/* 下段：詳細を見る ＋ お気に入りトグル */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailEntry(entry)}
                        className="flex h-9 flex-1 items-center justify-center rounded-[7px] border border-hairline bg-obsidian text-[12px] font-medium text-chalk active:bg-panel-raised"
                      >
                        詳細・スペックを見る
                      </button>
                      <button
                        type="button"
                        disabled={isTogglingFav}
                        onClick={() => void handleToggleFavoriteFromCatalog(entry)}
                        className={`flex h-9 flex-1 items-center justify-center gap-1 rounded-[7px] text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                          isFavorite
                            ? 'favorite-machine-chip text-brass'
                            : 'bg-brass text-on-brass active:bg-brass-pressed'
                        }`}
                      >
                        {isTogglingFav ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <FavoriteStar
                            active={isFavorite}
                            size="sm"
                            tone={isFavorite ? 'default' : 'on-brass'}
                          />
                        )}
                        <span>{isFavorite ? 'お気に入り済み' : 'お気に入り登録'}</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* 機種詳細シート */}
      {(() => {
        const entry = detailEntry;
        const matchedRegistered = entry ? findRegisteredForEntry(entry) : undefined;
        const isFavorite = Boolean(matchedRegistered?.isFavorite);
        const isTogglingFav = entry ? catalogTogglingFavId === entry.catalogId : false;
        const subtitleParts: string[] = [];
        if (entry?.maker) subtitleParts.push(entry.maker);
        if (entry?.releaseMonth) subtitleParts.push(`${entry.releaseMonth.replace('-', '/')} 導入`);
        return (
          <BottomSheet
            open={entry !== null}
            onClose={() => setDetailEntry(null)}
            title={entry?.name ?? ''}
            subtitle={subtitleParts.length > 0 ? subtitleParts.join(' / ') : undefined}
            footer={
              entry ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={isTogglingFav}
                    onClick={() => void handleToggleFavoriteFromCatalog(entry)}
                    aria-pressed={isFavorite}
                    className={`flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[7px] text-[12.5px] font-semibold transition-colors disabled:opacity-50 ${
                      isFavorite
                        ? 'favorite-machine-chip text-brass'
                        : 'bg-brass text-on-brass active:bg-brass-pressed'
                    }`}
                  >
                    {isTogglingFav ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FavoriteStar
                        active={isFavorite}
                        size="sm"
                        tone={isFavorite ? 'default' : 'on-brass'}
                      />
                    )}
                    <span>{isFavorite ? 'お気に入り済み' : 'お気に入りに登録'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDetailEntry(null);
                      onEditFromCatalog(entry);
                    }}
                    className="flex h-10 items-center justify-center gap-1 rounded-[7px] border border-hairline bg-obsidian px-3 text-[12px] font-medium text-chalk active:bg-panel-raised"
                  >
                    <Pencil className="h-3.5 w-3.5 text-pewter" />
                    <span>項目を編集</span>
                  </button>
                </div>
              ) : undefined
            }
          >
            {entry && (() => {
              const openMode = getMachineInfoOpenMode();
              const linkTargetProps =
                openMode === 'chrome'
                  ? {}
                  : { target: '_blank' as const, rel: 'noopener noreferrer' };
              const chonboHref = buildMachineInfoUrl(
                entry.name,
                'chonborista',
                entry.infoUrls,
                openMode
              );
              const dmmHref = buildMachineInfoUrl(entry.name, 'dmm', entry.infoUrls, openMode);
              return (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={chonboHref}
                    {...linkTargetProps}
                    className="flex h-11 items-center justify-center gap-1.5 rounded-[8px] border border-brass/50 bg-brass/12 px-3 text-[13px] font-bold text-brass active:bg-brass/20"
                  >
                    <span>ちょんぼりすた</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </a>
                  <a
                    href={dmmHref}
                    {...linkTargetProps}
                    className="flex h-11 items-center justify-center gap-1.5 rounded-[8px] border border-control-border bg-obsidian px-3 text-[13px] font-bold text-chalk active:border-brass active:text-brass"
                  >
                    <span>DMMぱちタウン</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-[4px] border px-2 py-0.5 text-[11px] font-medium ${
                      getCatalogCategoryGroup(entry.category) === 'pachinko'
                        ? 'border-jade/35 bg-jade/10 text-jade'
                        : 'border-hairline bg-obsidian text-pewter'
                    }`}
                  >
                    {getCatalogCategoryLabel(entry.category)}
                  </span>
                  {entry.maker && (
                    <button
                      type="button"
                      onClick={() => {
                        const maker = entry.maker;
                        if (maker) {
                          setCatalogMaker((prev) => (prev === maker ? 'all' : maker));
                        }
                        setDetailEntry(null);
                      }}
                      className={`rounded-[4px] border px-2 py-0.5 text-[11px] transition-colors ${
                        catalogMaker === entry.maker
                          ? 'border-brass bg-brass/15 text-brass'
                          : 'border-hairline bg-obsidian text-pewter'
                      }`}
                    >
                      {entry.maker}
                    </button>
                  )}
                  {isRecentNewMachine(entry.releaseMonth) && (
                    <span className="rounded-[4px] border border-brass/50 bg-brass/20 px-2 py-0.5 text-[11px] font-semibold text-brass">
                      新台
                    </span>
                  )}
                  {entry.releaseMonth && (
                    <span className="rounded-[4px] border border-hairline bg-obsidian px-2 py-0.5 font-num text-[11px] font-medium text-pewter">
                      {entry.releaseMonth.replace('-', '/')}
                    </span>
                  )}
                  {(entry.tags ?? [])
                    .filter((t) => !(t === '新台' && entry.releaseMonth))
                    .map((tag) => (
                      <span
                        key={tag}
                        className="rounded-[4px] border border-hairline bg-obsidian px-2 py-0.5 text-[11px] text-pewter"
                      >
                        {tag}
                      </span>
                    ))}
                </div>

                {entry.counterDefs.length > 0 && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[12px] font-semibold text-chalk">
                        小役・判別カウンター項目
                      </span>
                      <span className="font-num text-[11px] font-medium text-brass">
                        {entry.counterDefs.length}項目
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {entry.counterDefs.map((d) => (
                        <span
                          key={d.id}
                          className="rounded-[6px] border border-hairline bg-obsidian px-2.5 py-1 text-[12px] text-chalk"
                        >
                          {d.label}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {entry.quickSpec && (
                  <MachineQuickSpecCard
                    key={entry.catalogId}
                    quickSpec={entry.quickSpec}
                    isPachinko={getCatalogCategoryGroup(entry.category) === 'pachinko'}
                  />
                )}

                {entry.memo && (
                  <div>
                    <div className="mb-1.5 text-[12px] font-semibold text-chalk">解析メモ</div>
                    <p className="whitespace-pre-wrap rounded-[8px] border border-hairline bg-obsidian p-3 text-[12px] leading-relaxed text-pewter">
                      {entry.memo}
                    </p>
                  </div>
                )}
              </div>
              );
            })()}
          </BottomSheet>
        );
      })()}

      <CatalogSyncConfirmSheet
        open={confirmPlan !== null}
        plan={confirmPlan}
        applying={applyingConfirm}
        onClose={() => setConfirmPlan(null)}
        onApply={handleApplyConfirm}
      />
    </div>
  );
}
