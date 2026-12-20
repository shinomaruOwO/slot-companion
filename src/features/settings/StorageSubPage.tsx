import { useEffect, useState } from 'react';
import { Camera, Copy, HardDrive, ShieldCheck, Trash2 } from 'lucide-react';
import {
  clearDiagnostics,
  formatDiagnosticsText,
  loadDiagnostics,
} from '../../db/diagnostics';
import { clearAllMediaAssets, getMediaAssetsSummary } from '../../db/repositories/mediaAssets';
import {
  formatBytes,
  getStorageHealth,
  requestPersistentStorage,
  type StorageHealth,
} from '../../db/storageHealth';
import { useDesignPref } from '../../hooks/useDesignPref';
import { SubPageHeader } from '../../components/SubPageHeader';

interface StorageSubPageProps {
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function StorageSubPage({ onBack, onNotify }: StorageSubPageProps) {
  const isRefined = useDesignPref() === 'refined';
  const [storageHealth, setStorageHealth] = useState<StorageHealth | null>(null);
  const [mediaSummary, setMediaSummary] = useState<{ count: number; totalBytes: number } | null>(
    null
  );
  const [confirmClearMedia, setConfirmClearMedia] = useState(false);
  const [diagnosticCount, setDiagnosticCount] = useState(() => loadDiagnostics().length);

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

  const handleClearAllMedia = async () => {
    await clearAllMediaAssets();
    setMediaSummary({ count: 0, totalBytes: 0 });
    setConfirmClearMedia(false);
    const health = await getStorageHealth();
    setStorageHealth(health);
    onNotify('端末内の実戦写真をすべて削除しました');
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

  const cardClass = isRefined
    ? 'space-y-3 rounded-[18px] bg-panel p-4 shadow-[var(--ios-card-shadow)]'
    : 'space-y-3 rounded-[10px] border border-hairline bg-panel p-4';

  const innerBoxClass = isRefined
    ? 'rounded-[12px] bg-panel-raised/45 px-3.5 py-3'
    : 'rounded-[8px] border border-hairline bg-obsidian px-3 py-2.5';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubPageHeader
        title="ストレージ・実戦写真"
        subtitle="端末ローカルの写真管理・容量保護・診断ログ"
        onBack={onBack}
      />

      <div className="flex-1 overflow-y-auto px-4 py-4 pb-28 lg:px-6 lg:py-5 lg:pb-8">
        <div className="mx-auto w-full max-w-[860px] space-y-4">
          {/* 1. 実戦写真（端末ローカル） */}
          <section className={cardClass}>
            <div className="flex items-center gap-2 text-chalk">
              <Camera className="h-4 w-4 text-brass" />
              <h2 className="text-[14px] font-semibold">実戦写真（端末ローカル）</h2>
            </div>

            <div className={`flex items-center justify-between gap-2 ${innerBoxClass}`}>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-chalk">
                  {mediaSummary ? `${mediaSummary.count}枚 保存中` : '計測中…'}
                </div>
                <p className="mt-0.5 font-num text-[11px] text-pewter">
                  {mediaSummary
                    ? `使用容量 ${formatBytes(mediaSummary.totalBytes)}（クラウド同期対象外）`
                    : '—'}
                </p>
              </div>
              {mediaSummary && mediaSummary.count > 0 && (
                <div className="flex shrink-0 items-center gap-1.5">
                  {confirmClearMedia ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setConfirmClearMedia(false)}
                        className={`h-8 border border-hairline bg-panel px-2.5 text-[11px] text-pewter ${
                          isRefined ? 'rounded-full' : 'rounded-[6px]'
                        }`}
                      >
                        戻る
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleClearAllMedia()}
                        className={`h-8 bg-crimson px-3 text-[11px] font-semibold text-on-brass ${
                          isRefined ? 'rounded-full' : 'rounded-[6px]'
                        }`}
                      >
                        本当に削除
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearMedia(true)}
                      className={`inline-flex h-8 items-center gap-1 bg-crimson/12 px-3 text-[11px] font-semibold text-crimson active:opacity-80 ${
                        isRefined ? 'rounded-full' : 'rounded-[6px] border border-crimson/30'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>すべて削除</span>
                    </button>
                  )}
                </div>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-pewter">
              写真は端末内にのみ保存されます。容量を空けたい場合はこちらから一括削除できます。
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
                      className={`h-8 shrink-0 bg-brass/15 px-3 text-[11px] font-semibold text-brass active:bg-brass/25 ${
                        isRefined ? 'rounded-full' : 'rounded-[6px] border border-brass/50'
                      }`}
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
                  className={`inline-flex h-8 items-center gap-1 px-3 text-[11px] font-semibold text-chalk active:opacity-80 ${
                    isRefined
                      ? 'rounded-full bg-panel shadow-xs'
                      : 'rounded-[6px] border border-hairline bg-panel'
                  }`}
                >
                  <Copy className="h-3.5 w-3.5 text-brass" />
                  <span>コピー</span>
                </button>
                {diagnosticCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClearDiagnostics}
                    aria-label="診断ログを消去"
                    className={`inline-flex h-8 w-8 items-center justify-center text-pewter active:text-crimson ${
                      isRefined
                        ? 'rounded-full bg-panel shadow-xs'
                        : 'rounded-[6px] border border-hairline bg-panel'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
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
