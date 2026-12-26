import { useMemo, useState } from 'react';
import { ChevronDown, Plus, Search, Trash2, X } from 'lucide-react';
import { BottomSheet } from '../../components/BottomSheet';
import { createId } from '../../db/database';
import { normalizeCompareKey, normalizeSearchKey } from '../../db/normalize';
import {
  getCatalogCategoryLabel,
  normalizeMachineCategory,
} from '../../db/presetCatalog';
import { saveMachineRankingList } from '../../db/repositories';
import type {
  MachineCategory,
  MachineRankingItem,
  MachineTierRank,
  RankingMediaKind,
} from '../../db/types';
import { MACHINE_TIER_MAX_ITEMS } from '../../domain/rankingLimits';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import {
  RankingMachinePickerSheet,
  type PickerCandidate,
} from './RankingMachinePickerSheet';
import type { MachineStatSummary } from './RankingSlotCard';
import { TIER_META_LIST } from './tierMeta';

interface MachineTierViewProps {
  mediaKind: RankingMediaKind;
  onChangeMediaKind: (next: RankingMediaKind) => void;
  items: MachineRankingItem[];
  allCandidates: PickerCandidate[];
  catalogLoading: boolean;
  catalogItemsCount: number;
  catalogError: string | null;
  onRequestRefreshCatalog: () => void;
  statsByKey: ReadonlyMap<string, MachineStatSummary>;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
  onSwipePrevTab?: () => void;
}

const EMPTY_RANK_MAP = new Map<string, number>();

export function MachineTierView({
  mediaKind,
  onChangeMediaKind,
  items,
  allCandidates,
  catalogLoading,
  catalogItemsCount,
  catalogError,
  onRequestRefreshCatalog,
  statsByKey,
  onNotify,
  onSwipePrevTab,
}: MachineTierViewProps) {
  const [filterTier, setFilterTier] = useState<'all' | MachineTierRank>('all');
  const [filterQuery, setFilterQuery] = useState('');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTargetTier, setPickerTargetTier] = useState<MachineTierRank>('S');
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerPlayedOnly, setPickerPlayedOnly] = useState(false);

  const mediaSwipe = useHorizontalSwipe({
    enabled: !pickerOpen && editingItemId === null,
    onSwipeLeft: () => {
      if (mediaKind === 'slot') onChangeMediaKind('pachinko');
    },
    onSwipeRight: () => {
      if (mediaKind === 'pachinko') onChangeMediaKind('slot');
      else onSwipePrevTab?.();
    },
  });

  const tierItems = useMemo(
    () => items.filter((item): item is MachineRankingItem & { tier: MachineTierRank } => Boolean(item.tier)),
    [items]
  );

  const countByTier = useMemo(() => {
    const counts: Record<MachineTierRank, number> = { S: 0, A: 0, B: 0, C: 0 };
    for (const item of tierItems) {
      counts[item.tier] += 1;
    }
    return counts;
  }, [tierItems]);

  const existingTierByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of tierItems) {
      const key = normalizeCompareKey(item.machineName);
      if (key) map.set(key, `${item.tier}ランク`);
    }
    return map;
  }, [tierItems]);

  const filteredTierItems = useMemo(() => {
    const qKey = normalizeSearchKey(filterQuery.trim());
    return tierItems.filter((item) => {
      if (filterTier !== 'all' && item.tier !== filterTier) return false;
      if (!qKey) return true;
      if (normalizeSearchKey(item.machineName).includes(qKey)) return true;
      if (item.maker && normalizeSearchKey(item.maker).includes(qKey)) return true;
      if (item.category) {
        const catLabel = getCatalogCategoryLabel(normalizeMachineCategory(item.category));
        if (normalizeSearchKey(catLabel).includes(qKey)) return true;
      }
      return false;
    });
  }, [tierItems, filterTier, filterQuery]);

  const pickerCandidates = useMemo(() => {
    const qKey = normalizeSearchKey(pickerQuery.trim());
    return allCandidates.filter((item) => {
      if (pickerPlayedOnly) {
        const stat = statsByKey.get(item.key);
        if (!stat || stat.count === 0) return false;
      }
      if (!qKey) return true;
      if (normalizeSearchKey(item.name).includes(qKey)) return true;
      if (item.maker && normalizeSearchKey(item.maker).includes(qKey)) return true;
      if (item.aliases.some((a) => normalizeSearchKey(a).includes(qKey))) return true;
      return item.tags.some((t) => normalizeSearchKey(t).includes(qKey));
    });
  }, [allCandidates, pickerPlayedOnly, pickerQuery, statsByKey]);

  const editingItem = useMemo(
    () => (editingItemId ? tierItems.find((i) => i.id === editingItemId) ?? null : null),
    [editingItemId, tierItems]
  );

  const openPickerForTier = (targetTier: MachineTierRank) => {
    setPickerTargetTier(targetTier);
    setPickerQuery('');
    setPickerPlayedOnly(false);
    setPickerOpen(true);
    onRequestRefreshCatalog();
  };

  const handleSelectCandidate = async (candidate: {
    name: string;
    catalogId?: string;
    machineId?: string;
    category?: MachineCategory;
    maker?: string;
    releaseMonth?: string;
  }) => {
    const targetKey = normalizeCompareKey(candidate.name);
    if (existingTierByKey.has(targetKey)) {
      onNotify(`「${candidate.name}」はすでにティア表に登録されています`, 'error');
      return;
    }
    if (tierItems.length >= MACHINE_TIER_MAX_ITEMS) {
      onNotify(`ティア表は最大${MACHINE_TIER_MAX_ITEMS}機種まで登録できます`, 'error');
      return;
    }
    const nextItems: MachineRankingItem[] = [
      ...tierItems,
      {
        id: createId(),
        ...(candidate.catalogId ? { catalogId: candidate.catalogId } : {}),
        ...(candidate.machineId ? { machineId: candidate.machineId } : {}),
        machineName: candidate.name,
        ...(candidate.category ? { category: candidate.category } : {}),
        ...(candidate.maker ? { maker: candidate.maker } : {}),
        ...(candidate.releaseMonth ? { releaseMonth: candidate.releaseMonth } : {}),
        comment: '',
        tier: pickerTargetTier,
      },
    ];
    await saveMachineRankingList(mediaKind, 'tier', nextItems);
    setPickerOpen(false);
    onNotify(`「${candidate.name}」を ${pickerTargetTier} ランクに追加しました`);
  };

  const handleAssignTier = async (nextTier: MachineTierRank) => {
    if (!editingItem) return;
    if (editingItem.tier === nextTier) {
      setEditingItemId(null);
      return;
    }
    const nextItems = tierItems.map((item) =>
      item.id === editingItem.id ? { ...item, tier: nextTier } : item
    );
    await saveMachineRankingList(mediaKind, 'tier', nextItems);
    setEditingItemId(null);
    onNotify(`「${editingItem.machineName}」を ${nextTier} ランクへ変更しました`);
  };

  const handleRemoveFromTier = async () => {
    if (!editingItem) return;
    const nextItems = tierItems.filter((item) => item.id !== editingItem.id);
    await saveMachineRankingList(mediaKind, 'tier', nextItems);
    setEditingItemId(null);
    onNotify(`「${editingItem.machineName}」をティア表から外しました`);
  };

  const visibleTiers = useMemo(
    () => (filterTier === 'all' ? TIER_META_LIST : TIER_META_LIST.filter((t) => t.id === filterTier)),
    [filterTier]
  );

  const hasActiveFilter = filterTier !== 'all' || filterQuery.trim().length > 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 上部コントロール（種別・ティア絞り込み・キーワード検索） */}
      <div className="border-b border-hairline bg-panel">
        <div className="mx-auto w-full max-w-[1040px] space-y-2.5 px-4 py-3 lg:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="grid flex-1 grid-cols-2 gap-1.5 rounded-[10px] border border-hairline bg-obsidian p-1 sm:max-w-[320px]">
              {(
                [
                  { id: 'slot', label: 'スロット' },
                  { id: 'pachinko', label: 'パチンコ' },
                ] as const
              ).map((opt) => {
                const active = mediaKind === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeMediaKind(opt.id)}
                    className={`flex h-9 items-center justify-center rounded-[7px] text-[13px] font-semibold transition-colors ${
                      active
                        ? 'bg-brass text-on-brass shadow-xs'
                        : 'text-pewter hover:text-chalk active:text-chalk'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => openPickerForTier(filterTier === 'all' ? 'S' : filterTier)}
              className="inline-flex h-10 shrink-0 items-center gap-1 rounded-[9px] bg-brass px-3 text-[12.5px] font-semibold text-on-brass active:bg-brass-pressed"
            >
              <Plus className="h-4 w-4" />
              <span>機種を追加</span>
            </button>
          </div>

          {/* ティア絞り込みチップ */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterTier('all')}
              className={`inline-flex h-8 items-center gap-1 rounded-[8px] border px-2.5 text-[12px] font-semibold transition-colors ${
                filterTier === 'all'
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-obsidian text-pewter active:text-chalk'
              }`}
            >
              <span>すべて</span>
              <span className="font-num text-[10.5px] opacity-80">{tierItems.length}</span>
            </button>
            {TIER_META_LIST.map((t) => {
              const active = filterTier === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilterTier(t.id)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-[8px] border px-2.5 text-[12px] font-semibold transition-colors ${
                    active
                      ? 'border-brass bg-brass/15 text-chalk'
                      : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                  }`}
                >
                  <span
                    className="inline-flex h-4 w-4 items-center justify-center rounded-[4px] text-[10px] font-black"
                    style={t.badgeStyle}
                  >
                    {t.label}
                  </span>
                  <span className="font-num text-[10.5px] opacity-80">{countByTier[t.id]}</span>
                </button>
              );
            })}
          </div>

          {/* 検索バー */}
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-pewter" />
            <input
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="ティア内の機種を絞り込み…"
              aria-label="ティア内の機種を絞り込み"
              className="h-9 w-full rounded-[9px] border border-hairline bg-obsidian pr-9 pl-9 text-[16px] text-chalk placeholder:text-pewter/70 focus:border-brass focus:outline-none sm:text-[13px]"
            />
            {filterQuery && (
              <button
                type="button"
                onClick={() => setFilterQuery('')}
                aria-label="検索をクリア"
                className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-pewter hover:text-chalk"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ティア別カードリスト本体（案2） */}
      <div
        {...mediaSwipe.handlers}
        style={{
          transform: mediaSwipe.dragOffset ? `translateX(${mediaSwipe.dragOffset}px)` : undefined,
          transition: mediaSwipe.isSwiping ? 'none' : 'transform 160ms ease-out',
        }}
        className="flex-1 overflow-y-auto px-3 py-3 pb-28 lg:px-6 lg:py-5 lg:pb-8"
      >
        <div className="mx-auto w-full max-w-[1040px] space-y-4">
          {tierItems.length === 0 ? (
            <div className="rounded-[14px] border border-dashed border-hairline bg-panel px-4 py-10 text-center">
              <p className="text-[14px] font-semibold text-chalk">
                {mediaKind === 'slot' ? 'スロット' : 'パチンコ'}のティア表はまだ空です
              </p>
              <p className="mt-1.5 text-[12px] text-pewter">
                好みの機種を S・A・B・C に振り分けて遊べます。マイ機種一覧にもティア色が連動します。
              </p>
              <button
                type="button"
                onClick={() => openPickerForTier('S')}
                className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-[9px] bg-brass px-4 text-[13px] font-semibold text-on-brass active:bg-brass-pressed"
              >
                <Plus className="h-4 w-4" />
                <span>最初の機種を追加する</span>
              </button>
            </div>
          ) : filteredTierItems.length === 0 && hasActiveFilter ? (
            <div className="rounded-[12px] border border-hairline bg-panel px-4 py-8 text-center">
              <p className="text-[13px] text-pewter">絞り込み条件に一致する機種はありません</p>
              <button
                type="button"
                onClick={() => {
                  setFilterTier('all');
                  setFilterQuery('');
                }}
                className="mt-3 rounded-[8px] border border-hairline bg-obsidian px-3 py-1.5 text-[12px] font-semibold text-brass"
              >
                絞り込みをリセット
              </button>
            </div>
          ) : (
            visibleTiers.map((tierMeta) => {
              const sectionItems = filteredTierItems.filter((item) => item.tier === tierMeta.id);
              return (
                <section key={tierMeta.id} className="space-y-2">
                  <div className="flex items-center justify-between px-0.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] text-[12.5px] font-black shadow-xs"
                        style={tierMeta.badgeStyle}
                      >
                        {tierMeta.label}
                      </span>
                      <span className="text-[13px] font-bold text-chalk">{tierMeta.desc}</span>
                      <span className="font-num text-[11px] text-pewter">
                        {sectionItems.length}機種
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openPickerForTier(tierMeta.id)}
                      className="inline-flex h-8 items-center gap-1 rounded-[7px] border border-hairline bg-panel px-2.5 text-[11.5px] font-semibold text-brass active:bg-panel-raised"
                    >
                      <Plus className="h-3 w-3" />
                      <span>追加</span>
                    </button>
                  </div>

                  {sectionItems.length > 0 ? (
                    <ul className="space-y-1.5 lg:grid lg:grid-cols-2 lg:gap-2.5 lg:space-y-0">
                      {sectionItems.map((item) => {
                        const stat = statsByKey.get(normalizeCompareKey(item.machineName));
                        const catLabel = item.category
                          ? getCatalogCategoryLabel(normalizeMachineCategory(item.category))
                          : null;
                        return (
                          <li
                            key={item.id}
                            className="flex items-center overflow-hidden rounded-[12px] border border-hairline bg-panel shadow-[var(--ios-card-shadow)]"
                          >
                            <span
                              aria-hidden="true"
                              className="w-[3.5px] shrink-0 self-stretch"
                              style={tierMeta.stripeStyle}
                            />
                            <button
                              type="button"
                              onClick={() => setEditingItemId(item.id)}
                              className="flex min-w-0 flex-1 items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-panel-raised/40 active:bg-panel-raised/70"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[14px] font-bold text-chalk">
                                  {item.machineName}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-pewter">
                                  {catLabel && <span>{catLabel}</span>}
                                  {item.maker && <span>{item.maker}</span>}
                                  {stat && stat.count > 0 && (
                                    <span className="font-num text-chalk/80">
                                      実戦{stat.count}戦
                                    </span>
                                  )}
                                </div>
                              </div>
                              <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[7px] border border-hairline bg-obsidian px-2.5 text-[11.5px] font-semibold text-chalk">
                                <span>変更</span>
                                <ChevronDown className="h-3.5 w-3.5 text-pewter" />
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div className="rounded-[10px] border border-dashed border-hairline/70 py-3 text-center text-[11.5px] text-pewter/75">
                      まだ登録されていません
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      </div>

      {/* ティア変更ボトムシート */}
      <BottomSheet
        open={Boolean(editingItem)}
        onClose={() => setEditingItemId(null)}
        title={editingItem?.machineName ?? 'ティアを変更'}
        subtitle="移動先のティアを選択"
      >
        {editingItem && (
          <div className="space-y-3">
            <div className="grid grid-cols-4 gap-2">
              {TIER_META_LIST.map((t) => {
                const active = editingItem.tier === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => void handleAssignTier(t.id)}
                    className={`flex flex-col items-center justify-center rounded-[12px] border py-3 transition-transform active:scale-95 ${
                      active
                        ? 'border-brass bg-brass/15 ring-1 ring-brass/40'
                        : 'border-hairline bg-obsidian hover:border-brass/40'
                    }`}
                  >
                    <span
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[15px] font-black shadow-xs"
                      style={t.badgeStyle}
                    >
                      {t.label}
                    </span>
                    <span className="mt-1.5 text-[10.5px] font-semibold text-pewter">
                      {t.desc.split('・')[0]}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => void handleRemoveFromTier()}
              className="flex h-11 w-full items-center justify-center gap-1.5 rounded-[10px] border border-crimson/35 bg-crimson/10 text-[13px] font-semibold text-crimson active:opacity-80"
            >
              <Trash2 className="h-4 w-4" />
              <span>ティア表から外す</span>
            </button>
          </div>
        )}
      </BottomSheet>

      {/* 機種選択シート */}
      <RankingMachinePickerSheet
        open={pickerOpen}
        mediaKind={mediaKind}
        era="tier"
        eraLabel={`${pickerTargetTier}ランク`}
        titleOverride={`${pickerTargetTier}ランクに追加する機種を選ぶ`}
        pickerTargetIndex={null}
        currentItemsCount={tierItems.length}
        pickerQuery={pickerQuery}
        onChangeQuery={setPickerQuery}
        pickerAllEras
        onToggleAllEras={() => {}}
        pickerPlayedOnly={pickerPlayedOnly}
        onTogglePlayedOnly={() => setPickerPlayedOnly((v) => !v)}
        pickerCandidates={pickerCandidates}
        catalogLoading={catalogLoading}
        catalogItemsCount={catalogItemsCount}
        catalogError={catalogError}
        currentRankIndexByKey={EMPTY_RANK_MAP}
        existingLabelByKey={existingTierByKey}
        statsByKey={statsByKey as Map<string, MachineStatSummary>}
        onClose={() => setPickerOpen(false)}
        onSelectCandidate={(candidate) => void handleSelectCandidate(candidate)}
      />
    </div>
  );
}
