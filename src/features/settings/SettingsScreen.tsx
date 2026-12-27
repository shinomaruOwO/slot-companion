import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  FileText,
  GitBranch,
  HardDrive,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import { LATEST_CHANGELOG_TITLE, LATEST_CHANGELOG_VERSION } from '../../data/changelogMeta';
import { db } from '../../db/database';
import { getLastBackupAt } from '../../db/backup';
import { useActiveLiveQuery } from '../../hooks/useActiveLiveQuery';
import { loadRepoSyncConfig } from '../../db/cloudSyncState';
import {
  getThemePref,
  isStandalonePwa,
  setThemePref,
  type ThemePref,
} from '../../db/uiPrefs';
import { useHashSubRoute } from '../../hooks/useHashSubRoute';
import { useEdgeSwipeBack } from '../../hooks/useEdgeSwipeBack';
import { scrollElementToTop } from '../../utils/scrollHelpers';
import { updateAndReloadApp } from '../../pwa/updater';

const CloudSyncSubPage = lazy(() =>
  import('./CloudSyncSubPage').then((m) => ({ default: m.CloudSyncSubPage }))
);
const BackupSubPage = lazy(() =>
  import('./BackupSubPage').then((m) => ({ default: m.BackupSubPage }))
);
const StorageSubPage = lazy(() =>
  import('./StorageSubPage').then((m) => ({ default: m.StorageSubPage }))
);
const DisplayPwaSubPage = lazy(() =>
  import('./DisplayPwaSubPage').then((m) => ({ default: m.DisplayPwaSubPage }))
);
const ChangelogSubPage = lazy(() =>
  import('./ChangelogSubPage').then((m) => ({ default: m.ChangelogSubPage }))
);

const SETTINGS_SUB_PAGES = ['sync', 'backup', 'storage', 'display', 'changelog'] as const;
export type SettingsSubPageKey = (typeof SETTINGS_SUB_PAGES)[number];

export interface SettingsDirectRequest {
  subPage: SettingsSubPageKey;
  directReturnToMyPage?: boolean;
  nonce: number;
}

interface SettingsScreenProps {
  isActive?: boolean;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
  resetNonce?: number;
  initialSubPageRequest?: SettingsDirectRequest | null;
  hasUnreadChangelog?: boolean;
  onBack?: () => void;
  onChangelogSeen?: () => void;
  onSyncErrorChange?: (hasError: boolean) => void;
}

const SETTINGS_HASH_OPTIONS = { ignorePrefixes: ['overlay'] } as const;

function SettingsSubPageFallback() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 bg-obsidian p-4" role="status" aria-label="読み込み中">
      <div className="skeleton-shimmer h-10 w-44 rounded-[10px]" />
      <div className="skeleton-shimmer h-40 w-full rounded-[16px]" />
      <div className="skeleton-shimmer h-28 w-full rounded-[16px]" />
    </div>
  );
}

export function SettingsScreen({
  isActive = true,
  onNotify,
  resetNonce = 0,
  initialSubPageRequest = null,
  hasUnreadChangelog = false,
  onBack,
  onChangelogSeen,
  onSyncErrorChange,
}: SettingsScreenProps) {
  const { subPage, openSubPage, closeSubPage, resetSubPage } = useHashSubRoute(
    'settings',
    SETTINGS_SUB_PAGES,
    SETTINGS_HASH_OPTIONS
  );
  const lastHandledResetRef = useRef<number>(resetNonce);
  const lastHandledDirectReqRef = useRef<number>(0);
  const directReturnRef = useRef<boolean>(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!initialSubPageRequest) return;
    if (initialSubPageRequest.nonce === lastHandledDirectReqRef.current) return;
    lastHandledDirectReqRef.current = initialSubPageRequest.nonce;
    directReturnRef.current = Boolean(initialSubPageRequest.directReturnToMyPage);
    openSubPage(initialSubPageRequest.subPage);
  }, [initialSubPageRequest, openSubPage]);

  const handleSubPageBack = () => {
    if (directReturnRef.current && onBack) {
      directReturnRef.current = false;
      resetSubPage();
      onBack();
      return;
    }
    closeSubPage();
  };

  const resetContextRef = useRef({ subPage, resetSubPage });
  resetContextRef.current = { subPage, resetSubPage };

  // 下部タブ再タップ：サブ画面中ならトップ復帰、トップなら先頭スクロール
  useEffect(() => {
    if (resetNonce === lastHandledResetRef.current) return;
    lastHandledResetRef.current = resetNonce;
    directReturnRef.current = false;
    const ctx = resetContextRef.current;
    if (ctx.subPage !== null) {
      ctx.resetSubPage();
      return;
    }
    scrollElementToTop(scrollContainerRef.current);
  }, [resetNonce]);

  const edgeBack = useEdgeSwipeBack({
    enabled: subPage === null && Boolean(onBack),
    onBack: () => onBack?.(),
  });

  const sessionCount = useActiveLiveQuery(() => db.sessions.count(), [], isActive) ?? 0;
  const photoCount =
    useActiveLiveQuery(
      () => db.mediaAssets.where('kind').equals('session_photo').count(),
      [],
      isActive
    ) ?? 0;
  const [syncConfig, setSyncConfig] = useState(() => loadRepoSyncConfig());
  const [updatingApp, setUpdatingApp] = useState(false);
  const [quickSyncing, setQuickSyncing] = useState(false);
  const [themePref, setThemePrefState] = useState<ThemePref>(() => getThemePref());

  const isStandalone = isStandalonePwa();
  const lastBackupAt = getLastBackupAt();

  const handleQuickSyncNow = async () => {
    if (quickSyncing) return;
    setQuickSyncing(true);
    try {
      const { syncWithGitHubRepo } = await import('../../db/cloudSync');
      const res = await syncWithGitHubRepo('manual', syncConfig);
      if (res.ok && (res.direction === 'down' || res.direction === 'both')) {
        const { dedupePresetsAndNormalize } = await import('../../db/seed');
        await dedupePresetsAndNormalize();
      }
      const nextCfg = loadRepoSyncConfig();
      setSyncConfig(nextCfg);
      onSyncErrorChange?.(Boolean(nextCfg.lastError));
      if (res.ok) {
        onNotify(res.summary ?? '最新データを同期しました');
      } else {
        onNotify(res.error ?? '同期に失敗しました', 'error');
      }
    } catch {
      onNotify('同期処理中にエラーが発生しました', 'error');
    } finally {
      setQuickSyncing(false);
    }
  };

  const handleQuickUpdateApp = async () => {
    setUpdatingApp(true);
    const res = await updateAndReloadApp();
    if (!res.ok) {
      setUpdatingApp(false);
      onNotify(res.error ?? '更新に失敗しました', 'error');
    }
  };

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

  if (subPage === 'sync') {
    return (
      <div className="subpage-enter flex min-h-0 flex-1 flex-col">
        <Suspense fallback={<SettingsSubPageFallback />}>
          <CloudSyncSubPage
            onBack={handleSubPageBack}
            onNotify={onNotify}
            onSyncUpdated={() => {
              const nextCfg = loadRepoSyncConfig();
              setSyncConfig(nextCfg);
              onSyncErrorChange?.(Boolean(nextCfg.lastError));
            }}
          />
        </Suspense>
      </div>
    );
  }

  if (subPage === 'backup') {
    return (
      <div className="subpage-enter flex min-h-0 flex-1 flex-col">
        <Suspense fallback={<SettingsSubPageFallback />}>
          <BackupSubPage onBack={handleSubPageBack} onNotify={onNotify} />
        </Suspense>
      </div>
    );
  }

  if (subPage === 'storage') {
    return (
      <div className="subpage-enter flex min-h-0 flex-1 flex-col">
        <Suspense fallback={<SettingsSubPageFallback />}>
          <StorageSubPage onBack={handleSubPageBack} onNotify={onNotify} />
        </Suspense>
      </div>
    );
  }

  if (subPage === 'display') {
    return (
      <div className="subpage-enter flex min-h-0 flex-1 flex-col">
        <Suspense fallback={<SettingsSubPageFallback />}>
          <DisplayPwaSubPage onBack={handleSubPageBack} onNotify={onNotify} />
        </Suspense>
      </div>
    );
  }

  if (subPage === 'changelog') {
    return (
      <div className="subpage-enter flex min-h-0 flex-1 flex-col">
        <Suspense fallback={<SettingsSubPageFallback />}>
          <ChangelogSubPage onBack={handleSubPageBack} onSeen={onChangelogSeen} />
        </Suspense>
      </div>
    );
  }

  const syncConfigured = Boolean(syncConfig.repo.trim() && syncConfig.token.trim());
  const photoLabel = syncConfig.syncPhotos ? '（写真含む）' : '';
  const syncStatusText = syncConfig.lastError
    ? '同期エラーあり'
    : syncConfig.enabled && syncConfig.autoSync && syncConfigured
      ? syncConfig.lastSyncedAt
        ? `自動同期ON${photoLabel}・最終 ${new Date(syncConfig.lastSyncedAt).toLocaleDateString('ja-JP')}`
        : `自動同期ON${photoLabel}`
      : syncConfigured
        ? `手動同期のみ${photoLabel}`
        : '未設定';

  return (
    <div
      {...edgeBack.handlers}
      style={{
        transform: edgeBack.dragOffset > 0 ? `translateX(${edgeBack.dragOffset}px)` : undefined,
        transition: edgeBack.isSwiping ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <header className="shrink-0 bg-obsidian px-4 pt-2.5 pb-1.5 lg:px-6 lg:pt-4">
        <div className="mx-auto flex w-full max-w-[860px] items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="マイページへ戻る"
              className="hit-44 inline-flex h-9 shrink-0 items-center gap-0.5 rounded-[8px] pr-2 text-[13px] font-semibold text-brass active:opacity-75 lg:hidden"
            >
              <ChevronLeft className="h-5 w-5" />
              <span>マイページ</span>
            </button>
          )}
          <h1 className="text-[18px] font-bold tracking-tight text-chalk">設定</h1>
        </div>
      </header>

      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto px-4 py-4 pb-28 lg:px-6 lg:py-5 lg:pb-8"
      >
        <div className="mx-auto w-full max-w-[860px] space-y-5">
          {/* クイック操作：外観テーマ */}
          <section className="rounded-[18px] bg-panel p-3.5 shadow-[var(--ios-card-shadow)]">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-chalk">外観テーマ</span>
              </div>
              <div className="ui-segment-track mt-2 grid grid-cols-3 gap-1 rounded-[8px] border border-control-border bg-obsidian p-1">
                {(
                  [
                    ['system', '端末に合わせる'],
                    ['dark', 'ダーク'],
                    ['light', 'ライト'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => handleThemeChange(val)}
                    className={`h-9 rounded-[6px] text-[12px] font-semibold transition-colors ${
                      themePref === val
                        ? 'bg-brass text-on-brass'
                        : 'text-pewter active:text-chalk'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* アプリ設定 */}
          <section className="space-y-2">
            <h2 className="px-3 text-[12px] font-medium text-pewter">
              アプリ設定
            </h2>
            <div className="divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]">
              <div className="flex items-center justify-between gap-2 px-3.5 py-3">
                <button
                  type="button"
                  onClick={() => openSubPage('display')}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left active:opacity-80"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-obsidian text-brass">
                    <Smartphone className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-semibold text-chalk">
                        表示・動作設定
                      </span>
                      {isStandalone && (
                        <span className="rounded-[4px] bg-jade/12 px-1.5 py-0.5 text-[10px] font-semibold text-jade">
                          PWA
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      解析リンク・お知らせ・上部余白・更新
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  disabled={updatingApp}
                  onClick={() => void handleQuickUpdateApp()}
                  className="hit-44 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[8px] bg-brass/12 px-3 text-[12px] font-semibold text-brass active:opacity-75 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 text-brass ${updatingApp ? 'animate-spin' : ''}`}
                  />
                  <span>{updatingApp ? '更新中' : '更新'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => openSubPage('changelog')}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors active:bg-panel-raised lg:hover:bg-panel-raised"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-obsidian text-brass">
                    <FileText className="h-4.5 w-4.5" />
                    {hasUnreadChangelog && (
                      <span
                        aria-hidden="true"
                        className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-brass ring-2 ring-panel"
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-semibold text-chalk">
                        更新履歴（パッチノート）
                      </span>
                      <span className="rounded-[4px] bg-brass/12 px-1.5 py-0.5 font-num text-[10px] font-semibold text-brass">
                        {LATEST_CHANGELOG_VERSION}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      {LATEST_CHANGELOG_TITLE}
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />
              </button>
            </div>
          </section>

          {/* データ管理・同期 */}
          <section className="space-y-2">
            <h2 className="px-3 text-[12px] font-medium text-pewter">
              データ管理・同期
            </h2>

            <div className="divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]">
              <div className="flex items-center justify-between gap-2 px-3.5 py-3">
                <button
                  type="button"
                  onClick={() => openSubPage('sync')}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left transition-colors active:opacity-80"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-brass/12 text-brass">
                    <GitBranch className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] font-semibold text-chalk">
                      GitHub クラウド同期
                    </div>
                    <div
                      className={`mt-0.5 truncate text-[11px] ${
                        syncConfig.lastError ? 'text-crimson' : 'text-pewter'
                      }`}
                    >
                      {syncStatusText}
                    </div>
                  </div>
                </button>
                {syncConfigured ? (
                  <button
                    type="button"
                    disabled={quickSyncing}
                    onClick={() => void handleQuickSyncNow()}
                    className="hit-44 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[8px] bg-brass/12 px-3 text-[12px] font-semibold text-brass active:opacity-75 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 text-brass ${quickSyncing ? 'animate-spin' : ''}`}
                    />
                    <span>{quickSyncing ? '同期中' : '今すぐ同期'}</span>
                  </button>
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />
                )}
              </div>

              <button
                type="button"
                onClick={() => openSubPage('backup')}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors active:bg-panel-raised lg:hover:bg-panel-raised"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-jade/12 text-jade">
                    <HardDrive className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-chalk">
                      バックアップ・書き出し
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      実戦 {sessionCount}件・
                      {lastBackupAt
                        ? `最終保存 ${new Date(lastBackupAt).toLocaleDateString('ja-JP')}`
                        : 'JSON / CSV / 復元'}
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />
              </button>

              <button
                type="button"
                onClick={() => openSubPage('storage')}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors active:bg-panel-raised lg:hover:bg-panel-raised"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-brass/12 text-brass">
                    <Camera className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-chalk">
                      ストレージ・実戦写真
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      実戦写真 {photoCount}枚・端末容量と診断ログ
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />
              </button>
            </div>
          </section>

          <div className="pt-2 text-center font-num text-[11px] text-pewter/60">
            スロログ {__APP_VERSION__}（更新 {__APP_BUILD_TIME__}）
          </div>
        </div>
      </div>
    </div>
  );
}
