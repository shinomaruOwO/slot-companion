import { useEffect, useMemo, useRef, useState } from 'react';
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
import type { RankingEraKey, RankingMediaKind } from '../../db/types';
import { resolveTheme } from '../../db/uiPrefs';
import { formatYen } from '../session/calculations';
import {
  buildRankingImageFilename,
  buildRankingShareText,
  canCopyImageToClipboard,
  canShareImageFiles,
  copyRankingImageToClipboard,
  copyTextToClipboard,
  createRankingShareBlob,
  downloadRankingImageBlob,
  formatShareDateLabel,
  getRankingMediaLabel,
  shareRankingImageFile,
  type RankingShareEntry,
  type RankingShareOptions,
  type RankingShareTheme,
} from './rankingShare';

interface RankingShareModalProps {
  open: boolean;
  onClose: () => void;
  mediaKind: RankingMediaKind;
  eraId: RankingEraKey;
  eraLabel: string;
  items: RankingShareEntry[];
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

function RankMedalBadge({
  rank,
  compact,
  isLight,
}: {
  rank: number;
  compact: boolean;
  isLight: boolean;
}) {
  const sizeClass = compact ? 'h-8 w-8' : 'h-9 w-9';

  if (rank === 1 || rank === 2 || rank === 3) {
    const idPrefix = `medal-${rank}-${compact ? 'c' : 'n'}`;
    const stops =
      rank === 1
        ? ['#FFF4B8', '#F6C945', '#CE8E17', '#8D5B07']
        : rank === 2
          ? ['#FFFFFF', '#DCE3EC', '#9BA6B6', '#646F7E']
          : ['#FCD5B5', '#D98A54', '#A15524', '#683010'];
    const ribbon =
      rank === 1 ? ['#C93B3B', '#9E2222'] : rank === 2 ? ['#3A5B8C', '#243D63'] : ['#8F4F24', '#633213'];
    const textColor = rank === 1 ? '#5E3803' : rank === 2 ? '#1F2937' : '#431C06';

    return (
      <svg
        viewBox="0 0 40 44"
        className={`${sizeClass} shrink-0 drop-shadow-xs`}
        aria-label={`${rank}位メダル`}
      >
        <defs>
          <radialGradient id={idPrefix} cx="35%" cy="32%" r="68%">
            <stop offset="0%" stopColor={stops[0]} />
            <stop offset="38%" stopColor={stops[1]} />
            <stop offset="80%" stopColor={stops[2]} />
            <stop offset="100%" stopColor={stops[3]} />
          </radialGradient>
        </defs>
        <polygon points="10,1 18,1 21,14 13,14" fill={ribbon[0]} />
        <polygon points="22,1 30,1 27,14 19,14" fill={ribbon[1]} />
        <circle cx="20" cy="25" r="15" fill={`url(#${idPrefix})`} stroke={stops[0]} strokeWidth="1.2" />
        <circle cx="20" cy="25" r="11.6" fill="none" stroke={textColor} strokeOpacity="0.35" strokeWidth="1" />
        {rank === 1 ? (
          <>
            <polygon
              points="13.5,23 14.5,17.5 17.8,20.2 20,16 22.2,20.2 25.5,17.5 26.5,23"
              fill={textColor}
            />
            <text
              x="20"
              y="32.5"
              textAnchor="middle"
              fill={textColor}
              fontSize="10.5"
              fontWeight="800"
              className="font-num"
            >
              1
            </text>
          </>
        ) : (
          <text
            x="20"
            y="29.5"
            textAnchor="middle"
            fill={textColor}
            fontSize="14.5"
            fontWeight="800"
            className="font-num"
          >
            {rank}
          </text>
        )}
      </svg>
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full border font-num font-bold ${
        compact ? 'h-7 w-7 text-[11px]' : 'h-8 w-8 text-[12px]'
      } ${
        isLight
          ? 'border-[#DCE1E8] bg-[#F4F6F9] text-[#5A6372]'
          : 'border-[#2B3038] bg-[#141619] text-[#8D96A3]'
      }`}
    >
      {rank}
    </div>
  );
}

function PreviewCard({
  options,
  compact,
}: {
  options: RankingShareOptions;
  compact: boolean;
}) {
  const isLight = options.theme === 'light';
  const mediaLabel = getRankingMediaLabel(options.mediaKind);

  const outerBg = isLight
    ? 'bg-gradient-to-b from-[#F4F6F9] to-[#EAEFF6] text-[#151921] border-[#DCE1E8]'
    : 'bg-gradient-to-b from-[#141619] to-[#191C22] text-[#ECEEF0] border-[#2B3038]';
  const accentText = isLight ? 'text-[#B45000]' : 'text-[#DFA94B]';
  const accentBar = 'bg-gradient-to-r from-[#B87A14] via-[#F9D66B] to-[#B87A14]';
  const badgeStyle = isLight
    ? 'border-[#B45000]/35 bg-[#B45000]/10 text-[#B45000]'
    : 'border-[#DFA94B]/45 bg-[#DFA94B]/15 text-[#DFA94B]';
  const mutedText = isLight ? 'text-[#5A6372]' : 'text-[#8D96A3]';
  const secondaryText = isLight ? 'text-[#3E4654]' : 'text-[#B7BFC9]';
  const dividerBorder = isLight ? 'border-[#DCE1E8]' : 'border-[#2B3038]';
  const pillStyle = isLight
    ? 'border-[#DCE1E8] bg-[#F4F6F9] text-[#3E4654]'
    : 'border-[#2B3038] bg-[#141619] text-[#B7BFC9]';
  const commentStyle = isLight
    ? 'border-[#DCE1E8] bg-[#F4F6F9] text-[#151921]'
    : 'border-[#2B3038]/85 bg-[#141619]/65 text-[#ECEEF0]/95';

  return (
    <div
      className={`w-full overflow-hidden rounded-[16px] border shadow-2xl ${outerBg}`}
    >
      {/* 上部アクセントライン */}
      <div className={`h-1 w-full ${accentBar}`} />

      <div className={compact ? 'px-3.5 pt-3 pb-3' : 'px-4 pt-4 pb-3.5'}>
        {/* ヘッダー */}
        <div className={compact ? 'mb-2.5' : 'mb-3.5'}>
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wider ${badgeStyle}`}
            >
              {mediaLabel} MY RANKING
            </span>
            <span className={`font-num text-[11px] font-semibold ${mutedText}`}>
              {options.items.length} / 5
            </span>
          </div>
          <h3
            className={`mt-1.5 font-extrabold tracking-tight ${
              compact ? 'text-[18px] leading-tight' : 'text-[21px] leading-tight'
            }`}
          >
            {options.eraLabel} TOP5
          </h3>
        </div>

        {/* ランキングリスト */}
        <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
          {options.items.map((entry) => {
            const isTop1 = entry.rank === 1;
            const isTop2 = entry.rank === 2;
            const isTop3 = entry.rank === 3;
            const cardStyle = isTop1
              ? isLight
                ? 'border-[#D49B1A]/55 bg-gradient-to-br from-[#FFF9E8] to-[#FFFFFF]'
                : 'border-[#F5C856]/60 bg-gradient-to-br from-[#2E2514] to-[#1D2025]'
              : isTop2
                ? isLight
                  ? 'border-[#8291A5]/48 bg-gradient-to-br from-[#F5F7FA] to-[#FFFFFF]'
                  : 'border-[#CBD5E1]/40 bg-gradient-to-br from-[#232830] to-[#1D2025]'
                : isTop3
                  ? isLight
                    ? 'border-[#BA6E38]/48 bg-gradient-to-br from-[#FDF5EE] to-[#FFFFFF]'
                    : 'border-[#D98A54]/45 bg-gradient-to-br from-[#281F1A] to-[#1D2025]'
                  : isLight
                    ? 'border-[#DCE1E8] bg-[#FFFFFF]'
                    : 'border-[#2B3038] bg-[#1D2025]';

            const leftBarStyle = isTop1
              ? 'bg-gradient-to-b from-[#FFF0A8] via-[#F4C430] to-[#B87A14]'
              : isTop2
                ? 'bg-gradient-to-b from-[#F1F5F9] via-[#CBD5E1] to-[#64748B]'
                : isTop3
                  ? 'bg-gradient-to-b from-[#FBD3B3] via-[#D98A54] to-[#8A441A]'
                  : '';

            const showStatRow = Boolean(options.showStats && entry.stat && entry.stat.count > 0);
            const showCommentRow = Boolean(options.showComments && entry.comment.trim());
            const winRate =
              entry.stat && entry.stat.count > 0
                ? Math.round((entry.stat.wins / entry.stat.count) * 100)
                : 0;
            const profitColor =
              !entry.stat || entry.stat.totalProfit === 0
                ? ''
                : entry.stat.totalProfit > 0
                  ? isLight
                    ? 'text-[#1D6CE0]'
                    : 'text-[#3CC27E]'
                  : isLight
                    ? 'text-[#C81E32]'
                    : 'text-[#E05E5E]';

            return (
              <div
                key={`${entry.rank}-${entry.machineName}`}
                className={`relative overflow-hidden rounded-[11px] border ${
                  compact ? 'px-2.5 py-2' : 'px-3 py-2.5'
                } ${leftBarStyle ? 'pl-3.5' : ''} ${cardStyle}`}
              >
                {leftBarStyle && (
                  <div className={`absolute inset-y-0 left-0 w-1 ${leftBarStyle}`} />
                )}
                <div className="flex items-start gap-2.5">
                  <RankMedalBadge rank={entry.rank} compact={compact} isLight={isLight} />

                  <div className="min-w-0 flex-1">
                    <div
                      className={`font-bold leading-snug ${
                        isTop1
                          ? compact
                            ? 'text-[13.5px]'
                            : 'text-[15px]'
                          : compact
                            ? 'text-[12.5px]'
                            : 'text-[13.5px]'
                      }`}
                    >
                      {entry.machineName}
                    </div>

                    {(entry.categoryLabel || entry.maker || entry.releaseMonth) && (
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                        {entry.categoryLabel && (
                          <span
                            className={`rounded-[4px] border px-1.5 py-0.25 font-medium ${pillStyle}`}
                          >
                            {entry.categoryLabel}
                          </span>
                        )}
                        {entry.maker && <span className={mutedText}>{entry.maker}</span>}
                        {entry.releaseMonth && (
                          <span className={`font-num ${mutedText}`}>{entry.releaseMonth}</span>
                        )}
                      </div>
                    )}

                    {showStatRow && entry.stat && (
                      <div
                        className={`mt-1.5 inline-flex flex-wrap items-center gap-1.5 rounded-[6px] border px-2 py-0.5 font-num text-[10.5px] ${pillStyle}`}
                      >
                        <span className={secondaryText}>実戦 {entry.stat.count}回</span>
                        <span className="opacity-35">|</span>
                        <span className={secondaryText}>勝率 {winRate}%</span>
                        <span className="opacity-35">|</span>
                        <span className={`font-bold ${profitColor}`}>
                          {formatYen(entry.stat.totalProfit, { showSign: true })}
                        </span>
                      </div>
                    )}

                    {showCommentRow && (
                      <p
                        className={`mt-1.5 line-clamp-3 rounded-[7px] border px-2 py-1 text-[11px] leading-relaxed ${commentStyle}`}
                      >
                        {entry.comment.trim()}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* フッター */}
        <div
          className={`mt-3 flex items-center justify-between border-t pt-2 font-num text-[10px] font-semibold tracking-wide ${dividerBorder} ${mutedText}`}
        >
          <span className={accentText}>SLOT COMPANION</span>
          <span>{options.dateLabel}</span>
        </div>
      </div>
    </div>
  );
}

export function RankingShareModal({
  open,
  onClose,
  mediaKind,
  eraId,
  eraLabel,
  items,
  onNotify,
}: RankingShareModalProps) {
  const hasAnyStats = useMemo(
    () => items.some((item) => item.stat && item.stat.count > 0),
    [items]
  );
  const hasAnyComments = useMemo(
    () => items.some((item) => item.comment.trim().length > 0),
    [items]
  );

  const [showStats, setShowStats] = useState(true);
  const [showComments, setShowComments] = useState(true);
  const [theme, setTheme] = useState<RankingShareTheme>(() => resolveTheme());
  const [screenshotMode, setScreenshotMode] = useState(false);
  const [showScreenshotHint, setShowScreenshotHint] = useState(false);
  const [busyAction, setBusyAction] = useState<'share' | 'download' | 'copy-image' | null>(null);
  const [copiedText, setCopiedText] = useState(false);

  const canShareFiles = useMemo(() => canShareImageFiles(), []);
  const canCopyImg = useMemo(() => canCopyImageToClipboard(), []);
  const dateLabel = useMemo(() => formatShareDateLabel(), [open]);

  // モーダルを開いたときに初期化
  useEffect(() => {
    if (!open) return;
    setTheme(resolveTheme());
    setScreenshotMode(false);
    setShowScreenshotHint(false);
    setCopiedText(false);
  }, [open]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Escape キーで閉じる（スクショ撮影モード中は通常モードへ戻す）
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (screenshotMode) {
          setScreenshotMode(false);
        } else {
          onCloseRef.current();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, screenshotMode]);

  // スクショ撮影モード開始時だけヒントを短時間表示して自動フェードアウト
  useEffect(() => {
    if (!screenshotMode) {
      setShowScreenshotHint(false);
      return;
    }
    setShowScreenshotHint(true);
    const timer = window.setTimeout(() => {
      setShowScreenshotHint(false);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [screenshotMode]);

  const shareOptions: RankingShareOptions = useMemo(
    () => ({
      mediaKind,
      eraId,
      eraLabel,
      items,
      showStats: hasAnyStats && showStats,
      showComments: hasAnyComments && showComments,
      theme,
      dateLabel,
    }),
    [mediaKind, eraId, eraLabel, items, hasAnyStats, showStats, hasAnyComments, showComments, theme, dateLabel]
  );

  if (!open) return null;

  const mediaLabel = getRankingMediaLabel(mediaKind);
  const shareTitle = `${mediaLabel} ${eraLabel} TOP5`;

  const handleShareImage = async () => {
    if (busyAction) return;
    setBusyAction('share');
    try {
      const blob = await createRankingShareBlob(shareOptions);
      const filename = buildRankingImageFilename(mediaKind, eraId);
      const text = buildRankingShareText(shareOptions);
      const result = await shareRankingImageFile(blob, filename, shareTitle, text);
      if (result === 'shared') {
        onNotify('ランキング画像を共有しました');
      }
    } catch (err) {
      // 共有に失敗した場合はダウンロードへフォールバック
      try {
        const blob = await createRankingShareBlob(shareOptions);
        const filename = buildRankingImageFilename(mediaKind, eraId);
        downloadRankingImageBlob(blob, filename);
        onNotify('共有シートを開けなかったため画像を保存しました');
      } catch {
        onNotify(
          err instanceof Error ? err.message : '画像の共有に失敗しました',
          'error'
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadImage = async () => {
    if (busyAction) return;
    setBusyAction('download');
    try {
      const blob = await createRankingShareBlob(shareOptions);
      const filename = buildRankingImageFilename(mediaKind, eraId);
      downloadRankingImageBlob(blob, filename);
      onNotify('ランキング画像を保存しました');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : '画像の保存に失敗しました',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyImage = async () => {
    if (busyAction) return;
    setBusyAction('copy-image');
    try {
      const blob = await createRankingShareBlob(shareOptions);
      await copyRankingImageToClipboard(blob);
      onNotify('ランキング画像をクリップボードにコピーしました');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : '画像のコピーに失敗しました',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyText = async () => {
    try {
      const text = buildRankingShareText(shareOptions);
      await copyTextToClipboard(text);
      setCopiedText(true);
      onNotify('ランキングのテキストをコピーしました');
      window.setTimeout(() => setCopiedText(false), 1800);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'テキストのコピーに失敗しました',
        'error'
      );
    }
  };

  // 全画面スクショ撮影モード（操作UIを隠してカードだけを表示）
  if (screenshotMode) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="スクショ撮影モード"
        onClick={() => setScreenshotMode(false)}
        className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto px-3.5 py-4 ${
          theme === 'light' ? 'bg-[#E3E8F0]' : 'bg-[#0B0D10]'
        }`}
      >
        <div className="w-full max-w-[420px]">
          <PreviewCard options={shareOptions} compact />
        </div>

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ランキングをシェア"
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
            <h2 className="text-[16px] font-semibold tracking-tight text-chalk">
              ランキングをシェア
            </h2>
            <p className="mt-0.5 truncate text-[11.5px] text-pewter">
              画像で共有・保存、または全画面でそのままスクショできます
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setScreenshotMode(true)}
              className="flex h-9 items-center gap-1.5 rounded-[8px] border border-hairline bg-obsidian px-2.5 text-[11.5px] font-semibold text-chalk hover:border-brass/50 active:bg-panel-raised"
            >
              <Camera className="h-3.5 w-3.5 text-brass" />
              <span>スクショ用</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="閉じる"
              className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-hairline bg-obsidian text-pewter active:bg-panel-raised"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 表示オプション切替バー */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-hairline bg-obsidian/60 px-4 py-2.5">
          {hasAnyStats && (
            <button
              type="button"
              onClick={() => setShowStats((v) => !v)}
              className={`rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                showStats
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-panel text-pewter'
              }`}
            >
              実戦収支 {showStats ? 'ON' : 'OFF'}
            </button>
          )}
          {hasAnyComments && (
            <button
              type="button"
              onClick={() => setShowComments((v) => !v)}
              className={`rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                showComments
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-panel text-pewter'
              }`}
            >
              コメント {showComments ? 'ON' : 'OFF'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            className="ml-auto inline-flex items-center gap-1 rounded-full border border-hairline bg-panel px-2.5 py-1 text-[11.5px] font-semibold text-chalk/90 active:bg-panel-raised"
          >
            {theme === 'dark' ? (
              <>
                <Moon className="h-3 w-3 text-brass" />
                <span>ダーク</span>
              </>
            ) : (
              <>
                <Sun className="h-3 w-3 text-brass" />
                <span>ライト</span>
              </>
            )}
          </button>
        </div>

        {/* ライブプレビュー領域 */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-obsidian/45 px-4 py-4">
          <div className="mx-auto max-w-[420px]">
            <PreviewCard options={shareOptions} compact={false} />
          </div>
        </div>

        {/* アクションフッター */}
        <div className="safe-bottom space-y-2 border-t border-hairline bg-obsidian/90 px-4 py-3">
          {canShareFiles ? (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleShareImage()}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-[9px] bg-brass text-[13.5px] font-bold text-on-brass shadow-xs active:bg-brass-pressed disabled:opacity-60"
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
              onClick={() => void handleDownloadImage()}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-[9px] bg-brass text-[13.5px] font-bold text-on-brass shadow-xs active:bg-brass-pressed disabled:opacity-60"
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
                onClick={() => void handleDownloadImage()}
                className="flex h-9 items-center justify-center gap-1.5 rounded-[8px] border border-hairline bg-panel text-[12px] font-semibold text-chalk active:bg-panel-raised disabled:opacity-50"
              >
                {busyAction === 'download' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5 text-pewter" />
                )}
                <span>PNG保存</span>
              </button>
            ) : canCopyImg ? (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleCopyImage()}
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
              onClick={() => void handleCopyText()}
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
