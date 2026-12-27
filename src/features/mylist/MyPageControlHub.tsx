import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  Loader2,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import { LATEST_CHANGELOG_VERSION } from '../../data/changelogMeta';
import { loadRepoSyncConfig, type GitRepoSyncConfig } from '../../db/cloudSyncState';
import {
  formatActivityAreasSummary,
  getThemePref,
  setThemePref,
  type ThemePref,
} from '../../db/uiPrefs';
import { useActivityAreas, useMyNickname } from '../../hooks/useUserProfile';
import { checkForAppUpdate, updateAndReloadApp } from '../../pwa/updater';

export type DirectSettingSubPage = 'sync' | 'backup' | 'display' | 'storage' | 'changelog';

type HubNotifyFn = (
  text: string,
  tone?: 'neutral' | 'error',
  action?: { label: string; onClick: () => void }
) => void;

function isSyncConfigured(cfg: GitRepoSyncConfig): boolean {
  return Boolean(cfg.repo.trim() && cfg.token.trim());
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function resolveSyncStatusSummary(
  cfg: GitRepoSyncConfig,
  opts: { syncing?: boolean; online?: boolean } = {}
): {
  tone: 'syncing' | 'error' | 'offline' | 'ok' | 'manual' | 'unset';
  label: string;
} {
  if (opts.syncing) {
    return { tone: 'syncing', label: 'クラウド同期中…' };
  }
  const configured = isSyncConfigured(cfg);
  if (!configured) {
    return { tone: 'unset', label: 'クラウド同期未設定（タップで設定）' };
  }
  if (cfg.lastError) {
    return { tone: 'error', label: '同期エラーあり（タップして確認）' };
  }
  if (opts.online === false) {
    return { tone: 'offline', label: 'オフライン（端末に保存済）' };
  }
  if (cfg.enabled && cfg.autoSync) {
    const datePart = cfg.lastSyncedAt ? `・最終 ${formatShortDate(cfg.lastSyncedAt)}` : '';
    return { tone: 'ok', label: `自動同期ON${datePart}` };
  }
  const datePart = cfg.lastSyncedAt ? `・最終 ${formatShortDate(cfg.lastSyncedAt)}` : '';
  return { tone: 'manual', label: `手動同期のみ${datePart}` };
}

interface MyPageControlHubProps {
  appUpdateAvailable?: boolean;
  bgSyncing?: boolean;
  hasUnreadChangelog?: boolean;
  pendingCatalogUpdateCount?: number;
  catalogSyncing?: boolean;
  onOneTapCatalogSync?: () => void;
  onOpenProfile: () => void;
  onOpenSettingSubPage: (subPage: DirectSettingSubPage) => void;
  onSyncErrorChange?: (hasError: boolean) => void;
  onNotify: HubNotifyFn;
}

export function useMyPageControlActions({
  appUpdateAvailable = false,
  onOpenSettingSubPage,
  onSyncErrorChange,
  onNotify,
}: Pick<
  MyPageControlHubProps,
  'appUpdateAvailable' | 'onOpenSettingSubPage' | 'onSyncErrorChange' | 'onNotify'
>) {
  const [syncConfig, setSyncConfig] = useState<GitRepoSyncConfig>(() => loadRepoSyncConfig());
  const [manualSyncing, setManualSyncing] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const refreshSyncConfig = () => {
    const next = loadRepoSyncConfig();
    setSyncConfig(next);
    onSyncErrorChange?.(Boolean(next.lastError));
    return next;
  };

  const handleQuickSync = async () => {
    const currentCfg = loadRepoSyncConfig();
    if (!isSyncConfigured(currentCfg)) {
      onOpenSettingSubPage('sync');
      return;
    }
    if (manualSyncing) return;
    setManualSyncing(true);
    try {
      const { syncWithGitHubRepo } = await import('../../db/cloudSync');
      const res = await syncWithGitHubRepo('manual', currentCfg);
      if (res.ok && (res.direction === 'down' || res.direction === 'both')) {
        const { dedupePresetsAndNormalize } = await import('../../db/seed');
        await dedupePresetsAndNormalize();
      }
      refreshSyncConfig();
      if (res.ok) {
        onNotify(res.summary ?? '最新データを同期しました');
      } else {
        onNotify(res.error ?? '同期に失敗しました', 'error');
      }
    } catch {
      onNotify('同期処理中にエラーが発生しました', 'error');
    } finally {
      setManualSyncing(false);
    }
  };

  const handleQuickUpdate = async () => {
    if (checkingUpdate) return;
    if (appUpdateAvailable) {
      setCheckingUpdate(true);
      onNotify('新しいバージョンを適用します…');
      const res = await updateAndReloadApp();
      if (!res.ok) {
        setCheckingUpdate(false);
        onNotify(res.error ?? '更新に失敗しました', 'error');
      }
      return;
    }

    setCheckingUpdate(true);
    try {
      const [updateResult] = await Promise.all([
        checkForAppUpdate(),
        import('../../db/presetCatalog')
          .then(({ fetchMachineCatalog }) => fetchMachineCatalog(true))
          .catch(() => null),
        import('../../db/visitSchedule')
          .then(({ fetchVisitSchedule }) => fetchVisitSchedule(true))
          .catch(() => null),
        import('../../db/hallCatalog')
          .then(({ fetchHallEvents }) => fetchHallEvents(true))
          .catch(() => null),
      ]);

      if (updateResult.status === 'offline') {
        onNotify('オフラインのため更新を確認できません（端末内データは安全です）', 'error');
        return;
      }

      if (updateResult.status === 'update_ready') {
        onNotify('新しいバージョンを適用します…');
        const res = await updateAndReloadApp();
        if (!res.ok) {
          onNotify(res.error ?? '更新に失敗しました', 'error');
        }
        return;
      }

      onNotify(`最新版（${__APP_VERSION__}）です・機種/イベント情報も最新化しました`, 'neutral', {
        label: '強制再読込',
        onClick: () => {
          void updateAndReloadApp();
        },
      });
    } finally {
      setCheckingUpdate(false);
    }
  };

  return {
    syncConfig,
    manualSyncing,
    checkingUpdate,
    isOnline,
    configured: isSyncConfigured(syncConfig),
    handleQuickSync,
    handleQuickUpdate,
  };
}

interface MyPageHeaderProps {
  appUpdateAvailable?: boolean;
  hasUnreadChangelog?: boolean;
  syncHasError?: boolean;
  syncing?: boolean;
  checkingUpdate?: boolean;
  onQuickSync: () => void;
  onQuickUpdate: () => void;
  onOpenChangelog: () => void;
}

export function MyPageHeader({
  appUpdateAvailable = false,
  hasUnreadChangelog = false,
  syncHasError = false,
  syncing = false,
  checkingUpdate = false,
  onQuickSync,
  onQuickUpdate,
  onOpenChangelog,
}: MyPageHeaderProps) {
  return (
    <header className="shrink-0 bg-obsidian px-4 pt-2.5 pb-1.5 lg:px-6 lg:pt-4">
      <div className="mx-auto flex w-full max-w-[860px] items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="shrink-0 text-[18px] font-bold tracking-tight text-chalk">マイページ</h1>
          <button
            type="button"
            onClick={onOpenChangelog}
            aria-label={`バージョン ${__APP_VERSION__} の更新履歴を見る`}
            className="hit-44 relative inline-flex h-8 shrink-0 items-center gap-1 rounded-[7px] bg-panel px-2 font-num text-[11px] font-semibold text-pewter shadow-xs active:text-chalk"
          >
            <span>{LATEST_CHANGELOG_VERSION}</span>
            {hasUnreadChangelog && (
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-brass" />
            )}
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={syncing}
            onClick={onQuickSync}
            aria-label={syncHasError ? 'クラウド同期（エラーあり）' : '今すぐクラウド同期'}
            className={`hit-44 relative inline-flex h-9 shrink-0 items-center gap-1 rounded-[9px] border px-2.5 text-[12px] font-semibold shadow-xs transition-colors active:opacity-80 disabled:opacity-55 ${
              syncHasError
                ? 'border-crimson/45 bg-crimson/12 text-crimson'
                : 'border-hairline bg-panel text-chalk lg:hover:bg-panel-raised'
            }`}
          >
            <Cloud className={`h-3.5 w-3.5 ${syncHasError ? 'text-crimson' : 'text-brass'}`} />
            <span>{syncing ? '同期中' : '同期'}</span>
            {syncHasError && (
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-crimson" />
            )}
          </button>

          <button
            type="button"
            disabled={checkingUpdate}
            onClick={onQuickUpdate}
            aria-label={
              appUpdateAvailable ? '新しいバージョンへ今すぐ更新' : 'アプリと最新データを確認・更新'
            }
            className={`hit-44 inline-flex h-9 shrink-0 items-center gap-1 rounded-[9px] px-2.5 text-[12px] font-bold shadow-xs transition-colors active:opacity-80 disabled:opacity-55 ${
              appUpdateAvailable
                ? 'bg-jade text-on-brass'
                : 'bg-brass/14 text-brass ring-1 ring-brass/30'
            }`}
          >
            {appUpdateAvailable ? (
              <Download className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-pulse' : ''}`} />
            ) : (
              <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
            )}
            <span>{checkingUpdate ? '確認中' : appUpdateAvailable ? '更新あり' : '更新'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

interface MyPageQuickCardProps {
  syncConfig: GitRepoSyncConfig;
  syncing: boolean;
  isOnline: boolean;
  pendingCatalogUpdateCount?: number;
  catalogSyncing?: boolean;
  onOneTapCatalogSync?: () => void;
  onOpenProfile: () => void;
  onOpenSync: () => void;
  onNotify: HubNotifyFn;
}

export function MyPageQuickCard({
  syncConfig,
  syncing,
  isOnline,
  pendingCatalogUpdateCount = 0,
  catalogSyncing = false,
  onOneTapCatalogSync,
  onOpenProfile,
  onOpenSync,
  onNotify,
}: MyPageQuickCardProps) {
  const nickname = useMyNickname();
  const activityAreasSummary = formatActivityAreasSummary(useActivityAreas());
  const [themePref, setThemePrefState] = useState<ThemePref>(() => getThemePref());

  const syncSummary = resolveSyncStatusSummary(syncConfig, { syncing, online: isOnline });

  const handleThemeChange = (pref: ThemePref) => {
    setThemePrefState(pref);
    setThemePref(pref);
    onNotify(
      pref === 'system'
        ? '外観テーマを「端末に合わせる」にしました'
        : pref === 'dark'
          ? '外観テーマを「ダーク」にしました'
          : '外観テーマを「ライト」にしました'
    );
  };

  return (
    <div className="space-y-3">
      <section className="overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]">
        {/* プロフィール・活動エリア */}
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors active:bg-panel-raised lg:hover:bg-panel-raised"
        >
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-bold text-chalk">
              {nickname || 'ニックネーム未設定'}
            </div>
            <div className="mt-0.5 flex items-center gap-1 truncate text-[12px] text-pewter">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-brass" />
              <span className="truncate">活動エリア：{activityAreasSummary}</span>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-0.5 text-[12px] font-semibold text-brass">
            <span>編集</span>
            <ChevronRight className="h-4 w-4" />
          </span>
        </button>

        {/* クラウド同期ステータス */}
        <button
          type="button"
          onClick={onOpenSync}
          className="flex min-h-[44px] w-full items-center justify-between gap-2 border-t border-hairline px-4 py-2 text-left transition-colors active:bg-panel-raised lg:hover:bg-panel-raised"
        >
          <div className="flex min-w-0 items-center gap-2 text-[12px] font-medium">
            {syncSummary.tone === 'syncing' ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-brass" />
            ) : syncSummary.tone === 'error' ? (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-crimson" />
            ) : syncSummary.tone === 'offline' ? (
              <CloudOff className="h-3.5 w-3.5 shrink-0 text-pewter" />
            ) : syncSummary.tone === 'ok' ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-jade" />
            ) : (
              <Cloud className="h-3.5 w-3.5 shrink-0 text-pewter" />
            )}
            <span
              className={`truncate ${
                syncSummary.tone === 'error'
                  ? 'font-semibold text-crimson'
                  : syncSummary.tone === 'ok'
                    ? 'text-jade'
                    : 'text-pewter'
              }`}
            >
              {syncSummary.label}
            </span>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />
        </button>

        {/* 外観テーマ クイック切替 */}
        <div className="flex items-center justify-between gap-3 border-t border-hairline px-4 py-2.5">
          <span className="shrink-0 text-[12px] font-medium text-pewter">外観</span>
          <div className="ui-segment-track grid w-[210px] grid-cols-3">
            {(
              [
                ['system', '端末'],
                ['dark', 'ダーク'],
                ['light', 'ライト'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => handleThemeChange(val)}
                className={`h-9 text-[12px] font-semibold transition-colors ${
                  themePref === val ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {pendingCatalogUpdateCount > 0 && onOneTapCatalogSync && (
        <button
          type="button"
          disabled={catalogSyncing}
          onClick={onOneTapCatalogSync}
          className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-[14px] border border-jade/45 bg-jade/12 px-4 py-2.5 text-left transition-colors active:bg-jade/20 disabled:opacity-60"
        >
          <div className="flex min-w-0 items-center gap-2">
            {catalogSyncing ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-jade" />
            ) : (
              <RefreshCw className="h-4 w-4 shrink-0 text-jade" />
            )}
            <span className="truncate text-[13px] font-semibold text-chalk">
              {catalogSyncing
                ? '最新の機種データを反映中…'
                : `機種データに更新あり（${pendingCatalogUpdateCount}件）`}
            </span>
          </div>
          <span className="shrink-0 rounded-[7px] bg-jade px-2.5 py-1 text-[11.5px] font-bold text-on-brass">
            {catalogSyncing ? '確認中' : '今すぐ反映'}
          </span>
        </button>
      )}
    </div>
  );
}
