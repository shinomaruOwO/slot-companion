import { useRef, useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Bell,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  CloudUpload,
  Download,
  FileSpreadsheet,
  GitBranch,
  HelpCircle,
  RefreshCw,
  Share2,
  Smartphone,
  Sparkles,
  Upload,
} from 'lucide-react';
import { db } from '../../db/database';
import { dedupePresetsAndNormalize } from '../../db/seed';
import {
  downloadBackupJson,
  downloadSessionsCsv,
  exportBackupPayload,
  getBackupReminderDays,
  getLastBackupAt,
  importBackupPayload,
  mergeBackupPayload,
  setBackupReminderDays,
  shareBackupJson,
  validateBackupJson,
} from '../../db/backup';
import {
  forcePullFromGitHubRepo,
  forcePushToGitHubRepo,
  loadRepoSyncConfig,
  saveRepoSyncConfig,
  syncWithGitHubRepo,
  type GitRepoSyncConfig,
} from '../../db/cloudSync';
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODEL_OPTIONS,
  loadGeminiPresetConfig,
  saveGeminiPresetConfig,
  type GeminiPresetConfig,
} from '../../db/geminiPreset';
import {
  DEFAULT_STANDALONE_TOP_EXTRA_PX,
  getThemePref,
  getTopInsetExtraPref,
  isStandalonePwa,
  setThemePref,
  setTopInsetExtraPref,
  type ThemePref,
  type TopInsetExtraOption,
} from '../../db/uiPrefs';
import { updateAndReloadApp } from '../../pwa/updater';
import type { BackupPayload } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';

interface SettingsScreenProps {
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function SettingsScreen({ onNotify }: SettingsScreenProps) {
  const counts =
    useLiveQuery(async () => {
      const [halls, machines, members, sessions, counters, settlements] = await Promise.all([
        db.halls.count(),
        db.machines.count(),
        db.members.count(),
        db.sessions.count(),
        db.counterRecords.count(),
        db.dayGroupSettlements.count(),
      ]);
      return { halls, machines, members, sessions, counters, settlements };
    }, []) ?? { halls: 0, machines: 0, members: 0, sessions: 0, counters: 0, settlements: 0 };

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    payload: BackupPayload;
    sourceLabel: string;
  } | null>(null);
  const [importMode, setImportMode] = useState<'overwrite' | 'merge'>('merge');
  const [importing, setImporting] = useState(false);

  // GitHub リポジトリ双方向自動同期設定
  const [syncConfig, setSyncConfig] = useState<GitRepoSyncConfig>(() => loadRepoSyncConfig());
  const [syncing, setSyncing] = useState(false);
  const [showRepoConfig, setShowRepoConfig] = useState(() => {
    const cfg = loadRepoSyncConfig();
    return !(cfg.repo.trim() && cfg.token.trim());
  });
  const [showRepoHelp, setShowRepoHelp] = useState(false);
  const [showAdvancedSync, setShowAdvancedSync] = useState(false);
  const [confirmForceAction, setConfirmForceAction] = useState<'pull' | 'push' | null>(null);

  // Gemini API（機種プリセット自動取得）設定
  const [geminiConfig, setGeminiConfig] = useState<GeminiPresetConfig>(() =>
    loadGeminiPresetConfig()
  );
  const [showGeminiConfig, setShowGeminiConfig] = useState(
    () => !loadGeminiPresetConfig().apiKey
  );

  // ローカルリマインド設定
  const [reminderDays, setReminderDaysState] = useState(() => getBackupReminderDays());
  const [lastBackupAt, setLastBackupAt] = useState(() => getLastBackupAt());
  const [topInsetPref, setTopInsetPref] = useState<TopInsetExtraOption>(() =>
    getTopInsetExtraPref()
  );
  const [themePref, setThemePrefState] = useState<ThemePref>(() => getThemePref());
  const [updatingApp, setUpdatingApp] = useState(false);

  const isStandalone = isStandalonePwa();

  const canWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const updateSyncConfig = (patch: Partial<GitRepoSyncConfig>) => {
    setSyncConfig((prev) => {
      const next = { ...prev, ...patch };
      saveRepoSyncConfig(next);
      return next;
    });
  };

  const updateGeminiConfig = (patch: Partial<GeminiPresetConfig>) => {
    setGeminiConfig((prev) => {
      const next = { ...prev, ...patch };
      saveGeminiPresetConfig(next);
      return next;
    });
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      const res = await syncWithGitHubRepo('manual', syncConfig);
      if (res.ok && (res.direction === 'down' || res.direction === 'both')) {
        await dedupePresetsAndNormalize();
      }
      setSyncConfig(loadRepoSyncConfig());
      setLastBackupAt(getLastBackupAt());
      if (res.ok) {
        onNotify(res.summary ?? '双方向同期が完了しました');
      } else {
        onNotify(res.error ?? '同期に失敗しました', 'error');
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleForceAction = async (kind: 'pull' | 'push') => {
    setSyncing(true);
    try {
      const res =
        kind === 'pull'
          ? await forcePullFromGitHubRepo(syncConfig)
          : await forcePushToGitHubRepo(syncConfig);
      if (res.ok && kind === 'pull') {
        await dedupePresetsAndNormalize();
      }
      setSyncConfig(loadRepoSyncConfig());
      setLastBackupAt(getLastBackupAt());
      setConfirmForceAction(null);
      if (res.ok) {
        onNotify(res.summary ?? '完了しました');
      } else {
        onNotify(res.error ?? '処理に失敗しました', 'error');
      }
    } catch {
      onNotify('同期処理中にエラーが発生しました', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleExport = async () => {
    try {
      const payload = await exportBackupPayload();
      downloadBackupJson(payload);
      setLastBackupAt(getLastBackupAt());
      onNotify('バックアップJSONを書き出しました');
    } catch {
      onNotify('バックアップJSONの書き出しに失敗しました', 'error');
    }
  };

  const handleShareExport = async () => {
    try {
      const payload = await exportBackupPayload();
      const shared = await shareBackupJson(payload);
      if (shared) {
        setLastBackupAt(getLastBackupAt());
        onNotify('バックアップを共有保存しました');
      } else {
        downloadBackupJson(payload);
        setLastBackupAt(getLastBackupAt());
        onNotify('バックアップJSONをダウンロードしました');
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      onNotify('共有に失敗しました。通常の書き出しをお試しください', 'error');
    }
  };

  const handleExportCsv = async () => {
    try {
      await downloadSessionsCsv();
      onNotify('実戦データCSVを書き出しました');
    } catch {
      onNotify('CSVの書き出しに失敗しました', 'error');
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const result = validateBackupJson(text);
      if (!result.ok) {
        onNotify(result.error, 'error');
        return;
      }
      setImportMode('merge');
      setPendingImport({ payload: result.payload, sourceLabel: file.name });
    } catch {
      onNotify('ファイルの読み込みに失敗しました', 'error');
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    setImporting(true);
    try {
      if (importMode === 'overwrite') {
        await importBackupPayload(pendingImport.payload);
        await dedupePresetsAndNormalize();
        onNotify('バックアップを上書き復元しました');
      } else {
        const res = await mergeBackupPayload(pendingImport.payload);
        await dedupePresetsAndNormalize();
        onNotify(
          `追記マージ完了（新規 ${res.addedSessions}件 / 更新 ${res.updatedSessions}件）`
        );
      }
      setPendingImport(null);
    } catch {
      onNotify('復元の保存中にエラーが発生しました', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleReminderChange = (days: number) => {
    setReminderDaysState(days);
    setBackupReminderDays(days);
    onNotify(days === 0 ? 'リマインド通知をOFFにしました' : `${days}日ごとにリマインドします`);
  };

  const handleTopInsetChange = (opt: TopInsetExtraOption) => {
    setTopInsetPref(opt);
    setTopInsetExtraPref(opt);
    onNotify(
      opt === 'auto'
        ? `画面上部余白を自動（PWA時 +${DEFAULT_STANDALONE_TOP_EXTRA_PX}px）にしました`
        : `画面上部余白を +${opt}px に変更しました`
    );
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

  const handleUpdateApp = async () => {
    setUpdatingApp(true);
    const res = await updateAndReloadApp();
    if (!res.ok) {
      setUpdatingApp(false);
      onNotify(res.error ?? '更新に失敗しました', 'error');
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-baseline justify-between gap-2 border-b border-hairline bg-panel px-4 py-3">
        <h1 className="text-[18px] font-semibold tracking-tight text-chalk">設定</h1>
        <span className="font-num text-[11px] text-pewter">
          更新 {__APP_BUILD_TIME__}
        </span>
      </header>

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 pb-28">
        {/* 1. 最上部：アプリ更新・外観・上部余白（よく使う設定） */}
        <section className="space-y-3 rounded-[10px] border border-hairline bg-panel p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-chalk">
              <Smartphone className="h-4 w-4 text-brass" />
              <h2 className="text-[14px] font-semibold">アプリ更新・表示設定</h2>
            </div>
            {isStandalone && (
              <span className="rounded-[4px] bg-jade/12 px-1.5 py-0.5 text-[10px] font-semibold text-jade">
                PWA起動中
              </span>
            )}
          </div>

          {/* 最新版へ更新 */}
          <div className="flex items-center justify-between gap-3 rounded-[8px] border border-hairline bg-obsidian px-3 py-2.5">
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-chalk">アプリを最新版へ更新</div>
              <p className="mt-0.5 text-[10.5px] leading-snug text-pewter">
                ホームに追加し直さずに最新版を取得（データは消えません）
              </p>
            </div>
            <button
              type="button"
              disabled={updatingApp}
              onClick={() => void handleUpdateApp()}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[7px] bg-brass px-3.5 text-[12px] font-bold text-on-brass transition-colors active:bg-brass-pressed disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${updatingApp ? 'animate-spin' : ''}`} />
              <span>{updatingApp ? '更新中' : '更新'}</span>
            </button>
          </div>

          {/* 外観テーマ設定（端末に合わせる / ダーク / ライト） */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-chalk">外観テーマ</span>
              <span className="text-[11px] font-medium text-brass">
                {themePref === 'system'
                  ? '端末に合わせる'
                  : themePref === 'dark'
                    ? 'ダーク固定'
                    : 'ライト固定'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-[8px] border border-hairline bg-obsidian p-1">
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
                  className={`h-8 rounded-[6px] text-[11.5px] font-semibold transition-colors ${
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

          {/* 画面上部余白の調整（iOS ステータスバーぼかし回避） */}
          <div className="space-y-1.5 border-t border-hairline pt-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-chalk">上部余白（ステータスバー避け）</span>
              <span className="font-num text-[11px] text-brass">
                {topInsetPref === 'auto'
                  ? `自動(+${DEFAULT_STANDALONE_TOP_EXTRA_PX}px)`
                  : `+${topInsetPref}px`}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {(['auto', 0, 16, 24, 36] as const).map((opt) => (
                <button
                  key={String(opt)}
                  type="button"
                  onClick={() => handleTopInsetChange(opt)}
                  className={`h-8 rounded-[6px] border font-num text-[11px] font-semibold transition-colors ${
                    topInsetPref === opt
                      ? 'border-brass bg-brass text-on-brass'
                      : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                  }`}
                >
                  {opt === 'auto' ? '自動' : `${opt}px`}
                </button>
              ))}
            </div>
          </div>

          {!isStandalone && (
            <p className="text-[11px] leading-relaxed text-pewter">
              Safariの共有ボタンから「ホーム画面に追加」すると、全画面アプリとしてオフライン動作します。
            </p>
          )}
        </section>

        {/* 2. GitHub Private リポジトリ双方向自動同期 */}
        <section className="space-y-3 rounded-[10px] border border-hairline bg-panel p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 shrink-0 text-brass" />
                <h2 className="text-[14px] font-semibold text-chalk">GitHub クラウド同期</h2>
              </div>
              <div className="mt-0.5 font-num text-[11px] text-pewter">
                {syncConfig.lastSyncedAt
                  ? `最終同期 ${new Date(syncConfig.lastSyncedAt).toLocaleString('ja-JP')}`
                  : '未同期'}
              </div>
            </div>
            <button
              type="button"
              disabled={syncing}
              onClick={handleSyncNow}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[7px] border border-hairline bg-obsidian px-3 text-[12px] font-semibold text-chalk active:border-brass active:text-brass disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-brass ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? '同期中' : '今すぐ同期'}</span>
            </button>
          </div>

          {(syncConfig.lastSummary && !syncConfig.lastError) && (
            <p className="rounded-[6px] bg-obsidian px-3 py-1.5 text-[11px] text-jade">
              {syncConfig.lastSummary}
            </p>
          )}
          {syncConfig.lastError && (
            <p className="rounded-[6px] bg-crimson/10 px-3 py-1.5 text-[11px] text-crimson">
              {syncConfig.lastError}
            </p>
          )}

          {/* 自動双方向同期ON/OFF（1本化） */}
          <label className="flex items-center justify-between gap-3 rounded-[7px] border border-hairline bg-obsidian px-3 py-2 text-[12.5px] text-chalk">
            <div className="min-w-0">
              <div className="font-medium text-chalk">自動双方向同期を有効にする</div>
              <div className="mt-0.5 text-[10px] text-pewter">
                起動・復帰・保存時に自動同期（テキストのみ・通信量ごくわずか）
              </div>
            </div>
            <input
              type="checkbox"
              checked={syncConfig.enabled && syncConfig.autoSync}
              onChange={(e) =>
                updateSyncConfig({
                  enabled: e.target.checked,
                  autoSync: e.target.checked,
                })
              }
              className="h-4 w-4 shrink-0 accent-[var(--color-brass)]"
            />
          </label>

          {/* 接続設定（リポジトリ・トークン・設定方法・強制上書き）の折りたたみ */}
          <div className="border-t border-hairline pt-2.5">
            <button
              type="button"
              onClick={() => setShowRepoConfig((v) => !v)}
              className="flex w-full items-center justify-between text-[12px] font-medium text-pewter active:text-chalk"
            >
              <span>接続設定（リポジトリ・トークン・詳細）</span>
              <span className="inline-flex items-center gap-1 text-[11px] text-brass">
                <span>{showRepoConfig ? '閉じる' : '開く'}</span>
                {showRepoConfig ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </span>
            </button>

            {showRepoConfig && (
              <div className="mt-3 space-y-3">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowRepoHelp((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] text-brass"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    <span>設定方法を見る</span>
                  </button>
                </div>

                {showRepoHelp && (
                  <div className="space-y-1.5 rounded-[7px] border border-brass/30 bg-obsidian p-3 text-[11px] leading-relaxed text-pewter">
                    <p className="font-semibold text-chalk">
                      おすすめ構成（データ専用 Private リポジトリ・無料）
                    </p>
                    <p>
                      1. GitHub で <strong className="text-chalk">Private</strong> リポジトリを1つ作成します
                      （例：<code className="text-chalk">slot-companion-data</code>、「Add a README file」にチェック）。
                    </p>
                    <p>
                      2. GitHub Settings → Developer settings → Personal access tokens →{' '}
                      <strong className="text-chalk">Fine-grained tokens</strong> で、作成したリポジトリのみに{' '}
                      <strong className="text-chalk">Contents: Read and write</strong> を許可して発行します。
                    </p>
                    <p>
                      3. スマホとPCの両方に同じリポジトリ名・トークンを入れると、起動時・画面復帰時に最新を自動取得し、記録・編集・削除時に自動でマージ＆コミットされます。
                    </p>
                  </div>
                )}

                <div className="space-y-2.5">
                  <div>
                    <label htmlFor="repo-slug" className="block text-[11px] text-pewter">
                      データ用リポジトリ（ユーザー名/リポジトリ名）
                    </label>
                    <input
                      id="repo-slug"
                      type="text"
                      value={syncConfig.repo}
                      onChange={(e) => updateSyncConfig({ repo: e.target.value })}
                      placeholder="例：yourname/slot-companion-data"
                      className="mt-1 h-10 w-full rounded-[6px] border border-hairline bg-obsidian px-3 font-num text-[13px] text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="repo-branch" className="block text-[11px] text-pewter">
                        ブランチ名
                      </label>
                      <input
                        id="repo-branch"
                        type="text"
                        value={syncConfig.branch}
                        onChange={(e) => updateSyncConfig({ branch: e.target.value })}
                        placeholder="main"
                        className="mt-1 h-10 w-full rounded-[6px] border border-hairline bg-obsidian px-3 font-num text-[13px] text-chalk focus:border-brass focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="repo-path" className="block text-[11px] text-pewter">
                        ファイル名
                      </label>
                      <input
                        id="repo-path"
                        type="text"
                        value={syncConfig.filePath}
                        onChange={(e) => updateSyncConfig({ filePath: e.target.value })}
                        placeholder="slot-companion-data.json"
                        className="mt-1 h-10 w-full rounded-[6px] border border-hairline bg-obsidian px-3 font-num text-[12px] text-chalk focus:border-brass focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="repo-token" className="block text-[11px] text-pewter">
                      Fine-grained Token（Contents: Read and write）
                    </label>
                    <input
                      id="repo-token"
                      type="password"
                      autoComplete="off"
                      value={syncConfig.token}
                      onChange={(e) => updateSyncConfig({ token: e.target.value })}
                      placeholder="github_pat_xxxxxxxxxxxx..."
                      className="mt-1 h-10 w-full rounded-[6px] border border-hairline bg-obsidian px-3 font-num text-[13px] text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none"
                    />
                  </div>
                </div>

                {/* 緊急用：強制上書きオプション */}
                <div className="border-t border-hairline pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAdvancedSync((v) => !v);
                      setConfirmForceAction(null);
                    }}
                    className="flex w-full items-center justify-between text-[11px] text-pewter"
                  >
                    <span>詳細オプション（強制上書き）</span>
                    {showAdvancedSync ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>

                  {showAdvancedSync && (
                    <div className="mt-2.5 space-y-2">
                      {confirmForceAction ? (
                        <div className="space-y-2 rounded-[7px] border border-crimson/50 bg-crimson/10 p-2.5 text-[11px]">
                          <p className="text-chalk">
                            {confirmForceAction === 'pull'
                              ? '端末内データを消して、GitHub上のデータで完全に上書きしますか？'
                              : 'GitHub上のデータを、この端末のデータで完全に上書きしますか？'}
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmForceAction(null)}
                              className="h-8 flex-1 rounded-[5px] border border-hairline bg-obsidian text-pewter"
                            >
                              キャンセル
                            </button>
                            <button
                              type="button"
                              disabled={syncing}
                              onClick={() => void handleForceAction(confirmForceAction)}
                              className="h-8 flex-1 rounded-[5px] bg-crimson font-semibold text-white"
                            >
                              上書き実行
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={syncing}
                            onClick={() => setConfirmForceAction('pull')}
                            className="flex h-9 items-center justify-center gap-1 rounded-[6px] border border-hairline bg-obsidian text-[11px] font-medium text-chalk"
                          >
                            <CloudDownload className="h-3.5 w-3.5 text-brass" />
                            <span>Git側で端末を上書き</span>
                          </button>
                          <button
                            type="button"
                            disabled={syncing}
                            onClick={() => setConfirmForceAction('push')}
                            className="flex h-9 items-center justify-center gap-1 rounded-[6px] border border-hairline bg-obsidian text-[11px] font-medium text-chalk"
                          >
                            <CloudUpload className="h-3.5 w-3.5 text-pewter" />
                            <span>端末側でGitを上書き</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 2.5. AI 機種プリセット自動取得（Gemini API） */}
        <section>
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-[13px] font-medium text-pewter">
              <Sparkles className="h-3.5 w-3.5 text-brass" />
              <span>AI 機種プリセット自動取得（Gemini）</span>
            </h2>
            {geminiConfig.apiKey ? (
              <span className="rounded-[4px] border border-jade/40 bg-jade/10 px-1.5 py-0.5 text-[10px] font-semibold text-jade">
                設定済み
              </span>
            ) : (
              <span className="rounded-[4px] border border-hairline bg-panel px-1.5 py-0.5 text-[10px] text-pewter">
                未設定
              </span>
            )}
          </div>

          <div className="mt-2 rounded-[8px] border border-hairline bg-panel p-3.5">
            <button
              type="button"
              onClick={() => setShowGeminiConfig((v) => !v)}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-chalk">
                  {geminiConfig.apiKey
                    ? `利用モデル: ${geminiConfig.model}`
                    : 'Gemini APIキーを登録してWebから自動取得'}
                </div>
                <p className="mt-0.5 text-[11px] text-pewter">
                  機種プリセット作成時にGoogle検索で最新解析・小役項目を自動入力します
                </p>
              </div>
              {showGeminiConfig ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-pewter" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-pewter" />
              )}
            </button>

            {showGeminiConfig && (
              <div className="mt-3 space-y-3 border-t border-hairline pt-3">
                <div>
                  <label htmlFor="gemini-api-key" className="block text-[11px] text-pewter">
                    Gemini APIキー（この端末のブラウザのみ保存）
                  </label>
                  <div className="mt-1 flex gap-2">
                    <input
                      id="gemini-api-key"
                      type="password"
                      autoComplete="off"
                      value={geminiConfig.apiKey}
                      onChange={(e) => updateGeminiConfig({ apiKey: e.target.value })}
                      placeholder="AIza..."
                      className="h-10 min-w-0 flex-1 rounded-[6px] border border-hairline bg-obsidian px-2.5 text-[13px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                    />
                    {geminiConfig.apiKey && (
                      <button
                        type="button"
                        onClick={() => {
                          updateGeminiConfig({ apiKey: '' });
                          onNotify('Gemini APIキーを削除しました');
                        }}
                        className="h-10 shrink-0 rounded-[6px] border border-hairline bg-obsidian px-3 text-[12px] text-pewter active:text-crimson"
                      >
                        クリア
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-pewter">
                    Google AI Studio（
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-brass underline underline-offset-2"
                    >
                      aistudio.google.com/apikey
                    </a>
                    ）で発行したキーを設定してください。バックアップJSONには含まれません。
                  </p>
                </div>

                <div>
                  <label htmlFor="gemini-model" className="block text-[11px] text-pewter">
                    使用モデル
                  </label>
                  <select
                    id="gemini-model"
                    value={
                      GEMINI_MODEL_OPTIONS.some((o) => o.id === geminiConfig.model)
                        ? geminiConfig.model
                        : DEFAULT_GEMINI_MODEL
                    }
                    onChange={(e) => updateGeminiConfig({ model: e.target.value })}
                    className="mt-1 h-10 w-full rounded-[6px] border border-hairline bg-obsidian px-2.5 text-[13px] text-chalk focus:border-brass focus:outline-none"
                  >
                    {GEMINI_MODEL_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 3. 保存データ状況 */}
        <section>
          <div className="flex items-center justify-between">
            <h2 className="text-[13px] font-medium text-pewter">端末内の保存件数</h2>
            {lastBackupAt && (
              <span className="font-num text-[11px] text-pewter">
                最終保存 {new Date(lastBackupAt).toLocaleDateString('ja-JP')}
              </span>
            )}
          </div>
          <div className="mt-2 grid grid-cols-3 gap-px overflow-hidden rounded-[8px] border border-hairline bg-hairline">
            <div className="bg-panel px-3 py-2.5">
              <div className="text-[10px] text-pewter">実戦記録</div>
              <div className="mt-0.5 font-num text-[20px] font-semibold text-chalk">
                {counts.sessions}
              </div>
            </div>
            <div className="bg-panel px-3 py-2.5">
              <div className="text-[10px] text-pewter">ノリ精算</div>
              <div className="mt-0.5 font-num text-[20px] font-semibold text-brass">
                {counts.settlements}
              </div>
            </div>
            <div className="bg-panel px-3 py-2.5">
              <div className="text-[10px] text-pewter">判別ログ</div>
              <div className="mt-0.5 font-num text-[20px] font-semibold text-chalk">
                {counts.counters}
              </div>
            </div>
            <div className="bg-panel px-3 py-2.5">
              <div className="text-[10px] text-pewter">店舗プリセット</div>
              <div className="mt-0.5 font-num text-[18px] font-semibold text-chalk">
                {counts.halls}
              </div>
            </div>
            <div className="bg-panel px-3 py-2.5">
              <div className="text-[10px] text-pewter">機種プリセット</div>
              <div className="mt-0.5 font-num text-[18px] font-semibold text-chalk">
                {counts.machines}
              </div>
            </div>
            <div className="bg-panel px-3 py-2.5">
              <div className="text-[10px] text-pewter">メンバー</div>
              <div className="mt-0.5 font-num text-[18px] font-semibold text-chalk">
                {counts.members}
              </div>
            </div>
          </div>
        </section>

        {/* 4. ローカルファイル エクスポート / インポート */}
        <section>
          <h2 className="text-[13px] font-medium text-pewter">ローカルバックアップ / CSV</h2>
          <div className="mt-2 space-y-2">
            <button
              type="button"
              onClick={handleExport}
              className="flex h-12 w-full items-center justify-between rounded-[8px] border border-hairline bg-panel px-4 text-left active:bg-panel-raised"
            >
              <div className="flex items-center gap-3">
                <Download className="h-4 w-4 text-brass" />
                <div>
                  <div className="text-[14px] font-medium text-chalk">JSONを書き出す</div>
                  <div className="text-[11px] text-pewter">
                    全実戦・ノリ精算・店舗・機種・判別ログを保存
                  </div>
                </div>
              </div>
            </button>

            {canWebShare && (
              <button
                type="button"
                onClick={handleShareExport}
                className="flex h-12 w-full items-center justify-between rounded-[8px] border border-hairline bg-panel px-4 text-left active:bg-panel-raised"
              >
                <div className="flex items-center gap-3">
                  <Share2 className="h-4 w-4 text-jade" />
                  <div>
                    <div className="text-[14px] font-medium text-chalk">
                      スマホ共有で保存（iCloud / Drive等）
                    </div>
                    <div className="text-[11px] text-pewter">
                      iOS共有シートからファイルアプリへ直接保存
                    </div>
                  </div>
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-12 w-full items-center justify-between rounded-[8px] border border-hairline bg-panel px-4 text-left active:bg-panel-raised"
            >
              <div className="flex items-center gap-3">
                <Upload className="h-4 w-4 text-chalk" />
                <div>
                  <div className="text-[14px] font-medium text-chalk">JSONを読み込む</div>
                  <div className="text-[11px] text-pewter">上書き復元または追記マージを選択可能</div>
                </div>
              </div>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={handleExportCsv}
              className="flex h-12 w-full items-center justify-between rounded-[8px] border border-hairline bg-panel px-4 text-left active:bg-panel-raised"
            >
              <div className="flex items-center gap-3">
                <FileSpreadsheet className="h-4 w-4 text-pewter" />
                <div>
                  <div className="text-[14px] font-medium text-chalk">CSV形式で書き出す</div>
                  <div className="text-[11px] text-pewter">Excel / スプレッドシート閲覧用</div>
                </div>
              </div>
            </button>
          </div>
        </section>

        {/* 5. バックアップリマインド設定 */}
        <section className="rounded-[8px] border border-hairline bg-panel p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-chalk">
              <Bell className="h-4 w-4 text-brass" />
              <span>バックアップ経過リマインド</span>
            </div>
            <div className="flex gap-1">
              {[7, 14, 30, 0].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleReminderChange(d)}
                  className={`rounded-[5px] border px-2 py-1 font-num text-[11px] font-semibold ${
                    reminderDays === d
                      ? 'border-brass bg-brass/15 text-brass'
                      : 'border-hairline bg-obsidian text-pewter'
                  }`}
                >
                  {d === 0 ? 'OFF' : `${d}日`}
                </button>
              ))}
            </div>
          </div>
        </section>

        <div className="pt-1 text-center font-num text-[11px] text-pewter/60">
          スロログ v{__APP_VERSION__}（ビルド {__APP_BUILD_TIME__}）
        </div>
      </div>

      {/* 復元・マージ確認シート */}
      <BottomSheet
        open={pendingImport !== null}
        onClose={() => setPendingImport(null)}
        title="バックアップを取り込みますか？"
        subtitle={pendingImport?.sourceLabel}
        footer={
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => setPendingImport(null)}
              className="h-12 flex-1 rounded-[8px] border border-hairline bg-panel text-[14px] font-medium text-chalk"
            >
              キャンセル
            </button>
            <button
              type="button"
              disabled={importing}
              onClick={handleConfirmImport}
              className="h-12 flex-[1.4] rounded-[8px] bg-brass text-[14px] font-semibold text-on-brass active:bg-brass-pressed"
            >
              {importing
                ? '反映中…'
                : importMode === 'overwrite'
                  ? '上書きして復元'
                  : '追記マージする'}
            </button>
          </div>
        }
      >
        {pendingImport && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setImportMode('overwrite')}
                className={`h-10 rounded-[7px] border text-[12px] font-semibold ${
                  importMode === 'overwrite'
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-obsidian text-pewter'
                }`}
              >
                すべて上書き復元
              </button>
              <button
                type="button"
                onClick={() => setImportMode('merge')}
                className={`h-10 rounded-[7px] border text-[12px] font-semibold ${
                  importMode === 'merge'
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-obsidian text-pewter'
                }`}
              >
                追記マージ（既存保持）
              </button>
            </div>

            {importMode === 'overwrite' ? (
              <div className="flex items-start gap-2.5 rounded-[8px] border border-crimson/40 bg-crimson/10 p-3 text-[12px] text-chalk">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-crimson" />
                <p>
                  現在の端末内データはすべて置き換わります。残したいデータがある場合は「追記マージ」を選んでください。
                </p>
              </div>
            ) : (
              <div className="rounded-[8px] border border-brass/35 bg-brass/10 p-3 text-[12px] text-chalk">
                現在の端末データを消さずに、未登録の記録を追加・更新日時が新しい記録を取り込みます。
              </div>
            )}

            <div className="divide-y divide-hairline rounded-[8px] border border-hairline bg-obsidian text-[13px]">
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-pewter">書き出し日時</span>
                <span className="font-num text-chalk">
                  {new Date(pendingImport.payload.exportedAt).toLocaleString('ja-JP')}
                </span>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-pewter">実戦記録</span>
                <span className="font-num text-chalk">
                  {pendingImport.payload.data.sessions.length}件
                </span>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-pewter">ノリ打ち精算</span>
                <span className="font-num text-chalk">
                  {(pendingImport.payload.data.dayGroupSettlements ?? []).length}件
                </span>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-pewter">店舗 / 機種 / メンバー</span>
                <span className="font-num text-chalk">
                  {pendingImport.payload.data.halls.length} /{' '}
                  {(pendingImport.payload.data.machines ?? []).length} /{' '}
                  {(pendingImport.payload.data.members ?? []).length}件
                </span>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-pewter">判別ログ</span>
                <span className="font-num text-chalk">
                  {pendingImport.payload.data.counterRecords.length}件
                </span>
              </div>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
