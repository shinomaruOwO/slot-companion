import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowUpDown, Images, Newspaper, Plus } from 'lucide-react';
import { createId, db } from '../../db/database';
import { applyCatalogSyncToMachines, reorderPresets } from '../../db/repositories';
import { sortPresetsByOrder } from '../../db/normalize';
import type { HallPreset, MachinePreset, MemberPreset } from '../../db/types';
import {
  fetchMachineCatalog,
  getCatalogCategoryGroup,
  normalizeMachineCategory,
  planCatalogSync,
  type CatalogMachineCategory,
  type CatalogMachineEntry,
  type CatalogSyncCandidate,
  type CatalogSyncPlan,
} from '../../db/presetCatalog';
import { useDesignPref } from '../../hooks/useDesignPref';
import { useHashSubRoute } from '../../hooks/useHashSubRoute';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { MachineRankingView } from './MachineRankingView';
import { HallFormSheet } from './HallFormSheet';
import { HallGuideSheet } from './HallGuideSheet';
import { MemberFormSheet } from './MemberFormSheet';
import { MachineCatalogSubPage } from './MachineCatalogSubPage';
import { MachineEditorSubPage, type MachineEditorDraft } from './MachineEditorSubPage';
import { PhotoAlbumSubPage } from './PhotoAlbumSubPage';
import { CatalogSyncConfirmSheet } from './CatalogSyncConfirmSheet';
import { HallsTabView } from './HallsTabView';
import { MachinesTabView } from './MachinesTabView';
import { MembersTabView } from './MembersTabView';

type MyListTab = 'halls' | 'machines' | 'members' | 'ranking';
const MYLIST_TAB_ORDER: readonly MyListTab[] = ['halls', 'machines', 'members', 'ranking'];
const MYLIST_SUB_PAGES = ['catalog', 'machine-edit', 'photos'] as const;

interface MyListScreenProps {
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
  onOpenNews?: () => void;
  hasUnreadNews?: boolean;
}

export function MyListScreen({ onNotify, onOpenNews, hasUnreadNews = false }: MyListScreenProps) {
  const isRefined = useDesignPref() === 'refined';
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
  const [guideHallId, setGuideHallId] = useState<string | null>(null);
  const [memberSheetOpen, setMemberSheetOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberPreset | null>(null);

  const guideHall = useMemo(
    () => (guideHallId ? halls.find((h) => h.id === guideHallId) ?? null : null),
    [guideHallId, halls]
  );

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
      !guideHallId &&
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

  // サブ画面4：思い出ギャラリー（全実戦写真一覧）
  if (subPage === 'photos') {
    return <PhotoAlbumSubPage onBack={closeSubPage} onNotify={onNotify} />;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {isRefined ? (
        <header className="shrink-0 bg-obsidian px-4 pt-3 pb-2 lg:mx-auto lg:w-full lg:max-w-[1040px] lg:px-6 lg:pt-4">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-[28px] font-bold tracking-tight text-chalk">マイリスト</h1>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => openSubPage('photos')}
                aria-label="思い出ギャラリーを開く"
                className="hit-44 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-hairline bg-panel text-brass active:bg-panel-raised"
              >
                <Images className="h-4 w-4" />
              </button>
              {onOpenNews && (
                <button
                  type="button"
                  onClick={onOpenNews}
                  aria-label="パチスロニュースを開く"
                  className="hit-44 relative flex h-9 items-center gap-1 rounded-full border border-hairline bg-panel px-2.5 text-[12px] font-semibold text-chalk active:bg-panel-raised"
                >
                  <Newspaper className="h-4 w-4 text-brass" />
                  <span>ニュース</span>
                  {hasUnreadNews && (
                    <span className="h-2 w-2 rounded-full bg-crimson" aria-hidden="true" />
                  )}
                </button>
              )}
              {tab !== 'ranking' && !reorderMode && (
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
                  className="hit-44 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brass text-on-brass active:opacity-80"
                >
                  <Plus className="h-5 w-5" />
                </button>
              )}
            </div>
          </div>
          <div
            role="tablist"
            aria-label="マイリスト表示切替"
            className="ui-segment-track mt-2.5 grid w-full grid-cols-4"
          >
            {(
              [
                ['halls', '店舗'],
                ['machines', '機種'],
                ['members', 'メンバー'],
                ['ranking', 'ランキング'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => {
                  setTab(key);
                  setReorderMode(false);
                }}
                className={`h-8 text-[12.5px] font-semibold ${
                  tab === key ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </header>
      ) : (
        <header className="shrink-0 border-b border-hairline bg-panel">
          <div className="mx-auto flex w-full max-w-[1040px] items-center lg:px-6">
            <div className="grid min-w-0 flex-1 grid-cols-4">
              <button
                type="button"
                onClick={() => {
                  setTab('halls');
                  setReorderMode(false);
                }}
                className={`flex h-12 items-center justify-center text-[13px] font-bold transition-colors ${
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
                className={`flex h-12 items-center justify-center text-[13px] font-bold transition-colors ${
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
                className={`flex h-12 items-center justify-center text-[13px] font-bold transition-colors ${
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
                className={`flex h-12 items-center justify-center text-[13px] font-bold transition-colors ${
                  tab === 'ranking'
                    ? 'border-b-2 border-brass text-chalk'
                    : 'text-pewter active:text-chalk'
                }`}
              >
                ランキング
              </button>
            </div>
            <div className="mr-1 flex shrink-0 items-center">
              <button
                type="button"
                onClick={() => openSubPage('photos')}
                aria-label="思い出ギャラリーを開く"
                className="hit-44 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-brass active:bg-obsidian/40"
              >
                <Images className="h-4.5 w-4.5" />
              </button>
              {onOpenNews && (
                <button
                  type="button"
                  onClick={onOpenNews}
                  aria-label="パチスロニュースを開く"
                  className="hit-44 relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-brass active:bg-obsidian/40"
                >
                  <Newspaper className="h-4.5 w-4.5" />
                  {hasUnreadNews && (
                    <span
                      className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-crimson"
                      aria-hidden="true"
                    />
                  )}
                </button>
              )}
            </div>
          </div>
        </header>
      )}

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
            <HallsTabView
              halls={halls}
              reorderMode={reorderMode}
              makeLongPressHandlers={makeLongPressHandlers}
              onOpenCreateHall={openCreateHall}
              onOpenGuideHall={(hall) => setGuideHallId(hall.id)}
              onOpenEditHall={openEditHall}
              onMoveHall={(idx, delta) =>
                void handleMovePreset(
                  'halls',
                  halls.map((h) => h.id),
                  halls.map((h) => h.id),
                  idx,
                  delta
                )
              }
            />
          ) : tab === 'machines' ? (
            <MachinesTabView
              machines={machines}
              myListMachines={myListMachines}
              filteredMachines={filteredMachines}
              mySlotMachineCount={mySlotMachineCount}
              mySmartMachineCount={mySmartMachineCount}
              myMedalMachineCount={myMedalMachineCount}
              myPachinkoMachineCount={myPachinkoMachineCount}
              machineMediaKind={machineMediaKind}
              machineFilterGroup={machineFilterGroup}
              machineFilterCategory={machineFilterCategory}
              onChangeMediaKind={setMachineMediaKind}
              onChangeFilterGroup={setMachineFilterGroup}
              onChangeFilterCategory={setMachineFilterCategory}
              catalogEntries={catalogEntries}
              pendingCatalogUpdateCount={pendingCatalogUpdateCount}
              catalogSyncing={catalogSyncing}
              onOneTapCatalogSync={() => void handleOneTapCatalogSync()}
              onOpenCatalog={() => openSubPage('catalog')}
              onOpenCreateMachine={openCreateMachine}
              onOpenEditMachine={openEditMachine}
              reorderMode={reorderMode}
              makeLongPressHandlers={makeLongPressHandlers}
              onMoveMachine={(idx, delta) =>
                void handleMovePreset(
                  'machines',
                  filteredMachines.map((m) => m.id),
                  machines.map((m) => m.id),
                  idx,
                  delta
                )
              }
            />
          ) : (
            <MembersTabView
              members={members}
              reorderMode={reorderMode}
              makeLongPressHandlers={makeLongPressHandlers}
              onOpenCreateMember={openCreateMember}
              onOpenEditMember={openEditMember}
              onMoveMember={(idx, delta) =>
                void handleMovePreset(
                  'members',
                  members.map((m) => m.id),
                  members.map((m) => m.id),
                  idx,
                  delta
                )
              }
            />
          )}
        </div>
      </div>
      )}

      {!isRefined &&
        tab !== 'ranking' &&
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

      <HallGuideSheet
        open={guideHall !== null}
        hall={guideHall}
        onClose={() => setGuideHallId(null)}
        onEditHall={openEditHall}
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
