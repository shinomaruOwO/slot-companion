import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  ChevronDown,
  ChevronRight,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { BottomSheet } from '../../components/BottomSheet';
import { UnlinkedBadge } from '../../components/UnlinkedBadge';
import { useDragReorder } from '../../hooks/useDragReorder';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { normalizeCompareKey } from '../../db/normalize';
import {
  CATALOG_SUBCATEGORY_OPTIONS,
  getCatalogCategoryGroup,
  getCatalogCategoryLabel,
  normalizeMachineCategory,
  type CatalogMachineCategory,
} from '../../db/presetCatalog';
import { setMachineTier } from '../../db/repositories';
import type { MachinePreset, MachineTierRank } from '../../db/types';
import { TIER_META_BY_RANK, TIER_META_LIST } from './tierMeta';

interface MachinesTabViewProps {
  machines: MachinePreset[];
  myListMachines: MachinePreset[];
  filteredMachines: MachinePreset[];
  mySlotMachineCount: number;
  mySmartMachineCount: number;
  myMedalMachineCount: number;
  myPachinkoMachineCount: number;
  machineMediaKind: 'slot' | 'pachinko';
  machineFilterGroup: 'all' | 'smart' | 'medal';
  machineFilterCategory: 'all' | CatalogMachineCategory;
  onChangeMediaKind: (kind: 'slot' | 'pachinko') => void;
  onChangeFilterGroup: (group: 'all' | 'smart' | 'medal') => void;
  onChangeFilterCategory: (cat: 'all' | CatalogMachineCategory) => void;
  pendingCatalogUpdateCount: number;
  catalogSyncing: boolean;
  onOneTapCatalogSync: () => void;
  unlinkedCount: number;
  unlinkedMachineKeys: ReadonlySet<string>;
  onOpenUnlinked: () => void;
  onOpenCatalog: () => void;
  onOpenEditMachine: (machine: MachinePreset) => void;
  sessionCountByMachineKey?: ReadonlyMap<string, number>;
  onOpenMachineHistory?: (machineName: string) => void;
  onNotify?: (text: string, tone?: 'neutral' | 'error') => void;
  reorderMode: boolean;
  onEnterReorderMode: () => void;
  onCommitMachineOrder: (nextIds: string[]) => void;
}

export function MachinesTabView({
  machines,
  myListMachines,
  filteredMachines,
  mySlotMachineCount,
  mySmartMachineCount,
  myMedalMachineCount,
  myPachinkoMachineCount,
  machineMediaKind,
  machineFilterGroup,
  machineFilterCategory,
  onChangeMediaKind,
  onChangeFilterGroup,
  onChangeFilterCategory,
  pendingCatalogUpdateCount,
  catalogSyncing,
  onOneTapCatalogSync,
  unlinkedCount,
  unlinkedMachineKeys,
  onOpenUnlinked,
  onOpenCatalog,
  onOpenEditMachine,
  sessionCountByMachineKey,
  onOpenMachineHistory,
  onNotify,
  reorderMode,
  onEnterReorderMode,
  onCommitMachineOrder,
}: MachinesTabViewProps) {
  const [viewMode, setViewMode] = useState<'list' | 'tier'>('list');
  const [filterTier, setFilterTier] = useState<'all' | MachineTierRank>('all');
  const [tierEditingMachine, setTierEditingMachine] = useState<MachinePreset | null>(null);

  const effectiveViewMode = reorderMode ? 'list' : viewMode;

  const currentMediaMachines = useMemo(
    () =>
      myListMachines.filter((m) => {
        const group = m.category ? getCatalogCategoryGroup(m.category) : 'smart';
        return machineMediaKind === 'pachinko' ? group === 'pachinko' : group !== 'pachinko';
      }),
    [myListMachines, machineMediaKind]
  );

  const tierCountByRank = useMemo(() => {
    const counts: Record<MachineTierRank, number> = { S: 0, A: 0, B: 0 };
    for (const m of currentMediaMachines) {
      if (m.tier) counts[m.tier] += 1;
    }
    return counts;
  }, [currentMediaMachines]);

  const tierFilteredMachines = useMemo(() => {
    if (filterTier === 'all') return filteredMachines;
    return filteredMachines.filter((m) => m.tier === filterTier);
  }, [filteredMachines, filterTier]);

  const machineIds = useMemo(() => tierFilteredMachines.map((m) => m.id), [tierFilteredMachines]);
  const { listRef, orderedIds, draggingId, getLongPressDragProps, getDragItemStyle } =
    useDragReorder({
      ids: machineIds,
      enabled: tierFilteredMachines.length > 1 && effectiveViewMode === 'list',
      onCommitOrder: onCommitMachineOrder,
    });
  const displayMachines = useMemo(() => {
    const byId = new Map(tierFilteredMachines.map((m) => [m.id, m]));
    return orderedIds.map((id) => byId.get(id)).filter((m): m is MachinePreset => Boolean(m));
  }, [tierFilteredMachines, orderedIds]);

  const handleAssignTier = async (machine: MachinePreset, nextTier: MachineTierRank | null) => {
    await setMachineTier(machine.id, nextTier);
    setTierEditingMachine(null);
    if (nextTier) {
      onNotify?.(`「${machine.name}」を ${TIER_META_BY_RANK[nextTier].label} に設定しました`);
    } else {
      onNotify?.(`「${machine.name}」の色分けを解除しました`);
    }
  };

  const mediaSwipe = useHorizontalSwipe({
    enabled: !reorderMode && draggingId === null && myListMachines.length > 0,
    onSwipeLeft: () => {
      if (machineMediaKind === 'slot') {
        onChangeMediaKind('pachinko');
        onChangeFilterGroup('all');
        onChangeFilterCategory('all');
      }
    },
    onSwipeRight: () => {
      if (machineMediaKind === 'pachinko') {
        onChangeMediaKind('slot');
        onChangeFilterGroup('all');
        onChangeFilterCategory('all');
      }
    },
  });

  const hasControlsPanel =
    (machines.length > 0 && pendingCatalogUpdateCount > 0) ||
    unlinkedCount > 0 ||
    myListMachines.length > 0;

  return (
    <div className="pb-4 lg:space-y-4">
      {hasControlsPanel && (
        <div className="mx-3 mt-2 space-y-2.5 rounded-[18px] bg-panel p-3.5 shadow-[var(--ios-card-shadow)] lg:mx-0 lg:mt-0">
          {machines.length > 0 && pendingCatalogUpdateCount > 0 && (
          <button
            type="button"
            disabled={catalogSyncing}
            onClick={onOneTapCatalogSync}
            className="flex w-full items-center justify-between gap-2 rounded-[8px] border border-jade/45 bg-jade/10 px-3 py-2 text-left transition-colors active:bg-jade/20 disabled:opacity-60"
          >
            <div className="flex min-w-0 items-center gap-2">
              {catalogSyncing ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-jade" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 shrink-0 text-jade" />
              )}
              <span className="truncate text-[12px] font-semibold text-chalk">
                {catalogSyncing
                  ? '最新の機種一覧を確認中…'
                  : `機種一覧に更新あり（${pendingCatalogUpdateCount}件）`}
              </span>
            </div>
            <span className="shrink-0 rounded-[5px] bg-jade px-2.5 py-0.5 text-[11px] font-semibold text-obsidian">
              {catalogSyncing ? '確認中' : '反映'}
            </span>
          </button>
        )}

        {unlinkedCount > 0 && (
          <button
            type="button"
            onClick={onOpenUnlinked}
            className="flex min-h-10 w-full items-center justify-between gap-2 rounded-[10px] border px-3 py-2 text-left transition-colors active:opacity-85"
            style={{
              borderColor: 'var(--warn-border)',
              backgroundColor: 'var(--warn-bg)',
            }}
          >
            <div className="flex min-w-0 items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" style={{ color: 'var(--warn-text)' }} />
              <span className="truncate text-[12.5px] font-semibold text-chalk">
                機種一覧に未連携の機種が {unlinkedCount}件 あります
              </span>
            </div>
            <span
              className="inline-flex h-8 shrink-0 items-center rounded-[6px] border px-2.5 text-[11.5px] font-bold"
              style={{
                color: 'var(--warn-text)',
                borderColor: 'var(--warn-border)',
                backgroundColor: 'var(--color-obsidian)',
              }}
            >
              確認・変更
            </span>
          </button>
        )}

        {myListMachines.length > 0 && (
          <div className="space-y-2">
            {/* スロット / パチンコ 2分割切替 ＋ リスト/ティア切替 */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="grid flex-1 grid-cols-2 gap-1.5 rounded-[10px] border border-hairline bg-obsidian p-1 sm:max-w-[320px]">
                {(
                  [
                    { id: 'slot', label: 'スロット', count: mySlotMachineCount },
                    { id: 'pachinko', label: 'パチンコ', count: myPachinkoMachineCount },
                  ] as const
                ).map((opt) => {
                  const active = machineMediaKind === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onChangeMediaKind(opt.id);
                        onChangeFilterGroup('all');
                        onChangeFilterCategory('all');
                      }}
                      className={`flex h-9 items-center justify-center gap-1.5 rounded-[7px] text-[13px] font-semibold transition-colors ${
                        active
                          ? 'bg-brass text-on-brass shadow-xs'
                          : 'text-pewter hover:text-chalk active:text-chalk'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 font-num text-[10.5px] font-bold ${
                          active ? 'bg-on-brass/15 text-on-brass' : 'bg-panel text-pewter'
                        }`}
                      >
                        {opt.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {!reorderMode && (
                <div className="inline-flex shrink-0 rounded-[9px] border border-hairline bg-obsidian p-0.5 text-[11.5px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={`rounded-[7px] px-2.5 py-1.5 transition-colors ${
                      effectiveViewMode === 'list'
                        ? 'bg-brass text-on-brass shadow-xs'
                        : 'text-pewter hover:text-chalk'
                    }`}
                  >
                    リスト
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('tier')}
                    className={`rounded-[7px] px-2.5 py-1.5 transition-colors ${
                      effectiveViewMode === 'tier'
                        ? 'bg-brass text-on-brass shadow-xs'
                        : 'text-pewter hover:text-chalk'
                    }`}
                  >
                    ティア
                  </button>
                </div>
              )}
            </div>

            {/* ティア絞り込みチップ */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilterTier('all')}
                className={`inline-flex h-8 items-center gap-1 rounded-[8px] border px-2.5 text-[11.5px] font-semibold transition-colors ${
                  filterTier === 'all'
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                }`}
              >
                <span>すべて</span>
                <span className="font-num text-[10px] opacity-80">
                  {currentMediaMachines.length}
                </span>
              </button>
              {TIER_META_LIST.map((t) => {
                const active = filterTier === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFilterTier(t.id)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-[8px] border px-2.5 text-[11.5px] font-semibold transition-colors ${
                      active
                        ? 'border-brass bg-brass/15 text-chalk'
                        : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={t.badgeStyle}
                    />
                    <span>{t.label}</span>
                    <span className="font-num text-[10px] opacity-80">
                      {tierCountByRank[t.id]}
                    </span>
                  </button>
                );
              })}
            </div>

            {machineMediaKind === 'slot' ? (
              <>
                <div className="grid grid-cols-3 gap-1 rounded-[8px] border border-hairline bg-obsidian p-1">
                  {(
                    [
                      { id: 'all', label: 'すべて', count: mySlotMachineCount },
                      { id: 'smart', label: 'スマスロ', count: mySmartMachineCount },
                      { id: 'medal', label: 'メダル機', count: myMedalMachineCount },
                    ] as const
                  ).map((opt) => {
                    const active = machineFilterGroup === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onChangeFilterGroup(opt.id);
                          onChangeFilterCategory('all');
                        }}
                        className={`flex h-9 items-center justify-center gap-1 rounded-[7px] text-[12px] font-semibold transition-colors ${
                          active ? 'bg-brass text-on-brass' : 'text-pewter active:text-chalk'
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span
                          className={`font-num text-[10px] ${
                            active ? 'text-on-brass/80' : 'text-pewter/70'
                          }`}
                        >
                          {opt.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {machineFilterGroup !== 'all' && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {CATALOG_SUBCATEGORY_OPTIONS[machineFilterGroup].map((sub) => {
                      const subCount =
                        sub.id === 'all'
                          ? machineFilterGroup === 'smart'
                            ? mySmartMachineCount
                            : myMedalMachineCount
                          : myListMachines.filter(
                              (m) =>
                                m.category && normalizeMachineCategory(m.category) === sub.id
                            ).length;
                      const active = machineFilterCategory === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => onChangeFilterCategory(sub.id)}
                          className={`inline-flex h-9 items-center gap-1 rounded-[8px] border px-2.5 text-[12px] font-medium transition-colors ${
                            active
                              ? 'border-brass bg-brass/15 text-brass'
                              : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                          }`}
                        >
                          <span>{sub.label}</span>
                          <span className="font-num text-[10px] opacity-75">{subCount}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {CATALOG_SUBCATEGORY_OPTIONS.pachinko.map((sub) => {
                  const subCount =
                    sub.id === 'all'
                      ? myPachinkoMachineCount
                      : myListMachines.filter(
                          (m) => m.category && normalizeMachineCategory(m.category) === sub.id
                        ).length;
                  const active = machineFilterCategory === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => onChangeFilterCategory(sub.id)}
                      className={`inline-flex h-9 items-center gap-1 rounded-[8px] border px-2.5 text-[12px] font-medium transition-colors ${
                        active
                          ? 'border-brass bg-brass/15 text-brass'
                          : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                      }`}
                    >
                      <span>{sub.label}</span>
                      <span className="font-num text-[10px] opacity-75">{subCount}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {myListMachines.length === 0 ? (
        <div className="px-4 py-12 text-center">
          <p className="text-[14px] text-chalk">マイ機種はまだありません</p>
          <p className="mt-1.5 text-[12px] text-pewter">
            右上の「＋」または下のボタンから機種一覧を開いて追加できます。
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onOpenCatalog}
              className="h-11 rounded-[8px] bg-brass px-5 text-[14px] font-semibold text-on-brass active:bg-brass-pressed"
            >
              機種一覧から探す
            </button>
          </div>
        </div>
      ) : (
        <div
          {...(reorderMode || draggingId ? {} : mediaSwipe.handlers)}
          style={{
            transform:
              !reorderMode && !draggingId && mediaSwipe.dragOffset
                ? `translateX(${mediaSwipe.dragOffset}px)`
                : undefined,
            transition: mediaSwipe.isSwiping ? 'none' : 'transform 160ms ease-out',
          }}
        >
          {displayMachines.length === 0 ? (
            <div className="px-4 py-10 text-center text-[13px] text-pewter">
              この条件に該当するマイ機種はありません
            </div>
          ) : effectiveViewMode === 'tier' ? (
            <div className="space-y-4 px-3 py-3 lg:p-0">
              {(filterTier === 'all'
                ? TIER_META_LIST
                : TIER_META_LIST.filter((t) => t.id === filterTier)
              ).map((tierMeta) => {
                const groupItems = displayMachines.filter((m) => m.tier === tierMeta.id);
                return (
                  <section key={tierMeta.id} className="space-y-2">
                    <div className="flex items-center justify-between px-0.5">
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-flex h-6 items-center justify-center rounded-[6px] px-2 text-[11.5px] font-black shadow-xs"
                          style={tierMeta.badgeStyle}
                        >
                          {tierMeta.label}
                        </span>
                        <span className="text-[12px] text-pewter">{tierMeta.desc}</span>
                      </div>
                      <span className="font-num text-[11px] text-pewter">
                        {groupItems.length}機種
                      </span>
                    </div>

                    {groupItems.length > 0 ? (
                      <ul className="space-y-1.5 lg:grid lg:grid-cols-2 lg:gap-2.5 lg:space-y-0">
                        {groupItems.map((machine) => {
                          const machineKey = normalizeCompareKey(machine.name);
                          const sessionCount = sessionCountByMachineKey?.get(machineKey) ?? 0;
                          return (
                            <li
                              key={machine.id}
                              className="flex items-center overflow-hidden rounded-[10px] border border-hairline bg-panel"
                            >
                              <span
                                aria-hidden="true"
                                className="w-[3.5px] shrink-0 self-stretch"
                                style={tierMeta.stripeStyle}
                              />
                              <button
                                type="button"
                                onClick={() => setTierEditingMachine(machine)}
                                className="flex min-w-0 flex-1 items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-panel-raised/40 active:bg-panel-raised/70"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-[14px] font-semibold text-chalk">
                                    {machine.name}
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-pewter">
                                    {machine.category && (
                                      <span>{getCatalogCategoryLabel(machine.category)}</span>
                                    )}
                                    {sessionCount > 0 && (
                                      <span className="font-num text-chalk/80">
                                        {sessionCount}戦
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
                      <div className="rounded-[10px] border border-dashed border-hairline/70 py-2.5 text-center text-[11.5px] text-pewter/75">
                        まだ登録されていません
                      </div>
                    )}
                  </section>
                );
              })}

              {filterTier === 'all' && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between px-0.5">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-6 items-center justify-center rounded-[6px] border border-hairline bg-obsidian px-2 text-[11.5px] font-bold text-pewter">
                        未設定
                      </span>
                      <span className="text-[12px] text-pewter">タップして色分け</span>
                    </div>
                    <span className="font-num text-[11px] text-pewter">
                      {displayMachines.filter((m) => !m.tier).length}機種
                    </span>
                  </div>
                  <ul className="space-y-1.5 lg:grid lg:grid-cols-2 lg:gap-2.5 lg:space-y-0">
                    {displayMachines
                      .filter((m) => !m.tier)
                      .map((machine) => (
                        <li
                          key={machine.id}
                          className="flex items-center overflow-hidden rounded-[10px] border border-hairline bg-panel"
                        >
                          <button
                            type="button"
                            onClick={() => setTierEditingMachine(machine)}
                            className="flex min-w-0 flex-1 items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-panel-raised/40 active:bg-panel-raised/70"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[14px] font-semibold text-chalk">
                                {machine.name}
                              </div>
                              {machine.category && (
                                <div className="mt-0.5 text-[11px] text-pewter">
                                  {getCatalogCategoryLabel(machine.category)}
                                </div>
                              )}
                            </div>
                            <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[7px] border border-hairline bg-obsidian px-2.5 text-[11.5px] font-semibold text-brass">
                              <span>設定</span>
                              <ChevronDown className="h-3.5 w-3.5" />
                            </span>
                          </button>
                        </li>
                      ))}
                  </ul>
                </section>
              )}
            </div>
          ) : (
            <ul
          ref={listRef}
          className="space-y-2 px-3 py-3 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0 lg:p-0"
        >
          {displayMachines.map((machine) => {
            const defCount = machine.counterDefs?.length ?? 0;
            const machineKey = normalizeCompareKey(machine.name);
            const isUnlinked = unlinkedMachineKeys.has(machineKey);
            const sessionCount = sessionCountByMachineKey?.get(machineKey) ?? 0;
            const tierStripeStyle = machine.tier
              ? TIER_META_BY_RANK[machine.tier].stripeStyle
              : undefined;
            const isDragging = draggingId === machine.id;
            return (
              <li
                key={machine.id}
                data-reorder-item-id={machine.id}
                style={getDragItemStyle(machine.id)}
                className={`flex items-center overflow-hidden rounded-[10px] border transition-colors ${
                  reorderMode && !isDragging ? 'reorder-jiggle' : ''
                } ${
                  isDragging
                    ? 'border-brass bg-panel-raised shadow-[0_14px_34px_rgba(0,0,0,0.45)] ring-1 ring-brass/40'
                    : 'border-hairline bg-panel'
                }`}
              >
                {tierStripeStyle && (
                  <span
                    aria-hidden="true"
                    className="w-[3.5px] shrink-0 self-stretch"
                    style={tierStripeStyle}
                  />
                )}
                <button
                  type="button"
                  {...getLongPressDragProps(machine.id, {
                    isReorderMode: reorderMode,
                    onTap: () => onOpenEditMachine(machine),
                    onEnterReorderMode,
                  })}
                  className={`flex min-w-0 flex-1 select-none items-center justify-between gap-2.5 py-2.5 pr-3.5 pl-3.5 text-left hover:bg-panel-raised/40 active:bg-panel-raised/70 ${
                    reorderMode ? 'touch-none cursor-grab active:cursor-grabbing' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14.5px] font-semibold text-chalk">
                      {machine.name}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {isUnlinked && <UnlinkedBadge compact />}
                      {machine.category && (
                        <span
                          className={`shrink-0 rounded-[4px] border px-1.5 py-0.5 text-[10px] font-medium ${
                            getCatalogCategoryGroup(machine.category) === 'pachinko'
                              ? 'border-jade/35 bg-jade/10 text-jade'
                              : 'border-hairline bg-obsidian text-pewter'
                          }`}
                        >
                          {getCatalogCategoryLabel(machine.category)}
                        </span>
                      )}
                      {defCount > 0 ? (
                        <span className="font-num text-[11px] font-medium text-brass">
                          判別 {defCount}項目
                        </span>
                      ) : (
                        <span className="text-[11px] text-pewter/55">判別未設定</span>
                      )}
                    </div>
                  </div>
                  {!reorderMode && <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />}
                </button>
                {!reorderMode && onOpenMachineHistory && (
                  <button
                    type="button"
                    onClick={() => onOpenMachineHistory(machine.name)}
                    aria-label={`${machine.name}の実戦履歴を見る`}
                    className="mr-2.5 flex h-9 shrink-0 items-center gap-1 rounded-[8px] border border-hairline bg-obsidian px-2.5 text-[11.5px] font-semibold text-brass transition-colors hover:border-brass/50 active:bg-panel-raised"
                  >
                    <BarChart3 className="h-3.5 w-3.5 shrink-0" />
                    <span className="font-num">
                      {sessionCount > 0 ? `${sessionCount}戦` : '履歴'}
                    </span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
          )}
        </div>
      )}

      <BottomSheet
        open={Boolean(tierEditingMachine)}
        onClose={() => setTierEditingMachine(null)}
        title={tierEditingMachine?.name ?? '評価を設定'}
        subtitle="ティア（色分け）を選択"
      >
        {tierEditingMachine && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {TIER_META_LIST.map((t) => {
                const active = tierEditingMachine.tier === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => void handleAssignTier(tierEditingMachine, t.id)}
                    className={`flex flex-col items-center justify-center rounded-[12px] border py-3 transition-transform active:scale-95 ${
                      active
                        ? 'border-brass bg-brass/15 ring-1 ring-brass/40'
                        : 'border-hairline bg-obsidian hover:border-brass/40'
                    }`}
                  >
                    <span
                      className="inline-flex h-8 items-center justify-center rounded-[8px] px-3 text-[13px] font-black shadow-xs"
                      style={t.badgeStyle}
                    >
                      {t.label}
                    </span>
                    <span className="mt-1.5 text-[10.5px] font-semibold text-pewter">
                      {t.desc}
                    </span>
                  </button>
                );
              })}
            </div>

            {tierEditingMachine.tier && (
              <button
                type="button"
                onClick={() => void handleAssignTier(tierEditingMachine, null)}
                className="flex h-11 w-full items-center justify-center rounded-[10px] border border-hairline bg-obsidian text-[13px] font-semibold text-pewter active:bg-panel-raised"
              >
                未設定に戻す（色を外す）
              </button>
            )}
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
