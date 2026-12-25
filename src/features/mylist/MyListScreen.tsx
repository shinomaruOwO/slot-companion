import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from 'react';
import { ArrowUpDown, Plus } from 'lucide-react';
import { createId, db } from '../../db/database';
import { reorderPresets } from '../../db/repositories';
import { sortPresetsByOrder } from '../../db/normalize';
import type { HallPreset, MachinePreset, MemberPreset } from '../../db/types';
import {
  fetchMachineCatalog,
  findUnlinkedMachines,
  getCachedMachineCatalog,
  getCatalogCategoryGroup,
  normalizeMachineCategory,
  type CatalogMachineCategory,
  type CatalogMachineEntry,
} from '../../db/presetCatalog';
import { useActiveLiveQuery } from '../../hooks/useActiveLiveQuery';
import { useHashSubRoute } from '../../hooks/useHashSubRoute';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { HallFormSheet } from './HallFormSheet';
import { MemberFormSheet } from './MemberFormSheet';
import type { MachineEditorDraft } from './MachineEditorSubPage';
import { CatalogSyncConfirmSheet } from './CatalogSyncConfirmSheet';
import { HallsTabView } from './HallsTabView';
import { MachinesTabView } from './MachinesTabView';
import { MembersTabView } from './MembersTabView';
import { useCatalogSync } from './useCatalogSync';
import { useHallCatalogData } from './useHallCatalogData';

const MachineRankingView = lazy(() =>
  import('./MachineRankingView').then((m) => ({ default: m.MachineRankingView }))
);
const HallGuideSubPage = lazy(() =>
  import('./HallGuideSubPage').then((m) => ({ default: m.HallGuideSubPage }))
);
const HallCatalogSubPage = lazy(() =>
  import('./HallCatalogSubPage').then((m) => ({ default: m.HallCatalogSubPage }))
);
const UnlinkedHallsSubPage = lazy(() =>
  import('./UnlinkedHallsSubPage').then((m) => ({ default: m.UnlinkedHallsSubPage }))
);
const MachineCatalogSubPage = lazy(() =>
  import('./MachineCatalogSubPage').then((m) => ({ default: m.MachineCatalogSubPage }))
);
const MachineEditorSubPage = lazy(() =>
  import('./MachineEditorSubPage').then((m) => ({ default: m.MachineEditorSubPage }))
);
const UnlinkedMachinesSubPage = lazy(() =>
  import('./UnlinkedMachinesSubPage').then((m) => ({ default: m.UnlinkedMachinesSubPage }))
);

type MyListTab = 'halls' | 'machines' | 'members' | 'ranking';
const MYLIST_TAB_ORDER: readonly MyListTab[] = ['halls', 'machines', 'members', 'ranking'];
const MYLIST_SUB_PAGES = ['catalog', 'machine-edit', 'unlinked', 'hall-catalog', 'unlinked-halls'] as const;

interface MyListScreenProps {
  isActive?: boolean;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
  openCatalogMachineRequest?: { catalogId: string; nonce: number } | null;
  resetNonce?: number;
}

export function MyListScreen({
  isActive = true,
  onNotify,
  openCatalogMachineRequest,
  resetNonce = 0,
}: MyListScreenProps) {
  const { subPage, openSubPage, closeSubPage, resetSubPage } = useHashSubRoute(
    'mylist',
    MYLIST_SUB_PAGES
  );
  const lastHandledCatalogReqRef = useRef<number>(0);
  const lastHandledResetRef = useRef<number>(resetNonce);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openCatalogMachineRequest) return;
    if (openCatalogMachineRequest.nonce === lastHandledCatalogReqRef.current) return;
    lastHandledCatalogReqRef.current = openCatalogMachineRequest.nonce;
    openSubPage('catalog');
  }, [openCatalogMachineRequest, openSubPage]);

  const rawHalls = useActiveLiveQuery(() => db.halls.toArray(), [], isActive) ?? [];
  const rawMachines = useActiveLiveQuery(() => db.machines.toArray(), [], isActive) ?? [];
  const rawMembers = useActiveLiveQuery(() => db.members.toArray(), [], isActive) ?? [];

  const halls = sortPresetsByOrder(rawHalls);
  const machines = sortPresetsByOrder(rawMachines);
  const members = sortPresetsByOrder(rawMembers);

  const [tab, setTab] = useState<MyListTab>('halls');
  const [reorderMode, setReorderMode] = useState(false);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  }, []);

  useEffect(() => clearLongPressTimer, [clearLongPressTimer]);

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
        onNotify('並び替えモードになりました（≡ をドラッグして移動）');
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
  const [catalogEntries, setCatalogEntries] = useState<CatalogMachineEntry[] | null>(
    () => getCachedMachineCatalog()?.machines ?? null
  );
  const needsUnlinkedCheck =
    isActive &&
    (tab === 'machines' ||
      tab === 'halls' ||
      subPage === 'unlinked' ||
      subPage === 'unlinked-halls');
  const allSessionsForUnlinked =
    useActiveLiveQuery(() => db.sessions.toArray(), [], needsUnlinkedCheck) ?? [];
  const {
    setHallCatalogEntries,
    unlinkedHallGroups,
    unlinkedHallKeys,
  } = useHallCatalogData({
    enabled: isActive && (tab === 'halls' || subPage === 'unlinked-halls' || subPage === 'hall-catalog'),
    halls,
    sessions: allSessionsForUnlinked,
  });
  const allRankingsForUnlinked =
    useActiveLiveQuery(() => db.machineRankings.toArray(), [], needsUnlinkedCheck) ?? [];
  const unlinkedGroups = useMemo(() => {
    if (!catalogEntries || catalogEntries.length === 0) return [];
    return findUnlinkedMachines({
      machines,
      sessions: allSessionsForUnlinked,
      rankings: allRankingsForUnlinked,
      catalogMachines: catalogEntries,
    });
  }, [catalogEntries, machines, allSessionsForUnlinked, allRankingsForUnlinked]);
  const unlinkedMachineKeys = useMemo(
    () => new Set(unlinkedGroups.map((g) => g.key)),
    [unlinkedGroups]
  );
  const {
    catalogSyncing,
    syncConfirmPlan,
    setSyncConfirmPlan,
    applyingSyncConfirm,
    pendingUpdateCount: pendingCatalogUpdateCount,
    triggerCatalogSync: handleOneTapCatalogSync,
    applySyncConfirm: handleApplySyncConfirm,
  } = useCatalogSync({
    machines,
    catalogEntries,
    onCatalogFetched: ({ machines: next }) => setCatalogEntries(next),
    onNotify,
  });

  // 下部「マイリスト」タブ再タップで初期画面（店舗タブ・トップ位置・サブ画面閉じ）へリセット
  useEffect(() => {
    if (resetNonce === lastHandledResetRef.current) return;
    lastHandledResetRef.current = resetNonce;
    resetSubPage();
    setTab('halls');
    setReorderMode(false);
    setHallSheetOpen(false);
    setEditingHall(null);
    setGuideHallId(null);
    setMemberSheetOpen(false);
    setEditingMember(null);
    setMachineEditorDraft(null);
    setSyncConfirmPlan(null);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [resetNonce, resetSubPage, setSyncConfirmPlan]);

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
    if ((tab !== 'machines' && subPage !== 'unlinked') || catalogEntries !== null) return;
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
  }, [tab, subPage, catalogEntries]);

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

  const handleCommitVisibleOrder = async (
    entity: 'halls' | 'machines' | 'members',
    nextVisibleIds: string[],
    allIds: string[]
  ) => {
    const visibleSet = new Set(nextVisibleIds);
    let cursor = 0;
    const merged = allIds.map((id) => {
      if (!visibleSet.has(id)) return id;
      const replacement = nextVisibleIds[cursor];
      cursor += 1;
      return replacement ?? id;
    });
    await reorderPresets(entity, merged);
  };

  // サブ画面1：機種一覧（旧：共有機種カタログ）
  if (subPage === 'catalog') {
    return (
      <Suspense fallback={null}>
        <MachineCatalogSubPage
          registeredMachines={machines}
          onBack={closeSubPage}
          onEditFromCatalog={handleEditFromCatalog}
          onCatalogLoaded={setCatalogEntries}
          openMachineRequest={openCatalogMachineRequest}
          onNotify={onNotify}
        />
      </Suspense>
    );
  }

  // サブ画面2：機種一覧に未連携（自由記載）の機種整理
  if (subPage === 'unlinked') {
    return (
      <Suspense fallback={null}>
        <UnlinkedMachinesSubPage
          groups={unlinkedGroups}
          onBack={closeSubPage}
          onNotify={onNotify}
        />
      </Suspense>
    );
  }

  // サブ画面2-B：店舗一覧
  if (subPage === 'hall-catalog') {
    return (
      <Suspense fallback={null}>
        <HallCatalogSubPage
          registeredHalls={halls}
          onBack={closeSubPage}
          onCatalogLoaded={setHallCatalogEntries}
          onNotify={onNotify}
        />
      </Suspense>
    );
  }

  // サブ画面2-C：店舗一覧に未連携の店舗整理
  if (subPage === 'unlinked-halls') {
    return (
      <Suspense fallback={null}>
        <UnlinkedHallsSubPage
          groups={unlinkedHallGroups}
          onBack={closeSubPage}
          onNotify={onNotify}
        />
      </Suspense>
    );
  }

  // サブ画面3：機種編集・小役カウンター設定
  if (subPage === 'machine-edit' && machineEditorDraft) {
    return (
      <Suspense fallback={null}>
        <MachineEditorSubPage
          draft={machineEditorDraft}
          existingMachines={machines}
          onBack={closeSubPage}
          onSaved={closeSubPage}
          onNotify={onNotify}
        />
      </Suspense>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="shrink-0 bg-obsidian px-4 pt-2.5 pb-1.5 lg:mx-auto lg:w-full lg:max-w-[1040px] lg:px-6 lg:pt-4">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-[18px] font-bold tracking-tight text-chalk">マイリスト</h1>
            <div className="flex items-center gap-1.5">
              {(tab === 'halls' || tab === 'members') && !reorderMode && (
                <button
                  type="button"
                  onClick={tab === 'halls' ? openCreateHall : openCreateMember}
                  aria-label={tab === 'halls' ? '店舗を追加' : 'メンバーを追加'}
                  className="hit-44 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brass text-on-brass active:opacity-80"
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
                className={`h-9 text-[12.5px] font-semibold ${
                  tab === key ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </header>

      {tab === 'ranking' ? (
        <Suspense fallback={null}>
          <MachineRankingView
            onNotify={onNotify}
            onSwipePrevTab={() => {
              setTab('members');
              setReorderMode(false);
            }}
          />
        </Suspense>
      ) : (
      <div
        ref={scrollContainerRef}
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
                <span>並び替え中（≡ をドラッグして移動）</span>
              </div>
              <button
                type="button"
                onClick={() => setReorderMode(false)}
                className="h-9 shrink-0 rounded-[8px] bg-brass px-3.5 text-[12.5px] font-bold text-on-brass active:bg-brass-pressed"
              >
                完了
              </button>
            </div>
          )}
          {tab === 'halls' ? (
            <HallsTabView
              halls={halls}
              reorderMode={reorderMode}
              unlinkedCount={unlinkedHallGroups.length}
              unlinkedHallKeys={unlinkedHallKeys}
              makeLongPressHandlers={makeLongPressHandlers}
              onOpenCatalog={() => openSubPage('hall-catalog')}
              onOpenUnlinked={() => openSubPage('unlinked-halls')}
              onOpenCreateHall={openCreateHall}
              onOpenGuideHall={(hall) => setGuideHallId(hall.id)}
              onOpenEditHall={openEditHall}
              onCommitHallOrder={(nextIds) =>
                void handleCommitVisibleOrder(
                  'halls',
                  nextIds,
                  halls.map((h) => h.id)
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
              unlinkedCount={unlinkedGroups.length}
              unlinkedMachineKeys={unlinkedMachineKeys}
              onOpenUnlinked={() => openSubPage('unlinked')}
              onOpenCatalog={() => openSubPage('catalog')}
              onOpenEditMachine={openEditMachine}
              reorderMode={reorderMode}
              makeLongPressHandlers={makeLongPressHandlers}
              onCommitMachineOrder={(nextIds) =>
                void handleCommitVisibleOrder(
                  'machines',
                  nextIds,
                  machines.map((m) => m.id)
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
              onCommitMemberOrder={(nextIds) =>
                void handleCommitVisibleOrder(
                  'members',
                  nextIds,
                  members.map((m) => m.id)
                )
              }
            />
          )}
        </div>
      </div>
      )}

      <HallFormSheet
        open={hallSheetOpen}
        editingHall={editingHall}
        onClose={() => setHallSheetOpen(false)}
        onNotify={onNotify}
      />

      {guideHall && (
        <Suspense fallback={null}>
          <HallGuideSubPage
            hall={guideHall}
            onBack={() => setGuideHallId(null)}
            onNotify={onNotify}
          />
        </Suspense>
      )}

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
