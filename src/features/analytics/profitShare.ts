import type { AnalyticsSummary } from './analytics';
import { formatYen } from '../session/calculations';
import {
  canvasToPngBlob,
  drawRoundedRect,
  formatShareDateCompact,
  formatShareDateLabel,
} from '../../utils/shareHelpers';

export type ProfitShareTheme = 'dark' | 'light';

export interface ProfitShareMachineItem {
  label: string;
  profit: number;
  count: number;
  winRate: number;
}

export interface ProfitShareGraphPoint {
  label: string;
  cumulative: number;
}

export interface ProfitShareOptions {
  scopeTitle: string;
  scopeKey: string;
  basisLabel: string;
  styleLabel?: string | null;
  summary: AnalyticsSummary;
  cumulativePoints: ProfitShareGraphPoint[];
  topMachines: ProfitShareMachineItem[];
  showGraph: boolean;
  showInvestment: boolean;
  showTopMachines: boolean;
  theme: ProfitShareTheme;
  dateLabel?: string;
}

export interface NormalizedSparkline {
  points: { x: number; y: number; value: number }[];
  zeroY: number;
  minVal: number;
  maxVal: number;
  lastValue: number;
}

interface ProfitPalette {
  bgTop: string;
  bgBottom: string;
  cardBg: string;
  cardBorder: string;
  heroBgTop: string;
  heroBgBottom: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSoftBg: string;
  accentSoftBorder: string;
  positive: string;
  positiveFillTop: string;
  positiveFillBottom: string;
  negative: string;
  negativeFillTop: string;
  negativeFillBottom: string;
  divider: string;
  pillBg: string;
  pillBorder: string;
  zeroLine: string;
}

const DARK_PALETTE: ProfitPalette = {
  bgTop: '#141619',
  bgBottom: '#191C22',
  cardBg: '#1D2025',
  cardBorder: '#2B3038',
  heroBgTop: '#21252C',
  heroBgBottom: '#1A1D22',
  textPrimary: '#ECEEF0',
  textSecondary: '#B7BFC9',
  textMuted: '#8D96A3',
  accent: '#DFA94B',
  accentSoftBg: 'rgba(223, 169, 75, 0.16)',
  accentSoftBorder: 'rgba(223, 169, 75, 0.45)',
  positive: '#3CC27E',
  positiveFillTop: 'rgba(60, 194, 126, 0.28)',
  positiveFillBottom: 'rgba(60, 194, 126, 0.02)',
  negative: '#E05E5E',
  negativeFillTop: 'rgba(224, 94, 94, 0.28)',
  negativeFillBottom: 'rgba(224, 94, 94, 0.02)',
  divider: '#2B3038',
  pillBg: '#141619',
  pillBorder: '#2B3038',
  zeroLine: 'rgba(141, 150, 163, 0.45)',
};

const LIGHT_PALETTE: ProfitPalette = {
  bgTop: '#F4F6F9',
  bgBottom: '#EAEFF6',
  cardBg: '#FFFFFF',
  cardBorder: '#DCE1E8',
  heroBgTop: '#FFFFFF',
  heroBgBottom: '#F7F9FC',
  textPrimary: '#151921',
  textSecondary: '#3E4654',
  textMuted: '#5A6372',
  accent: '#B45000',
  accentSoftBg: 'rgba(180, 80, 0, 0.10)',
  accentSoftBorder: 'rgba(180, 80, 0, 0.35)',
  positive: '#1D6CE0',
  positiveFillTop: 'rgba(29, 108, 224, 0.22)',
  positiveFillBottom: 'rgba(29, 108, 224, 0.02)',
  negative: '#C81E32',
  negativeFillTop: 'rgba(200, 30, 50, 0.20)',
  negativeFillBottom: 'rgba(200, 30, 50, 0.02)',
  divider: '#DCE1E8',
  pillBg: '#F4F6F9',
  pillBorder: '#DCE1E8',
  zeroLine: 'rgba(90, 99, 114, 0.40)',
};

export function buildProfitImageFilename(scopeKey: string, date: Date = new Date()): string {
  const safeScope = scopeKey.replace(/[^a-zA-Z0-9_-]/g, '_') || 'all';
  return `profit-${safeScope}-${formatShareDateCompact(date)}.png`;
}

export function buildProfitShareText(options: ProfitShareOptions): string {
  const { summary } = options;
  const qualifiers = [options.basisLabel, options.styleLabel].filter(Boolean).join('・');
  const headerSuffix = qualifiers ? `（${qualifiers}）` : '';

  const lines: string[] = [
    `📊 ${options.scopeTitle} 収支レポート${headerSuffix}`,
    `トータル収支：${formatYen(summary.totalProfit, { showSign: true })}`,
  ];

  if (summary.activeDays > 0) {
    const drawPart = summary.dayDraws > 0 ? `${summary.dayDraws}分` : '';
    lines.push(
      `稼働：${summary.activeDays}日 / ${summary.count}台（日別勝率 ${summary.dayWinRate}%：${summary.dayWins}勝${summary.dayLosses}敗${drawPart}）`
    );
  } else {
    lines.push('稼働：0日');
  }

  if (options.showInvestment) {
    const rateText = summary.returnRate === null ? '—' : `${summary.returnRate.toFixed(1)}%`;
    lines.push(
      `総投資 ${formatYen(summary.totalInvestment)} / 総回収 ${formatYen(summary.totalRecovery)}（回収率 ${rateText}）`
    );
  }

  if (summary.activeDays > 0) {
    const parts: string[] = [`1日平均 ${formatYen(summary.avgProfitPerDay, { showSign: true })}`];
    if (summary.bestSession) {
      parts.push(`1台最高 ${formatYen(summary.bestSession.profit, { showSign: true })}`);
    }
    lines.push(parts.join(' / '));
  }

  if (options.showTopMachines && options.topMachines.length > 0) {
    lines.push('');
    lines.push('🏆 機種別TOP3');
    options.topMachines.slice(0, 3).forEach((m, idx) => {
      lines.push(
        `${idx + 1}. ${m.label} ${formatYen(m.profit, { showSign: true })}（${m.count}台 / 勝率${m.winRate}%）`
      );
    });
  }

  lines.push('#スロット収支');
  return lines.join('\n');
}

/**
 * 推移グラフ（0起点＋各累積ポイント）を 0..1 正規化座標へ変換する
 */
export function normalizeSparklinePoints(
  points: ProfitShareGraphPoint[]
): NormalizedSparkline | null {
  if (points.length < 2) return null;

  const series = [0, ...points.map((p) => p.cumulative)];
  let minVal = 0;
  let maxVal = 0;
  for (const v of series) {
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }

  // 全ポイント0の場合のガード
  if (minVal === maxVal) {
    minVal = -10000;
    maxVal = 10000;
  }

  const range = maxVal - minVal;
  const pad = range * 0.08;
  const lo = minVal - pad;
  const hi = maxVal + pad;
  const span = hi - lo;

  const normalized = series.map((val, idx) => ({
    x: idx / (series.length - 1),
    y: 1 - (val - lo) / span,
    value: val,
  }));

  const zeroY = 1 - (0 - lo) / span;

  return {
    points: normalized,
    zeroY,
    minVal,
    maxVal,
    lastValue: series[series.length - 1] ?? 0,
  };
}

function fitSingleLineText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = '…';
  const chars = Array.from(text);
  while (chars.length > 0) {
    chars.pop();
    const candidate = chars.join('') + ellipsis;
    if (ctx.measureText(candidate).width <= maxWidth) {
      return candidate;
    }
  }
  return ellipsis;
}

/**
 * 収支レポートカードを高解像度 Canvas（幅 1080px）に描画して返す
 */
export async function renderProfitShareCanvas(
  options: ProfitShareOptions
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // システムフォントで続行
    }
  }

  const palette = options.theme === 'light' ? LIGHT_PALETTE : DARK_PALETTE;
  const sansFont =
    "'IBM Plex Sans JP', -apple-system, BlinkMacSystemFont, 'Hiragino Kaku Gothic ProN', 'Yu Gothic', sans-serif";
  const numFont = `'Barlow Semi Condensed', ${sansFont}`;

  const { summary } = options;
  const sparkline = options.showGraph ? normalizeSparklinePoints(options.cumulativePoints) : null;
  const visibleMachines = options.showTopMachines ? options.topMachines.slice(0, 3) : [];

  const width = 1080;
  const padX = 56;
  const padTop = 58;
  const padBottom = 46;
  const cardWidth = width - padX * 2;
  const headerHeight = 122;
  const heroHeight = 190;
  const graphHeight = sparkline ? 230 : 0;
  const metricsRows = options.showInvestment ? 2 : 1;
  const metricsRowHeight = 114;
  const metricsHeight = metricsRows * metricsRowHeight + (metricsRows - 1) * 14;
  const bestWorstHeight = summary.bestSession && summary.worstSession ? 68 : 0;
  const machinesHeight =
    visibleMachines.length > 0 ? 58 + visibleMachines.length * 74 + (visibleMachines.length - 1) * 12 : 0;
  const footerHeight = 64;

  const gap = 24;
  let totalHeight = padTop + headerHeight + heroHeight + gap + metricsHeight;
  if (graphHeight > 0) totalHeight += gap + graphHeight;
  if (bestWorstHeight > 0) totalHeight += 16 + bestWorstHeight;
  if (machinesHeight > 0) totalHeight += gap + machinesHeight;
  totalHeight += 32 + footerHeight + padBottom;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D コンテキストを初期化できませんでした');
  }

  const profitColor =
    summary.totalProfit > 0
      ? palette.positive
      : summary.totalProfit < 0
        ? palette.negative
        : palette.textPrimary;

  const topAccentColor =
    summary.totalProfit > 0
      ? palette.positive
      : summary.totalProfit < 0
        ? palette.negative
        : palette.accent;

  // 背景グラデーション
  const bgGrad = ctx.createLinearGradient(0, 0, 0, totalHeight);
  bgGrad.addColorStop(0, palette.bgTop);
  bgGrad.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, totalHeight);

  // 上部アクセントライン
  ctx.fillStyle = topAccentColor;
  ctx.fillRect(0, 0, width, 8);

  let cursorY = padTop;

  // ヘッダー：バッジ + 期間タイトル
  ctx.save();
  ctx.font = `700 22px ${sansFont}`;
  const badgeText = 'PROFIT REPORT';
  const badgeW = ctx.measureText(badgeText).width + 36;
  drawRoundedRect(ctx, padX, cursorY, badgeW, 40, 20);
  ctx.fillStyle = palette.accentSoftBg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = palette.accentSoftBorder;
  ctx.stroke();
  ctx.fillStyle = palette.accent;
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, padX + 18, cursorY + 21);

  // 集計基準・対象稼働ピル
  let pillX = padX + badgeW + 14;
  const tags = [options.basisLabel, options.styleLabel].filter(Boolean) as string[];
  for (const tag of tags) {
    ctx.font = `600 20px ${sansFont}`;
    const tw = ctx.measureText(tag).width + 26;
    drawRoundedRect(ctx, pillX, cursorY + 3, tw, 34, 10);
    ctx.fillStyle = palette.pillBg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = palette.pillBorder;
    ctx.stroke();
    ctx.fillStyle = palette.textSecondary;
    ctx.fillText(tag, pillX + 13, cursorY + 21);
    pillX += tw + 10;
  }
  ctx.restore();

  // 期間タイトル
  ctx.save();
  ctx.font = `800 48px ${sansFont}`;
  ctx.fillStyle = palette.textPrimary;
  ctx.textBaseline = 'top';
  ctx.fillText(fitSingleLineText(ctx, options.scopeTitle, cardWidth), padX, cursorY + 52);
  ctx.restore();

  cursorY += headerHeight;

  // ヒーロー収支カード
  ctx.save();
  drawRoundedRect(ctx, padX, cursorY, cardWidth, heroHeight, 24);
  const heroGrad = ctx.createLinearGradient(padX, cursorY, padX, cursorY + heroHeight);
  heroGrad.addColorStop(0, palette.heroBgTop);
  heroGrad.addColorStop(1, palette.heroBgBottom);
  ctx.fillStyle = heroGrad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.cardBorder;
  ctx.stroke();

  ctx.font = `600 22px ${sansFont}`;
  ctx.fillStyle = palette.textMuted;
  ctx.textBaseline = 'top';
  ctx.fillText('トータル収支', padX + 36, cursorY + 28);

  ctx.font = `800 84px ${numFont}`;
  ctx.fillStyle = profitColor;
  ctx.textBaseline = 'top';
  ctx.fillText(
    formatYen(summary.totalProfit, { showSign: true }),
    padX + 34,
    cursorY + 64
  );
  ctx.restore();

  cursorY += heroHeight;

  // 収支推移グラフ（スランプ線）
  if (sparkline) {
    cursorY += gap;
    ctx.save();
    drawRoundedRect(ctx, padX, cursorY, cardWidth, graphHeight, 22);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();

    ctx.font = `600 20px ${sansFont}`;
    ctx.fillStyle = palette.textMuted;
    ctx.textBaseline = 'top';
    ctx.fillText('収支推移', padX + 28, cursorY + 20);

    // グラフ描画範囲
    const gx = padX + 28;
    const gy = cursorY + 58;
    const gw = cardWidth - 56;
    const gh = graphHeight - 86;

    // ゼロライン
    const zeroCanvasY = gy + sparkline.zeroY * gh;
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = palette.zeroLine;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx, zeroCanvasY);
    ctx.lineTo(gx + gw, zeroCanvasY);
    ctx.stroke();
    ctx.restore();

    const lineColor = sparkline.lastValue >= 0 ? palette.positive : palette.negative;
    const fillTop = sparkline.lastValue >= 0 ? palette.positiveFillTop : palette.negativeFillTop;
    const fillBottom =
      sparkline.lastValue >= 0 ? palette.positiveFillBottom : palette.negativeFillBottom;

    // 塗りつぶしエリア（ゼロラインまで）
    ctx.save();
    ctx.beginPath();
    sparkline.points.forEach((pt, idx) => {
      const px = gx + pt.x * gw;
      const py = gy + pt.y * gh;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    const lastPt = sparkline.points[sparkline.points.length - 1];
    if (lastPt) {
      ctx.lineTo(gx + lastPt.x * gw, zeroCanvasY);
      ctx.lineTo(gx, zeroCanvasY);
      ctx.closePath();
      const areaGrad = ctx.createLinearGradient(0, gy, 0, gy + gh);
      areaGrad.addColorStop(0, fillTop);
      areaGrad.addColorStop(1, fillBottom);
      ctx.fillStyle = areaGrad;
      ctx.fill();
    }
    ctx.restore();

    // 折れ線
    ctx.save();
    ctx.beginPath();
    sparkline.points.forEach((pt, idx) => {
      const px = gx + pt.x * gw;
      const py = gy + pt.y * gh;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    // 終点ドット
    if (lastPt) {
      const endX = gx + lastPt.x * gw;
      const endY = gy + lastPt.y * gh;
      ctx.beginPath();
      ctx.arc(endX, endY, 8, 0, Math.PI * 2);
      ctx.fillStyle = lineColor;
      ctx.fill();
      ctx.lineWidth = 3;
    }
    ctx.strokeStyle = palette.cardBg;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
    cursorY += graphHeight;
  }

  // 指標グリッド（3列 × 1〜2行）
  cursorY += gap;
  const drawRecord = summary.dayDraws > 0 ? `-${summary.dayDraws}` : '';
  const metricsItems: { label: string; value: string; sub?: string; color?: string }[] = [];

  if (options.showInvestment) {
    metricsItems.push(
      { label: '総投資', value: formatYen(summary.totalInvestment) },
      { label: '総回収', value: formatYen(summary.totalRecovery) },
      {
        label: '回収率',
        value: summary.returnRate === null ? '—' : `${summary.returnRate.toFixed(1)}%`,
        color:
          summary.returnRate === null
            ? palette.textMuted
            : summary.returnRate >= 100
              ? palette.positive
              : palette.negative,
      }
    );
  }

  metricsItems.push(
    {
      label: '日別勝率',
      value: summary.activeDays > 0 ? `${summary.dayWinRate}%` : '—',
      sub:
        summary.activeDays > 0
          ? `${summary.dayWins}勝${summary.dayLosses}敗${drawRecord}`
          : undefined,
    },
    {
      label: '1日平均',
      value:
        summary.activeDays > 0
          ? formatYen(summary.avgProfitPerDay, { showSign: true })
          : '—',
      color:
        summary.activeDays === 0
          ? palette.textMuted
          : summary.avgProfitPerDay > 0
            ? palette.positive
            : summary.avgProfitPerDay < 0
              ? palette.negative
              : palette.textPrimary,
    },
    {
      label: '稼働 / 台数',
      value: `${summary.activeDays}日`,
      sub: `/ ${summary.count}台`,
    }
  );

  const cellGap = 14;
  const cellW = (cardWidth - cellGap * 2) / 3;

  metricsItems.forEach((item, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const x = padX + col * (cellW + cellGap);
    const y = cursorY + row * (metricsRowHeight + cellGap);

    ctx.save();
    drawRoundedRect(ctx, x, y, cellW, metricsRowHeight, 18);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();

    ctx.font = `600 20px ${sansFont}`;
    ctx.fillStyle = palette.textMuted;
    ctx.textBaseline = 'top';
    ctx.fillText(item.label, x + 22, y + 18);

    ctx.font = `700 36px ${numFont}`;
    ctx.fillStyle = item.color ?? palette.textPrimary;
    ctx.fillText(item.value, x + 22, y + 52);

    if (item.sub) {
      const valW = ctx.measureText(item.value).width;
      ctx.font = `600 20px ${numFont}`;
      ctx.fillStyle = palette.textMuted;
      ctx.fillText(item.sub, x + 22 + valW + 10, y + 66);
    }
    ctx.restore();
  });

  cursorY += metricsHeight;

  // 1台最高 / 1台最低ストリップ
  if (summary.bestSession && summary.worstSession) {
    cursorY += 16;
    ctx.save();
    drawRoundedRect(ctx, padX, cursorY, cardWidth, bestWorstHeight, 16);
    ctx.fillStyle = palette.pillBg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = palette.pillBorder;
    ctx.stroke();

    const midY = cursorY + bestWorstHeight / 2;
    ctx.textBaseline = 'middle';

    // 左：1台最高
    ctx.font = `600 21px ${sansFont}`;
    ctx.fillStyle = palette.textMuted;
    ctx.fillText('1台最高', padX + 28, midY);
    ctx.font = `700 28px ${numFont}`;
    ctx.fillStyle =
      summary.bestSession.profit > 0
        ? palette.positive
        : summary.bestSession.profit < 0
          ? palette.negative
          : palette.textPrimary;
    ctx.fillText(
      formatYen(summary.bestSession.profit, { showSign: true }),
      padX + 124,
      midY + 1
    );

    // 右：1台最低
    const rightStart = padX + cardWidth / 2 + 12;
    ctx.font = `600 21px ${sansFont}`;
    ctx.fillStyle = palette.textMuted;
    ctx.fillText('1台最低', rightStart, midY);
    ctx.font = `700 28px ${numFont}`;
    ctx.fillStyle =
      summary.worstSession.profit > 0
        ? palette.positive
        : summary.worstSession.profit < 0
          ? palette.negative
          : palette.textPrimary;
    ctx.fillText(
      formatYen(summary.worstSession.profit, { showSign: true }),
      rightStart + 96,
      midY + 1
    );
    ctx.restore();

    cursorY += bestWorstHeight;
  }

  // 機種別TOP3
  if (visibleMachines.length > 0) {
    cursorY += gap;
    ctx.save();
    ctx.font = `700 24px ${sansFont}`;
    ctx.fillStyle = palette.textSecondary;
    ctx.textBaseline = 'top';
    ctx.fillText('機種別 TOP3', padX + 4, cursorY);
    ctx.restore();

    let mY = cursorY + 44;
    visibleMachines.forEach((m, idx) => {
      const rank = idx + 1;
      const rowH = 74;
      ctx.save();
      drawRoundedRect(ctx, padX, mY, cardWidth, rowH, 16);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = rank === 1 ? palette.accentSoftBorder : palette.cardBorder;
      ctx.stroke();

      // 順位丸
      const rCx = padX + 36;
      const rCy = mY + rowH / 2;
      ctx.beginPath();
      ctx.arc(rCx, rCy, 18, 0, Math.PI * 2);
      ctx.fillStyle = rank === 1 ? palette.accent : palette.pillBg;
      ctx.fill();
      if (rank !== 1) {
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = palette.pillBorder;
        ctx.stroke();
      }
      ctx.font = `700 20px ${numFont}`;
      ctx.fillStyle = rank === 1 ? (options.theme === 'light' ? '#FFFFFF' : '#141619') : palette.textSecondary;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(rank), rCx, rCy + 1);

      // 収支額（右寄せ）
      const mProfitText = formatYen(m.profit, { showSign: true });
      ctx.font = `700 30px ${numFont}`;
      ctx.textAlign = 'right';
      ctx.fillStyle =
        m.profit > 0 ? palette.positive : m.profit < 0 ? palette.negative : palette.textPrimary;
      const profitW = ctx.measureText(mProfitText).width;
      ctx.fillText(mProfitText, padX + cardWidth - 26, rCy + 1);

      // 機種名＆台数
      const nameMaxW = cardWidth - 76 - profitW - 44;
      ctx.textAlign = 'left';
      ctx.font = `700 25px ${sansFont}`;
      ctx.fillStyle = palette.textPrimary;
      ctx.fillText(fitSingleLineText(ctx, m.label, Math.max(120, nameMaxW)), padX + 70, mY + 25);

      ctx.font = `600 19px ${numFont}`;
      ctx.fillStyle = palette.textMuted;
      ctx.fillText(`${m.count}台 / 勝率 ${m.winRate}%`, padX + 70, mY + 54);

      ctx.restore();
      mY += rowH + 12;
    });
  }

  // フッター
  const footerY = totalHeight - padBottom - footerHeight + 16;
  ctx.save();
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, footerY);
  ctx.lineTo(width - padX, footerY);
  ctx.stroke();

  ctx.font = `600 22px ${numFont}`;
  ctx.fillStyle = palette.textMuted;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText('SLOT COMPANION', padX, footerY + 20);

  ctx.textAlign = 'right';
  ctx.fillText(options.dateLabel ?? formatShareDateLabel(), width - padX, footerY + 20);
  ctx.restore();

  return canvas;
}

export async function createProfitShareBlob(options: ProfitShareOptions): Promise<Blob> {
  const canvas = await renderProfitShareCanvas(options);
  return canvasToPngBlob(canvas);
}
