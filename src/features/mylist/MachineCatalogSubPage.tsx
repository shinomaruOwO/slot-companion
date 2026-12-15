import { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Pencil, Plus, RefreshCw, Search, Star } from 'lucide-react';
import { createId } from '../../db/database';
import {
  applyCatalogSyncToMachines,
  createMachinePreset,
  setMachineFavorite,
} from '../../db/repositories';
import { normalizeCompareKey } from '../../db/normalize';
import type { MachinePreset } from '../../db/types';
import {
  CATALOG_ERA_OPTIONS,
  CATALOG_GROUP_OPTIONS,
  CATALOG_SUBCATEGORY_OPTIONS,
  extractCatalogMakers,
  fetchMachineCatalog,
  filterCatalogMachines,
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
import { MachineInfoLinkButton } from '../../components/MachineInfoLinkButton';
import { CatalogSyncConfirmSheet } from './CatalogSyncConfirmSheet';

interface MachineCatalogSubPageProps {
  registeredMachines: MachinePreset[];
  onBack: () => void;
  onEditFromCatalog: (entry: CatalogMachineEntry) => void;
  onCatalogLoaded?: (entries: CatalogMachineEntry[]) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function MachineCatalogSubPage({
  registeredMachines,
  onBack,
  onEditFromCatalog,
  onCatalogLoaded,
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
  const [catalogFavoriteOnly, setCatalogFavoriteOnly] = useState(false);
  const [catalogAddingId, setCatalogAddingId] = useState<string | null>(null);
  const [catalogTogglingFavId, setCatalogTogglingFavId] = useState<string | null>(null);
  const [detailEntry, setDetailEntry] = useState<CatalogMachineEntry | null>(null);
  const [confirmPlan, setConfirmPlan] = useState<CatalogSyncPlan | null>(null);
  const [applyingConfirm, setApplyingConfirm] = useState(false);

  const loadCatalog = async (forceReload = false) => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const payload = await fetchMachineCatalog(forceReload);
      setCatalogItems(payload.machines);
      setCatalogUpdatedAt(payload.updatedAt);
      onCatalogLoaded?.(payload.machines);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'カタログの読み込みに失敗しました');
    } finally {
      setCatalogLoading(false);
    }
  };

  useEffect(() => {
    void loadCatalog(false);
  }, []);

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
    const base = filterCatalogMachines(
      catalogItems,
      catalogQuery,
      catalogGroup,
      catalogCategory,
      catalogEra,
      catalogMaker
    );
    const isEntryFavorite = (entry: CatalogMachineEntry): boolean => {
      const matched =
        registeredByCatalogId.get(entry.catalogId) ??
        registeredByNameKey.get(normalizeCompareKey(entry.name));
      return Boolean(matched?.isFavorite);
    };
    const filtered = catalogFavoriteOnly ? base.filter(isEntryFavorite) : base;
    return [...filtered].sort(
      (a, b) => Number(isEntryFavorite(b)) - Number(isEntryFavorite(a))
    );
  }, [
    catalogItems,
    catalogQuery,
    catalogGroup,
    catalogCategory,
    catalogEra,
    catalogMaker,
    catalogFavoriteOnly,
    registeredByCatalogId,
    registeredByNameKey,
  ]);
  const { smartCatalogCount, medalCatalogCount, pachinkoCatalogCount, newCatalogCount } = useMemo(() => {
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
    setCatalogTogglingFavId(entry.catalogId);
    try {
      const existing = findRegisteredForEntry(entry);
      if (existing) {
        const next = !existing.isFavorite;
        await setMachineFavorite(existing.id, next);
        onNotify(
          next
            ? `「${entry.name}」をお気に入りに登録しました`
            : `「${entry.name}」のお気に入りを解除しました`
        );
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
      onNotify(`「${entry.name}」をマイリストに追加し、お気に入り登録しました`);
    } catch {
      onNotify('お気に入りの更新に失敗しました', 'error');
    } finally {
      setCatalogTogglingFavId(null);
    }
  };

  const handleQuickAdd = async (entry: CatalogMachineEntry) => {
    setCatalogAddingId(entry.catalogId);
    try {
      const existing = registeredMachines.find(
        (m) =>
          (entry.catalogId && m.catalogId === entry.catalogId) ||
          normalizeCompareKey(m.name) === normalizeCompareKey(entry.name)
      );

      if (existing) {
        const plan = planCatalogSync([existing], [entry]);
        if (plan.autoUpdate.length === 0 && plan.needsConfirm.length === 0) {
          onNotify(`「${entry.name}」はすでに最新の内容です`);
          return;
        }
        if (plan.needsConfirm.length > 0) {
          setConfirmPlan(plan);
          return;
        }
        await applyCatalogSyncToMachines([{ machineId: existing.id, entry }]);
        onNotify(`「${entry.name}」を最新カタログの内容に更新しました`);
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
      });
      onNotify(`「${entry.name}」を追加しました（判別 ${defs.length}項目）`);
    } catch {
      onNotify('機種の追加・更新に失敗しました', 'error');
    } finally {
      setCatalogAddingId(null);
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
        count === 1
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
        onNotify('共有カタログを最新の内容に更新しました');
        return;
      }

      const plan = planCatalogSync(registeredMachines, payload.machines);
      const totalUpdates = plan.autoUpdate.length + plan.needsConfirm.length;
      if (totalUpdates === 0) {
        onNotify('登録済みの機種はすべて最新の共有カタログと一致しています');
        return;
      }

      if (plan.needsConfirm.length === 0) {
        const count = await applyCatalogSyncToMachines(
          plan.autoUpdate.map((c) => ({ machineId: c.machine.id, entry: c.catalogEntry }))
        );
        onNotify(`${count}件の機種を最新の共有カタログに反映しました`);
        return;
      }

      setConfirmPlan(plan);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : '共有カタログの読み込みに失敗しました',
        'error'
      );
    } finally {
      setCatalogSyncing(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubPageHeader
        title="共有機種カタログ"
        subtitle={
          catalogUpdatedAt
            ? `更新日 ${catalogUpdatedAt} / 1タップで小役カウンター付き追加`
            : '人気機種の小役カウンター・解析メモを1タップで追加'
        }
        onBack={onBack}
        maxWidthClass="max-w-[1040px]"
        rightSlot={
          <button
            type="button"
            disabled={catalogSyncing}
            onClick={() => void handleBulkCatalogSync()}
            title="最新の共有カタログを確認・登録済み機種へ反映"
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

      {/* 検索＆カテゴリフィルタ（上部固定） */}
      <div className="shrink-0 border-b border-hairline bg-panel/70">
        <div className="mx-auto w-full max-w-[1040px] space-y-2 px-4 py-3 lg:px-6">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-pewter" />
            <input
              type="text"
              value={catalogQuery}
              onChange={(e) => setCatalogQuery(e.target.value)}
              placeholder="機種名・略称・メーカーで検索（例：サミー、ハナビ、リコリコ）"
              className="h-10 w-full rounded-[8px] border border-hairline bg-obsidian pl-9 pr-3 text-[16px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none sm:text-[13.5px]"
            />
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

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCatalogFavoriteOnly((prev) => !prev)}
              className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-[6px] border px-2.5 text-[11.5px] font-semibold transition-colors ${
                catalogFavoriteOnly
                  ? 'favorite-machine-chip text-brass'
                  : 'border-hairline bg-obsidian text-pewter active:text-chalk'
              }`}
            >
              <Star
                className={`h-3.5 w-3.5 ${
                  catalogFavoriteOnly ? 'fill-brass text-brass' : 'text-brass/80'
                }`}
              />
              <span>お気に入り</span>
              <span className="font-num text-[10.5px] opacity-80">{catalogFavoriteCount}</span>
            </button>

            <select
              aria-label="年代・新台で絞り込み"
              value={catalogEra}
              onChange={(e) => setCatalogEra(e.target.value as CatalogEraFilter)}
              className="h-8 w-[116px] shrink-0 rounded-[6px] border border-hairline bg-obsidian px-2 text-[11.5px] text-chalk focus:border-brass focus:outline-none"
            >
              {CATALOG_ERA_OPTIONS.map((era) => (
                <option key={era.id} value={era.id}>
                  {era.id === 'new' && newCatalogCount > 0
                    ? `${era.label} (${newCatalogCount})`
                    : era.label}
                </option>
              ))}
            </select>

            {catalogMakers.length > 0 && (
              <select
                aria-label="メーカー絞り込み"
                value={catalogMaker}
                onChange={(e) => setCatalogMaker(e.target.value)}
                className="h-8 min-w-[120px] flex-1 rounded-[6px] border border-hairline bg-obsidian px-2 text-[11.5px] text-chalk focus:border-brass focus:outline-none"
              >
                <option value="all">すべてのメーカー</option>
                {catalogMakers.map((mk) => (
                  <option key={mk} value={mk}>
                    {mk}
                  </option>
                ))}
              </select>
            )}

            <span className="shrink-0 font-num text-[11px] text-pewter">
              {filteredCatalog.length}/{catalogItems.length}件
            </span>
          </div>
        </div>
      </div>

      {/* カタログ一覧 */}
      <div className="flex-1 overflow-y-auto px-3 py-3 pb-28 lg:px-6 lg:py-5 lg:pb-8">
        <div className="mx-auto w-full max-w-[1040px]">
          {catalogLoading ? (
            <div className="flex items-center justify-center gap-2 px-4 py-12 text-[13px] text-pewter">
              <Loader2 className="h-4 w-4 animate-spin text-brass" />
              <span>カタログを読み込み中…</span>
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
            <div className="px-4 py-12 text-center text-[13px] text-pewter">
              {catalogFavoriteOnly
                ? 'お気に入り登録済みの機種が見つかりませんでした（★ボタンで追加できます）'
                : '一致する機種が見つかりませんでした'}
            </div>
          ) : (
            <ul className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
              {filteredCatalog.map((entry) => {
                const matchedRegistered = findRegisteredForEntry(entry);
                const isRegistered = Boolean(matchedRegistered);
                const isFavorite = Boolean(matchedRegistered?.isFavorite);
                const isAdding = catalogAddingId === entry.catalogId;
                const isTogglingFav = catalogTogglingFavId === entry.catalogId;
                const group = getCatalogCategoryGroup(entry.category);
                return (
                  <li
                    key={entry.catalogId}
                    className={`flex flex-col justify-between space-y-2.5 rounded-[11px] border p-3 transition-colors ${
                      isFavorite ? 'favorite-machine-card' : 'border-hairline bg-panel'
                    }`}
                  >
                    {/* 上段：機種名（1行省略）＋ 極小サブ情報 ＋ ★ボタン */}
                    <div className="flex items-start gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailEntry(entry)}
                        className="min-w-0 flex-1 space-y-1 text-left"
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
                          {isRegistered && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[4px] border border-jade/40 bg-jade/10 px-1.5 py-0.5 text-[10px] font-semibold text-jade">
                              <Check className="h-2.5 w-2.5" />
                              済
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 truncate pl-2.5 text-[11px] text-pewter">
                          {entry.maker && (
                            <>
                              <span className="truncate">{entry.maker}</span>
                              <span className="opacity-50">·</span>
                            </>
                          )}
                          <span className="shrink-0">{getCatalogCategoryLabel(entry.category)}</span>
                          {entry.counterDefs.length > 0 && (
                            <>
                              <span className="opacity-50">·</span>
                              <span className="shrink-0 font-num font-medium text-brass">
                                判別 {entry.counterDefs.length}項目
                              </span>
                            </>
                          )}
                        </div>
                      </button>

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
                        <Star
                          className={`h-[18px] w-[18px] transition-colors ${
                            isFavorite
                              ? 'fill-brass text-brass drop-shadow-[0_0_6px_rgba(223,169,75,0.55)]'
                              : 'text-pewter/45 hover:text-brass/80'
                          }`}
                        />
                      </button>
                    </div>

                    {/* 下段：押しやすい2ボタン */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailEntry(entry)}
                        className="flex h-9 flex-1 items-center justify-center rounded-[7px] border border-hairline bg-obsidian text-[12px] font-medium text-chalk active:bg-panel-raised"
                      >
                        詳細を見る
                      </button>
                      <button
                        type="button"
                        disabled={isAdding}
                        onClick={() => void handleQuickAdd(entry)}
                        className={`flex h-9 flex-[1.2] items-center justify-center gap-1 rounded-[7px] text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                          isRegistered
                            ? 'border border-jade/45 bg-jade/10 text-jade active:bg-jade/20'
                            : 'bg-brass text-on-brass active:bg-brass-pressed'
                        }`}
                      >
                        {isAdding ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : isRegistered ? (
                          <RefreshCw className="h-3.5 w-3.5" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                        <span>{isRegistered ? '最新に更新' : '1タップ追加'}</span>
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
        const isRegistered = Boolean(matchedRegistered);
        const isFavorite = Boolean(matchedRegistered?.isFavorite);
        const isAdding = entry ? catalogAddingId === entry.catalogId : false;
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
                    aria-label={isFavorite ? 'お気に入りを解除' : 'お気に入りに登録'}
                    aria-pressed={isFavorite}
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[7px] border transition-colors disabled:opacity-50 ${
                      isFavorite
                        ? 'favorite-machine-chip text-brass'
                        : 'border-hairline bg-obsidian text-pewter active:text-brass'
                    }`}
                  >
                    <Star
                      className={`h-4 w-4 ${
                        isFavorite ? 'fill-brass text-brass' : ''
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    disabled={isAdding}
                    onClick={() => void handleQuickAdd(entry)}
                    className="flex h-10 flex-1 items-center justify-center gap-1 rounded-[7px] bg-brass text-[12.5px] font-semibold text-on-brass active:bg-brass-pressed disabled:opacity-50"
                  >
                    {isAdding ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    <span>{isRegistered ? '最新項目で更新' : '1タップで追加'}</span>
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
                    <span>編集して追加</span>
                  </button>
                  <MachineInfoLinkButton
                    machineName={entry.name}
                    variant="icon"
                    className="h-10 w-10 rounded-[7px]"
                  />
                </div>
              ) : undefined
            }
          >
            {entry && (
              <div className="space-y-4">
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
                        setCatalogMaker((prev) => (prev === entry.maker ? 'all' : entry.maker!));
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
                  {isRegistered && (
                    <span className="inline-flex items-center gap-0.5 rounded-[4px] border border-jade/40 bg-jade/10 px-2 py-0.5 text-[11px] font-semibold text-jade">
                      <Check className="h-3 w-3" />
                      マイリスト登録済み
                    </span>
                  )}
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

                {entry.memo && (
                  <div>
                    <div className="mb-1.5 text-[12px] font-semibold text-chalk">解析メモ</div>
                    <p className="whitespace-pre-wrap rounded-[8px] border border-hairline bg-obsidian p-3 text-[12px] leading-relaxed text-pewter">
                      {entry.memo}
                    </p>
                  </div>
                )}
              </div>
            )}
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
