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
import { SubPageHeader } from '../../components/SubPageHeader';
import { createId, db } from '../../db/database';
import { reorderPresets } from '../../db/repositories';
import { normalizeCompareKey, sortPresetsByOrder } from '../../db/normalize';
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
import { formatActivityAreasSummary } from '../../db/uiPrefs';
import { useActiveLiveQuery } from '../../hooks/useActiveLiveQuery';
import { useHashSubRoute } from '../../hooks/useHashSubRoute';
import { useActivityAreas } from '../../hooks/useUserProfile';
import { HallFormSheet } from './HallFormSheet';
import { MemberFormSheet } from './MemberFormSheet';
import type { MachineEditorDraft } from './MachineEditorSubPage';
import { CatalogSyncConfirmSheet } from './CatalogSyncConfirmSheet';
import { HallsTabView } from './HallsTabView';
import { MachinesTabView } from './MachinesTabView';
import { MembersTabView } from './MembersTabView';
import { MyListMenuView } from './MyListMenuView';
import { useCatalogSync } from './useCatalogSync';
import { useHallCatalogData } from './useHallCatalogData';

const MyPageEventsSubPage = lazy(() =>
  import('./MyPageEventsSubPage').then((m) => ({ default: m.MyPageEventsSubPage }))
);
const MyProfileSubPage = lazy(() =>
  import('../settings/MyProfileSubPage').then((m) => ({ default: m.MyProfileSubPage }))
);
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

const MYLIST_SUB_PAGES = [
  'events',
  'profile',
  'halls',
  'machines',
  'members',
  'ranking',
  'catalog',
  'machine-edit',
  'unlinked',
  'hall-catalog',
  'unlinked-halls',
  'hall-guide',
] as const;

const MYLIST_HASH_OPTIONS = { ignorePrefixes: ['overlay'] } as const;

export type MyPageNavigationSubPage = 'halls' | 'machines' | 'catalog' | 'profile' | 'events';

export interface MyPageNavigationRequest {
  subPage: MyPageNavigationSubPage;
  catalogId?: string;
  nonce: number;
}

function SubPageLoadingFallback() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 bg-obsidian p-4" role="status" aria-label="読み込み中">
      <div className="skeleton-shimmer h-10 w-44 rounded-[10px]" />
      <div className="skeleton-shimmer h-36 w-full rounded-[16px]" />
      <div className="skeleton-shimmer h-28 w-full rounded-[16px]" />
    </div>
  );
}

interface MyListScreenProps {
  isActive?: boolean;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
  navigationRequest?: MyPageNavigationRequest | null;
  resetNonce?: number;
  photoCount?: number;
  hasUnreadNews?: boolean;
  latestNewsDate?: string | null;
  latestNewsTitle?: string | null;
  onOpenPhotoAlbum?: () => void;
  onOpenNews?: () => void;
  onJumpToDate?: (dateKey: string) => void;
  onOpenMachineHistory?: (machineName: string) => void;
}

export function MyListScreen({
  isActive = true,
  onNotify,
  navigationRequest,
  resetNonce = 0,
  photoCount = 0,
  hasUnreadNews = false,
  latestNewsDate = null,
  latestNewsTitle = null,
  onOpenPhotoAlbum,
  onOpenNews,
  onJumpToDate,
  onOpenMachineHistory,
}: MyListScreenProps) {
  const { subPage, openSubPage: rawOpenSubPage, closeSubPage, resetSubPage } = useHashSubRoute(
    'mylist',
    MYLIST_SUB_PAGES,
    MYLIST_HASH_OPTIONS
  );
  const [reorderMode, setReorderMode] = useState(false);
  const openSubPage = useCallback(
    (page: (typeof MYLIST_SUB_PAGES)[number]) => {
      setReorderMode(false);
      rawOpenSubPage(page);
    },
    [rawOpenSubPage]
  );
  const lastHandledNavReqRef = useRef<number>(0);
  const lastHandledResetRef = useRef<number>(resetNonce);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [catalogMachineRequest, setCatalogMachineRequest] = useState<{
    catalogId: string;
    nonce: number;
  } | null>(null);

  const rawHalls = useActiveLiveQuery(() => db.halls.toArray(), [], isActive) ?? [];
  const rawMachines = useActiveLiveQuery(() => db.machines.toArray(), [], isActive) ?? [];
  const rawMembers = useActiveLiveQuery(() => db.members.toArray(), [], isActive) ?? [];

  const halls = sortPresetsByOrder(rawHalls);
  const machines = sortPresetsByOrder(rawMachines);
  const members = sortPresetsByOrder(rawMembers);

  const activityAreas = useActivityAreas();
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
  const allSessionsForUnlinked =
    useActiveLiveQuery(() => db.sessions.toArray(), [], isActive) ?? [];
  const sessionCountByMachineKey = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of allSessionsForUnlinked) {
      if (s.status !== 'completed') continue;
      const key = normalizeCompareKey(s.machineName);
      if (!key) continue;
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [allSessionsForUnlinked]);
  const {
    hallCatalogEntries,
    setHallCatalogEntries,
    unlinkedHallGroups,
    unlinkedHallKeys,
  } = useHallCatalogData({
    enabled: isActive,
    halls,
    sessions: allSessionsForUnlinked,
  });
  const allRankingsForUnlinked =
    useActiveLiveQuery(() => db.machineRankings.toArray(), [], isActive) ?? [];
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

  // 外部画面からの遷移リクエストを処理（店舗カレンダー・シート類を閉じて対象サブ画面へ移動）
  useEffect(() => {
    if (!navigationRequest) return;
    if (navigationRequest.nonce === lastHandledNavReqRef.current) return;
    lastHandledNavReqRef.current = navigationRequest.nonce;
    setHallSheetOpen(false);
    setEditingHall(null);
    setGuideHallId(null);
    setMemberSheetOpen(false);
    setEditingMember(null);
    setMachineEditorDraft(null);
    setSyncConfirmPlan(null);
    setCatalogMachineRequest(
      navigationRequest.catalogId
        ? { catalogId: navigationRequest.catalogId, nonce: navigationRequest.nonce }
        : null
    );
    openSubPage(navigationRequest.subPage);
  }, [navigationRequest, openSubPage, setSyncConfirmPlan]);

  // 対象店舗が失われたまま hall-guide が開いている場合は親画面へ戻す
  useEffect(() => {
    if (subPage === 'hall-guide' && guideHallId === null) {
      resetSubPage();
    }
  }, [subPage, guideHallId, resetSubPage]);

  // 下部「マイページ」タブ再タップでメニュー一覧（トップ）へリセット
  useEffect(() => {
    if (resetNonce === lastHandledResetRef.current) return;
    lastHandledResetRef.current = resetNonce;
    resetSubPage();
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

  // サブページ遷移時の並び替えモード解除は openSubPage で実施

  useEffect(() => {
    if (!isActive || catalogEntries !== null) return;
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
  }, [isActive, catalogEntries]);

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

  const favoriteMachineCount = useMemo(
    () => machines.filter((m) => Boolean(m.isFavorite)).length,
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

  const activityAreasSummary = formatActivityAreasSummary(activityAreas);

  const renderContent = () => {
    if (subPage === 'events') {
      return (
        <Suspense fallback={<SubPageLoadingFallback />}>
          <MyPageEventsSubPage
            onBack={closeSubPage}
            onJumpToDate={(dateKey) => {
              onJumpToDate?.(dateKey);
            }}
            onOpenHalls={() => openSubPage('halls')}
            onNotify={onNotify}
          />
        </Suspense>
      );
    }

    if (subPage === 'profile') {
      return (
        <Suspense fallback={<SubPageLoadingFallback />}>
          <MyProfileSubPage
            onBack={closeSubPage}
            onNotify={onNotify}
          />
        </Suspense>
      );
    }

    if (subPage === 'catalog') {
      return (
        <Suspense fallback={null}>
          <MachineCatalogSubPage
            registeredMachines={machines}
            onBack={closeSubPage}
            onEditFromCatalog={handleEditFromCatalog}
            onCatalogLoaded={setCatalogEntries}
            openMachineRequest={catalogMachineRequest}
            onNotify={onNotify}
          />
        </Suspense>
      );
    }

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

    if (subPage === 'machine-edit' && machineEditorDraft) {
      const targetMachineName =
        machineEditorDraft.editingMachine?.name ?? machineEditorDraft.name;
      const targetSessionCount =
        sessionCountByMachineKey.get(normalizeCompareKey(targetMachineName)) ?? 0;
      return (
        <Suspense fallback={null}>
          <MachineEditorSubPage
            draft={machineEditorDraft}
            existingMachines={machines}
            sessionCount={targetSessionCount}
            onOpenMachineHistory={onOpenMachineHistory}
            onBack={closeSubPage}
            onSaved={closeSubPage}
            onNotify={onNotify}
          />
        </Suspense>
      );
    }

    if (subPage === 'ranking') {
      return (
        <div className="flex min-h-0 flex-1 flex-col">
          <SubPageHeader
            title="マイ機種ランキング"
            subtitle="スロット・パチンコ 年代別TOP5"
            onBack={closeSubPage}
          />
          <Suspense fallback={null}>
            <MachineRankingView onNotify={onNotify} />
          </Suspense>
        </div>
      );
    }

    if (subPage === 'halls' || subPage === 'machines' || subPage === 'members') {
      const headerTitle =
        subPage === 'halls'
          ? 'お気に入り店舗'
          : subPage === 'machines'
            ? 'お気に入り機種'
            : 'ノリ打ちメンバー';
      const headerSubtitle =
        subPage === 'halls'
          ? `登録 ${halls.length}店舗`
          : subPage === 'machines'
            ? `登録 ${myListMachines.length}件`
            : `登録 ${members.length}名`;

      return (
        <div className="flex min-h-0 flex-1 flex-col">
          <SubPageHeader
            title={headerTitle}
            subtitle={headerSubtitle}
            onBack={closeSubPage}
            rightSlot={
              (subPage === 'halls' || subPage === 'members') && !reorderMode ? (
                <button
                  type="button"
                  onClick={subPage === 'halls' ? openCreateHall : openCreateMember}
                  aria-label={subPage === 'halls' ? '店舗を追加' : 'メンバーを追加'}
                  className="hit-44 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brass text-on-brass active:opacity-80"
                >
                  <Plus className="h-5 w-5" />
                </button>
              ) : undefined
            }
          />

          <div
            ref={scrollContainerRef}
            className="flex-1 overflow-x-clip overflow-y-auto pb-28 lg:pb-8"
          >
            <div className="lg:mx-auto lg:w-full lg:max-w-[1040px] lg:px-6 lg:py-4">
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

              {subPage === 'halls' ? (
                <HallsTabView
                  halls={halls}
                  hallCatalogCount={hallCatalogEntries?.length ?? 0}
                  reorderMode={reorderMode}
                  unlinkedCount={unlinkedHallGroups.length}
                  unlinkedHallKeys={unlinkedHallKeys}
                  makeLongPressHandlers={makeLongPressHandlers}
                  onOpenCatalog={() => openSubPage('hall-catalog')}
                  onOpenUnlinked={() => openSubPage('unlinked-halls')}
                  onOpenCreateHall={openCreateHall}
                  onOpenGuideHall={(hall) => {
                    setGuideHallId(hall.id);
                    openSubPage('hall-guide');
                  }}
                  onOpenEditHall={openEditHall}
                  onCommitHallOrder={(nextIds) =>
                    void handleCommitVisibleOrder(
                      'halls',
                      nextIds,
                      halls.map((h) => h.id)
                    )
                  }
                />
              ) : subPage === 'machines' ? (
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
                  sessionCountByMachineKey={sessionCountByMachineKey}
                  onOpenMachineHistory={onOpenMachineHistory}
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
        </div>
      );
    }

    return (
      <MyListMenuView
        activityAreasSummary={activityAreasSummary}
        hallCount={halls.length}
        unlinkedHallCount={unlinkedHallGroups.length}
        machineCount={myListMachines.length}
        favoriteMachineCount={favoriteMachineCount}
        pendingCatalogUpdateCount={pendingCatalogUpdateCount}
        unlinkedMachineCount={unlinkedGroups.length}
        memberCount={members.length}
        photoCount={photoCount}
        hasUnreadNews={hasUnreadNews}
        latestNewsDate={latestNewsDate}
        latestNewsTitle={latestNewsTitle}
        onOpenSubPage={(target) => openSubPage(target)}
        onOpenPhotoAlbum={onOpenPhotoAlbum}
        onOpenNews={onOpenNews}
      />
    );
  };

  return (
    <>
      {renderContent()}

      <HallFormSheet
        open={hallSheetOpen}
        editingHall={editingHall}
        onClose={() => setHallSheetOpen(false)}
        onNotify={onNotify}
      />

      {subPage === 'hall-guide' && guideHall && (
        <Suspense fallback={null}>
          <HallGuideSubPage
            hall={guideHall}
            onBack={closeSubPage}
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
    </>
  );
}
