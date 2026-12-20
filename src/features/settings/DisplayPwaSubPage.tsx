import { useEffect, useState } from 'react';
import { ChevronRight, Copy, FileText, HardDrive, RefreshCw, Smartphone, Trash2 } from 'lucide-react';
import { LATEST_CHANGELOG } from '../../data/changelog';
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
import {
  DEFAULT_STANDALONE_TOP_EXTRA_PX,
  getDesignPref,
  getShowWhatsNewBannerPref,
  getTopInsetExtraPref,
  isStandalonePwa,
  setDesignPref,
  setShowWhatsNewBannerPref,
  setTopInsetExtraPref,
  type DesignPref,
  type TopInsetExtraOption,
} from '../../db/uiPrefs';
import { updateAndReloadApp } from '../../pwa/updater';
import { SubPageHeader } from '../../components/SubPageHeader';

interface DisplayPwaSubPageProps {
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
  onOpenChangelog?: () => void;
}

export function DisplayPwaSubPage({
  onBack,
  onNotify,
  onOpenChangelog,
}: DisplayPwaSubPageProps) {
  const [topInsetPref, setTopInsetPref] = useState<TopInsetExtraOption>(() =>
    getTopInsetExtraPref()
  );
  const [designPref, setDesignPrefState] = useState<DesignPref>(() => getDesignPref());
  const [showWhatsNewBanner, setShowWhatsNewBanner] = useState(() => getShowWhatsNewBannerPref());
  const [updatingApp, setUpdatingApp] = useState(false);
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

  const isStandalone = isStandalonePwa();

  const handleTopInsetChange = (opt: TopInsetExtraOption) => {
    setTopInsetPref(opt);
    setTopInsetExtraPref(opt);
    onNotify(
      opt === 'auto'
        ? `画面上部余白を自動（PWA時 +${DEFAULT_STANDALONE_TOP_EXTRA_PX}px）にしました`
        : `画面上部余白を +${opt}px に変更しました`
    );
  };

  const handleToggleWhatsNewBanner = (enabled: boolean) => {
    setShowWhatsNewBanner(enabled);
    setShowWhatsNewBannerPref(enabled);
    onNotify(
      enabled
        ? 'アップデート初回のお知らせバナーをONにしました'
        : 'アップデート初回のお知らせバナーをOFFにしました'
    );
  };

  const handleDesignChange = (pref: DesignPref) => {
    setDesignPrefState(pref);
    setDesignPref(pref);
    onNotify(
      pref === 'refined'
        ? 'UIデザインを「試作（iOS風）」に切り替えました'
        : 'UIデザインを「現行デザイン」に戻しました'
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
      <SubPageHeader
        title="表示・アプリ更新"
        subtitle={`現在 ${__APP_VERSION__}・更新 ${__APP_BUILD_TIME__}`}
        onBack={onBack}
      />

      <div className="flex-1 overflow-y-auto px-4 py-4 pb-28 lg:px-6 lg:py-5 lg:pb-8">
        <div className="mx-auto w-full max-w-[860px] space-y-4">
          <section className="space-y-3 rounded-[10px] border border-hairline bg-panel p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-chalk">
                <Smartphone className="h-4 w-4 text-brass" />
                <h2 className="text-[14px] font-semibold">アプリの更新</h2>
              </div>
              {isStandalone && (
                <span className="rounded-[4px] bg-jade/12 px-1.5 py-0.5 text-[10px] font-semibold text-jade">
                  PWA起動中
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 rounded-[8px] border border-hairline bg-obsidian px-3 py-2.5">
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-chalk">アプリを最新版へ更新</div>
                <p className="mt-0.5 text-[12px] leading-relaxed text-pewter">
                  ホームに追加し直さずに最新版を取得（データは消えません）
                </p>
              </div>
              <button
                type="button"
                disabled={updatingApp}
                onClick={() => void handleUpdateApp()}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[7px] bg-brass px-3.5 text-[12px] font-bold text-on-brass transition-colors active:bg-brass-pressed disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${updatingApp ? 'animate-spin' : ''}`} />
                <span>{updatingApp ? '更新中' : '更新'}</span>
              </button>
            </div>

            {onOpenChangelog && (
              <button
                type="button"
                onClick={onOpenChangelog}
                className="flex w-full items-center justify-between gap-3 rounded-[8px] border border-hairline bg-obsidian px-3 py-2.5 text-left transition-colors active:bg-panel-raised lg:hover:bg-panel-raised"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <FileText className="h-4 w-4 shrink-0 text-brass" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold text-chalk">
                        更新履歴（パッチノート）を見る
                      </span>
                      <span className="font-num text-[11px] font-medium text-brass">
                        {LATEST_CHANGELOG.version}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[12px] text-pewter">
                      {LATEST_CHANGELOG.title}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />
              </button>
            )}

            {!isStandalone && (
              <p className="text-[12px] leading-relaxed text-pewter">
                Safariの共有ボタンから「ホーム画面に追加」すると、全画面アプリとしてオフライン動作します。
              </p>
            )}
          </section>

          <section className="space-y-3.5 rounded-[10px] border border-hairline bg-panel p-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-chalk">
                  アップデート初回のお知らせバナー
                </span>
                <span className="text-[12px] font-medium text-brass">
                  {showWhatsNewBanner ? '表示する' : '表示しない'}
                </span>
              </div>
              <div className="ui-segment-track grid grid-cols-2 gap-1 rounded-[8px] border border-control-border bg-obsidian p-1">
                <button
                  type="button"
                  onClick={() => handleToggleWhatsNewBanner(true)}
                  className={`h-9 rounded-[6px] text-[12px] font-semibold transition-colors ${
                    showWhatsNewBanner
                      ? 'bg-brass text-on-brass'
                      : 'text-pewter active:text-chalk'
                  }`}
                >
                  表示する（初回のみ）
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleWhatsNewBanner(false)}
                  className={`h-9 rounded-[6px] text-[12px] font-semibold transition-colors ${
                    !showWhatsNewBanner
                      ? 'bg-brass text-on-brass'
                      : 'text-pewter active:text-chalk'
                  }`}
                >
                  表示しない
                </button>
              </div>
              <p className="text-[12px] leading-relaxed text-pewter">
                新バージョンに更新された直後の1回だけ、上部にパッチノート案内を表示します。
              </p>
            </div>

            <div className="space-y-1.5 border-t border-hairline pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-medium text-chalk">
                  上部余白（iOSステータスバー避け）
                </span>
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
          </section>

          <section className="space-y-3 rounded-[10px] border border-hairline bg-panel p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-chalk">
                <HardDrive className="h-4 w-4 text-brass" />
                <h2 className="text-[14px] font-semibold">データ保護・診断ログ</h2>
              </div>
              {storageHealth?.persisted === true && (
                <span className="rounded-[4px] bg-jade/12 px-1.5 py-0.5 text-[10px] font-semibold text-jade">
                  永続保護ON
                </span>
              )}
            </div>

            {storageHealth?.supported && (
              <div className="rounded-[8px] border border-hairline bg-obsidian px-3 py-2.5 text-[11.5px]">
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
                  <div className="mt-2 flex items-center justify-between gap-2 border-t border-hairline/70 pt-2">
                    <span className="text-[10.5px] text-pewter">
                      ブラウザによる自動データ削除を防ぐ保護をリクエスト
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleRequestPersist()}
                      className="h-8 shrink-0 rounded-[6px] border border-brass/50 bg-brass/10 px-2.5 text-[11px] font-semibold text-brass active:bg-brass/20"
                    >
                      保護を要求
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 rounded-[8px] border border-hairline bg-obsidian px-3 py-2.5">
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold text-chalk">
                  実戦写真（端末ローカル）
                </div>
                <p className="mt-0.5 font-num text-[10.5px] text-pewter">
                  {mediaSummary
                    ? `${mediaSummary.count}枚 / ${formatBytes(mediaSummary.totalBytes)}（同期対象外）`
                    : '計測中…'}
                </p>
              </div>
              {mediaSummary && mediaSummary.count > 0 && (
                <div className="flex shrink-0 items-center gap-1.5">
                  {confirmClearMedia ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setConfirmClearMedia(false)}
                        className="h-8 rounded-[6px] border border-hairline bg-panel px-2.5 text-[11px] text-pewter"
                      >
                        戻る
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleClearAllMedia()}
                        className="h-8 rounded-[6px] bg-crimson px-2.5 text-[11px] font-semibold text-on-brass"
                      >
                        本当に削除
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearMedia(true)}
                      className="inline-flex h-8 items-center gap-1 rounded-[6px] border border-hairline bg-panel px-2.5 text-[11px] font-semibold text-crimson active:bg-panel-raised"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>すべて削除</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 rounded-[8px] border border-hairline bg-obsidian px-3 py-2.5">
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold text-chalk">ローカル診断ログ</div>
                <p className="mt-0.5 text-[10.5px] text-pewter">
                  直近のエラー・同期履歴を端末内のみに記録（現在 {diagnosticCount} 件）
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyDiagnostics()}
                  className="inline-flex h-8 items-center gap-1 rounded-[6px] border border-hairline bg-panel px-2.5 text-[11px] font-semibold text-chalk active:bg-panel-raised"
                >
                  <Copy className="h-3.5 w-3.5 text-brass" />
                  <span>コピー</span>
                </button>
                {diagnosticCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClearDiagnostics}
                    aria-label="診断ログを消去"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-panel text-pewter active:text-crimson"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* 控えめな折りたたみオプション：試作UIデザイン切替 */}
          <details className="rounded-[10px] border border-hairline bg-panel/60 px-4 py-3">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[12px] font-medium text-pewter select-none">
              <span>高度な表示設定（実験的）</span>
              <span className="text-[11px] text-pewter/80">
                {designPref === 'refined' ? '試作（iOS風） 有効' : '現行デザイン'}
              </span>
            </summary>
            <div className="mt-3 space-y-2 border-t border-hairline pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-chalk">UIデザイン</span>
                <span className="text-[11px] font-medium text-brass">
                  {designPref === 'refined' ? '試作（iOS風）' : '現行デザイン'}
                </span>
              </div>
              <div className="ui-segment-track grid grid-cols-2 gap-1 rounded-[8px] border border-control-border bg-obsidian p-1">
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
                    className={`h-8 rounded-[6px] text-[11.5px] font-semibold transition-colors ${
                      designPref === val
                        ? 'bg-brass text-on-brass'
                        : 'text-pewter active:text-chalk'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] leading-relaxed text-pewter">
                通常は現行デザインのままで問題ありません。試作版ではiPhone標準アプリ風のすりガラスナビ・丸みカード・iOSシステムカラーを試せます。
              </p>
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
