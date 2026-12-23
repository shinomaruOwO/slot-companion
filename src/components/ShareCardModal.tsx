import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  Moon,
  Share2,
  Sun,
  X,
} from 'lucide-react';
import { isTopOverlay, pushOverlay, removeOverlay } from './overlayStack';

export type ShareCardBusyAction = 'share' | 'download' | 'copy-image' | null;

export interface ShareCardToggleOption {
  id: string;
  label: string;
  active: boolean;
  visible?: boolean;
  onToggle: () => void;
}

interface ShareCardModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  screenshotAriaLabel: string;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  toggleOptions: ShareCardToggleOption[];
  renderPreview: (compact: boolean) => ReactNode;
  canShareFiles: boolean;
  canCopyImage: boolean;
  busyAction: ShareCardBusyAction;
  copiedText: boolean;
  onShareImage: () => void;
  onDownloadImage: () => void;
  onCopyImage: () => void;
  onCopyText: () => void;
}

/**
 * 収支シェア / ランキングシェアで共通利用する画像共有モーダルシェル
 */
export function ShareCardModal({
  open,
  onClose,
  title,
  subtitle,
  screenshotAriaLabel,
  theme,
  onToggleTheme,
  toggleOptions,
  renderPreview,
  canShareFiles,
  canCopyImage,
  busyAction,
  copiedText,
  onShareImage,
  onDownloadImage,
  onCopyImage,
  onCopyText,
}: ShareCardModalProps) {
  const [screenshotMode, setScreenshotMode] = useState(false);
  const [showScreenshotHint, setShowScreenshotHint] = useState(false);
  const overlayTokenRef = useRef<symbol>(Symbol('share-card-modal'));
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) {
      setScreenshotMode(false);
      setShowScreenshotHint(false);
      return;
    }
    const token = overlayTokenRef.current;
    pushOverlay(token);
    const handleKey = (e: KeyboardEvent) => {
      if (!isTopOverlay(token)) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (screenshotMode) {
          setScreenshotMode(false);
        } else {
          onCloseRef.current();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      removeOverlay(token);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, screenshotMode]);

  useEffect(() => {
    if (!screenshotMode) return;
    setShowScreenshotHint(true);
    const timer = window.setTimeout(() => setShowScreenshotHint(false), 2400);
    return () => window.clearTimeout(timer);
  }, [screenshotMode]);

  if (!open) return null;

  if (screenshotMode) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={screenshotAriaLabel}
        onClick={() => setScreenshotMode(false)}
        className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto px-3.5 py-4 ${
          theme === 'light' ? 'bg-[#E3E8F0]' : 'bg-[#0B0D10]'
        }`}
      >
        <div className="w-full max-w-[420px]">{renderPreview(true)}</div>

        <div
          aria-live="polite"
          className={`pointer-events-none fixed bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-black/75 px-3.5 py-1.5 text-[11.5px] font-medium text-white shadow-lg transition-opacity duration-300 ${
            showScreenshotHint ? 'opacity-100' : 'opacity-0'
          }`}
        >
          画面タップで操作バーに戻る
        </div>
      </div>
    );
  }

  const visibleOptions = toggleOptions.filter((opt) => opt.visible !== false);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      className="sheet-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/75 md:items-center md:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="sheet-panel flex max-h-[94dvh] w-full max-w-[480px] flex-col rounded-t-[16px] border-t border-hairline bg-panel text-chalk shadow-2xl md:max-h-[90dvh] md:max-w-[520px] md:overflow-hidden md:rounded-[14px] md:border"
      >
        {/* ヘッダー */}
        <div className="flex items-center justify-between gap-2 border-b border-hairline px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold tracking-tight text-chalk">{title}</h2>
            <p className="mt-0.5 truncate text-[11.5px] text-pewter">{subtitle}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setScreenshotMode(true)}
              className="flex h-9 items-center gap-1.5 rounded-[8px] border border-hairline bg-obsidian px-2.5 text-[12px] font-semibold text-chalk hover:border-brass/50 active:bg-panel-raised"
            >
              <Camera className="h-3.5 w-3.5 text-brass" />
              <span>スクショ用</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="閉じる"
              className="hit-44 flex h-9 w-9 items-center justify-center rounded-[8px] border border-hairline bg-obsidian text-pewter active:bg-panel-raised"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 表示オプション切替バー（丸ピル禁止・h-9角丸統一） */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-hairline bg-obsidian/60 px-4 py-2.5">
          {visibleOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={opt.onToggle}
              className={`h-9 rounded-[8px] border px-3 text-[12px] font-semibold transition-colors ${
                opt.active
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-panel text-pewter'
              }`}
            >
              {opt.label} {opt.active ? 'ON' : 'OFF'}
            </button>
          ))}
          <button
            type="button"
            onClick={onToggleTheme}
            className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-hairline bg-panel px-3 text-[12px] font-semibold text-chalk/90 active:bg-panel-raised"
          >
            {theme === 'dark' ? (
              <>
                <Moon className="h-3.5 w-3.5 text-brass" />
                <span>ダーク</span>
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5 text-brass" />
                <span>ライト</span>
              </>
            )}
          </button>
        </div>

        {/* ライブプレビュー領域 */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-obsidian/45 px-4 py-4">
          <div className="mx-auto max-w-[420px]">{renderPreview(false)}</div>
        </div>

        {/* アクションフッター */}
        <div className="safe-bottom space-y-2 border-t border-hairline bg-obsidian/90 px-4 py-3">
          {canShareFiles ? (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={onShareImage}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-brass text-[13.5px] font-bold text-on-brass shadow-xs active:bg-brass-pressed disabled:opacity-60"
            >
              {busyAction === 'share' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Share2 className="h-4 w-4" />
              )}
              <span>画像を共有 / 保存する</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={onDownloadImage}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-brass text-[13.5px] font-bold text-on-brass shadow-xs active:bg-brass-pressed disabled:opacity-60"
            >
              {busyAction === 'download' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>PNG画像を保存する</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            {canShareFiles ? (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={onDownloadImage}
                className="flex h-9 items-center justify-center gap-1.5 rounded-[8px] border border-hairline bg-panel text-[12px] font-semibold text-chalk active:bg-panel-raised disabled:opacity-50"
              >
                {busyAction === 'download' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5 text-pewter" />
                )}
                <span>PNG保存</span>
              </button>
            ) : canCopyImage ? (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={onCopyImage}
                className="flex h-9 items-center justify-center gap-1.5 rounded-[8px] border border-hairline bg-panel text-[12px] font-semibold text-chalk active:bg-panel-raised disabled:opacity-50"
              >
                {busyAction === 'copy-image' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImageIcon className="h-3.5 w-3.5 text-pewter" />
                )}
                <span>画像をコピー</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setScreenshotMode(true)}
                className="flex h-9 items-center justify-center gap-1.5 rounded-[8px] border border-hairline bg-panel text-[12px] font-semibold text-chalk active:bg-panel-raised"
              >
                <Camera className="h-3.5 w-3.5 text-pewter" />
                <span>スクショ用表示</span>
              </button>
            )}

            <button
              type="button"
              onClick={onCopyText}
              className="flex h-9 items-center justify-center gap-1.5 rounded-[8px] border border-hairline bg-panel text-[12px] font-semibold text-chalk active:bg-panel-raised"
            >
              {copiedText ? (
                <>
                  <Check className="h-3.5 w-3.5 text-jade" />
                  <span>コピー済み</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-pewter" />
                  <span>テキストコピー</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
