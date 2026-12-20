import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ChevronRight,
  FileText,
  GitBranch,
  HardDrive,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import { LATEST_CHANGELOG } from '../../data/changelog';
import { db } from '../../db/database';
import { dedupePresetsAndNormalize } from '../../db/seed';
import { getLastBackupAt } from '../../db/backup';
import { loadRepoSyncConfig, syncWithGitHubRepo } from '../../db/cloudSync';
import {
  getMachineInfoOpenMode,
  getMachineInfoOpenModeLabel,
  getThemePref,
  isStandalonePwa,
  setDesignPref,
  setMachineInfoOpenMode,
  setThemePref,
  type DesignPref,
  type MachineInfoOpenMode,
  type ThemePref,
} from '../../db/uiPrefs';
import { useDesignPref } from '../../hooks/useDesignPref';
import { useHashSubRoute } from '../../hooks/useHashSubRoute';
import { updateAndReloadApp } from '../../pwa/updater';
import { CloudSyncSubPage } from './CloudSyncSubPage';
import { BackupSubPage } from './BackupSubPage';
import { DisplayPwaSubPage } from './DisplayPwaSubPage';
import { ChangelogSubPage } from './ChangelogSubPage';

const SETTINGS_SUB_PAGES = ['sync', 'backup', 'display', 'changelog'] as const;

interface SettingsScreenProps {
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
  hasUnreadChangelog?: boolean;
  onChangelogSeen?: () => void;
  onSyncErrorChange?: (hasError: boolean) => void;
}

export function SettingsScreen({
  onNotify,
  hasUnreadChangelog = false,
  onChangelogSeen,
  onSyncErrorChange,
}: SettingsScreenProps) {
  const designPref = useDesignPref();
  const isRefined = designPref === 'refined';
  const { subPage, openSubPage, closeSubPage } = useHashSubRoute('settings', SETTINGS_SUB_PAGES);

  const sessionCount = useLiveQuery(() => db.sessions.count(), []) ?? 0;
  const [syncConfig, setSyncConfig] = useState(() => loadRepoSyncConfig());
  const [syncing, setSyncing] = useState(false);
  const [updatingApp, setUpdatingApp] = useState(false);
  const [themePref, setThemePrefState] = useState<ThemePref>(() => getThemePref());
  const [machineInfoOpenMode, setMachineInfoOpenModeState] = useState<MachineInfoOpenMode>(() =>
    getMachineInfoOpenMode()
  );

  const isStandalone = isStandalonePwa();
  const lastBackupAt = getLastBackupAt();

  const handleQuickSync = async () => {
    setSyncing(true);
    try {
      const res = await syncWithGitHubRepo('manual', syncConfig);
      if (res.ok && (res.direction === 'down' || res.direction === 'both')) {
        await dedupePresetsAndNormalize();
      }
      const nextCfg = loadRepoSyncConfig();
      setSyncConfig(nextCfg);
      onSyncErrorChange?.(Boolean(nextCfg.lastError));
      if (res.ok) {
        onNotify(res.summary ?? '双方向同期が完了しました');
      } else {
        onNotify(res.error ?? '同期に失敗しました', 'error');
      }
    } finally {
      setSyncing(false);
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

  const handleDesignChange = (pref: DesignPref) => {
    setDesignPref(pref);
    onNotify(
      pref === 'refined'
        ? 'UIデザインを「試作（iOS風）」に切り替えました'
        : 'UIデザインを「現行デザイン」に戻しました'
    );
  };

  const handleMachineInfoOpenModeChange = (mode: MachineInfoOpenMode) => {
    setMachineInfoOpenModeState(mode);
    setMachineInfoOpenMode(mode);
    onNotify(`台情報の開き方を「${getMachineInfoOpenModeLabel(mode)}」にしました`);
  };

  if (subPage === 'sync') {
    return (
      <CloudSyncSubPage
        onBack={closeSubPage}
        onNotify={onNotify}
        onSyncUpdated={() => {
          const nextCfg = loadRepoSyncConfig();
          setSyncConfig(nextCfg);
          onSyncErrorChange?.(Boolean(nextCfg.lastError));
        }}
      />
    );
  }

  if (subPage === 'backup') {
    return <BackupSubPage onBack={closeSubPage} onNotify={onNotify} />;
  }

  if (subPage === 'display') {
    return (
      <DisplayPwaSubPage
        onBack={closeSubPage}
        onNotify={onNotify}
        onOpenChangelog={() => openSubPage('changelog')}
      />
    );
  }

  if (subPage === 'changelog') {
    return <ChangelogSubPage onBack={closeSubPage} onSeen={onChangelogSeen} />;
  }

  const syncConfigured = Boolean(syncConfig.repo.trim() && syncConfig.token.trim());
  const syncStatusText = syncConfig.lastError
    ? '同期エラーあり'
    : syncConfig.enabled && syncConfig.autoSync && syncConfigured
      ? syncConfig.lastSyncedAt
        ? `自動同期ON・最終 ${new Date(syncConfig.lastSyncedAt).toLocaleDateString('ja-JP')}`
        : '自動同期ON'
      : syncConfigured
        ? '手動同期のみ'
        : '未設定';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {isRefined ? (
        <header className="shrink-0 bg-obsidian px-4 pt-3 pb-1 lg:px-6 lg:pt-4">
          <div className="mx-auto w-full max-w-[860px]">
            <h1 className="text-[28px] font-bold tracking-tight text-chalk">設定</h1>
          </div>
        </header>
      ) : (
        <header className="shrink-0 border-b border-hairline bg-panel">
          <div className="mx-auto flex w-full max-w-[860px] items-baseline justify-between gap-2 px-4 py-3 lg:px-6">
            <h1 className="text-[18px] font-semibold tracking-tight text-chalk">設定</h1>
            <span className="font-num text-[11px] text-pewter">
              {__APP_VERSION__}
            </span>
          </div>
        </header>
      )}

      <div className="flex-1 overflow-y-auto px-4 py-4 pb-28 lg:px-6 lg:py-5 lg:pb-8">
        <div className="mx-auto w-full max-w-[860px] space-y-5">
          {/* クイック操作：外観テーマ */}
          <section
            className={
              isRefined
                ? 'rounded-[18px] bg-panel p-3.5 shadow-[var(--ios-card-shadow)]'
                : 'rounded-[10px] border border-hairline bg-panel p-3.5'
            }
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-chalk">外観テーマ</span>
              {!isRefined && (
                <span className="text-[11px] font-medium text-brass">
                  {themePref === 'system'
                    ? '端末に合わせる'
                    : themePref === 'dark'
                      ? 'ダーク固定'
                      : 'ライト固定'}
                </span>
              )}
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
          </section>

          {/* クイック操作：UIデザイン */}
          <section
            className={
              isRefined
                ? 'rounded-[18px] bg-panel p-3.5 shadow-[var(--ios-card-shadow)]'
                : 'rounded-[10px] border border-hairline bg-panel p-3.5'
            }
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-chalk">UIデザイン</span>
              {!isRefined && (
                <span className="text-[11px] font-medium text-brass">現行デザイン</span>
              )}
            </div>
            <div className="ui-segment-track mt-2 grid grid-cols-2 gap-1 rounded-[8px] border border-control-border bg-obsidian p-1">
              {(
                [
                  ['classic', '現行デザイン'],
                  ['refined', '試作（iOS風）'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleDesignChange(val)}
                  className={`h-9 rounded-[6px] text-[12px] font-semibold transition-colors ${
                    designPref === val
                      ? 'bg-brass text-on-brass'
                      : 'text-pewter active:text-chalk'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          {/* クイック操作：解析リンクの開き方 */}
          <div>
            <section
              className={
                isRefined
                  ? 'rounded-[18px] bg-panel p-3.5 shadow-[var(--ios-card-shadow)]'
                  : 'rounded-[10px] border border-hairline bg-panel p-3.5'
              }
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-chalk">解析リンクの開き方</span>
                {!isRefined && (
                  <span className="text-[12px] font-medium text-brass">
                    {getMachineInfoOpenModeLabel(machineInfoOpenMode)}
                  </span>
                )}
              </div>
              <div className="ui-segment-track mt-2 grid grid-cols-2 gap-1 rounded-[8px] border border-control-border bg-obsidian p-1">
                {(
                  [
                    ['default', 'アプリ内表示（標準）'],
                    ['chrome', 'Chromeで直接開く'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => handleMachineInfoOpenModeChange(val)}
                    className={`h-9 rounded-[6px] text-[12px] font-semibold transition-colors ${
                      machineInfoOpenMode === val
                        ? 'bg-brass text-on-brass'
                        : 'text-pewter active:text-chalk'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {!isRefined && (
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-pewter">
                  Chrome導入済み端末では「Chromeで直接開く」にすると別アプリで起動し、カウンターと切り替えやすくなります
                </p>
              )}
            </section>
            {isRefined && (
              <p className="px-3 pt-1.5 text-[11.5px] leading-relaxed text-pewter">
                別ブラウザで開くと実戦カウンターと切り替えやすくなります
              </p>
            )}
          </div>

          {/* 設定メニュー（サブ画面へ遷移） */}
          <section className="space-y-2">
            <h2 className={`text-[12px] font-medium text-pewter ${isRefined ? 'px-3' : 'px-0.5'}`}>
              データ管理・同期
            </h2>

            <div
              className={
                isRefined
                  ? 'divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]'
                  : 'divide-y divide-hairline overflow-hidden rounded-[10px] border border-hairline bg-panel'
              }
            >
              <div className="flex items-center justify-between gap-2 px-3.5 py-3">
                <button
                  type="button"
                  onClick={() => openSubPage('sync')}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left active:opacity-80"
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
                <div className="flex shrink-0 items-center gap-1.5">
                  {syncConfigured && (
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => void handleQuickSync()}
                      className={
                        isRefined
                          ? 'hit-44 inline-flex h-7 items-center gap-1 rounded-full bg-brass/12 px-3 text-[11.5px] font-semibold text-brass active:opacity-75 disabled:opacity-50'
                          : 'hit-44 inline-flex h-8 items-center gap-1 rounded-[6px] border border-control-border bg-obsidian px-2.5 text-[12px] font-semibold text-chalk active:border-brass active:text-brass disabled:opacity-50'
                      }
                    >
                      <RefreshCw
                        className={`h-3 w-3 text-brass ${syncing ? 'animate-spin' : ''}`}
                      />
                      <span>{syncing ? '同期中' : '同期'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openSubPage('sync')}
                    aria-label="GitHubクラウド同期を開く"
                    className="flex h-8 w-7 items-center justify-center text-pewter"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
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
            </div>
          </section>

          <section className="space-y-2">
            <h2 className={`text-[12px] font-medium text-pewter ${isRefined ? 'px-3' : 'px-0.5'}`}>
              アプリ設定
            </h2>
            <div
              className={
                isRefined
                  ? 'divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]'
                  : 'divide-y divide-hairline overflow-hidden rounded-[10px] border border-hairline bg-panel'
              }
            >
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
                        表示・アプリ更新
                      </span>
                      {isStandalone && (
                        <span className="rounded-[4px] bg-jade/12 px-1.5 py-0.5 text-[10px] font-semibold text-jade">
                          PWA
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      最新版への更新・iOS上部余白の調整
                    </div>
                  </div>
                </button>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={updatingApp}
                    onClick={() => void handleQuickUpdateApp()}
                    className={
                      isRefined
                        ? 'hit-44 inline-flex h-7 items-center gap-1 rounded-full bg-brass/12 px-3 text-[11.5px] font-semibold text-brass active:opacity-75 disabled:opacity-50'
                        : 'hit-44 inline-flex h-8 items-center gap-1 rounded-[6px] border border-control-border bg-obsidian px-2.5 text-[12px] font-semibold text-chalk active:border-brass active:text-brass disabled:opacity-50'
                    }
                  >
                    <RefreshCw
                      className={`h-3 w-3 text-brass ${updatingApp ? 'animate-spin' : ''}`}
                    />
                    <span>{updatingApp ? '更新中' : '更新'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openSubPage('display')}
                    aria-label="表示・アプリ更新を開く"
                    className="flex h-8 w-7 items-center justify-center text-pewter"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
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
                        {LATEST_CHANGELOG.version}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      {LATEST_CHANGELOG.title}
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
