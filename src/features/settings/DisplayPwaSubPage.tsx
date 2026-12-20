import { useState } from 'react';
import { ExternalLink, RefreshCw, Smartphone } from 'lucide-react';
import {
  DEFAULT_STANDALONE_TOP_EXTRA_PX,
  getMachineInfoOpenMode,
  getMachineInfoOpenModeLabel,
  getShowWhatsNewBannerPref,
  getTopInsetExtraPref,
  isStandalonePwa,
  setMachineInfoOpenMode,
  setShowWhatsNewBannerPref,
  setTopInsetExtraPref,
  type MachineInfoOpenMode,
  type TopInsetExtraOption,
} from '../../db/uiPrefs';
import { useDesignPref } from '../../hooks/useDesignPref';
import { updateAndReloadApp } from '../../pwa/updater';
import { SubPageHeader } from '../../components/SubPageHeader';

interface DisplayPwaSubPageProps {
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function DisplayPwaSubPage({ onBack, onNotify }: DisplayPwaSubPageProps) {
  const isRefined = useDesignPref() === 'refined';
  const [machineInfoOpenMode, setMachineInfoOpenModeState] = useState<MachineInfoOpenMode>(() =>
    getMachineInfoOpenMode()
  );
  const [topInsetPref, setTopInsetPref] = useState<TopInsetExtraOption>(() =>
    getTopInsetExtraPref()
  );
  const [showWhatsNewBanner, setShowWhatsNewBanner] = useState(() => getShowWhatsNewBannerPref());
  const [updatingApp, setUpdatingApp] = useState(false);

  const isStandalone = isStandalonePwa();

  const handleMachineInfoOpenModeChange = (mode: MachineInfoOpenMode) => {
    setMachineInfoOpenModeState(mode);
    setMachineInfoOpenMode(mode);
    onNotify(`台情報の開き方を「${getMachineInfoOpenModeLabel(mode)}」にしました`);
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

  const handleToggleWhatsNewBanner = (enabled: boolean) => {
    setShowWhatsNewBanner(enabled);
    setShowWhatsNewBannerPref(enabled);
    onNotify(
      enabled
        ? 'アップデート初回のお知らせバナーをONにしました'
        : 'アップデート初回のお知らせバナーをOFFにしました'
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

  const cardClass = isRefined
    ? 'space-y-3.5 rounded-[18px] bg-panel p-4 shadow-[var(--ios-card-shadow)]'
    : 'space-y-3.5 rounded-[10px] border border-hairline bg-panel p-4';

  const innerBoxClass = isRefined
    ? 'rounded-[12px] bg-panel-raised/45 px-3.5 py-2.5'
    : 'rounded-[8px] border border-hairline bg-obsidian px-3 py-2.5';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubPageHeader
        title="表示・動作設定"
        subtitle={`現在 ${__APP_VERSION__}・更新 ${__APP_BUILD_TIME__}`}
        onBack={onBack}
      />

      <div className="flex-1 overflow-y-auto px-4 py-4 pb-28 lg:px-6 lg:py-5 lg:pb-8">
        <div className="mx-auto w-full max-w-[860px] space-y-4">
          {/* 1. 解析リンクの開き方 */}
          <section className={cardClass}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-chalk">
                <ExternalLink className="h-4 w-4 text-brass" />
                <h2 className="text-[14px] font-semibold">解析リンクの開き方</h2>
              </div>
              {!isRefined && (
                <span className="text-[11.5px] font-medium text-brass">
                  {getMachineInfoOpenModeLabel(machineInfoOpenMode)}
                </span>
              )}
            </div>
            <div className="ui-segment-track grid grid-cols-2 gap-1 rounded-[8px] border border-control-border bg-obsidian p-1">
              {(
                [
                  ['default', 'アプリ内表示（標準）'],
                  ['chrome', '別ブラウザで開く'],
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
            <p className="text-[11.5px] leading-relaxed text-pewter">
              別ブラウザで開くと実戦カウンターと切り替えやすくなります。
            </p>
          </section>

          {/* 2. アプリの更新 */}
          <section className={cardClass}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-chalk">
                <Smartphone className="h-4 w-4 text-brass" />
                <h2 className="text-[14px] font-semibold">アプリの更新</h2>
              </div>
              {isStandalone && (
                <span className="rounded-full bg-jade/15 px-2 py-0.5 text-[10px] font-semibold text-jade">
                  PWA起動中
                </span>
              )}
            </div>

            <div className={`flex items-center justify-between gap-3 ${innerBoxClass}`}>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-chalk">アプリを最新版へ更新</div>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-pewter">
                  ホームに追加し直さずに最新版を取得（データは消えません）
                </p>
              </div>
              <button
                type="button"
                disabled={updatingApp}
                onClick={() => void handleUpdateApp()}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 bg-brass px-3.5 text-[12px] font-bold text-on-brass transition-colors active:bg-brass-pressed disabled:opacity-50 ${
                  isRefined ? 'rounded-full' : 'rounded-[7px]'
                }`}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${updatingApp ? 'animate-spin' : ''}`} />
                <span>{updatingApp ? '更新中' : '更新'}</span>
              </button>
            </div>

            {!isStandalone && (
              <p className="text-[11.5px] leading-relaxed text-pewter">
                Safariの共有ボタンから「ホーム画面に追加」すると、全画面アプリとしてオフライン動作します。
              </p>
            )}
          </section>

          {/* 3. お知らせバナー・画面上部余白 */}
          <section className={cardClass}>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-chalk">
                  アップデート初回のお知らせバナー
                </span>
                {!isRefined && (
                  <span className="text-[12px] font-medium text-brass">
                    {showWhatsNewBanner ? '表示する' : '表示しない'}
                  </span>
                )}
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
              <p className="text-[11.5px] leading-relaxed text-pewter">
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
                    className={`h-8 font-num text-[11px] font-semibold transition-colors ${
                      isRefined ? 'rounded-[8px]' : 'rounded-[6px] border'
                    } ${
                      topInsetPref === opt
                        ? isRefined
                          ? 'bg-brass text-on-brass'
                          : 'border-brass bg-brass text-on-brass'
                        : isRefined
                          ? 'bg-panel-raised/60 text-pewter active:text-chalk'
                          : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                    }`}
                  >
                    {opt === 'auto' ? '自動' : `${opt}px`}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
