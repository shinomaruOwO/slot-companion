import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookOpen,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { FavoriteStar } from '../../components/FavoriteStar';
import { createId, db } from '../../db/database';
import {
  applyCatalogSyncToMachines,
  reorderPresets,
} from '../../db/repositories';
import { sortPresetsByOrder } from '../../db/normalize';
import type { HallPreset, MachinePreset, MemberPreset } from '../../db/types';
import {
  CATALOG_SUBCATEGORY_OPTIONS,
  fetchMachineCatalog,
  getCatalogCategoryGroup,
  getCatalogCategoryLabel,
  normalizeMachineCategory,
  planCatalogSync,
  type CatalogMachineCategory,
  type CatalogMachineEntry,
  type CatalogSyncCandidate,
  type CatalogSyncPlan,
} from '../../db/presetCatalog';
import { useHashSubRoute } from '../../hooks/useHashSubRoute';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { MachineRankingView } from './MachineRankingView';
import { HallFormSheet } from './HallFormSheet';
import { MemberFormSheet } from './MemberFormSheet';
import { MachineCatalogSubPage } from './MachineCatalogSubPage';
import { MachineEditorSubPage, type MachineEditorDraft } from './MachineEditorSubPage';
import { CatalogSyncConfirmSheet } from './CatalogSyncConfirmSheet';

type MyListTab = 'halls' | 'machines' | 'members' | 'ranking';
const MYLIST_TAB_ORDER: readonly MyListTab[] = ['halls', 'machines', 'members', 'ranking'];
const MYLIST_SUB_PAGES = ['catalog', 'machine-edit'] as const;

interface MyListScreenProps {
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function MyListScreen({ onNotify }: MyListScreenProps) {
  const { subPage, openSubPage, closeSubPage } = useHashSubRoute('mylist', MYLIST_SUB_PAGES);

  const rawHalls = useLiveQuery(() => db.halls.toArray(), []) ?? [];
  const rawMachines = useLiveQuery(() => db.machines.toArray(), []) ?? [];
  const rawMembers = useLiveQuery(() => db.members.toArray(), []) ?? [];

  const halls = sortPresetsByOrder(rawHalls);
  const machines = sortPresetsByOrder(rawMachines);
  const members = sortPresetsByOrder(rawMembers);

  const [tab, setTab] = useState<MyListTab>('halls');
  const [reorderMode, setReorderMode] = useState(false);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  };

  useEffect(() => clearLongPressTimer, []);

  const makeLongPressHandlers = (canReorder: boolean, onTap: () => void) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      if (reorderMode || !canReorder || e.button > 0) return;
      clearLongPressTimer();
      longPressTriggeredRef.current = false;
      longPressOriginRef.current = { x: e.clientX, y: e.clientY };
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        longPressTriggeredRef.current = true;
        setReorderMode(true);
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(18);
        }
        onNotify('並び替えモードになりました（↑↓で移動）');
      }, 450);
    },
    onPointerMove: (e: PointerEvent<HTMLButtonElement>) => {
      const origin = longPressOriginRef.current;
      if (!origin) return;
      if (Math.abs(e.clientX - origin.x) > 10 || Math.abs(e.clientY - origin.y) > 10) {
        clearLongPressTimer();
      }
    },
    onPointerUp: clearLongPressTimer,
    onPointerCancel: clearLongPressTimer,
    onContextMenu: (e: { preventDefault: () => void }) => {
      if (canReorder && !reorderMode) e.preventDefault();
    },
    onClick: () => {
      if (longPressTriggeredRef.current) {
        longPressTriggeredRef.current = false;
        return;
      }
      if (reorderMode) return;
      onTap();
    },
  });
  const [machineMediaKind, setMachineMediaKind] = useState<'slot' | 'pachinko'>('slot');
  const [machineFilterGroup, setMachineFilterGroup] = useState<'all' | 'smart' | 'medal'>('all');
  const [machineFilterCategory, setMachineFilterCategory] = useState<'all' | CatalogMachineCategory>(
    'all'
  );

  // 店舗・メンバーシート状態
  const [hallSheetOpen, setHallSheetOpen] = useState(false);
  const [editingHall, setEditingHall] = useState<HallPreset | null>(null);
  const [memberSheetOpen, setMemberSheetOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberPreset | null>(null);

  // 機種エディタサブ画面ドラフト
  const [machineEditorDraft, setMachineEditorDraft] = useState<MachineEditorDraft | null>(null);

  // 共通カタログ同期状態
  const [catalogEntries, setCatalogEntries] = useState<CatalogMachineEntry[] | null>(null);
  const [catalogSyncing, setCatalogSyncing] = useState(false);
  const [syncConfirmPlan, setSyncConfirmPlan] = useState<CatalogSyncPlan | null>(null);
  const [applyingSyncConfirm, setApplyingSyncConfirm] = useState(false);

  const tabSwipe = useHorizontalSwipe({
    enabled:
      !subPage &&
      tab !== 'ranking' &&
      !reorderMode &&
      !hallSheetOpen &&
      !memberSheetOpen &&
      syncConfirmPlan === null,
    onSwipeLeft: () => {
      const idx = MYLIST_TAB_ORDER.indexOf(tab);
      if (idx >= 0 && idx < MYLIST_TAB_ORDER.length - 1) {
        const next = MYLIST_TAB_ORDER[idx + 1];
        if (next) {
          setTab(next);
          setReorderMode(false);
        }
      }
    },
    onSwipeRight: () => {
      const idx = MYLIST_TAB_ORDER.indexOf(tab);
      if (idx > 0) {
        const prev = MYLIST_TAB_ORDER[idx - 1];
        if (prev) {
          setTab(prev);
          setReorderMode(false);
        }
      }
    },
  });

  useEffect(() => {
    if (tab !== 'machines' || catalogEntries !== null) return;
    let cancelled = false;
    void fetchMachineCatalog(false)
      .then((payload) => {
        if (!cancelled) setCatalogEntries(payload.machines);
      })
      .catch(() => {
        // バックグラウンド確認の失敗は無視（手動ボタン押下時にエラー表示）
      });
    return () => {
      cancelled = true;
    };
  }, [tab, catalogEntries]);

  const previewSyncPlan = useMemo(
    () => (catalogEntries ? planCatalogSync(machines, catalogEntries) : null),
    [machines, catalogEntries]
  );
  const pendingCatalogUpdateCount = previewSyncPlan
    ? previewSyncPlan.autoUpdate.length + previewSyncPlan.needsConfirm.length
    : 0;

  const handleOneTapCatalogSync = async () => {
    if (catalogSyncing) return;
    setCatalogSyncing(true);
    try {
      const payload = await fetchMachineCatalog(true);
      setCatalogEntries(payload.machines);
      const plan = planCatalogSync(machines, payload.machines);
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

      setSyncConfirmPlan(plan);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : '機種一覧の読み込みに失敗しました',
        'error'
      );
    } finally {
      setCatalogSyncing(false);
    }
  };

  const handleApplySyncConfirm = async (selected: CatalogSyncCandidate[]) => {
    if (selected.length === 0) {
      setSyncConfirmPlan(null);
      return;
    }
    setApplyingSyncConfirm(true);
    try {
      const count = await applyCatalogSyncToMachines(
        selected.map((c) => ({ machineId: c.machine.id, entry: c.catalogEntry }))
      );
      setSyncConfirmPlan(null);
      onNotify(`${count}件の機種を最新の機種一覧に反映しました`);
    } catch {
      onNotify('機種一覧の反映に失敗しました', 'error');
    } finally {
      setApplyingSyncConfirm(false);
    }
  };

  const openCreateHall = () => {
    setEditingHall(null);
    setHallSheetOpen(true);
  };

  const openEditHall = (hall: HallPreset) => {
    setEditingHall(hall);
    setHallSheetOpen(true);
  };

  const openCreateMember = () => {
    setEditingMember(null);
    setMemberSheetOpen(true);
  };

  const openEditMember = (member: MemberPreset) => {
    setEditingMember(member);
    setMemberSheetOpen(true);
  };

  const openCreateMachine = () => {
    const initialCategory =
      machineFilterCategory !== 'all'
        ? normalizeMachineCategory(machineFilterCategory)
        : machineMediaKind === 'pachinko'
          ? 'pachinko-middle'
          : machineFilterGroup === 'smart'
            ? 'smart-at'
            : machineFilterGroup === 'medal'
              ? 'juggler'
              : '';
    setMachineEditorDraft({
      editingMachine: null,
      name: '',
      category: initialCategory,
      memo: '',
      counterDefs: [],
    });
    openSubPage('machine-edit');
  };

  const openEditMachine = (machine: MachinePreset) => {
    setMachineEditorDraft({
      editingMachine: machine,
      catalogId: machine.catalogId,
      name: machine.name,
      category: machine.category ? normalizeMachineCategory(machine.category) : '',
      memo: machine.memo,
      counterDefs: (machine.counterDefs ?? []).map((d) => ({ ...d })),
    });
    openSubPage('machine-edit');
  };

  const handleEditFromCatalog = (entry: CatalogMachineEntry) => {
    const existing = machines.find(
      (m) =>
        (entry.catalogId && m.catalogId === entry.catalogId) ||
        m.name.trim().toLowerCase() === entry.name.trim().toLowerCase()
    );
    if (existing) {
      openEditMachine(existing);
      return;
    }
    const defs = entry.counterDefs.map((d) => ({ ...d, id: d.id || createId() }));
    setMachineEditorDraft({
      editingMachine: null,
      catalogId: entry.catalogId,
      name: entry.name,
      category: entry.category,
      memo: entry.memo,
      counterDefs: defs,
      initialExpandedDefId: defs[0]?.id ?? null,
    });
    openSubPage('machine-edit');
  };

  const myListMachines = useMemo(
    () => machines.filter((m) => Boolean(m.isFavorite) || !m.catalogId),
    [machines]
  );

  const mySmartMachineCount = myListMachines.filter(
    (m) => m.category && getCatalogCategoryGroup(m.category) === 'smart'
  ).length;
  const myMedalMachineCount = myListMachines.filter(
    (m) => m.category && getCatalogCategoryGroup(m.category) === 'medal'
  ).length;
  const myPachinkoMachineCount = myListMachines.filter(
    (m) => m.category && getCatalogCategoryGroup(m.category) === 'pachinko'
  ).length;
  const mySlotMachineCount = myListMachines.length - myPachinkoMachineCount;

  const filteredMachines = useMemo(() => {
    const matched = myListMachines.filter((m) => {
      const group = m.category ? getCatalogCategoryGroup(m.category) : null;
      if (machineMediaKind === 'pachinko') {
        if (group !== 'pachinko') return false;
      } else {
        if (group === 'pachinko') return false;
        if (machineFilterGroup !== 'all' && group !== machineFilterGroup) return false;
      }
      if (
        machineFilterCategory !== 'all' &&
        (!m.category ||
          normalizeMachineCategory(m.category) !== normalizeMachineCategory(machineFilterCategory))
      ) {
        return false;
      }
      return true;
    });
    if (reorderMode) return matched;
    return [...matched].sort(
      (a, b) => Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite))
    );
  }, [myListMachines, machineMediaKind, machineFilterGroup, machineFilterCategory, reorderMode]);

  const handleMovePreset = async (
    entity: 'halls' | 'machines' | 'members',
    visibleIds: string[],
    allIds: string[],
    visibleIndex: number,
    delta: -1 | 1
  ) => {
    const targetVisibleIndex = visibleIndex + delta;
    if (targetVisibleIndex < 0 || targetVisibleIndex >= visibleIds.length) return;
    const idA = visibleIds[visibleIndex];
    const idB = visibleIds[targetVisibleIndex];
    if (!idA || !idB) return;
    const idxA = allIds.indexOf(idA);
    const idxB = allIds.indexOf(idB);
    if (idxA < 0 || idxB < 0) return;
    const next = [...allIds];
    next[idxA] = idB;
    next[idxB] = idA;
    await reorderPresets(entity, next);
  };

  // サブ画面1：機種一覧（旧：共有機種カタログ）
  if (subPage === 'catalog') {
    return (
      <MachineCatalogSubPage
        registeredMachines={machines}
        onBack={closeSubPage}
        onEditFromCatalog={handleEditFromCatalog}
        onCatalogLoaded={setCatalogEntries}
        onNotify={onNotify}
      />
    );
  }

  // サブ画面3：機種編集・小役カウンター設定
  if (subPage === 'machine-edit' && machineEditorDraft) {
    return (
      <MachineEditorSubPage
        draft={machineEditorDraft}
        existingMachines={machines}
        onBack={closeSubPage}
        onSaved={closeSubPage}
        onNotify={onNotify}
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="border-b border-hairline bg-obsidian lg:bg-panel">
        <div className="mx-auto grid w-full max-w-[1040px] grid-cols-4 lg:px-6">
          <button
            type="button"
            onClick={() => {
              setTab('halls');
              setReorderMode(false);
            }}
            className={`flex h-12 items-center justify-center text-[14px] font-bold transition-colors ${
              tab === 'halls'
                ? 'border-b-2 border-brass text-chalk'
                : 'text-pewter active:text-chalk'
            }`}
          >
            店舗
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('machines');
              setReorderMode(false);
            }}
            className={`flex h-12 items-center justify-center text-[14px] font-bold transition-colors ${
              tab === 'machines'
                ? 'border-b-2 border-brass text-chalk'
                : 'text-pewter active:text-chalk'
            }`}
          >
            機種
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('members');
              setReorderMode(false);
            }}
            className={`flex h-12 items-center justify-center text-[14px] font-bold transition-colors ${
              tab === 'members'
                ? 'border-b-2 border-brass text-chalk'
                : 'text-pewter active:text-chalk'
            }`}
          >
            メンバー
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('ranking');
              setReorderMode(false);
            }}
            className={`flex h-12 items-center justify-center text-[14px] font-bold transition-colors ${
              tab === 'ranking'
                ? 'border-b-2 border-brass text-chalk'
                : 'text-pewter active:text-chalk'
            }`}
          >
            ランキング
          </button>
        </div>
      </header>

      {tab === 'ranking' ? (
        <MachineRankingView
          onNotify={onNotify}
          onSwipePrevTab={() => {
            setTab('members');
            setReorderMode(false);
          }}
        />
      ) : (
      <div
        {...tabSwipe.handlers}
        className="flex-1 overflow-x-clip overflow-y-auto pb-28 lg:pb-8"
      >
        <div
          style={{
            transform: tabSwipe.dragOffset ? `translateX(${tabSwipe.dragOffset}px)` : undefined,
            transition: tabSwipe.isSwiping ? 'none' : 'transform 160ms ease-out',
          }}
          className="lg:mx-auto lg:w-full lg:max-w-[1040px] lg:px-6 lg:py-4"
        >
          {/* 並び替えモード中のみ完了バーを表示（通常時は長押しで起動） */}
          {reorderMode && (
            <div className="mx-3 mt-2.5 flex items-center justify-between gap-2 rounded-[8px] border border-brass/45 bg-brass/12 px-3 py-2 lg:mx-0 lg:mt-0 lg:mb-3">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-brass">
                <ArrowUpDown className="h-3.5 w-3.5 shrink-0" />
                <span>並び替え中（↑↓で順番を変更）</span>
              </div>
              <button
                type="button"
                onClick={() => setReorderMode(false)}
                className="h-7 shrink-0 rounded-[6px] bg-brass px-3 text-[11.5px] font-bold text-on-brass active:bg-brass-pressed"
              >
                完了
              </button>
            </div>
          )}
          {tab === 'halls' ? (
            halls.length === 0 ? (
              <div className="px-4 py-12 text-center">
                <p className="text-[14px] text-chalk">登録済みの店舗はまだありません</p>
                <p className="mt-1.5 text-[12px] text-pewter">
                  よく行く店舗を登録しておくと、実戦開始や過去記録の入力時にすぐ選べます。
                </p>
                <button
                  type="button"
                  onClick={openCreateHall}
                  className="mt-5 h-11 rounded-[8px] border border-hairline bg-panel px-5 text-[14px] font-medium text-chalk active:bg-panel-raised"
                >
                  最初の店舗を登録
                </button>
              </div>
            ) : (
              <ul className="space-y-2 px-3 py-3 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0 lg:p-0">
                {halls.map((hall, idx) => (
                  <li
                    key={hall.id}
                    className="flex items-center overflow-hidden rounded-[10px] border border-hairline bg-panel"
                  >
                    <button
                      type="button"
                      {...makeLongPressHandlers(halls.length > 1, () => openEditHall(hall))}
                      className="flex min-w-0 flex-1 select-none items-center justify-between gap-2.5 px-3.5 py-2.5 text-left hover:bg-panel-raised/60 active:bg-panel-raised"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14.5px] font-semibold text-chalk">
                          {hall.name}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5">
                          {hall.exchangeRateLabel && (
                            <span className="shrink-0 rounded-[4px] border border-hairline bg-obsidian px-1.5 py-0.5 text-[10.5px] font-medium text-brass">
                              {hall.exchangeRateLabel}
                            </span>
                          )}
                          {hall.replayMemo ? (
                            <span className="min-w-0 truncate text-[11.5px] text-pewter">
                              {hall.replayMemo}
                            </span>
                          ) : !hall.exchangeRateLabel ? (
                            <span className="text-[11px] text-pewter/55">交換率・メモ未設定</span>
                          ) : null}
                        </div>
                      </div>
                      {!reorderMode && <Pencil className="h-4 w-4 shrink-0 text-pewter" />}
                    </button>
                    {reorderMode && (
                      <div className="flex shrink-0 items-center gap-1 pr-3">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            void handleMovePreset(
                              'halls',
                              halls.map((h) => h.id),
                              halls.map((h) => h.id),
                              idx,
                              -1
                            )
                          }
                          aria-label="上へ移動"
                          className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-panel text-chalk active:border-brass disabled:opacity-30"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === halls.length - 1}
                          onClick={() =>
                            void handleMovePreset(
                              'halls',
                              halls.map((h) => h.id),
                              halls.map((h) => h.id),
                              idx,
                              1
                            )
                          }
                          aria-label="下へ移動"
                          className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-panel text-chalk active:border-brass disabled:opacity-30"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )
          ) : tab === 'machines' ? (
            <div className="lg:space-y-4">
              <div className="space-y-2.5 border-b border-hairline bg-panel/60 px-4 py-3 lg:rounded-[10px] lg:border lg:bg-panel/80">
                <button
                  type="button"
                  onClick={() => openSubPage('catalog')}
                  className="flex w-full items-center justify-between gap-3 rounded-[8px] border border-brass/40 bg-brass/10 px-3.5 py-2.5 text-left active:bg-brass/20"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <BookOpen className="h-4 w-4 shrink-0 text-brass" />
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-chalk">
                        機種一覧から探す
                        {catalogEntries && catalogEntries.length > 0 && (
                          <span className="ml-1.5 font-num text-[11.5px] font-medium text-brass">
                            {catalogEntries.length}機種
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-pewter">
                        コイン単価・初当たり確率で絞り込み、★お気に入り登録や詳細確認ができます
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-[6px] bg-brass px-2.5 py-1 text-[11.5px] font-semibold text-on-brass">
                    開く
                  </span>
                </button>

                {machines.length > 0 && pendingCatalogUpdateCount > 0 && (
                  <button
                    type="button"
                    disabled={catalogSyncing}
                    onClick={() => void handleOneTapCatalogSync()}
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
                              setMachineMediaKind(opt.id);
                              setMachineFilterGroup('all');
                              setMachineFilterCategory('all');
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
                                  setMachineFilterGroup(opt.id);
                                  setMachineFilterCategory('all');
                                }}
                                className={`flex h-7 items-center justify-center gap-1 rounded-[6px] text-[11px] font-semibold transition-colors ${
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
                                        m.category &&
                                        normalizeMachineCategory(m.category) === sub.id
                                    ).length;
                              const active = machineFilterCategory === sub.id;
                              return (
                                <button
                                  key={sub.id}
                                  type="button"
                                  onClick={() => setMachineFilterCategory(sub.id)}
                                  className={`inline-flex h-7 items-center gap-1 rounded-[6px] border px-2 text-[11px] font-medium transition-colors ${
                                    active
                                      ? 'border-brass bg-brass/15 text-brass'
                                      : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                                  }`}
                                >
                                  <span>{sub.label}</span>
                                  <span className="font-num text-[10px] opacity-75">
                                    {subCount}
                                  </span>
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
                                  (m) =>
                                    m.category &&
                                    normalizeMachineCategory(m.category) === sub.id
                                ).length;
                          const active = machineFilterCategory === sub.id;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => setMachineFilterCategory(sub.id)}
                              className={`inline-flex h-7 items-center gap-1 rounded-[6px] border px-2 text-[11px] font-medium transition-colors ${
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
                    上の「機種一覧から探す」で ★ を押して登録するか、手動で独自機種を登録できます。
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => openSubPage('catalog')}
                      className="h-11 rounded-[8px] bg-brass px-5 text-[14px] font-semibold text-on-brass active:bg-brass-pressed"
                    >
                      機種一覧から探す
                    </button>
                    <button
                      type="button"
                      onClick={openCreateMachine}
                      className="h-11 rounded-[8px] border border-hairline bg-panel px-4 text-[13.5px] font-medium text-chalk active:bg-panel-raised"
                    >
                      手動で登録
                    </button>
                  </div>
                </div>
              ) : filteredMachines.length === 0 ? (
                <div className="px-4 py-10 text-center text-[13px] text-pewter">
                  このカテゴリーにお気に入り登録済みの機種はありません
                </div>
              ) : (
                <ul className="space-y-2 px-3 py-3 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0 lg:p-0">
                  {filteredMachines.map((machine, idx) => {
                    const defCount = machine.counterDefs?.length ?? 0;
                    const isFavorite = Boolean(machine.isFavorite);
                    return (
                      <li
                        key={machine.id}
                        className={`flex items-center overflow-hidden rounded-[10px] border transition-colors ${
                          isFavorite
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
                          {...makeLongPressHandlers(filteredMachines.length > 1, () =>
                            openEditMachine(machine)
                          )}
                          className="flex min-w-0 flex-1 select-none items-center justify-between gap-2.5 py-2.5 pr-3.5 text-left hover:bg-panel-raised/40 active:bg-panel-raised/70"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[14.5px] font-semibold text-chalk">
                              {machine.name}
                            </div>
                            <div className="mt-1 flex items-center gap-1.5">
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
                        {reorderMode && (
                          <div className="flex shrink-0 items-center gap-1 pr-3">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                void handleMovePreset(
                                  'machines',
                                  filteredMachines.map((m) => m.id),
                                  machines.map((m) => m.id),
                                  idx,
                                  -1
                                )
                              }
                              aria-label="上へ移動"
                              className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-obsidian text-chalk active:border-brass disabled:opacity-30"
                            >
                              <ArrowUp className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === filteredMachines.length - 1}
                              onClick={() =>
                                void handleMovePreset(
                                  'machines',
                                  filteredMachines.map((m) => m.id),
                                  machines.map((m) => m.id),
                                  idx,
                                  1
                                )
                              }
                              aria-label="下へ移動"
                              className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-obsidian text-chalk active:border-brass disabled:opacity-30"
                            >
                              <ArrowDown className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : members.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="text-[14px] text-chalk">登録済みのノリ打ちメンバーはまだありません</p>
              <p className="mt-1.5 text-[12px] text-pewter">
                よく一緒に打つ友達を登録しておくと、ノリ精算時に1タップで選べて相性分析にも反映されます。
              </p>
              <button
                type="button"
                onClick={openCreateMember}
                className="mt-5 h-11 rounded-[8px] border border-hairline bg-panel px-5 text-[14px] font-medium text-chalk active:bg-panel-raised"
              >
                最初のメンバーを登録
              </button>
            </div>
          ) : (
            <ul className="space-y-2 px-3 py-3 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0 lg:p-0">
              {members.map((member, idx) => (
                <li
                  key={member.id}
                  className="flex items-center overflow-hidden rounded-[10px] border border-hairline bg-panel"
                >
                  <button
                    type="button"
                    {...makeLongPressHandlers(members.length > 1, () => openEditMember(member))}
                    className="flex min-w-0 flex-1 select-none items-center justify-between gap-2.5 px-3.5 py-2.5 text-left hover:bg-panel-raised/60 active:bg-panel-raised"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14.5px] font-semibold text-chalk">
                        {member.name}
                      </div>
                      {member.memo ? (
                        <p className="mt-1 truncate text-[11.5px] text-pewter">{member.memo}</p>
                      ) : (
                        <p className="mt-1 text-[11px] text-pewter/55">メモなし</p>
                      )}
                    </div>
                    {!reorderMode && <Pencil className="h-4 w-4 shrink-0 text-pewter" />}
                  </button>
                  {reorderMode && (
                    <div className="flex shrink-0 items-center gap-1 pr-3">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          void handleMovePreset(
                            'members',
                            members.map((m) => m.id),
                            members.map((m) => m.id),
                            idx,
                            -1
                          )
                        }
                        aria-label="上へ移動"
                        className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-panel text-chalk active:border-brass disabled:opacity-30"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === members.length - 1}
                        onClick={() =>
                          void handleMovePreset(
                            'members',
                            members.map((m) => m.id),
                            members.map((m) => m.id),
                            idx,
                            1
                          )
                        }
                        aria-label="下へ移動"
                        className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-panel text-chalk active:border-brass disabled:opacity-30"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      )}

      {tab !== 'ranking' &&
        !reorderMode &&
        !hallSheetOpen &&
        !memberSheetOpen &&
        syncConfirmPlan === null && (
          <button
            type="button"
            onClick={
              tab === 'halls'
                ? openCreateHall
                : tab === 'machines'
                  ? openCreateMachine
                  : openCreateMember
            }
            aria-label={
              tab === 'halls'
                ? '店舗を追加'
                : tab === 'machines'
                  ? '機種を手動追加'
                  : 'メンバーを追加'
            }
            className="fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 flex h-13 w-13 items-center justify-center rounded-full bg-brass text-on-brass shadow-lg ring-1 ring-black/15 transition-transform active:scale-95 active:bg-brass-pressed lg:right-8 lg:bottom-8"
          >
            <Plus className="h-6 w-6" />
          </button>
        )}

      <HallFormSheet
        open={hallSheetOpen}
        editingHall={editingHall}
        onClose={() => setHallSheetOpen(false)}
        onNotify={onNotify}
      />

      <MemberFormSheet
        open={memberSheetOpen}
        editingMember={editingMember}
        existingMembers={members}
        onClose={() => setMemberSheetOpen(false)}
        onNotify={onNotify}
      />

      <CatalogSyncConfirmSheet
        open={syncConfirmPlan !== null}
        plan={syncConfirmPlan}
        applying={applyingSyncConfirm}
        onClose={() => setSyncConfirmPlan(null)}
        onApply={handleApplySyncConfirm}
      />
    </div>
  );
}
