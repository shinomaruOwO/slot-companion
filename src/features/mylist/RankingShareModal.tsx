import { useEffect, useMemo, useState } from 'react';
import { RankMedallion } from '../../components/RankMedallion';
import { ShareCardModal, type ShareCardBusyAction } from '../../components/ShareCardModal';
import { getRankingMaxItems } from '../../db/repositories/rankings';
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

  const maxItems = getRankingMaxItems(options.eraId);
  const topLabel = `TOP${maxItems}`;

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
              {options.items.length} / {maxItems}
            </span>
          </div>
          <h3
            className={`mt-1.5 font-extrabold tracking-tight ${
              compact ? 'text-[18px] leading-tight' : 'text-[21px] leading-tight'
            }`}
          >
            {options.eraLabel} {topLabel}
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
                  <RankMedallion rank={entry.rank} compact={compact} isLight={isLight} idSuffix="share" />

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

  const [showStats, setShowStats] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [theme, setTheme] = useState<RankingShareTheme>(() => resolveTheme());
  const [busyAction, setBusyAction] = useState<ShareCardBusyAction>(null);
  const [copiedText, setCopiedText] = useState(false);

  const canShareFiles = useMemo(() => canShareImageFiles(), []);
  const canCopyImg = useMemo(() => canCopyImageToClipboard(), []);
  const dateLabel = open ? formatShareDateLabel() : '';

  // モーダルを開いたときに初期化
  useEffect(() => {
    if (!open) return;
    setTheme(resolveTheme());
    setCopiedText(false);
  }, [open]);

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
  const maxItems = getRankingMaxItems(eraId);
  const shareTitle = `${mediaLabel} ${eraLabel} TOP${maxItems}`;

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

  return (
    <ShareCardModal
      open={open}
      onClose={onClose}
      title="ランキングをシェア"
      subtitle="画像で共有・保存、または全画面でそのままスクショできます"
      screenshotAriaLabel="スクショ撮影モード"
      theme={theme}
      onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      toggleOptions={[
        {
          id: 'stats',
          label: '実戦収支',
          active: showStats,
          visible: hasAnyStats,
          onToggle: () => setShowStats((v) => !v),
        },
        {
          id: 'comments',
          label: 'コメント',
          active: showComments,
          visible: hasAnyComments,
          onToggle: () => setShowComments((v) => !v),
        },
      ]}
      renderPreview={(compact) => <PreviewCard options={shareOptions} compact={compact} />}
      canShareFiles={canShareFiles}
      canCopyImage={canCopyImg}
      busyAction={busyAction}
      copiedText={copiedText}
      onShareImage={() => void handleShareImage()}
      onDownloadImage={() => void handleDownloadImage()}
      onCopyImage={() => void handleCopyImage()}
      onCopyText={() => void handleCopyText()}
    />
  );
}
