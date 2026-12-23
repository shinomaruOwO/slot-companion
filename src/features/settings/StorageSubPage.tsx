import { useEffect, useState } from 'react';
import { Camera, Copy, HardDrive, ShieldCheck, Trash2 } from 'lucide-react';
import { loadRepoSyncConfig } from '../../db/cloudSyncState';
import {
  clearDiagnostics,
  formatDiagnosticsText,
  loadDiagnostics,
} from '../../db/diagnostics';
import {
  clearAllMediaAssets,
  clearSyncedMediaCache,
  getMediaAssetsSummary,
  type MediaAssetsSummary,
} from '../../db/repositories/mediaAssets';
import {
  formatBytes,
  getStorageHealth,
  requestPersistentStorage,
  type StorageHealth,
} from '../../db/storageHealth';
import { SubPageHeader } from '../../components/SubPageHeader';

interface StorageSubPageProps {
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function StorageSubPage({ onBack, onNotify }: StorageSubPageProps) {
  const [storageHealth, setStorageHealth] = useState<StorageHealth | null>(null);
  const [mediaSummary, setMediaSummary] = useState<MediaAssetsSummary | null>(null);
  const [confirmClearMedia, setConfirmClearMedia] = useState(false);
  const [diagnosticCount, setDiagnosticCount] = useState(() => loadDiagnostics().length);
  const syncConfig = loadRepoSyncConfig();
  const isPhotoSyncActive = Boolean(
    syncConfig.enabled && syncConfig.syncPhotos && syncConfig.repo.trim() && syncConfig.token.trim()
  );

  useEffect(() => {
    let active = true;
    void getStorageHealth().then((health) => {
      if (active) setStorageHealth(health);
    });
    void getMediaAssetsSummary().then((summary) => {
      if (active) setMediaSummary(summary);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleClearSyncedCache = async () => {
    const res = await clearSyncedMediaCache();
    const [summary, health] = await Promise.all([getMediaAssetsSummary(), getStorageHealth()]);
    setMediaSummary(summary);
    setStorageHealth(health);
    onNotify(
      res.clearedCount > 0
        ? `同期済み ${res.clearedCount}枚の端末キャッシュを解放しました（${formatBytes(res.freedBytes)}）`
        : '解放できるキャッシュはありません'
    );
  };

  const handleClearAllMedia = async () => {
    await clearAllMediaAssets();
    const [summary, health] = await Promise.all([getMediaAssetsSummary(), getStorageHealth()]);
    setMediaSummary(summary);
    setConfirmClearMedia(false);
    setStorageHealth(health);
    onNotify(
      isPhotoSyncActive
        ? '実戦写真をすべて削除しました（次回同期でGitHub側にも反映されます）'
        : '端末内の実戦写真をすべて削除しました'
    );
  };

  const handleRequestPersist = async () => {
    await requestPersistentStorage();
    const health = await getStorageHealth();
    setStorageHealth(health);
    setDiagnosticCount(loadDiagnostics().length);
    onNotify(
      health.persisted
        ? '端末の永続ストレージ保護が有効になりました'
        : 'ブラウザの仕様により自動保護は保留されました（定期バックアップを推奨）'
    );
  };

  const handleCopyDiagnostics = async () => {
    const text = formatDiagnosticsText(__APP_VERSION__);
    try {
      await navigator.clipboard.writeText(text);
      onNotify('診断ログをクリップボードにコピーしました');
    } catch {
      onNotify('診断ログのコピーに失敗しました', 'error');
    }
  };

  const handleClearDiagnostics = () => {
    clearDiagnostics();
    setDiagnosticCount(0);
    onNotify('診断ログを消去しました');
  };

  const cardClass = 'space-y-3 rounded-[18px] bg-panel p-4 shadow-[var(--ios-card-shadow)]';

  const innerBoxClass = 'rounded-[12px] bg-panel-raised/45 px-3.5 py-3';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubPageHeader
        title="ストレージ・実戦写真"
        subtitle="端末ローカルの写真管理・容量保護・診断ログ"
        onBack={onBack}
      />

      <div className="flex-1 overflow-y-auto px-4 py-4 pb-28 lg:px-6 lg:py-5 lg:pb-8">
        <div className="mx-auto w-full max-w-[860px] space-y-4">
          {/* 1. 実戦写真（端末キャッシュ / クラウド同期） */}
          <section className={cardClass}>
            <div className="flex items-center gap-2 text-chalk">
              <Camera className="h-4 w-4 text-brass" />
              <h2 className="text-[14px] font-semibold">実戦写真</h2>
            </div>

            <div className={`space-y-2.5 ${innerBoxClass}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-chalk">
                    {mediaSummary ? `合計 ${mediaSummary.count}枚` : '計測中…'}
                  </div>
                  <p className="mt-0.5 font-num text-[11px] text-pewter">
                    {mediaSummary
                      ? `端末キャッシュ ${mediaSummary.cachedCount}枚（${formatBytes(mediaSummary.cachedBytes)}） / 同期済 ${mediaSummary.syncedCount}枚${
                          mediaSummary.uncachedCount > 0
                            ? ` / 未取得 ${mediaSummary.uncachedCount}枚`
                            : ''
                        }`
                      : '—'}
                  </p>
                </div>
              </div>

              {mediaSummary && mediaSummary.count > 0 && (
                <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-hairline/70 pt-2.5">
                  {mediaSummary.syncedCachedCount > 0 && !confirmClearMedia && (
                    <button
                      type="button"
                      onClick={() => void handleClearSyncedCache()}
                      className="inline-flex h-9 items-center gap-1 rounded-[8px] bg-brass/15 px-3 text-[12px] font-semibold text-brass active:opacity-80"
                    >
                      <span>キャッシュのみ解放（{mediaSummary.syncedCachedCount}枚）</span>
                    </button>
                  )}
                  {confirmClearMedia ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setConfirmClearMedia(false)}
                        className="h-9 rounded-[8px] border border-hairline bg-panel px-3 text-[12px] text-pewter"
                      >
                        戻る
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleClearAllMedia()}
                        className="h-9 rounded-[8px] bg-crimson px-3 text-[12px] font-semibold text-on-brass"
                      >
                        {isPhotoSyncActive ? '同期先からも削除' : '本当に削除'}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearMedia(true)}
                      className="inline-flex h-9 items-center gap-1 rounded-[8px] bg-crimson/12 px-3 text-[12px] font-semibold text-crimson active:opacity-80"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>すべて削除</span>
                    </button>
                  )}
                </div>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-pewter">
              {isPhotoSyncActive
                ? '「キャッシュのみ解放」を使うとGitHub上の写真は残したまま端末容量だけを空けられます（開くと再取得されます）。「すべて削除」を実行すると、次回同期でGitHub上の写真も削除されます。'
                : '写真は現在端末内にのみ保存されます。容量を空けたい場合はこちらから一括削除できます。'}
            </p>
          </section>

          {/* 2. 端末ストレージ保護 */}
          <section className={cardClass}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-chalk">
                <HardDrive className="h-4 w-4 text-brass" />
                <h2 className="text-[14px] font-semibold">端末ストレージ保護</h2>
              </div>
              {storageHealth?.persisted === true && (
                <span className="rounded-full bg-jade/15 px-2 py-0.5 text-[10px] font-semibold text-jade">
                  永続保護ON
                </span>
              )}
            </div>

            {storageHealth?.supported ? (
              <div className={`text-[12px] ${innerBoxClass}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-pewter">端末ストレージ使用量</span>
                  <span className="font-num font-semibold text-chalk">
                    {formatBytes(storageHealth.usageBytes)} / {formatBytes(storageHealth.quotaBytes)}
                    {storageHealth.usagePercent !== null ? ` (${storageHealth.usagePercent}%)` : ''}
                  </span>
                </div>
                {storageHealth.isLowSpace && (
                  <p className="mt-1.5 text-[11px] font-medium text-crimson">
                    ストレージ使用率が高くなっています。念のためJSONバックアップを保存してください。
                  </p>
                )}
                {storageHealth.persisted !== true && (
                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-hairline/70 pt-2.5">
                    <span className="text-[11px] text-pewter">
                      ブラウザによる自動データ削除を防ぐ保護をリクエスト
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleRequestPersist()}
                      className="h-9 shrink-0 rounded-[8px] bg-brass/15 px-3 text-[12px] font-semibold text-brass active:bg-brass/25"
                    >
                      保護を要求
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[12px] text-pewter">
                このブラウザではストレージ使用量の取得に対応していません。
              </p>
            )}
          </section>

          {/* 3. ローカル診断ログ */}
          <section className={cardClass}>
            <div className="flex items-center gap-2 text-chalk">
              <ShieldCheck className="h-4 w-4 text-brass" />
              <h2 className="text-[14px] font-semibold">ローカル診断ログ</h2>
            </div>

            <div className={`flex items-center justify-between gap-2 ${innerBoxClass}`}>
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold text-chalk">
                  記録件数 {diagnosticCount} 件
                </div>
                <p className="mt-0.5 text-[11px] text-pewter">
                  直近のエラー・同期履歴を端末内のみに記録
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyDiagnostics()}
                  className="inline-flex h-9 items-center gap-1 rounded-[8px] bg-panel px-3 text-[12px] font-semibold text-chalk shadow-xs active:opacity-80"
                >
                  <Copy className="h-3.5 w-3.5 text-brass" />
                  <span>コピー</span>
                </button>
                {diagnosticCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClearDiagnostics}
                    aria-label="診断ログを消去"
                    className="hit-44 inline-flex h-9 w-9 items-center justify-center rounded-[8px] bg-panel text-pewter shadow-xs active:text-crimson"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
