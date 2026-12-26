import { useMemo } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  ChevronRight,
  GripVertical,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { FavoriteStar } from '../../components/FavoriteStar';
import { UnlinkedBadge } from '../../components/UnlinkedBadge';
import { useDragReorder } from '../../hooks/useDragReorder';
import { normalizeCompareKey } from '../../db/normalize';
import {
  CATALOG_SUBCATEGORY_OPTIONS,
  getCatalogCategoryGroup,
  getCatalogCategoryLabel,
  normalizeMachineCategory,
  type CatalogMachineCategory,
  type CatalogMachineEntry,
} from '../../db/presetCatalog';
import type { MachinePreset } from '../../db/types';
import type { LongPressButtonHandlers } from './HallsTabView';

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
  catalogEntries: CatalogMachineEntry[] | null;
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
  reorderMode: boolean;
  makeLongPressHandlers: (canReorder: boolean, onTap: () => void) => LongPressButtonHandlers;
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
  catalogEntries,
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
  reorderMode,
  makeLongPressHandlers,
  onCommitMachineOrder,
}: MachinesTabViewProps) {
  const machineIds = useMemo(() => filteredMachines.map((m) => m.id), [filteredMachines]);
  const { listRef, orderedIds, draggingId, getHandleProps } = useDragReorder({
    ids: machineIds,
    enabled: reorderMode,
    onCommitOrder: onCommitMachineOrder,
  });
  const displayMachines = useMemo(() => {
    const byId = new Map(filteredMachines.map((m) => [m.id, m]));
    return orderedIds.map((id) => byId.get(id)).filter((m): m is MachinePreset => Boolean(m));
  }, [filteredMachines, orderedIds]);

  return (
    <div className="pb-4 lg:space-y-4">
      <div className="mx-3 mt-2 space-y-2.5 rounded-[18px] bg-panel p-3.5 shadow-[var(--ios-card-shadow)] lg:mx-0 lg:mt-0">
        <button
          type="button"
          onClick={onOpenCatalog}
          className="flex w-full items-center justify-between gap-3 rounded-[12px] bg-brass/12 px-3.5 py-3 text-left transition-colors hover:bg-brass/16 active:bg-brass/22"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-brass/18 text-brass">
              <BookOpen className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[14.5px] font-bold tracking-tight text-chalk">
                  機種一覧から探す
                </span>
                {catalogEntries && catalogEntries.length > 0 && (
                  <span className="rounded-full bg-obsidian/80 px-2 py-0.5 font-num text-[11px] font-semibold text-brass">
                    {catalogEntries.length}機種
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11.5px] leading-snug text-pewter">
                新台・スペック検索や★お気に入り登録
              </p>
            </div>
          </div>
          <span className="inline-flex h-10 shrink-0 items-center gap-0.5 rounded-[9px] bg-brass px-3.5 text-[13px] font-bold text-on-brass">
            <span>開く</span>
            <ChevronRight className="h-4 w-4 shrink-0" />
          </span>
        </button>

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
            {/* スロット / パチンコ 2分割切替（ランキングと統一） */}
            <div className="grid grid-cols-2 gap-1.5 rounded-[10px] border border-hairline bg-obsidian p-1 lg:max-w-[340px]">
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

      {myListMachines.length === 0 ? (
        <div className="px-4 py-12 text-center">
          <p className="text-[14px] text-chalk">お気に入り機種はまだありません</p>
          <p className="mt-1.5 text-[12px] text-pewter">
            上の「機種一覧から探す」で ★ を押してお気に入り登録できます。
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
      ) : displayMachines.length === 0 ? (
        <div className="px-4 py-10 text-center text-[13px] text-pewter">
          このカテゴリーにお気に入り登録済みの機種はありません
        </div>
      ) : (
        <ul
          ref={listRef}
          className="space-y-2 px-3 py-3 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0 lg:p-0"
        >
          {displayMachines.map((machine) => {
            const defCount = machine.counterDefs?.length ?? 0;
            const isFavorite = Boolean(machine.isFavorite);
            const machineKey = normalizeCompareKey(machine.name);
            const isUnlinked = unlinkedMachineKeys.has(machineKey);
            const sessionCount = sessionCountByMachineKey?.get(machineKey) ?? 0;
            const isDragging = draggingId === machine.id;
            return (
              <li
                key={machine.id}
                data-reorder-item-id={machine.id}
                className={`flex items-center overflow-hidden rounded-[10px] border transition-colors ${
                  isDragging
                    ? 'relative z-10 border-brass bg-panel-raised shadow-lg'
                    : isFavorite
                      ? 'favorite-machine-card'
                      : 'border-hairline bg-panel'
                }`}
              >
                <div
                  aria-hidden="true"
                  className="flex h-12 w-10 shrink-0 items-center justify-center pl-1.5"
                >
                  <FavoriteStar active={isFavorite} size="lg" glow />
                </div>
                <button
                  type="button"
                  {...makeLongPressHandlers(displayMachines.length > 1, () =>
                    onOpenEditMachine(machine)
                  )}
                  className="flex min-w-0 flex-1 select-none items-center justify-between gap-2.5 py-2.5 pr-3.5 text-left hover:bg-panel-raised/40 active:bg-panel-raised/70"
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
                {reorderMode && (
                  <div className="flex shrink-0 items-center pr-2.5">
                    <button
                      type="button"
                      {...getHandleProps(machine.id)}
                      aria-label={`${machine.name}をドラッグして並び替え`}
                      className="flex h-9 w-9 touch-none cursor-grab items-center justify-center rounded-[8px] text-brass active:cursor-grabbing"
                    >
                      <GripVertical className="h-4.5 w-4.5" />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
