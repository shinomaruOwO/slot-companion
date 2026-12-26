import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, RefreshCw, RotateCcw } from 'lucide-react';
import { FavoriteStar } from '../../components/FavoriteStar';
import { createId } from '../../db/database';
import {
  createMachinePreset,
  setMachineFavorite,
} from '../../db/repositories';
import { normalizeCompareKey } from '../../db/normalize';
import { CATALOG_POLICY } from '../../domain/policies';
import type { MachinePreset } from '../../db/types';
import {
  CATALOG_SORT_OPTIONS,
  filterAndSortCatalogMachines,
  type CatalogCoinPriceFilter,
  type CatalogFirstHitFilter,
  type CatalogSortOption,
} from '../../db/catalogSearch';
import {
  CATALOG_ERA_OPTIONS,
  CATALOG_GROUP_OPTIONS,
  extractCatalogMakers,
  fetchMachineCatalog,
  getCatalogCategoryGroup,
  isRecentNewMachine,
  type CatalogEraFilter,
  type CatalogMachineCategory,
  type CatalogMachineEntry,
  type CatalogMachineGroup,
} from '../../db/presetCatalog';
import { SubPageHeader } from '../../components/SubPageHeader';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { CatalogDetailSheet } from './CatalogDetailSheet';
import { CatalogSyncConfirmSheet } from './CatalogSyncConfirmSheet';
import { MachineCatalogCard } from './MachineCatalogCard';
import { MachineCatalogFilters } from './MachineCatalogFilters';
import { useCatalogSync } from './useCatalogSync';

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
  const [showFavorites, setShowFavorites] = useState<boolean>(CATALOG_POLICY.initialShowFavorites);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [catalogTogglingFavId, setCatalogTogglingFavId] = useState<string | null>(null);
  const [detailEntry, setDetailEntry] = useState<CatalogMachineEntry | null>(null);

  const {
    catalogSyncing,
    syncConfirmPlan: confirmPlan,
    setSyncConfirmPlan: setConfirmPlan,
    applyingSyncConfirm: applyingConfirm,
    pendingUpdateCount,
    triggerCatalogSync: handleBulkCatalogSync,
    applySyncConfirm: handleApplyConfirm,
  } = useCatalogSync({
    machines: registeredMachines,
    catalogEntries: catalogItems,
    autoSync: false,
    onCatalogFetched: ({ machines: next, updatedAt }) => {
      setCatalogItems(next);
      setCatalogUpdatedAt(updatedAt);
      onCatalogLoadedRef.current?.(next);
    },
    onNotify,
  });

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
      onNotify('お気に入りの解除はマイページから機種を開いて行えます');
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
            className={`flex h-9 items-center gap-1 rounded-[8px] border px-3 text-[12px] font-semibold transition-colors disabled:opacity-60 ${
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
      <MachineCatalogFilters
        catalogItems={catalogItems}
        filteredCount={filteredCatalog.length}
        catalogQuery={catalogQuery}
        onChangeQuery={setCatalogQuery}
        catalogGroup={catalogGroup}
        onChangeGroup={setCatalogGroup}
        catalogCategory={catalogCategory}
        onChangeCategory={setCatalogCategory}
        smartCatalogCount={smartCatalogCount}
        medalCatalogCount={medalCatalogCount}
        pachinkoCatalogCount={pachinkoCatalogCount}
        catalogEra={catalogEra}
        onChangeEra={setCatalogEra}
        eraSelectOptions={eraSelectOptions}
        advancedOpen={advancedOpen}
        onToggleAdvancedOpen={() => setAdvancedOpen((prev) => !prev)}
        activeAdvancedFilterCount={activeAdvancedFilterCount}
        showFavorites={showFavorites}
        onToggleShowFavorites={() => setShowFavorites((prev) => !prev)}
        catalogFavoriteCount={catalogFavoriteCount}
        catalogMakers={catalogMakers}
        catalogMaker={catalogMaker}
        onChangeMaker={setCatalogMaker}
        makerSelectOptions={makerSelectOptions}
        catalogSort={catalogSort}
        onChangeSort={setCatalogSort}
        sortSelectOptions={sortSelectOptions}
        catalogCoinPrice={catalogCoinPrice}
        onChangeCoinPrice={setCatalogCoinPrice}
        catalogFirstHit={catalogFirstHit}
        onChangeFirstHit={setCatalogFirstHit}
        hasAnyFilter={hasAnyFilter}
        onResetAllFilters={resetAllFilters}
      />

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
                return (
                  <MachineCatalogCard
                    key={entry.catalogId}
                    entry={entry}
                    isFavorite={Boolean(matchedRegistered?.isFavorite)}
                    isTogglingFav={catalogTogglingFavId === entry.catalogId}
                    onOpenDetail={setDetailEntry}
                    onToggleFavorite={(target) => void handleToggleFavoriteFromCatalog(target)}
                  />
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
        return (
          <CatalogDetailSheet
            entry={entry}
            isFavorite={Boolean(matchedRegistered?.isFavorite)}
            isTogglingFav={entry ? catalogTogglingFavId === entry.catalogId : false}
            selectedMaker={catalogMaker}
            onClose={() => setDetailEntry(null)}
            onToggleFavorite={(target) => void handleToggleFavoriteFromCatalog(target)}
            onEditFromCatalog={onEditFromCatalog}
            onSelectMaker={(maker) =>
              setCatalogMaker((prev) => (prev === maker ? 'all' : maker))
            }
          />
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
