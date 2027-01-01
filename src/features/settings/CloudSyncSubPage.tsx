import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  CloudUpload,
  ExternalLink,
  GitBranch,
  HelpCircle,
  RefreshCw,
} from 'lucide-react';
import { db } from '../../db/database';
import { buildGitHubFolderUrl, resolveMediaDir } from '../../db/githubApi';
import { hasLocalMediaBinary } from '../../db/mediaBinary';
import { prefetchUncachedMediaAssets } from '../../db/mediaSync';
import { dedupePresetsAndNormalize } from '../../db/seed';
import {
  clearRepoSyncConfig,
  forcePullFromGitHubRepo,
  forcePushToGitHubRepo,
  getTokenExpirationWarning,
  loadRepoSyncConfig,
  saveRepoSyncConfig,
  syncWithGitHubRepo,
  type GitRepoSyncConfig,
} from '../../db/cloudSync';
import { SubPageHeader } from '../../components/SubPageHeader';
import { ToggleSwitch } from '../../components/ToggleSwitch';

interface CloudSyncSubPageProps {
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
  onSyncUpdated?: () => void;
}

export function CloudSyncSubPage({ onBack, onNotify, onSyncUpdated }: CloudSyncSubPageProps) {
  const [syncConfig, setSyncConfig] = useState<GitRepoSyncConfig>(() => loadRepoSyncConfig());
  const [syncing, setSyncing] = useState(false);
  const [prefetching, setPrefetching] = useState<{ done: number; total: number } | null>(null);
  const [showRepoHelp, setShowRepoHelp] = useState(false);
  const [showAdvancedSync, setShowAdvancedSync] = useState(false);
  const [confirmForceAction, setConfirmForceAction] = useState<'pull' | 'push' | 'disconnect' | null>(null);
  const tokenWarning = getTokenExpirationWarning(syncConfig.tokenExpiresAt);

  const mediaAssets =
    useLiveQuery(() => db.mediaAssets.where('kind').equals('session_photo').toArray(), []) ?? [];
  const mediaStats = useMemo(() => {
    let synced = 0;
    let pendingUpload = 0;
    let uncached = 0;
    for (const item of mediaAssets) {
      const hasBinary = hasLocalMediaBinary(item);
      const isSynced = Boolean(item.remotePath && item.remoteSha);
      if (isSynced) {
        synced += 1;
        if (!hasBinary) uncached += 1;
      } else if (hasBinary) {
        pendingUpload += 1;
      }
    }
    return { total: mediaAssets.length, synced, pendingUpload, uncached };
  }, [mediaAssets]);

  const mediaFolderUrl = buildGitHubFolderUrl(
    syncConfig.repo,
    syncConfig.branch,
    resolveMediaDir(syncConfig.filePath)
  );

  const updateSyncConfig = (patch: Partial<GitRepoSyncConfig>) => {
    const next = { ...syncConfig, ...patch };
    saveRepoSyncConfig(next);
    setSyncConfig(next);
    onSyncUpdated?.();
  };

  const handleDisconnect = () => {
    const cleared = clearRepoSyncConfig();
    setSyncConfig(cleared);
    setConfirmForceAction(null);
    onSyncUpdated?.();
    onNotify('GitHub連携を解除し、保存済みトークンを削除しました');
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      const res = await syncWithGitHubRepo('manual', syncConfig);
      if (res.ok && (res.direction === 'down' || res.direction === 'both')) {
        await dedupePresetsAndNormalize();
      }
      setSyncConfig(loadRepoSyncConfig());
      onSyncUpdated?.();
      if (res.ok) {
        onNotify(res.summary ?? '双方向同期が完了しました');
      } else {
        onNotify(res.error ?? '同期に失敗しました', 'error');
      }
    } finally {
      setSyncing(false);
    }
  };

  const handlePrefetchPhotos = async () => {
    setPrefetching({ done: 0, total: mediaStats.uncached });
    try {
      const res = await prefetchUncachedMediaAssets((done, total) => {
        setPrefetching({ done, total });
      });
      if (res.failed > 0) {
        onNotify(`${res.downloaded}枚取得しました（${res.failed}枚失敗）`, 'error');
      } else if (res.downloaded > 0) {
        onNotify(`未取得の写真 ${res.downloaded}枚をすべて取得しました`);
      } else {
        onNotify('未取得の写真はありません');
      }
    } finally {
      setPrefetching(null);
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
      onSyncUpdated?.();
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

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubPageHeader
        title="GitHub クラウド同期"
        subtitle={
          syncConfig.lastSyncedAt
            ? `最終同期 ${new Date(syncConfig.lastSyncedAt).toLocaleString('ja-JP')}`
            : '未同期'
        }
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSyncNow()}
            className="hit-44 inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-brass/12 px-3 text-[12px] font-semibold text-brass active:opacity-75 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-brass ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? '同期中' : '今すぐ同期'}</span>
          </button>
        }
      />

      <div className="flex-1 overflow-y-auto px-4 py-4 pb-28 lg:px-6 lg:py-5 lg:pb-8">
        <div className="mx-auto w-full max-w-[860px] space-y-4">
          {tokenWarning && (
            <p
              className={`rounded-[8px] border px-3.5 py-2.5 text-[12px] ${
                tokenWarning.level === 'expired'
                  ? 'border-crimson/40 bg-crimson/10 text-crimson'
                  : 'border-brass/40 bg-brass/10 text-brass'
              }`}
            >
              {tokenWarning.message}
            </p>
          )}
          {syncConfig.lastSummary && !syncConfig.lastError && (
            <p className="rounded-[8px] border border-jade/25 bg-panel px-3.5 py-2.5 text-[12px] text-jade">
              {syncConfig.lastSummary}
            </p>
          )}
          {syncConfig.lastError && (
            <p className="rounded-[8px] border border-crimson/35 bg-crimson/10 px-3.5 py-2.5 text-[12px] text-crimson">
              {syncConfig.lastError}
            </p>
          )}

          <section className="space-y-3 rounded-[18px] bg-panel p-4 shadow-[var(--ios-card-shadow)]">
            <div className="flex items-center justify-between gap-3 rounded-[8px] border border-hairline bg-obsidian px-3 py-2.5 text-[12.5px] text-chalk">
              <div className="min-w-0">
                <div className="font-medium text-chalk">自動双方向同期を有効にする</div>
                <div className="mt-0.5 text-[10.5px] text-pewter">
                  起動・復帰・保存時に自動同期（差分のみ送信・1コミットに集約）
                </div>
              </div>
              <ToggleSwitch
                checked={syncConfig.enabled && syncConfig.autoSync}
                ariaLabel="自動双方向同期を有効にする"
                onChange={(next) =>
                  updateSyncConfig({
                    enabled: next,
                    autoSync: next,
                  })
                }
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-[8px] border border-hairline bg-obsidian px-3 py-2.5 text-[12.5px] text-chalk">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-medium text-chalk">
                  <Camera className="h-3.5 w-3.5 text-brass" />
                  <span>実戦写真も GitHub に同期する</span>
                </div>
                <div className="mt-0.5 text-[10.5px] text-pewter">
                  写真は <code className="text-chalk">{resolveMediaDir(syncConfig.filePath)}/YYYY-MM/</code> に個別保存され、PC・GitHub上からも閲覧できます
                </div>
              </div>
              <ToggleSwitch
                checked={syncConfig.syncPhotos}
                ariaLabel="実戦写真も GitHub に同期する"
                onChange={(next) => updateSyncConfig({ syncPhotos: next })}
              />
            </div>

            {syncConfig.syncPhotos && (mediaStats.total > 0 || mediaFolderUrl) && (
              <div className="space-y-2 rounded-[7px] border border-hairline bg-obsidian/70 px-3 py-2.5 text-[11px] text-pewter">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-num">
                    写真 {mediaStats.total}枚（同期済 {mediaStats.synced} / 未送信{' '}
                    {mediaStats.pendingUpload} / 未取得 {mediaStats.uncached}）
                  </span>
                  {mediaFolderUrl && (
                    <a
                      href={mediaFolderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-brass hover:underline"
                    >
                      <span>GitHubで写真フォルダを見る</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
                {mediaStats.uncached > 0 && (
                  <button
                    type="button"
                    disabled={prefetching !== null || !syncConfig.repo.trim() || !syncConfig.token.trim()}
                    onClick={() => void handlePrefetchPhotos()}
                    className="flex h-9 w-full items-center justify-center gap-1.5 rounded-[8px] border border-brass/40 bg-brass/12 text-[12px] font-semibold text-brass active:opacity-80 disabled:opacity-50"
                  >
                    <CloudDownload className="h-3.5 w-3.5" />
                    <span>
                      {prefetching
                        ? `取得中... (${prefetching.done}/${prefetching.total})`
                        : `未取得の写真をすべて取得（${mediaStats.uncached}枚）`}
                    </span>
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-chalk">
                <GitBranch className="h-4 w-4 text-brass" />
                <span>リポジトリ接続情報</span>
              </div>
              <button
                type="button"
                onClick={() => setShowRepoHelp((v) => !v)}
                className="hit-44 inline-flex h-9 items-center gap-1 rounded-[8px] px-2 text-[12px] font-medium text-brass"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                <span>{showRepoHelp ? '設定方法を閉じる' : '設定方法を見る'}</span>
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
                <p>
                  4. 写真同期をONにすると、実戦写真は <code className="text-chalk">media/YYYY-MM/</code> に個別ファイルで保存されます（1枚約100〜300KB・1GB目安で約5,000枚）。削除した写真もGitの過去履歴には残るため、大量の追加・削除の繰り返しにはご注意ください。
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
                  className="mt-1 h-10 w-full rounded-[8px] border border-hairline bg-surface-container px-3 font-num text-[16px] text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none sm:text-[13px]"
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
                    className="mt-1 h-10 w-full rounded-[8px] border border-hairline bg-surface-container px-3 font-num text-[16px] text-chalk focus:border-brass focus:outline-none sm:text-[13px]"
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
                    className="mt-1 h-10 w-full rounded-[8px] border border-hairline bg-surface-container px-3 font-num text-[16px] text-chalk focus:border-brass focus:outline-none sm:text-[12px]"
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
                  className="mt-1 h-10 w-full rounded-[8px] border border-hairline bg-surface-container px-3 font-num text-[16px] text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none sm:text-[13px]"
                />
              </div>
            </div>
          </section>

          {/* 緊急用：強制上書きオプション */}
          <section className="rounded-[18px] bg-panel p-4 shadow-[var(--ios-card-shadow)]">
            <button
              type="button"
              onClick={() => {
                setShowAdvancedSync((v) => !v);
                setConfirmForceAction(null);
              }}
              className="flex h-9 w-full items-center justify-between text-[12.5px] font-medium text-pewter"
            >
              <span>詳細オプション（強制上書き）</span>
              {showAdvancedSync ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>

            {showAdvancedSync && (
              <div className="mt-3 space-y-2.5">
                {confirmForceAction ? (
                  <div className="space-y-2 rounded-[8px] border border-crimson/50 bg-crimson/10 p-3 text-[12px]">
                    <p className="text-chalk">
                      {confirmForceAction === 'pull'
                        ? '端末内データを消して、GitHub上のデータで完全に上書きしますか？'
                        : confirmForceAction === 'push'
                          ? 'GitHub上のデータを、この端末のデータで完全に上書きしますか？'
                          : 'GitHub連携を解除し、この端末に保存されているリポジトリ情報とトークンを削除しますか？（実戦データは消えません）'}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmForceAction(null)}
                        className="h-10 flex-1 rounded-[8px] border border-hairline bg-obsidian text-[13px] text-pewter"
                      >
                        キャンセル
                      </button>
                      <button
                        type="button"
                        disabled={syncing}
                        onClick={() => {
                          if (confirmForceAction === 'disconnect') {
                            handleDisconnect();
                          } else {
                            void handleForceAction(confirmForceAction);
                          }
                        }}
                        className="h-10 flex-1 rounded-[8px] bg-crimson text-[13px] font-semibold text-white"
                      >
                        {confirmForceAction === 'disconnect' ? '連携解除する' : '上書き実行'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={syncing}
                        onClick={() => setConfirmForceAction('pull')}
                        className="flex h-10 items-center justify-center gap-1.5 rounded-[8px] border border-hairline bg-obsidian text-[12px] font-medium text-chalk"
                      >
                        <CloudDownload className="h-3.5 w-3.5 text-brass" />
                        <span>Git側で端末を上書き</span>
                      </button>
                      <button
                        type="button"
                        disabled={syncing}
                        onClick={() => setConfirmForceAction('push')}
                        className="flex h-10 items-center justify-center gap-1.5 rounded-[8px] border border-hairline bg-obsidian text-[12px] font-medium text-chalk"
                      >
                        <CloudUpload className="h-3.5 w-3.5 text-pewter" />
                        <span>端末側でGitを上書き</span>
                      </button>
                    </div>
                    {(syncConfig.repo.trim() || syncConfig.token.trim()) && (
                      <button
                        type="button"
                        disabled={syncing}
                        onClick={() => setConfirmForceAction('disconnect')}
                        className="flex h-10 w-full items-center justify-center rounded-[8px] border border-crimson/40 bg-crimson/10 text-[12.5px] font-semibold text-crimson"
                      >
                        連携を解除してトークンを削除
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
