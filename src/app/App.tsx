import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { dedupePresetsAndNormalize, ensureInitialPresets } from '../db/seed';
import { getBackupReminderDays, getDaysSinceLastBackup } from '../db/backup';
import { loadRepoSyncConfig, syncWithGitHubRepo } from '../db/cloudSync';
import { requestPersistentStorage } from '../db/storageHealth';
import {
  applyDesignPref,
  applyTopInsetExtraPref,
  getShowWhatsNewBannerPref,
  watchSystemTheme,
} from '../db/uiPrefs';
import { initPwaUpdateWatcher, updateAndReloadApp } from '../pwa/updater';
import {
  hasUnreadChangelog,
  LATEST_CHANGELOG,
  markChangelogSeen,
} from '../data/changelog';
import {
  fetchCatalogAnnouncements,
  fetchNewsletters,
  hasUnreadCatalogAnnouncement,
  hasUnreadNewsletter,
  markCatalogAnnouncementSeen,
  markNewsletterSeen,
  type CatalogAnnouncement,
  type NewsletterIssue,
} from '../db/presetCatalog';
import { useTodayDate } from '../hooks/useTodayDate';
import { HomeScreen } from '../features/home/HomeScreen';
import type { FinishNextAction } from '../features/session/FinishSessionSheet';
import { BottomNav, type NavRoute } from './BottomNav';
import { SideNav } from './SideNav';
import { Toast, type ToastMessage } from '../components/Toast';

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
const ChangelogSheet = lazy(() =>
  import('../features/settings/ChangelogSheet').then((m) => ({
    default: m.ChangelogSheet,
  }))
);
const CatalogAnnouncementSheet = lazy(() =>
  import('../components/CatalogAnnouncementSheet').then((m) => ({
    default: m.CatalogAnnouncementSheet,
  }))
);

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
      <div className="h-12 w-full rounded-[10px] border border-hairline bg-panel/70" />
      <div className="h-44 w-full rounded-[10px] border border-hairline bg-panel/50" />
      <div className="h-24 w-full rounded-[10px] border border-hairline bg-panel/40" />
    </div>
  );
}

export function App() {
  const { todayDateKey } = useTodayDate();
  const [route, setRoute] = useState<NavRoute>('home');
  const [visitedRoutes, setVisitedRoutes] = useState<Record<NavRoute, boolean>>({
    home: true,
    analytics: false,
    halls: false,
    settings: false,
  });
  const [selectedDateKey, setSelectedDateKey] = useState(() => todayDateKey);
  const [homeJumpDateRequest, setHomeJumpDateRequest] = useState<{
    dateKey: string;
    nonce: number;
  } | null>(null);
  const [startSheetOpen, setStartSheetOpen] = useState(false);
  const [startInitialHallId, setStartInitialHallId] = useState<string | null>(null);
  const [startInitialCarryInMedals, setStartInitialCarryInMedals] = useState<number | null>(null);
  const [finishSheetOpen, setFinishSheetOpen] = useState(false);
  const [activeMinimized, setActiveMinimized] = useState(false);
  const [groupSettleRequest, setGroupSettleRequest] = useState<{
    dateKey: string;
    nonce: number;
  } | null>(null);
  const [homeResetNonce, setHomeResetNonce] = useState(0);
  const [analyticsResetToYearNonce, setAnalyticsResetToYearNonce] = useState(0);
  const [analyticsJumpRequest, setAnalyticsJumpRequest] = useState<{
    monthKey: string;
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
  const [changelogSheetOpen, setChangelogSheetOpen] = useState(false);
  const [catalogAnnouncements, setCatalogAnnouncements] = useState<CatalogAnnouncement[]>([]);
  const [catalogAnnouncementBannerVisible, setCatalogAnnouncementBannerVisible] = useState(false);
  const [catalogAnnouncementSheetOpen, setCatalogAnnouncementSheetOpen] = useState(false);
  const [newsletters, setNewsletters] = useState<NewsletterIssue[]>([]);
  const [newsletterBannerVisible, setNewsletterBannerVisible] = useState(false);
  const [announcementInitialTab, setAnnouncementInitialTab] = useState<'news' | 'catalog'>('news');
  const [syncHasError, setSyncHasError] = useState(() => Boolean(loadRepoSyncConfig().lastError));

  const notify = useCallback((text: string, tone: 'neutral' | 'error' = 'neutral') => {
    setToast({ id: Date.now(), text, tone });
  }, []);

  const sessionCount = useLiveQuery(() => db.sessions.count(), []) ?? 0;

  useEffect(() => {
    applyTopInsetExtraPref();
    applyDesignPref();
    void requestPersistentStorage();
    const stopThemeWatcher = watchSystemTheme();

    // 更新リロード時に付与した _upd クエリをURLから静かに消去し、更新お知らせを表示
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('_upd')) {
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
      try {
        const res = await syncWithGitHubRepo(trigger);
        if (disposed) return;
        if (res.ok && !res.skipped) {
          setSyncHasError(false);
          if (res.direction === 'down' || res.direction === 'both') {
            await dedupePresetsAndNormalize();
            if (!disposed) notify('GitHubから最新データを同期しました');
          }
        } else if (!res.ok && !res.skipped) {
          setSyncHasError(true);
        }
      } catch {
        // バックグラウンド同期エラーはサイレント無視
      }
    };

    void ensureInitialPresets()
      .then(() => {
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
    markChangelogSeen(LATEST_CHANGELOG.version);
    setWhatsNewBannerVisible(false);
    setChangelogSheetOpen(true);
  };

  const handleDismissWhatsNew = () => {
    markChangelogSeen(LATEST_CHANGELOG.version);
    setWhatsNewBannerVisible(false);
  };

  const latestCatalogAnnouncement = catalogAnnouncements[0] ?? null;
  const latestNewsletter = newsletters[0] ?? null;

  const handleOpenCatalogAnnouncement = () => {
    if (latestCatalogAnnouncement) {
      markCatalogAnnouncementSeen(latestCatalogAnnouncement.id);
    }
    setCatalogAnnouncementBannerVisible(false);
    setAnnouncementInitialTab('catalog');
    setCatalogAnnouncementSheetOpen(true);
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
    setAnnouncementInitialTab('news');
    setCatalogAnnouncementSheetOpen(true);
  };

  const handleDismissNewsletter = () => {
    if (latestNewsletter) {
      markNewsletterSeen(latestNewsletter.id);
    }
    setNewsletterBannerVisible(false);
  };

  const reminderDays = getBackupReminderDays();
  const daysSinceBackup = getDaysSinceLastBackup();
  const showBackupReminder =
    !appUpdateAvailable &&
    !whatsNewBannerVisible &&
    !newsletterBannerVisible &&
    !catalogAnnouncementBannerVisible &&
    !reminderDismissed &&
    route === 'home' &&
    reminderDays > 0 &&
    sessionCount >= 5 &&
    (daysSinceBackup === null || daysSinceBackup >= reminderDays);

  const activeSession =
    useLiveQuery(() => db.sessions.where('status').equals('active').first(), []) ?? null;

  const showActiveFullscreen = Boolean(activeSession) && !activeMinimized;

  const handleStartOrResume = () => {
    if (activeSession) {
      setActiveMinimized(false);
      return;
    }
    setStartInitialHallId(null);
    setStartInitialCarryInMedals(null);
    setStartSheetOpen(true);
  };

  const activateRoute = useCallback((nextRoute: NavRoute) => {
    setVisitedRoutes((prev) => (prev[nextRoute] ? prev : { ...prev, [nextRoute]: true }));
    setRoute(nextRoute);
  }, []);

  const handleFinishCompleted = (
    action: FinishNextAction,
    meta: { dateKey: string; hallId: string | null; carryOutMedals?: number | null }
  ) => {
    setFinishSheetOpen(false);
    setActiveMinimized(false);
    setSelectedDateKey(meta.dateKey);
    activateRoute('home');

    if (action === 'next_machine') {
      setStartInitialHallId(meta.hallId);
      setStartInitialCarryInMedals(meta.carryOutMedals ?? null);
      setStartSheetOpen(true);
    } else if (action === 'group_settle') {
      setGroupSettleRequest({ dateKey: meta.dateKey, nonce: Date.now() });
    }
  };

  const clearSubRouteHash = () => {
    if (typeof window !== 'undefined' && window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  const handleNavigate = (nextRoute: NavRoute) => {
    if (nextRoute === 'home' && route === 'home') {
      clearSubRouteHash();
      setHomeResetNonce((n) => n + 1);
      return;
    }
    if (nextRoute === 'analytics') {
      setAnalyticsJumpRequest(null);
      if (route === 'analytics') {
        clearSubRouteHash();
        setAnalyticsResetToYearNonce((n) => n + 1);
        return;
      }
    }
    clearSubRouteHash();
    activateRoute(nextRoute);
  };

  const handleOpenAnalyticsForMonth = (monthKey: string) => {
    setAnalyticsJumpRequest({ monthKey, nonce: Date.now() });
    activateRoute('analytics');
  };

  const handleJumpHomeToDate = (dateKey: string) => {
    setSelectedDateKey(dateKey);
    setHomeJumpDateRequest({ dateKey, nonce: Date.now() });
    activateRoute('home');
  };

  const topSafeBgClass = 'bg-panel';

  return (
    <div className="mx-auto flex h-[100dvh] w-full max-w-[480px] flex-col overflow-hidden bg-obsidian text-chalk shadow-2xl md:max-w-[640px] lg:max-w-none lg:flex-row lg:shadow-none">
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {showActiveFullscreen && activeSession ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:items-center lg:justify-center lg:bg-obsidian lg:p-4">
          <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden lg:max-h-[900px] lg:max-w-[680px] lg:rounded-[14px] lg:border lg:border-hairline lg:shadow-2xl">
            <Suspense fallback={<ScreenLoadingFallback />}>
              <ActiveSessionScreen
                session={activeSession}
                onMinimize={() => setActiveMinimized(true)}
                onOpenFinish={() => setFinishSheetOpen(true)}
                onDiscarded={() => {
                  setFinishSheetOpen(false);
                  setActiveMinimized(false);
                  setRoute('home');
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
            settingsHasError={syncHasError}
            onNavigate={handleNavigate}
            onStartOrResume={handleStartOrResume}
          />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {/* iOS PWA ステータスバー直下の不透明セーフエリア帯（上部ぼかし被り防止） */}
            <div aria-hidden="true" className={`safe-top shrink-0 lg:hidden ${topSafeBgClass}`} />

          {appUpdateAvailable && !appUpdateDismissed && (
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-jade/35 bg-jade/15 px-3.5 py-2 text-[11px]">
              <span className="truncate font-medium text-chalk">
                新しいバージョンのアプリが配信されています
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={updatingApp}
                  onClick={() => void handleApplyAppUpdate()}
                  className="rounded-[5px] bg-jade px-2.5 py-0.5 font-bold text-on-brass disabled:opacity-50"
                >
                  {updatingApp ? '更新中…' : '今すぐ更新'}
                </button>
                <button
                  type="button"
                  onClick={() => setAppUpdateDismissed(true)}
                  className="hit-44 flex h-8 w-8 items-center justify-center rounded-[6px] text-pewter active:bg-obsidian/40"
                  aria-label="閉じる"
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          {!(appUpdateAvailable && !appUpdateDismissed) && whatsNewBannerVisible && (
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-brass/35 bg-brass/12 px-3.5 py-2 text-[11px]">
              <span className="truncate font-medium text-chalk">
                <span className="font-num font-bold text-brass">{LATEST_CHANGELOG.version}</span>{' '}
                に更新されました
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenWhatsNew}
                  className="rounded-[5px] bg-brass px-2.5 py-0.5 font-bold text-on-brass active:bg-brass-pressed"
                >
                  パッチノートを見る
                </button>
                <button
                  type="button"
                  onClick={handleDismissWhatsNew}
                  className="hit-44 flex h-8 w-8 items-center justify-center rounded-[6px] text-pewter active:bg-obsidian/40"
                  aria-label="閉じる"
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          {!(appUpdateAvailable && !appUpdateDismissed) &&
            !whatsNewBannerVisible &&
            newsletterBannerVisible &&
            latestNewsletter && (
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-brass/35 bg-brass/12 px-3.5 py-2 text-[11px]">
                <span className="truncate font-medium text-chalk">
                  パチスロニュース <span className="font-num font-bold text-brass">{latestNewsletter.date}号</span> が届いています
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={handleOpenNewsletter}
                    className="rounded-[5px] bg-brass px-2.5 py-0.5 font-bold text-on-brass active:bg-brass-pressed"
                  >
                    読む
                  </button>
                  <button
                    type="button"
                    onClick={handleDismissNewsletter}
                    className="hit-44 flex h-8 w-8 items-center justify-center rounded-[6px] text-pewter active:bg-obsidian/40"
                    aria-label="閉じる"
                  >
                    ✕
                  </button>
                </div>
              </div>
            )}

          {!(appUpdateAvailable && !appUpdateDismissed) &&
            !whatsNewBannerVisible &&
            !newsletterBannerVisible &&
            catalogAnnouncementBannerVisible &&
            latestCatalogAnnouncement && (
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-jade/35 bg-jade/12 px-3.5 py-2 text-[11px]">
                <span className="truncate font-medium text-chalk">
                  機種一覧に新台{' '}
                  <span className="font-num font-bold text-jade">
                    {latestCatalogAnnouncement.addedCount}機種
                  </span>{' '}
                  が追加されました
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={handleOpenCatalogAnnouncement}
                    className="rounded-[5px] bg-jade px-2.5 py-0.5 font-bold text-on-brass"
                  >
                    詳細を見る
                  </button>
                  <button
                    type="button"
                    onClick={handleDismissCatalogAnnouncement}
                    className="hit-44 flex h-8 w-8 items-center justify-center rounded-[6px] text-pewter active:bg-obsidian/40"
                    aria-label="閉じる"
                  >
                    ✕
                  </button>
                </div>
              </div>
            )}

          {showBackupReminder && (
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-brass/30 bg-brass/12 px-3.5 py-2 text-[11px]">
              <span className="truncate text-chalk">
                {daysSinceBackup === null
                  ? 'バックアップがまだ未保存です'
                  : `前回のバックアップから ${daysSinceBackup}日経過しています`}
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => activateRoute('settings')}
                  className="rounded-[5px] bg-brass px-2 py-0.5 font-bold text-on-brass"
                >
                  保存する
                </button>
                <button
                  type="button"
                  onClick={() => setReminderDismissed(true)}
                  className="hit-44 flex h-8 w-8 items-center justify-center rounded-[6px] text-pewter active:bg-obsidian/40"
                  aria-label="閉じる"
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div
              className={
                route === 'home' ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : 'hidden'
              }
            >
              <HomeScreen
                selectedDateKey={selectedDateKey}
                onSelectDateKey={setSelectedDateKey}
                openGroupSettlementRequest={groupSettleRequest}
                jumpToDateRequest={homeJumpDateRequest}
                resetToTodayNonce={homeResetNonce}
                onOpenAnalyticsForMonth={handleOpenAnalyticsForMonth}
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
                    onNotify={notify}
                    jumpToMonthRequest={analyticsJumpRequest}
                    resetToYearNonce={analyticsResetToYearNonce}
                    onJumpToDate={handleJumpHomeToDate}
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
                    onNotify={notify}
                    onOpenNews={
                      newsletters.length > 0 || catalogAnnouncements.length > 0
                        ? handleOpenNewsletter
                        : undefined
                    }
                    hasUnreadNews={newsletterBannerVisible}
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
                    onNotify={notify}
                    hasUnreadChangelog={whatsNewBannerVisible}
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
            settingsHasError={syncHasError}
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
              setStartInitialCarryInMedals(null);
            }}
            defaultDateKey={todayDateKey}
            initialHallId={startInitialHallId}
            initialCarryInMedals={startInitialCarryInMedals}
            onStarted={() => {
              setStartSheetOpen(false);
              setStartInitialHallId(null);
              setStartInitialCarryInMedals(null);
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
      {changelogSheetOpen && (
        <Suspense fallback={null}>
          <ChangelogSheet
            open={changelogSheetOpen}
            onClose={() => setChangelogSheetOpen(false)}
          />
        </Suspense>
      )}
      {catalogAnnouncementSheetOpen &&
        (catalogAnnouncements.length > 0 || newsletters.length > 0) && (
          <Suspense fallback={null}>
            <CatalogAnnouncementSheet
              open={catalogAnnouncementSheetOpen}
              announcements={catalogAnnouncements}
              newsletters={newsletters}
              initialTab={announcementInitialTab}
              onClose={() => setCatalogAnnouncementSheetOpen(false)}
              onOpenMyList={() => activateRoute('halls')}
            />
          </Suspense>
        )}
    </div>
  );
}
