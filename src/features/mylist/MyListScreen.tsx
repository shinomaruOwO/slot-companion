import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Plus } from 'lucide-react';
import { ReorderModeBanner } from '../../components/ReorderModeBanner';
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
import { useActiveLiveQuery } from '../../hooks/useActiveLiveQuery';
import { useHashSubRoute } from '../../hooks/useHashSubRoute';
import { scrollElementToTop } from '../../utils/scrollHelpers';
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
  onNotify: (
    text: string,
    tone?: 'neutral' | 'error',
    action?: { label: string; onClick: () => void }
  ) => void;
  navigationRequest?: MyPageNavigationRequest | null;
  resetNonce?: number;
  photoCount?: number;
  sessionCount?: number;
  appUpdateAvailable?: boolean;
  bgSyncing?: boolean;
  settingsHasError?: boolean;
  hasUnreadChangelog?: boolean;
  onOpenPhotoAlbum?: () => void;
  onOpenSettingSubPage?: (
    subPage: 'sync' | 'backup' | 'display' | 'storage' | 'changelog'
  ) => void;
  onOpenSettings?: () => void;
  onSyncErrorChange?: (hasError: boolean) => void;
  onStartSessionWithPreset?: (preset: {
    hallId?: string | null;
    machineId?: string | null;
    machineName?: string | null;
  }) => void;
  onJumpToDate?: (dateKey: string) => void;
  onOpenMachineHistory?: (machineName: string) => void;
  onOpenHallHistory?: (hallName: string) => void;
}

export function MyListScreen({
  isActive = true,
  onNotify,
  navigationRequest,
  resetNonce = 0,
  photoCount = 0,
  sessionCount,
  appUpdateAvailable = false,
  bgSyncing = false,
  settingsHasError = false,
  hasUnreadChangelog = false,
  onOpenPhotoAlbum,
  onOpenSettingSubPage,
  onOpenSettings,
  onSyncErrorChange,
  onStartSessionWithPreset,
  onJumpToDate,
  onOpenMachineHistory,
  onOpenHallHistory,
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
  const menuScrollRef = useRef<HTMLDivElement | null>(null);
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

  const enterReorderMode = useCallback(() => {
    setReorderMode(true);
    onNotify('並び替えモードになりました（そのまま上下にドラッグ）');
  }, [onNotify]);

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
  const sessionCountByHallId = useMemo(() => {
    const map = new Map<string, number>();
    const hallIdByNameKey = new Map<string, string>();
    for (const h of halls) {
      const key = normalizeCompareKey(h.name);
      if (key && !hallIdByNameKey.has(key)) {
        hallIdByNameKey.set(key, h.id);
      }
    }
    for (const s of allSessionsForUnlinked) {
      if (s.status !== 'completed') continue;
      const matchedHallId =
        (s.hallId && halls.some((h) => h.id === s.hallId) ? s.hallId : undefined) ??
        hallIdByNameKey.get(normalizeCompareKey(s.hallSnapshot?.name));
      if (!matchedHallId) continue;
      map.set(matchedHallId, (map.get(matchedHallId) ?? 0) + 1);
    }
    return map;
  }, [allSessionsForUnlinked, halls]);
  const {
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

  const hasSubOrSheetOpen = Boolean(
    subPage !== null ||
      hallSheetOpen ||
      guideHallId !== null ||
      memberSheetOpen ||
      syncConfirmPlan !== null
  );
  const resetContextRef = useRef({
    hasSubOrSheetOpen,
    resetSubPage,
    setSyncConfirmPlan,
  });
  resetContextRef.current = {
    hasSubOrSheetOpen,
    resetSubPage,
    setSyncConfirmPlan,
  };

  // 下部「マイページ」タブ再タップ：3段階（①サブ画面/シート閉じ → ②先頭スクロール）
  useEffect(() => {
    if (resetNonce === lastHandledResetRef.current) return;
    lastHandledResetRef.current = resetNonce;
    const ctx = resetContextRef.current;
    if (ctx.hasSubOrSheetOpen) {
      ctx.resetSubPage();
      setReorderMode(false);
      setHallSheetOpen(false);
      setEditingHall(null);
      setGuideHallId(null);
      setMemberSheetOpen(false);
      setEditingMember(null);
      setMachineEditorDraft(null);
      ctx.setSyncConfirmPlan(null);
      return;
    }
    scrollElementToTop(menuScrollRef.current);
  }, [resetNonce]);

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
            onOpenCreateManual={openCreateHall}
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
            onStartSessionWithMachine={
              onStartSessionWithPreset
                ? (target) =>
                    onStartSessionWithPreset({
                      machineId: target.machineId,
                      machineName: target.machineName,
                    })
                : undefined
            }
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
            subtitle="総合TOP10・年代別TOP5"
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
          ? 'マイ店舗'
          : subPage === 'machines'
            ? 'マイ機種'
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
              !reorderMode ? (
                <button
                  type="button"
                  onClick={
                    subPage === 'halls'
                      ? () => openSubPage('hall-catalog')
                      : subPage === 'machines'
                        ? () => openSubPage('catalog')
                        : openCreateMember
                  }
                  aria-label={
                    subPage === 'halls'
                      ? '店舗一覧から追加'
                      : subPage === 'machines'
                        ? '機種一覧から追加'
                        : 'メンバーを追加'
                  }
                  className="hit-44 inline-flex h-9 shrink-0 items-center gap-1 rounded-[10px] bg-brass px-3 text-[12.5px] font-semibold text-on-brass shadow-xs active:bg-brass-pressed"
                >
                  <Plus className="h-4 w-4 shrink-0" />
                  <span>
                    {subPage === 'halls'
                      ? '店舗を追加'
                      : subPage === 'machines'
                        ? '機種を追加'
                        : '追加'}
                  </span>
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
                <ReorderModeBanner
                  className="mx-3 mt-2.5 lg:mx-0 lg:mt-0 lg:mb-3"
                  onDone={() => setReorderMode(false)}
                />
              )}

              {subPage === 'halls' ? (
                <HallsTabView
                  halls={halls}
                  reorderMode={reorderMode}
                  unlinkedCount={unlinkedHallGroups.length}
                  unlinkedHallKeys={unlinkedHallKeys}
                  sessionCountByHallId={sessionCountByHallId}
                  onEnterReorderMode={enterReorderMode}
                  onOpenCatalog={() => openSubPage('hall-catalog')}
                  onOpenUnlinked={() => openSubPage('unlinked-halls')}
                  onOpenCreateHall={openCreateHall}
                  onOpenGuideHall={(hall) => {
                    setGuideHallId(hall.id);
                    openSubPage('hall-guide');
                  }}
                  onOpenHallHistory={onOpenHallHistory}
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
                  onNotify={onNotify}
                  reorderMode={reorderMode}
                  onEnterReorderMode={enterReorderMode}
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
                  onEnterReorderMode={enterReorderMode}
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
        scrollContainerRef={menuScrollRef}
        hallCount={halls.length}
        unlinkedHallCount={unlinkedHallGroups.length}
        machineCount={myListMachines.length}
        pendingCatalogUpdateCount={pendingCatalogUpdateCount}
        catalogSyncing={catalogSyncing}
        onOneTapCatalogSync={() => void handleOneTapCatalogSync()}
        unlinkedMachineCount={unlinkedGroups.length}
        memberCount={members.length}
        photoCount={photoCount}
        sessionCount={sessionCount ?? allSessionsForUnlinked.length}
        appUpdateAvailable={appUpdateAvailable}
        bgSyncing={bgSyncing}
        settingsHasError={settingsHasError}
        hasUnreadChangelog={hasUnreadChangelog}
        onOpenSubPage={(target) => openSubPage(target)}
        onOpenPhotoAlbum={onOpenPhotoAlbum}
        onOpenSettingSubPage={onOpenSettingSubPage}
        onOpenSettings={onOpenSettings}
        onSyncErrorChange={onSyncErrorChange}
        onNotify={onNotify}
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
            onStartSessionAtHall={
              onStartSessionWithPreset
                ? (hallId) => onStartSessionWithPreset({ hallId })
                : undefined
            }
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
