import { useEffect, useId, useMemo, useRef, useState } from 'react';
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
import { resolveTheme } from '../../db/uiPrefs';
import { formatYen } from '../session/calculations';
import {
  canCopyImageToClipboard,
  canShareImageFiles,
  copyImageToClipboard,
  copyTextToClipboard,
  downloadImageBlob,
  formatShareDateLabel,
  shareImageFile,
} from '../../utils/shareHelpers';
import type { AnalyticsSummary } from './analytics';
import {
  buildProfitImageFilename,
  buildProfitShareText,
  createProfitShareBlob,
  normalizeSparklinePoints,
  type ProfitShareGraphPoint,
  type ProfitShareMachineItem,
  type ProfitShareOptions,
  type ProfitShareTheme,
} from './profitShare';

interface ProfitShareModalProps {
  open: boolean;
  onClose: () => void;
  scopeTitle: string;
  scopeKey: string;
  basisLabel: string;
  styleLabel?: string | null;
  summary: AnalyticsSummary;
  cumulativePoints: ProfitShareGraphPoint[];
  topMachines: ProfitShareMachineItem[];
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

function PreviewSparkline({
  points,
  isLight,
  compact,
}: {
  points: ProfitShareGraphPoint[];
  isLight: boolean;
  compact: boolean;
}) {
  const gradId = useId();
  const normalized = useMemo(() => normalizeSparklinePoints(points), [points]);
  if (!normalized) return null;

  const w = 360;
  const h = compact ? 74 : 92;
  const padX = 6;
  const padY = 6;
  const plotW = w - padX * 2;
  const plotH = h - padY * 2;

  const coords = normalized.points.map((pt) => ({
    x: padX + pt.x * plotW,
    y: padY + pt.y * plotH,
  }));
  const zeroY = padY + normalized.zeroY * plotH;
  const first = coords[0];
  const last = coords[coords.length - 1];
  if (!first || !last) return null;

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${last.x.toFixed(1)} ${zeroY.toFixed(1)} L ${first.x.toFixed(1)} ${zeroY.toFixed(1)} Z`;

  const isPositive = normalized.lastValue >= 0;
  const strokeColor = isPositive
    ? isLight
      ? '#1D6CE0'
      : '#3CC27E'
    : isLight
      ? '#C81E32'
      : '#E05E5E';
  const zeroStroke = isLight ? 'rgba(90, 99, 114, 0.35)' : 'rgba(141, 150, 163, 0.4)';

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="block w-full"
      role="img"
      aria-label="収支推移グラフ"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity={isLight ? 0.22 : 0.28} />
          <stop offset="100%" stopColor={strokeColor} stopOpacity={0.02} />
        </linearGradient>
      </defs>
      <line
        x1={padX}
        y1={zeroY}
        x2={w - padX}
        y2={zeroY}
        stroke={zeroStroke}
        strokeWidth="1.2"
        strokeDasharray="4 3"
      />
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth="2.4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle
        cx={last.x}
        cy={last.y}
        r="3.8"
        fill={strokeColor}
        stroke={isLight ? '#FFFFFF' : '#1D2025'}
        strokeWidth="1.5"
      />
    </svg>
  );
}

function ProfitPreviewCard({
  options,
  compact,
}: {
  options: ProfitShareOptions;
  compact: boolean;
}) {
  const { summary } = options;
  const isLight = options.theme === 'light';
  const visibleMachines = options.showTopMachines ? options.topMachines.slice(0, 3) : [];
  const hasGraph = options.showGraph && options.cumulativePoints.length >= 2;

  const outerBg = isLight
    ? 'bg-gradient-to-b from-[#F4F6F9] to-[#EAEFF6] text-[#151921] border-[#DCE1E8]'
    : 'bg-gradient-to-b from-[#141619] to-[#191C22] text-[#ECEEF0] border-[#2B3038]';
  const cardStyle = isLight
    ? 'border-[#DCE1E8] bg-[#FFFFFF]'
    : 'border-[#2B3038] bg-[#1D2025]';
  const heroStyle = isLight
    ? 'border-[#DCE1E8] bg-gradient-to-b from-[#FFFFFF] to-[#F7F9FC]'
    : 'border-[#2B3038] bg-gradient-to-b from-[#21252C] to-[#1A1D22]';
  const pillStyle = isLight
    ? 'border-[#DCE1E8] bg-[#F4F6F9] text-[#3E4654]'
    : 'border-[#2B3038] bg-[#141619] text-[#B7BFC9]';
  const badgeStyle = isLight
    ? 'border-[#B45000]/35 bg-[#B45000]/10 text-[#B45000]'
    : 'border-[#DFA94B]/45 bg-[#DFA94B]/15 text-[#DFA94B]';
  const accentText = isLight ? 'text-[#B45000]' : 'text-[#DFA94B]';
  const mutedText = isLight ? 'text-[#5A6372]' : 'text-[#8D96A3]';
  const dividerBorder = isLight ? 'border-[#DCE1E8]' : 'border-[#2B3038]';

  const positiveText = isLight ? 'text-[#1D6CE0]' : 'text-[#3CC27E]';
  const negativeText = isLight ? 'text-[#C81E32]' : 'text-[#E05E5E]';
  const amountColor = (val: number) =>
    val > 0 ? positiveText : val < 0 ? negativeText : '';

  const topAccentBar =
    summary.totalProfit > 0
      ? isLight
        ? 'bg-[#1D6CE0]'
        : 'bg-[#3CC27E]'
      : summary.totalProfit < 0
        ? isLight
          ? 'bg-[#C81E32]'
          : 'bg-[#E05E5E]'
        : isLight
          ? 'bg-[#B45000]'
          : 'bg-[#DFA94B]';

  const drawSuffix = summary.dayDraws > 0 ? `-${summary.dayDraws}` : '';

  return (
    <div className={`w-full overflow-hidden rounded-[16px] border shadow-2xl ${outerBg}`}>
      <div className={`h-1 w-full ${topAccentBar}`} />

      <div className={compact ? 'space-y-2 px-3.5 pt-3 pb-3' : 'space-y-2.5 px-4 pt-4 pb-3.5'}>
        {/* ヘッダー */}
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9.5px] font-bold tracking-wider ${badgeStyle}`}
            >
              PROFIT REPORT
            </span>
            <span className={`rounded-[5px] border px-1.5 py-0.5 text-[9.5px] font-semibold ${pillStyle}`}>
              {options.basisLabel}
            </span>
            {options.styleLabel && (
              <span className={`rounded-[5px] border px-1.5 py-0.5 text-[9.5px] font-semibold ${pillStyle}`}>
                {options.styleLabel}
              </span>
            )}
          </div>
          <h3
            className={`mt-1.5 font-extrabold tracking-tight ${
              compact ? 'text-[17px] leading-tight' : 'text-[20px] leading-tight'
            }`}
          >
            {options.scopeTitle}
          </h3>
        </div>

        {/* ヒーロー収支 */}
        <div className={`rounded-[12px] border ${compact ? 'px-3 py-2.5' : 'px-3.5 py-3'} ${heroStyle}`}>
          <div className={`text-[10px] font-semibold ${mutedText}`}>トータル収支</div>
          <div
            className={`mt-0.5 font-num font-extrabold leading-none tracking-tight ${
              compact ? 'text-[30px]' : 'text-[34px]'
            } ${amountColor(summary.totalProfit)}`}
          >
            {formatYen(summary.totalProfit, { showSign: true })}
          </div>
        </div>

        {/* 収支推移グラフ */}
        {hasGraph && (
          <div className={`rounded-[11px] border ${compact ? 'px-2.5 py-2' : 'px-3 py-2.5'} ${cardStyle}`}>
            <div className={`mb-1 text-[9.5px] font-semibold ${mutedText}`}>収支推移</div>
            <PreviewSparkline
              points={options.cumulativePoints}
              isLight={isLight}
              compact={compact}
            />
          </div>
        )}

        {/* 指標グリッド */}
        <div className="grid grid-cols-3 gap-1.5">
          {options.showInvestment && (
            <>
              <div className={`rounded-[10px] border px-2.5 py-2 ${cardStyle}`}>
                <div className={`text-[9.5px] font-medium ${mutedText}`}>総投資</div>
                <div className="mt-0.5 font-num text-[13px] font-bold">
                  {formatYen(summary.totalInvestment)}
                </div>
              </div>
              <div className={`rounded-[10px] border px-2.5 py-2 ${cardStyle}`}>
                <div className={`text-[9.5px] font-medium ${mutedText}`}>総回収</div>
                <div className="mt-0.5 font-num text-[13px] font-bold">
                  {formatYen(summary.totalRecovery)}
                </div>
              </div>
              <div className={`rounded-[10px] border px-2.5 py-2 ${cardStyle}`}>
                <div className={`text-[9.5px] font-medium ${mutedText}`}>回収率</div>
                <div
                  className={`mt-0.5 font-num text-[13px] font-bold ${
                    summary.returnRate === null
                      ? mutedText
                      : summary.returnRate >= 100
                        ? positiveText
                        : negativeText
                  }`}
                >
                  {summary.returnRate === null ? '—' : `${summary.returnRate.toFixed(1)}%`}
                </div>
              </div>
            </>
          )}

          <div className={`rounded-[10px] border px-2.5 py-2 ${cardStyle}`}>
            <div className={`text-[9.5px] font-medium ${mutedText}`}>日別勝率</div>
            <div className="mt-0.5 font-num text-[13px] font-bold">
              {summary.activeDays > 0 ? (
                <>
                  {summary.dayWinRate}%
                  <span className={`ml-1 text-[9.5px] font-medium ${mutedText}`}>
                    {summary.dayWins}-{summary.dayLosses}
                    {drawSuffix}
                  </span>
                </>
              ) : (
                '—'
              )}
            </div>
          </div>

          <div className={`rounded-[10px] border px-2.5 py-2 ${cardStyle}`}>
            <div className={`text-[9.5px] font-medium ${mutedText}`}>1日平均</div>
            <div
              className={`mt-0.5 font-num text-[13px] font-bold ${
                summary.activeDays > 0 ? amountColor(summary.avgProfitPerDay) : mutedText
              }`}
            >
              {summary.activeDays > 0
                ? formatYen(summary.avgProfitPerDay, { showSign: true })
                : '—'}
            </div>
          </div>

          <div className={`rounded-[10px] border px-2.5 py-2 ${cardStyle}`}>
            <div className={`text-[9.5px] font-medium ${mutedText}`}>稼働 / 台数</div>
            <div className="mt-0.5 font-num text-[13px] font-bold">
              {summary.activeDays}日
              <span className={`ml-1 text-[10px] font-medium ${mutedText}`}>
                / {summary.count}台
              </span>
            </div>
          </div>
        </div>

        {/* 1台最高 / 1台最低 */}
        {summary.bestSession && summary.worstSession && (
          <div
            className={`flex items-center justify-between rounded-[9px] border px-3 py-1.5 text-[10.5px] ${pillStyle}`}
          >
            <span>
              <span className={mutedText}>1台最高 </span>
              <span className={`font-num font-bold ${amountColor(summary.bestSession.profit)}`}>
                {formatYen(summary.bestSession.profit, { showSign: true })}
              </span>
            </span>
            <span>
              <span className={mutedText}>1台最低 </span>
              <span className={`font-num font-bold ${amountColor(summary.worstSession.profit)}`}>
                {formatYen(summary.worstSession.profit, { showSign: true })}
              </span>
            </span>
          </div>
        )}

        {/* 機種別 TOP3 */}
        {visibleMachines.length > 0 && (
          <div className="space-y-1">
            <div className={`px-0.5 text-[10px] font-bold ${mutedText}`}>機種別 TOP3</div>
            {visibleMachines.map((m, idx) => {
              const rank = idx + 1;
              return (
                <div
                  key={`${rank}-${m.label}`}
                  className={`flex items-center justify-between gap-2 rounded-[9px] border px-2.5 py-1.5 ${
                    rank === 1
                      ? isLight
                        ? 'border-[#B45000]/40 bg-[#FFFFFF]'
                        : 'border-[#DFA94B]/45 bg-[#1D2025]'
                      : cardStyle
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-num text-[10px] font-bold ${
                        rank === 1
                          ? isLight
                            ? 'bg-[#B45000] text-white'
                            : 'bg-[#DFA94B] text-[#141619]'
                          : `border ${pillStyle}`
                      }`}
                    >
                      {rank}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[11.5px] font-bold leading-snug">
                        {m.label}
                      </div>
                      <div className={`font-num text-[9.5px] ${mutedText}`}>
                        {m.count}台 / 勝率 {m.winRate}%
                      </div>
                    </div>
                  </div>
                  <div className={`shrink-0 font-num text-[13px] font-bold ${amountColor(m.profit)}`}>
                    {formatYen(m.profit, { showSign: true })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* フッター */}
        <div
          className={`flex items-center justify-between border-t pt-2 font-num text-[10px] font-semibold tracking-wide ${dividerBorder} ${mutedText}`}
        >
          <span className={accentText}>SLOT COMPANION</span>
          <span>{options.dateLabel}</span>
        </div>
      </div>
    </div>
  );
}

export function ProfitShareModal({
  open,
  onClose,
  scopeTitle,
  scopeKey,
  basisLabel,
  styleLabel,
  summary,
  cumulativePoints,
  topMachines,
  onNotify,
}: ProfitShareModalProps) {
  const hasGraphData = cumulativePoints.length >= 2;
  const hasMachines = topMachines.length > 0;

  const [showGraph, setShowGraph] = useState(true);
  const [showInvestment, setShowInvestment] = useState(true);
  const [showTopMachines, setShowTopMachines] = useState(true);
  const [theme, setTheme] = useState<ProfitShareTheme>(() => resolveTheme());
  const [screenshotMode, setScreenshotMode] = useState(false);
  const [showScreenshotHint, setShowScreenshotHint] = useState(false);
  const [busyAction, setBusyAction] = useState<'share' | 'download' | 'copy-image' | null>(null);
  const [copiedText, setCopiedText] = useState(false);

  const canShareFiles = useMemo(() => canShareImageFiles(), []);
  const canCopyImg = useMemo(() => canCopyImageToClipboard(), []);
  const dateLabel = useMemo(() => formatShareDateLabel(), [open]);

  useEffect(() => {
    if (!open) return;
    setTheme(resolveTheme());
    setScreenshotMode(false);
    setShowScreenshotHint(false);
    setCopiedText(false);
  }, [open]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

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

  const shareOptions: ProfitShareOptions = useMemo(
    () => ({
      scopeTitle,
      scopeKey,
      basisLabel,
      styleLabel,
      summary,
      cumulativePoints,
      topMachines,
      showGraph: hasGraphData && showGraph,
      showInvestment,
      showTopMachines: hasMachines && showTopMachines,
      theme,
      dateLabel,
    }),
    [
      scopeTitle,
      scopeKey,
      basisLabel,
      styleLabel,
      summary,
      cumulativePoints,
      topMachines,
      hasGraphData,
      showGraph,
      showInvestment,
      hasMachines,
      showTopMachines,
      theme,
      dateLabel,
    ]
  );

  if (!open) return null;

  const shareTitle = `${scopeTitle} 収支レポート`;

  const handleShareImage = async () => {
    if (busyAction) return;
    setBusyAction('share');
    try {
      const blob = await createProfitShareBlob(shareOptions);
      const filename = buildProfitImageFilename(scopeKey);
      const text = buildProfitShareText(shareOptions);
      const result = await shareImageFile(blob, filename, shareTitle, text);
      if (result === 'shared') {
        onNotify('収支画像を共有しました');
      }
    } catch (err) {
      try {
        const blob = await createProfitShareBlob(shareOptions);
        const filename = buildProfitImageFilename(scopeKey);
        downloadImageBlob(blob, filename);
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
      const blob = await createProfitShareBlob(shareOptions);
      const filename = buildProfitImageFilename(scopeKey);
      downloadImageBlob(blob, filename);
      onNotify('収支画像を保存しました');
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
      const blob = await createProfitShareBlob(shareOptions);
      await copyImageToClipboard(blob);
      onNotify('収支画像をクリップボードにコピーしました');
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
      const text = buildProfitShareText(shareOptions);
      await copyTextToClipboard(text);
      setCopiedText(true);
      onNotify('収支レポートのテキストをコピーしました');
      window.setTimeout(() => setCopiedText(false), 1800);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'テキストのコピーに失敗しました',
        'error'
      );
    }
  };

  // 全画面スクショ撮影モード
  if (screenshotMode) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="収支スクショ撮影モード"
        onClick={() => setScreenshotMode(false)}
        className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto px-3.5 py-4 ${
          theme === 'light' ? 'bg-[#E3E8F0]' : 'bg-[#0B0D10]'
        }`}
      >
        <div className="w-full max-w-[420px]">
          <ProfitPreviewCard options={shareOptions} compact />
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
      aria-label="収支をシェア"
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
              収支をシェア
            </h2>
            <p className="mt-0.5 truncate text-[11.5px] text-pewter">
              {scopeTitle} の収支を画像共有・保存・スクショできます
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

        {/* オプション切替バー */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-hairline bg-obsidian/60 px-4 py-2.5">
          {hasGraphData && (
            <button
              type="button"
              onClick={() => setShowGraph((v) => !v)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                showGraph
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-panel text-pewter'
              }`}
            >
              推移グラフ {showGraph ? 'ON' : 'OFF'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowInvestment((v) => !v)}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              showInvestment
                ? 'border-brass bg-brass/15 text-brass'
                : 'border-hairline bg-panel text-pewter'
            }`}
          >
            投資・回収 {showInvestment ? 'ON' : 'OFF'}
          </button>
          {hasMachines && (
            <button
              type="button"
              onClick={() => setShowTopMachines((v) => !v)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                showTopMachines
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-panel text-pewter'
              }`}
            >
              機種TOP3 {showTopMachines ? 'ON' : 'OFF'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            className="ml-auto inline-flex items-center gap-1 rounded-full border border-hairline bg-panel px-2.5 py-1 text-[11px] font-semibold text-chalk/90 active:bg-panel-raised"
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

        {/* ライブプレビュー */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-obsidian/45 px-4 py-4">
          <div className="mx-auto max-w-[420px]">
            <ProfitPreviewCard options={shareOptions} compact={false} />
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
