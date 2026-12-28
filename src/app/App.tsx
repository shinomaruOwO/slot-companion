import { Loader2 } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { getBackupReminderDays, getDaysSinceLastBackup } from '../db/backupReminder';
import { loadRepoSyncConfig } from '../db/cloudSyncState';
import { requestPersistentStorage } from '../db/storageHealth';
import {
  applyTopInsetExtraPref,
  getShowWhatsNewBannerPref,
  watchSystemTheme,
} from '../db/uiPrefs';
import { initPwaUpdateWatcher, updateAndReloadApp } from '../pwa/updater';
import {
  getLastSeenChangelogVersion,
  hasUnreadChangelog,
  LATEST_CHANGELOG_VERSION,
  markChangelogSeen,
} from '../data/changelogMeta';
import {
  fetchCatalogAnnouncements,
  fetchNewsletters,
  hasUnreadCatalogAnnouncement,
  hasUnreadNewsletter,
  markCatalogAnnouncementSeen,
  markNewsletterSeen,
  type CatalogAnnouncement,
  type NewsletterIssue,
} from '../db/catalogNews';
import { useHashSubRoute } from '../hooks/useHashSubRoute';
import { useTodayDate } from '../hooks/useTodayDate';
import { HomeScreen } from '../features/home/HomeScreen';
import type {
  FinishCompletedMeta,
  FinishNextAction,
  FinishSheetMode,
} from '../features/session/FinishSessionSheet';
import { calcSameDayInvestmentSummary } from '../features/session/calculations';
import type { MyPageNavigationRequest, MyPageNavigationSubPage } from '../features/mylist/MyListScreen';
import { AppNoticeBanner } from './AppNoticeBanner';
import { BottomNav, type NavRoute } from './BottomNav';
import { SideNav } from './SideNav';
import { clearForeignTabHash, resolveInitialTabFromHash } from './router';
import { Toast, type ToastAction, type ToastMessage } from '../components/Toast';

// 初回表示（ホーム画面）以外の画面・シートを遅延読み込みして初期バンドルを軽量化
const StartSessionSheet = lazy(() =>
  import('../features/session/StartSessionSheet').then((m) => ({ default: m.StartSessionSheet }))
);
const FinishSessionSheet = lazy(() =>
  import('../features/session/FinishSessionSheet').then((m) => ({
    default: m.FinishSessionSheet,
  }))
);
const AnalyticsScreen = lazy(() =>
  import('../features/analytics/AnalyticsScreen').then((m) => ({ default: m.AnalyticsScreen }))
);
const InfoScreen = lazy(() =>
  import('../features/info/InfoScreen').then((m) => ({ default: m.InfoScreen }))
);
const MyListScreen = lazy(() =>
  import('../features/mylist/MyListScreen').then((m) => ({ default: m.MyListScreen }))
);
const SettingsScreen = lazy(() =>
  import('../features/settings/SettingsScreen').then((m) => ({ default: m.SettingsScreen }))
);
const ActiveSessionScreen = lazy(() =>
  import('../features/session/ActiveSessionScreen').then((m) => ({
    default: m.ActiveSessionScreen,
  }))
);
const ChangelogSubPage = lazy(() =>
  import('../features/settings/ChangelogSubPage').then((m) => ({
    default: m.ChangelogSubPage,
  }))
);
const NewsSubPage = lazy(() =>
  import('../features/home/NewsSubPage').then((m) => ({
    default: m.NewsSubPage,
  }))
);
const PhotoAlbumSubPage = lazy(() =>
  import('../features/home/PhotoAlbumSubPage').then((m) => ({
    default: m.PhotoAlbumSubPage,
  }))
);

const OVERLAY_SUB_PAGES = ['news', 'album', 'changelog'] as const;

function resolveInitialRouteFromHash(): NavRoute {
  if (typeof window === 'undefined') return 'home';
  return resolveInitialTabFromHash(window.location.hash);
}

function ScreenLoadingFallback() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 150);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) {
    return <div className="min-h-0 flex-1 bg-obsidian" aria-hidden="true" />;
  }

  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-3 bg-obsidian p-4"
      role="status"
      aria-label="読み込み中"
    >
      <div className="skeleton-shimmer h-12 w-full rounded-[14px]" />
      <div className="skeleton-shimmer h-44 w-full rounded-[18px]" />
      <div className="skeleton-shimmer h-24 w-full rounded-[14px]" />
    </div>
  );
}

export function App() {
  const { todayDateKey } = useTodayDate();
  const [route, setRoute] = useState<NavRoute>(() => resolveInitialRouteFromHash());
  const [visitedRoutes, setVisitedRoutes] = useState<Record<NavRoute, boolean>>(() => {
    const initial = resolveInitialRouteFromHash();
    return {
      home: true,
      analytics: initial === 'analytics',
      info: initial === 'info',
      halls: initial === 'halls',
      settings: initial === 'settings',
    };
  });
  const {
    subPage: overlayPage,
    openSubPage: openOverlayPage,
    closeSubPage: closeOverlayPage,
    resetSubPage: resetOverlayPage,
  } = useHashSubRoute('overlay', OVERLAY_SUB_PAGES);
  const [selectedDateKey, setSelectedDateKey] = useState(() => todayDateKey);
  const [homeJumpDateRequest, setHomeJumpDateRequest] = useState<{
    dateKey: string;
    nonce: number;
  } | null>(null);
  const [startSheetOpen, setStartSheetOpen] = useState(false);
  const [startInitialHallId, setStartInitialHallId] = useState<string | null>(null);
  const [startInitialMachineId, setStartInitialMachineId] = useState<string | null>(null);
  const [startInitialMachineName, setStartInitialMachineName] = useState<string | null>(null);
  const [startInitialCarryInMedals, setStartInitialCarryInMedals] = useState<number | null>(null);
  const [startInitialPlayStyle, setStartInitialPlayStyle] = useState<'solo' | 'group' | null>(null);
  const [startIsMovingMachine, setStartIsMovingMachine] = useState(false);
  const [finishSheetOpen, setFinishSheetOpen] = useState(false);
  const [finishSheetMode, setFinishSheetMode] = useState<FinishSheetMode>('cashout');
  const [activeMinimized, setActiveMinimized] = useState(false);
  const [groupSettleRequest, setGroupSettleRequest] = useState<{
    dateKey: string;
    nonce: number;
  } | null>(null);
  const [homeResetNonce, setHomeResetNonce] = useState(0);
  const [analyticsResetToYearNonce, setAnalyticsResetToYearNonce] = useState(0);
  const [infoResetNonce, setInfoResetNonce] = useState(0);
  const [myListResetNonce, setMyListResetNonce] = useState(0);
  const [settingsResetNonce, setSettingsResetNonce] = useState(0);
  const [infoSectionRequest, setInfoSectionRequest] = useState<{
    section: 'events' | 'news' | 'catalog';
    nonce: number;
  } | null>(null);
  const [settingsDirectRequest, setSettingsDirectRequest] = useState<{
    subPage: 'sync' | 'backup' | 'display' | 'storage' | 'changelog';
    directReturnToMyPage?: boolean;
    nonce: number;
  } | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [reminderDismissed, setReminderDismissed] = useState(false);
  const [appUpdateAvailable, setAppUpdateAvailable] = useState(false);
  const [appUpdateDismissed, setAppUpdateDismissed] = useState(false);
  const [updatingApp, setUpdatingApp] = useState(false);
  const [whatsNewBannerVisible, setWhatsNewBannerVisible] = useState(
    () => getShowWhatsNewBannerPref() && hasUnreadChangelog()
  );
  const [catalogAnnouncements, setCatalogAnnouncements] = useState<CatalogAnnouncement[]>([]);
  const [catalogAnnouncementBannerVisible, setCatalogAnnouncementBannerVisible] = useState(false);
  const [newsletters, setNewsletters] = useState<NewsletterIssue[]>([]);
  const [newsletterBannerVisible, setNewsletterBannerVisible] = useState(false);
  const [myPageNavigationRequest, setMyPageNavigationRequest] =
    useState<MyPageNavigationRequest | null>(null);
  const [analyticsMachineRequest, setAnalyticsMachineRequest] = useState<{
    machineName: string;
    nonce: number;
  } | null>(null);
  const [analyticsHallRequest, setAnalyticsHallRequest] = useState<{
    hallName: string;
    nonce: number;
  } | null>(null);
  const [syncHasError, setSyncHasError] = useState(() => Boolean(loadRepoSyncConfig().lastError));
  const [bgSyncing, setBgSyncing] = useState(false);

  const notify = useCallback(
    (text: string, tone: 'neutral' | 'error' = 'neutral', action?: ToastAction) => {
      setToast({ id: Date.now(), text, tone, action });
    },
    []
  );

  const sessionCount = useLiveQuery(() => db.sessions.count(), []) ?? 0;
  const totalPhotoCount =
    useLiveQuery(() => db.mediaAssets.where('kind').equals('session_photo').count(), []) ?? 0;

  useEffect(() => {
    applyTopInsetExtraPref();
    void requestPersistentStorage();
    const stopThemeWatcher = watchSystemTheme();

    // 更新リロード時に付与した _upd クエリをURLから静かに消去し、更新お知らせを表示
    let isExplicitUpdateReload = false;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('_upd')) {
        isExplicitUpdateReload = true;
        url.searchParams.delete('_upd');
        window.history.replaceState(null, '', url.toString());
        if (getShowWhatsNewBannerPref()) {
          setWhatsNewBannerVisible(true);
        }
      }
    } catch {
      // 無視
    }

    const stopUpdateWatcher = initPwaUpdateWatcher(() => {
      setAppUpdateAvailable(true);
    });

    let disposed = false;

    const runBgSync = async (trigger: 'startup' | 'resume') => {
      const cfg = loadRepoSyncConfig();
      const canBgSync = Boolean(cfg.enabled && cfg.autoSync && cfg.repo.trim() && cfg.token.trim());
      if (canBgSync && !disposed) {
        setBgSyncing(true);
      }
      try {
        const { syncWithGitHubRepo } = await import('../db/cloudSync');
        const res = await syncWithGitHubRepo(trigger);
        if (disposed) return;
        if (res.ok && !res.skipped) {
          setSyncHasError(false);
          if (res.direction === 'down' || res.direction === 'both') {
            const { dedupePresetsAndNormalize } = await import('../db/seed');
            await dedupePresetsAndNormalize();
            if (!disposed) notify('GitHubから最新データを同期しました');
          }
        } else if (!res.ok && !res.skipped) {
          setSyncHasError(true);
        }
      } catch {
        // バックグラウンド同期エラーはサイレント無視
      } finally {
        if (!disposed) {
          setBgSyncing(false);
        }
      }
    };

    void import('../db/seed')
      .then(({ ensureInitialPresets }) => ensureInitialPresets())
      .then(async () => {
        if (!isExplicitUpdateReload && getLastSeenChangelogVersion() === null) {
          const existingSessions = await db.sessions.count();
          if (existingSessions === 0 && !disposed) {
            markChangelogSeen(LATEST_CHANGELOG_VERSION);
            setWhatsNewBannerVisible(false);
          }
        }
        if (!disposed) return runBgSync('startup');
      })
      .catch(() => {
        // 初期化エラーは無視
      });

    void fetchCatalogAnnouncements()
      .then((list) => {
        if (disposed || list.length === 0) return;
        setCatalogAnnouncements(list);
        if (hasUnreadCatalogAnnouncement(list)) {
          setCatalogAnnouncementBannerVisible(true);
        }
      })
      .catch(() => {
        // お知らせ取得エラーは無視
      });

    void fetchNewsletters()
      .then((issues) => {
        if (disposed || issues.length === 0) return;
        setNewsletters(issues);
        if (hasUnreadNewsletter(issues)) {
          setNewsletterBannerVisible(true);
        }
      })
      .catch(() => {
        // ニュース取得エラーは無視
      });

    const handleOnline = () => {
      void runBgSync('resume');
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runBgSync('resume');
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      disposed = true;
      stopThemeWatcher();
      stopUpdateWatcher();
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [notify]);

  const handleApplyAppUpdate = async () => {
    setUpdatingApp(true);
    const res = await updateAndReloadApp();
    if (!res.ok) {
      setUpdatingApp(false);
      notify(res.error ?? '更新に失敗しました', 'error');
    }
  };

  const handleOpenWhatsNew = () => {
    markChangelogSeen(LATEST_CHANGELOG_VERSION);
    setWhatsNewBannerVisible(false);
    openOverlayPage('changelog');
  };

  const handleDismissWhatsNew = () => {
    markChangelogSeen(LATEST_CHANGELOG_VERSION);
    setWhatsNewBannerVisible(false);
  };

  const latestCatalogAnnouncement = catalogAnnouncements[0] ?? null;
  const latestNewsletter = newsletters[0] ?? null;

  const handleOpenCatalogAnnouncement = () => {
    if (latestCatalogAnnouncement) {
      markCatalogAnnouncementSeen(latestCatalogAnnouncement.id);
    }
    setCatalogAnnouncementBannerVisible(false);
    setInfoSectionRequest({ section: 'catalog', nonce: Date.now() });
    activateRoute('info');
  };

  const handleDismissCatalogAnnouncement = () => {
    if (latestCatalogAnnouncement) {
      markCatalogAnnouncementSeen(latestCatalogAnnouncement.id);
    }
    setCatalogAnnouncementBannerVisible(false);
  };

  const handleOpenNewsletter = () => {
    if (latestNewsletter) {
      markNewsletterSeen(latestNewsletter.id);
    }
    setNewsletterBannerVisible(false);
    setInfoSectionRequest({ section: 'news', nonce: Date.now() });
    activateRoute('info');
  };

  const openMyPage = useCallback(
    (subPage: MyPageNavigationSubPage, catalogId?: string) => {
      resetOverlayPage();
      setMyPageNavigationRequest({ subPage, catalogId, nonce: Date.now() });
      setVisitedRoutes((prev) => (prev.halls ? prev : { ...prev, halls: true }));
      setRoute('halls');
    },
    [resetOverlayPage]
  );

  const handleOpenCatalogMachine = useCallback(
    (catalogId: string) => {
      openMyPage('catalog', catalogId);
    },
    [openMyPage]
  );

  const handleDismissNewsletter = () => {
    if (latestNewsletter) {
      markNewsletterSeen(latestNewsletter.id);
    }
    setNewsletterBannerVisible(false);
  };

  const canShowAnnouncementBanner = sessionCount > 0 && route !== 'info';
  const reminderDays = getBackupReminderDays();
  const daysSinceBackup = getDaysSinceLastBackup();
  const cloudSyncEnabled = loadRepoSyncConfig().enabled;
  const showBackupReminder =
    !cloudSyncEnabled &&
    !appUpdateAvailable &&
    !(canShowAnnouncementBanner && whatsNewBannerVisible) &&
    !(canShowAnnouncementBanner && newsletterBannerVisible) &&
    !(canShowAnnouncementBanner && catalogAnnouncementBannerVisible) &&
    !reminderDismissed &&
    route === 'home' &&
    reminderDays > 0 &&
    sessionCount >= 5 &&
    (daysSinceBackup === null || daysSinceBackup >= reminderDays);

  const activeSession =
    useLiveQuery(() => db.sessions.where('status').equals('active').first(), []) ?? null;

  const activeSameDaySessions =
    useLiveQuery(
      () =>
        activeSession
          ? db.sessions.where('dateKey').equals(activeSession.dateKey).toArray()
          : [],
      [activeSession?.dateKey]
    ) ?? [];

  const activeSameDayInvestment = activeSession
    ? calcSameDayInvestmentSummary(activeSession.dateKey, activeSameDaySessions, activeSession)
        .totalInvestment
    : undefined;

  const showActiveFullscreen = Boolean(activeSession) && !activeMinimized;

  const handleStartOrResume = () => {
    if (activeSession) {
      setActiveMinimized(false);
      return;
    }
    setStartInitialHallId(null);
    setStartInitialMachineId(null);
    setStartInitialMachineName(null);
    setStartInitialCarryInMedals(null);
    setStartInitialPlayStyle(null);
    setStartIsMovingMachine(false);
    setStartSheetOpen(true);
  };

  const handleStartWithPreset = useCallback(
    (preset: {
      hallId?: string | null;
      machineId?: string | null;
      machineName?: string | null;
    }) => {
      if (activeSession) {
        notify('実戦中の台があるため実戦画面へ戻ります');
        setActiveMinimized(false);
        return;
      }
      setStartInitialHallId(preset.hallId ?? null);
      setStartInitialMachineId(preset.machineId ?? null);
      setStartInitialMachineName(preset.machineName ?? null);
      setStartInitialCarryInMedals(null);
      setStartInitialPlayStyle(null);
      setStartIsMovingMachine(false);
      setStartSheetOpen(true);
    },
    [activeSession, notify]
  );

  const handleStartFromCarryOut = useCallback(
    (meta: { hallId: string | null; carryInMedals: number; playStyle: 'solo' | 'group' }) => {
      setStartInitialHallId(meta.hallId);
      setStartInitialMachineId(null);
      setStartInitialMachineName(null);
      setStartInitialCarryInMedals(meta.carryInMedals);
      setStartInitialPlayStyle(meta.playStyle);
      setStartIsMovingMachine(true);
      setStartSheetOpen(true);
    },
    []
  );

  const activateRoute = useCallback(
    (nextRoute: NavRoute) => {
      resetOverlayPage();
      if (typeof window !== 'undefined') {
        if (clearForeignTabHash(nextRoute, window.location.hash)) {
          window.history.replaceState(
            null,
            '',
            window.location.pathname + window.location.search
          );
        }
      }
      setVisitedRoutes((prev) => (prev[nextRoute] ? prev : { ...prev, [nextRoute]: true }));
      setRoute(nextRoute);
    },
    [resetOverlayPage]
  );

  const handleFinishCompleted = (
    action: FinishNextAction,
    meta: FinishCompletedMeta
  ) => {
    setFinishSheetOpen(false);
    setSelectedDateKey(meta.dateKey);

    if (action === 'next_machine') {
      setActiveMinimized(false);
      setStartInitialHallId(meta.hallId);
      setStartInitialCarryInMedals(meta.carryOutMedals ?? null);
      setStartInitialPlayStyle(meta.playStyle);
      setStartIsMovingMachine(true);
      setStartSheetOpen(true);
      return;
    }

    setActiveMinimized(false);
    activateRoute('home');
    if (action === 'group_settle') {
      setGroupSettleRequest({ dateKey: meta.dateKey, nonce: Date.now() });
    }
  };

  const handleNavigate = (nextRoute: NavRoute) => {
    if (overlayPage !== null) {
      resetOverlayPage();
      if (nextRoute === route) {
        return;
      }
    }
    if (nextRoute === route) {
      if (nextRoute === 'home') {
        setHomeResetNonce((n) => n + 1);
      } else if (nextRoute === 'analytics') {
        setAnalyticsResetToYearNonce((n) => n + 1);
      } else if (nextRoute === 'info') {
        setInfoResetNonce((n) => n + 1);
      } else if (nextRoute === 'halls') {
        setMyListResetNonce((n) => n + 1);
      } else if (nextRoute === 'settings') {
        setSettingsResetNonce((n) => n + 1);
      }
      return;
    }
    activateRoute(nextRoute);
  };

  const handleOpenSettingSubPage = useCallback(
    (subPage: 'sync' | 'backup' | 'display' | 'storage' | 'changelog') => {
      setSettingsDirectRequest({ subPage, directReturnToMyPage: true, nonce: Date.now() });
      activateRoute('settings');
    },
    [activateRoute]
  );

  const handleJumpHomeToDate = (dateKey: string) => {
    setSelectedDateKey(dateKey);
    setHomeJumpDateRequest({ dateKey, nonce: Date.now() });
    activateRoute('home');
  };

  const handleJumpAnalyticsToMachine = useCallback(
    (machineName: string) => {
      setAnalyticsMachineRequest({ machineName, nonce: Date.now() });
      activateRoute('analytics');
    },
    [activateRoute]
  );

  const handleJumpAnalyticsToHall = useCallback(
    (hallName: string) => {
      setAnalyticsHallRequest({ hallName, nonce: Date.now() });
      activateRoute('analytics');
    },
    [activateRoute]
  );

  const topSafeBgClass = 'bg-obsidian';

  return (
    <div className="mx-auto flex h-[100dvh] w-full max-w-[480px] flex-col overflow-hidden bg-obsidian text-chalk shadow-2xl md:max-w-[640px] lg:max-w-none lg:flex-row lg:shadow-none">
      <Toast
        toast={toast}
        onDismiss={() => setToast(null)}
        elevated={showActiveFullscreen}
      />

      {showActiveFullscreen && activeSession ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:items-center lg:justify-center lg:bg-obsidian lg:p-4">
          <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden lg:max-h-[900px] lg:max-w-[680px] lg:rounded-[14px] lg:border lg:border-hairline lg:shadow-2xl">
            <Suspense fallback={<ScreenLoadingFallback />}>
              <ActiveSessionScreen
                session={activeSession}
                onMinimize={() => setActiveMinimized(true)}
                onOpenMove={() => {
                  setFinishSheetMode('move');
                  setFinishSheetOpen(true);
                }}
                onOpenFinish={() => {
                  setFinishSheetMode('cashout');
                  setFinishSheetOpen(true);
                }}
                onNotify={notify}
              />
            </Suspense>
          </div>
        </div>
      ) : (
        <>
          <SideNav
            route={route}
            activeSession={activeSession}
            activeSameDayInvestment={activeSameDayInvestment}
            settingsHasError={syncHasError}
            photoCount={totalPhotoCount}
            hasUnreadNews={newsletterBannerVisible || catalogAnnouncementBannerVisible}
            latestNewsDate={latestNewsletter?.date ?? null}
            onNavigate={handleNavigate}
            onStartOrResume={handleStartOrResume}
            onOpenPhotoAlbum={() => openOverlayPage('album')}
          />
          <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {/* iOS PWA ステータスバー直下の不透明セーフエリア帯（上部ぼかし被り防止） */}
            <div aria-hidden="true" className={`safe-top shrink-0 lg:hidden ${topSafeBgClass}`} />

            {bgSyncing && (
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-none fixed top-3 left-1/2 z-40 -translate-x-1/2 lg:left-[calc(50%+118px)]"
              >
                <div className="ios-glass inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-semibold text-chalk shadow-md">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-brass" aria-hidden="true" />
                  <span>クラウド同期中...</span>
                </div>
              </div>
            )}

          <AppNoticeBanner
            showAppUpdate={appUpdateAvailable && !appUpdateDismissed}
            updatingApp={updatingApp}
            onApplyAppUpdate={() => void handleApplyAppUpdate()}
            onDismissAppUpdate={() => setAppUpdateDismissed(true)}
            showWhatsNew={canShowAnnouncementBanner && whatsNewBannerVisible}
            onOpenWhatsNew={handleOpenWhatsNew}
            onDismissWhatsNew={handleDismissWhatsNew}
            showNewsletter={canShowAnnouncementBanner && newsletterBannerVisible}
            latestNewsletter={latestNewsletter}
            onOpenNewsletter={handleOpenNewsletter}
            onDismissNewsletter={handleDismissNewsletter}
            showCatalogAnnouncement={canShowAnnouncementBanner && catalogAnnouncementBannerVisible}
            latestCatalogAnnouncement={latestCatalogAnnouncement}
            onOpenCatalogAnnouncement={handleOpenCatalogAnnouncement}
            onDismissCatalogAnnouncement={handleDismissCatalogAnnouncement}
            showBackupReminder={showBackupReminder}
            daysSinceBackup={daysSinceBackup}
            onOpenSettings={() => handleOpenSettingSubPage('backup')}
            onDismissBackupReminder={() => setReminderDismissed(true)}
          />

          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div
              className={
                route === 'home' ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : 'hidden'
              }
            >
              <HomeScreen
                isActive={route === 'home' && !showActiveFullscreen}
                selectedDateKey={selectedDateKey}
                onSelectDateKey={setSelectedDateKey}
                isFirstTimeUser={sessionCount === 0}
                syncHasError={syncHasError}
                openGroupSettlementRequest={groupSettleRequest}
                jumpToDateRequest={homeJumpDateRequest}
                resetToTodayNonce={homeResetNonce}
                onStartLiveSession={handleStartOrResume}
                onStartWithPreset={handleStartWithPreset}
                onOpenMachineHistory={handleJumpAnalyticsToMachine}
                onOpenSyncSettings={() => handleOpenSettingSubPage('sync')}
                onResumeActiveSession={() => setActiveMinimized(false)}
                onStartFromCarryOut={handleStartFromCarryOut}
                onNotify={notify}
              />
            </div>

            {visitedRoutes.analytics && (
              <div
                className={
                  route === 'analytics' ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : 'hidden'
                }
              >
                <Suspense fallback={<ScreenLoadingFallback />}>
                  <AnalyticsScreen
                    isActive={route === 'analytics' && !showActiveFullscreen}
                    onNotify={notify}
                    resetToYearNonce={analyticsResetToYearNonce}
                    machineHistoryRequest={analyticsMachineRequest}
                    hallHistoryRequest={analyticsHallRequest}
                    onJumpToDate={handleJumpHomeToDate}
                  />
                </Suspense>
              </div>
            )}

            {visitedRoutes.info && (
              <div
                className={
                  route === 'info' ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : 'hidden'
                }
              >
                <Suspense fallback={<ScreenLoadingFallback />}>
                  <InfoScreen
                    isActive={route === 'info' && !showActiveFullscreen}
                    announcements={catalogAnnouncements}
                    newsletters={newsletters}
                    hasUnreadNews={newsletterBannerVisible}
                    hasUnreadCatalog={catalogAnnouncementBannerVisible}
                    initialSectionRequest={infoSectionRequest}
                    resetNonce={infoResetNonce}
                    onJumpToDate={handleJumpHomeToDate}
                    onOpenHalls={() => openMyPage('halls')}
                    onOpenCatalog={() => openMyPage('catalog')}
                    onOpenCatalogMachine={handleOpenCatalogMachine}
                    onOpenProfile={() => openMyPage('profile')}
                    onNewsletterSeen={() => setNewsletterBannerVisible(false)}
                    onCatalogAnnouncementSeen={() => setCatalogAnnouncementBannerVisible(false)}
                    onNotify={notify}
                  />
                </Suspense>
              </div>
            )}

            {visitedRoutes.halls && (
              <div
                className={
                  route === 'halls' ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : 'hidden'
                }
              >
                <Suspense fallback={<ScreenLoadingFallback />}>
                  <MyListScreen
                    isActive={route === 'halls' && !showActiveFullscreen}
                    navigationRequest={myPageNavigationRequest}
                    resetNonce={myListResetNonce}
                    photoCount={totalPhotoCount}
                    sessionCount={sessionCount}
                    appUpdateAvailable={appUpdateAvailable}
                    bgSyncing={bgSyncing}
                    settingsHasError={syncHasError}
                    hasUnreadChangelog={whatsNewBannerVisible}
                    onOpenPhotoAlbum={() => openOverlayPage('album')}
                    onOpenSettingSubPage={handleOpenSettingSubPage}
                    onOpenSettings={() => activateRoute('settings')}
                    onSyncErrorChange={setSyncHasError}
                    onStartSessionWithPreset={handleStartWithPreset}
                    onJumpToDate={handleJumpHomeToDate}
                    onOpenMachineHistory={handleJumpAnalyticsToMachine}
                    onOpenHallHistory={handleJumpAnalyticsToHall}
                    onNotify={notify}
                  />
                </Suspense>
              </div>
            )}

            {visitedRoutes.settings && (
              <div
                className={
                  route === 'settings' ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : 'hidden'
                }
              >
                <Suspense fallback={<ScreenLoadingFallback />}>
                  <SettingsScreen
                    isActive={route === 'settings' && !showActiveFullscreen}
                    onNotify={notify}
                    resetNonce={settingsResetNonce}
                    initialSubPageRequest={settingsDirectRequest}
                    hasUnreadChangelog={whatsNewBannerVisible}
                    onBack={() => activateRoute('halls')}
                    onChangelogSeen={() => setWhatsNewBannerVisible(false)}
                    onSyncErrorChange={setSyncHasError}
                  />
                </Suspense>
              </div>
            )}
          </div>

          <BottomNav
            route={route}
            activeSession={activeSession}
            activeSameDayInvestment={activeSameDayInvestment}
            settingsHasError={syncHasError}
            hasUnreadInfo={newsletterBannerVisible || catalogAnnouncementBannerVisible}
            onNavigate={handleNavigate}
            onStartOrResume={handleStartOrResume}
          />
          </div>
        </>
      )}

      {startSheetOpen && (
        <Suspense fallback={null}>
          <StartSessionSheet
            open={startSheetOpen}
            onClose={() => {
              setStartSheetOpen(false);
              setStartInitialMachineId(null);
              setStartInitialMachineName(null);
              setStartInitialCarryInMedals(null);
              setStartInitialPlayStyle(null);
              setStartIsMovingMachine(false);
            }}
            defaultDateKey={todayDateKey}
            initialHallId={startInitialHallId}
            initialMachineId={startInitialMachineId}
            initialMachineName={startInitialMachineName}
            initialCarryInMedals={startInitialCarryInMedals}
            initialPlayStyle={startInitialPlayStyle}
            isMovingMachine={startIsMovingMachine}
            onStarted={() => {
              setStartSheetOpen(false);
              setStartInitialHallId(null);
              setStartInitialMachineId(null);
              setStartInitialMachineName(null);
              setStartInitialCarryInMedals(null);
              setStartInitialPlayStyle(null);
              setStartIsMovingMachine(false);
              setActiveMinimized(false);
              notify('実戦を開始しました');
            }}
            onNotify={notify}
          />
        </Suspense>
      )}

      {finishSheetOpen && (
        <Suspense fallback={null}>
          <FinishSessionSheet
            open={finishSheetOpen}
            initialMode={finishSheetMode}
            session={activeSession}
            onClose={() => setFinishSheetOpen(false)}
            onCompleted={handleFinishCompleted}
            onDiscarded={() => {
              setFinishSheetOpen(false);
              setActiveMinimized(false);
              setRoute('home');
            }}
            onNotify={notify}
          />
        </Suspense>
      )}
      {overlayPage === 'album' && (
        <div className="subpage-enter fixed inset-0 z-[45] flex flex-col bg-obsidian">
          <div aria-hidden="true" className="safe-top shrink-0 bg-obsidian lg:hidden" />
          <Suspense fallback={<ScreenLoadingFallback />}>
            <PhotoAlbumSubPage onBack={closeOverlayPage} onNotify={notify} />
          </Suspense>
        </div>
      )}
      {overlayPage === 'changelog' && (
        <div className="subpage-enter fixed inset-0 z-[45] flex flex-col bg-obsidian">
          <div aria-hidden="true" className="safe-top shrink-0 bg-obsidian lg:hidden" />
          <Suspense fallback={<ScreenLoadingFallback />}>
            <ChangelogSubPage
              onBack={closeOverlayPage}
              onSeen={() => setWhatsNewBannerVisible(false)}
            />
          </Suspense>
        </div>
      )}
      {overlayPage === 'news' &&
        (catalogAnnouncements.length > 0 || newsletters.length > 0) && (
          <div className="subpage-enter fixed inset-0 z-[45] flex flex-col bg-obsidian">
            <div aria-hidden="true" className="safe-top shrink-0 bg-obsidian lg:hidden" />
            <Suspense fallback={<ScreenLoadingFallback />}>
              <NewsSubPage
                announcements={catalogAnnouncements}
                newsletters={newsletters}
                initialTab="news"
                onBack={closeOverlayPage}
                onOpenMyList={() => openMyPage('catalog')}
                onOpenCatalogMachine={handleOpenCatalogMachine}
              />
            </Suspense>
          </div>
        )}
    </div>
  );
}
