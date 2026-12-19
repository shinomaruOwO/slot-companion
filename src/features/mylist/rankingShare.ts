import type { RankingEraKey, RankingMediaKind } from '../../db/types';
import { formatYen } from '../session/calculations';

export interface RankingShareStat {
  count: number;
  wins: number;
  totalProfit: number;
}

export interface RankingShareEntry {
  rank: number;
  machineName: string;
  categoryLabel?: string | null;
  maker?: string;
  releaseMonth?: string;
  comment: string;
  stat?: RankingShareStat | null;
}

export type RankingShareTheme = 'dark' | 'light';

export interface RankingShareOptions {
  mediaKind: RankingMediaKind;
  eraId: RankingEraKey;
  eraLabel: string;
  items: RankingShareEntry[];
  showStats: boolean;
  showComments: boolean;
  theme: RankingShareTheme;
  dateLabel?: string;
}

interface CanvasPalette {
  bgTop: string;
  bgBottom: string;
  outerBorder: string;
  cardBg: string;
  cardBorder: string;
  rank1BgTop: string;
  rank1BgBottom: string;
  rank1Border: string;
  rank2BgTop: string;
  rank2BgBottom: string;
  rank2CardBorder: string;
  rank3BgTop: string;
  rank3BgBottom: string;
  rank3CardBorder: string;
  spotlightColor: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  onAccent: string;
  accentSoftBg: string;
  accentSoftBorder: string;
  pillBg: string;
  pillBorder: string;
  commentBg: string;
  commentBorder: string;
  positive: string;
  negative: string;
  rank2Bg: string;
  rank2Border: string;
  rank2Text: string;
  rankOtherBg: string;
  rankOtherBorder: string;
  rankOtherText: string;
  divider: string;
}

const DARK_PALETTE: CanvasPalette = {
  bgTop: '#141619',
  bgBottom: '#191C22',
  outerBorder: '#2B3038',
  cardBg: '#1D2025',
  cardBorder: '#2B3038',
  rank1BgTop: '#2E2514',
  rank1BgBottom: '#1D2025',
  rank1Border: 'rgba(245, 200, 86, 0.65)',
  rank2BgTop: '#232830',
  rank2BgBottom: '#1D2025',
  rank2CardBorder: 'rgba(203, 213, 225, 0.45)',
  rank3BgTop: '#281F1A',
  rank3BgBottom: '#1D2025',
  rank3CardBorder: 'rgba(217, 138, 84, 0.48)',
  spotlightColor: 'rgba(245, 200, 86, 0.12)',
  textPrimary: '#ECEEF0',
  textSecondary: '#B7BFC9',
  textMuted: '#8D96A3',
  accent: '#DFA94B',
  onAccent: '#141619',
  accentSoftBg: 'rgba(223, 169, 75, 0.16)',
  accentSoftBorder: 'rgba(223, 169, 75, 0.45)',
  pillBg: '#141619',
  pillBorder: '#2B3038',
  commentBg: 'rgba(20, 22, 25, 0.65)',
  commentBorder: 'rgba(43, 48, 56, 0.85)',
  positive: '#3CC27E',
  negative: '#E05E5E',
  rank2Bg: '#242830',
  rank2Border: 'rgba(236, 238, 240, 0.42)',
  rank2Text: '#ECEEF0',
  rankOtherBg: '#141619',
  rankOtherBorder: '#2B3038',
  rankOtherText: '#8D96A3',
  divider: '#2B3038',
};

const LIGHT_PALETTE: CanvasPalette = {
  bgTop: '#F4F6F9',
  bgBottom: '#EAEFF6',
  outerBorder: '#DCE1E8',
  cardBg: '#FFFFFF',
  cardBorder: '#DCE1E8',
  rank1BgTop: '#FFF9E8',
  rank1BgBottom: '#FFFFFF',
  rank1Border: 'rgba(212, 155, 26, 0.55)',
  rank2BgTop: '#F5F7FA',
  rank2BgBottom: '#FFFFFF',
  rank2CardBorder: 'rgba(130, 145, 165, 0.48)',
  rank3BgTop: '#FDF5EE',
  rank3BgBottom: '#FFFFFF',
  rank3CardBorder: 'rgba(186, 110, 56, 0.48)',
  spotlightColor: 'rgba(245, 196, 66, 0.16)',
  textPrimary: '#151921',
  textSecondary: '#3E4654',
  textMuted: '#5A6372',
  accent: '#B45000',
  onAccent: '#FFFFFF',
  accentSoftBg: 'rgba(180, 80, 0, 0.10)',
  accentSoftBorder: 'rgba(180, 80, 0, 0.35)',
  pillBg: '#F4F6F9',
  pillBorder: '#DCE1E8',
  commentBg: '#F4F6F9',
  commentBorder: '#DCE1E8',
  positive: '#1D6CE0',
  negative: '#C81E32',
  rank2Bg: '#ECEFF4',
  rank2Border: 'rgba(21, 25, 33, 0.30)',
  rank2Text: '#151921',
  rankOtherBg: '#F4F6F9',
  rankOtherBorder: '#DCE1E8',
  rankOtherText: '#5A6372',
  divider: '#DCE1E8',
};

export function getRankingMediaLabel(mediaKind: RankingMediaKind): string {
  return mediaKind === 'pachinko' ? 'パチンコ' : 'スロット';
}

export function formatShareDateLabel(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}/${m}/${d}`;
}

export function buildRankingImageFilename(
  mediaKind: RankingMediaKind,
  eraId: RankingEraKey,
  date: Date = new Date()
): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `ranking-${mediaKind}-${eraId}-${y}${m}${d}.png`;
}

export function buildRankingShareText(options: RankingShareOptions): string {
  const mediaLabel = getRankingMediaLabel(options.mediaKind);
  const lines: string[] = [`🏆 ${mediaLabel} ${options.eraLabel} TOP5`];

  if (options.items.length === 0) {
    lines.push('（登録なし）');
  } else {
    for (const item of options.items) {
      const rankPrefix =
        item.rank === 1
          ? '🥇 1位'
          : item.rank === 2
            ? '🥈 2位'
            : item.rank === 3
              ? '🥉 3位'
              : `${item.rank}位`;
      const metaParts = [item.categoryLabel, item.maker].filter(Boolean);
      const metaSuffix = metaParts.length > 0 ? `（${metaParts.join(' / ')}）` : '';
      lines.push(`${rankPrefix} ${item.machineName}${metaSuffix}`);

      if (options.showStats && item.stat && item.stat.count > 0) {
        const winRate = Math.round((item.stat.wins / item.stat.count) * 100);
        const profitText = formatYen(item.stat.totalProfit, { showSign: true });
        lines.push(`  実戦${item.stat.count}回 / 勝率${winRate}% / ${profitText}`);
      }

      const comment = item.comment.trim();
      if (options.showComments && comment) {
        lines.push(`  「${comment}」`);
      }
    }
  }

  lines.push('#マイ機種ランキング');
  return lines.join('\n');
}

/**
 * Canvas 描画用にテキストを最大幅・最大行数で折り返す（末尾超過時は … を付与）
 */
export function wrapCanvasTextLines(
  text: string,
  maxWidth: number,
  measureWidth: (s: string) => number,
  maxLines: number
): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized || maxLines <= 0) return [];

  const paragraphs = normalized.split('\n');
  const lines: string[] = [];
  let truncated = false;

  for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
    const para = (paragraphs[pIdx] ?? '').trim();
    if (!para) continue;

    let current = '';
    const chars = Array.from(para);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i] ?? '';
      const candidate = current + ch;
      if (current.length > 0 && measureWidth(candidate) > maxWidth) {
        if (lines.length + 1 >= maxLines) {
          lines.push(ellipsisToFit(current, maxWidth, measureWidth));
          truncated = true;
          break;
        }
        lines.push(current);
        current = ch;
      } else {
        current = candidate;
      }
    }

    if (truncated) break;

    if (current.length > 0) {
      if (lines.length + 1 >= maxLines && pIdx < paragraphs.length - 1) {
        const hasMoreParagraphs = paragraphs.slice(pIdx + 1).some((p) => p.trim().length > 0);
        if (hasMoreParagraphs) {
          lines.push(ellipsisToFit(current, maxWidth, measureWidth));
          truncated = true;
          break;
        }
      }
      lines.push(current);
      if (lines.length >= maxLines) {
        break;
      }
    }
  }

  return lines;
}

function ellipsisToFit(
  text: string,
  maxWidth: number,
  measureWidth: (s: string) => number
): string {
  const ellipsis = '…';
  if (measureWidth(text + ellipsis) <= maxWidth) {
    return text + ellipsis;
  }
  const chars = Array.from(text);
  while (chars.length > 0) {
    chars.pop();
    const candidate = chars.join('') + ellipsis;
    if (measureWidth(candidate) <= maxWidth) {
      return candidate;
    }
  }
  return ellipsis;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCrownIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  const w = size;
  const h = size * 0.72;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, h * 0.42);
  ctx.lineTo(-w * 0.42, -h * 0.25);
  ctx.lineTo(-w * 0.16, h * 0.05);
  ctx.lineTo(0, -h * 0.45);
  ctx.lineTo(w * 0.16, h * 0.05);
  ctx.lineTo(w * 0.42, -h * 0.25);
  ctx.lineTo(w * 0.5, h * 0.42);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawMedalRibbon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  leftColor: string,
  rightColor: string
) {
  ctx.save();
  const topY = cy - radius * 1.18;
  const botY = cy - radius * 0.42;
  const outerW = radius * 0.62;
  const innerW = radius * 0.14;

  // 左リボン
  ctx.beginPath();
  ctx.moveTo(cx - outerW, topY);
  ctx.lineTo(cx - innerW, topY);
  ctx.lineTo(cx + innerW * 0.5, botY);
  ctx.lineTo(cx - outerW * 0.58, botY);
  ctx.closePath();
  ctx.fillStyle = leftColor;
  ctx.fill();

  // 右リボン
  ctx.beginPath();
  ctx.moveTo(cx + innerW, topY);
  ctx.lineTo(cx + outerW, topY);
  ctx.lineTo(cx + outerW * 0.58, botY);
  ctx.lineTo(cx - innerW * 0.5, botY);
  ctx.closePath();
  ctx.fillStyle = rightColor;
  ctx.fill();
  ctx.restore();
}

function drawRankMedallion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rank: number,
  palette: CanvasPalette,
  numFont: string
) {
  ctx.save();

  if (rank === 1 || rank === 2 || rank === 3) {
    // リボン（メダルの上部）
    const ribbonColors =
      rank === 1
        ? (['#C93B3B', '#9E2222'] as const)
        : rank === 2
          ? (['#3A5B8C', '#243D63'] as const)
          : (['#8F4F24', '#633213'] as const);
    drawMedalRibbon(ctx, cx, cy, radius, ribbonColors[0], ribbonColors[1]);

    // メダル本体（立体メタリックグラデーション）
    const metalGrad = ctx.createRadialGradient(
      cx - radius * 0.32,
      cy - radius * 0.35,
      radius * 0.1,
      cx,
      cy,
      radius
    );
    if (rank === 1) {
      metalGrad.addColorStop(0, '#FFF4B8');
      metalGrad.addColorStop(0.38, '#F6C945');
      metalGrad.addColorStop(0.8, '#CE8E17');
      metalGrad.addColorStop(1, '#8D5B07');
    } else if (rank === 2) {
      metalGrad.addColorStop(0, '#FFFFFF');
      metalGrad.addColorStop(0.38, '#DCE3EC');
      metalGrad.addColorStop(0.8, '#9BA6B6');
      metalGrad.addColorStop(1, '#646F7E');
    } else {
      metalGrad.addColorStop(0, '#FCD5B5');
      metalGrad.addColorStop(0.38, '#D98A54');
      metalGrad.addColorStop(0.8, '#A15524');
      metalGrad.addColorStop(1, '#683010');
    }

    ctx.shadowColor =
      rank === 1
        ? 'rgba(246, 201, 69, 0.38)'
        : rank === 2
          ? 'rgba(203, 213, 225, 0.25)'
          : 'rgba(217, 138, 84, 0.25)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 3;

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = metalGrad;
    ctx.fill();

    // 影リセット＆外周ハイライト
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 2;
    ctx.strokeStyle =
      rank === 1
        ? 'rgba(255, 244, 184, 0.85)'
        : rank === 2
          ? 'rgba(255, 255, 255, 0.8)'
          : 'rgba(252, 213, 181, 0.75)';
    ctx.stroke();

    // 内側の刻印リング
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.78, 0, Math.PI * 2);
    ctx.closePath();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle =
      rank === 1
        ? 'rgba(120, 74, 4, 0.45)'
        : rank === 2
          ? 'rgba(55, 65, 81, 0.35)'
          : 'rgba(84, 36, 10, 0.42)';
    ctx.stroke();

    if (rank === 1) {
      drawCrownIcon(ctx, cx, cy - radius * 0.18, radius * 0.74, '#5E3803');
      ctx.fillStyle = '#5E3803';
      ctx.font = `800 ${Math.round(radius * 0.62)}px ${numFont}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('1', cx, cy + radius * 0.34);
    } else {
      ctx.fillStyle = rank === 2 ? '#1F2937' : '#431C06';
      ctx.font = `800 ${Math.round(radius * 0.96)}px ${numFont}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(rank), cx, cy + 2);
    }
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.9, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = palette.rankOtherBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.rankOtherBorder;
    ctx.stroke();
    ctx.fillStyle = palette.rankOtherText;
    ctx.font = `700 ${Math.round(radius * 0.86)}px ${numFont}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(rank), cx, cy + 1);
  }

  ctx.restore();
}

interface MeasuredCardLayout {
  entry: RankingShareEntry;
  nameLines: string[];
  metaText: string;
  hasStat: boolean;
  commentLines: string[];
  height: number;
}

/**
 * ランキング共有カードを高解像度 Canvas（幅 1080px）に描画して返す
 */
export async function renderRankingShareCanvas(
  options: RankingShareOptions
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // フォント待機失敗時はシステムフォントで続行
    }
  }

  const palette = options.theme === 'light' ? LIGHT_PALETTE : DARK_PALETTE;
  const sansFont =
    "'IBM Plex Sans JP', -apple-system, BlinkMacSystemFont, 'Hiragino Kaku Gothic ProN', 'Yu Gothic', sans-serif";
  const numFont = `'Barlow Semi Condensed', ${sansFont}`;

  const width = 1080;
  const padX = 56;
  const padTop = 58;
  const padBottom = 46;
  const headerHeight = 128;
  const footerHeight = 64;
  const cardGap = 20;
  const cardPadX = 32;
  const cardPadY = 26;
  const medallionRadius = 32;
  const contentLeftOffset = cardPadX + medallionRadius * 2 + 26;
  const cardWidth = width - padX * 2;
  const contentWidth = cardWidth - contentLeftOffset - cardPadX;

  // 計測用コンテキスト
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) {
    throw new Error('Canvas 2D コンテキストを初期化できませんでした');
  }

  const layouts: MeasuredCardLayout[] = options.items.map((entry) => {
    const isTop1 = entry.rank === 1;
    const nameFontSize = isTop1 ? 36 : 32;
    const nameLineHeight = isTop1 ? 46 : 42;
    mctx.font = `700 ${nameFontSize}px ${sansFont}`;
    const nameLines = wrapCanvasTextLines(
      entry.machineName,
      contentWidth,
      (s) => mctx.measureText(s).width,
      2
    );

    const metaParts = [entry.maker, entry.releaseMonth].filter(Boolean);
    const metaText = metaParts.join('  ・  ');
    const hasMeta = Boolean(entry.categoryLabel || metaText);

    const hasStat = Boolean(options.showStats && entry.stat && entry.stat.count > 0);

    let commentLines: string[] = [];
    if (options.showComments && entry.comment.trim()) {
      mctx.font = `500 24px ${sansFont}`;
      commentLines = wrapCanvasTextLines(
        entry.comment.trim(),
        contentWidth - 36,
        (s) => mctx.measureText(s).width,
        3
      );
    }

    let innerHeight = nameLines.length * nameLineHeight;
    if (hasMeta) {
      innerHeight += 12 + 32;
    }
    if (hasStat) {
      innerHeight += 16 + 44;
    }
    if (commentLines.length > 0) {
      innerHeight += 16 + commentLines.length * 34 + 26;
    }

    const minInnerHeight = medallionRadius * 2;
    const height = cardPadY * 2 + Math.max(innerHeight, minInnerHeight);

    return {
      entry,
      nameLines,
      metaText,
      hasStat,
      commentLines,
      height,
    };
  });

  const cardsTotalHeight =
    layouts.reduce((sum, l) => sum + l.height, 0) +
    Math.max(0, layouts.length - 1) * cardGap;

  const totalHeight = Math.max(
    720,
    padTop + headerHeight + cardsTotalHeight + 36 + footerHeight + padBottom
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D コンテキストを初期化できませんでした');
  }

  // 背景グラデーション
  const bgGrad = ctx.createLinearGradient(0, 0, 0, totalHeight);
  bgGrad.addColorStop(0, palette.bgTop);
  bgGrad.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, totalHeight);

  // 上部のスポットライト装飾
  const spotGrad = ctx.createRadialGradient(width * 0.25, 0, 20, width * 0.35, 80, width * 0.85);
  spotGrad.addColorStop(0, palette.spotlightColor);
  spotGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = spotGrad;
  ctx.fillRect(0, 0, width, 420);

  // 上部のメタリックゴールド装飾ライン
  const topBarGrad = ctx.createLinearGradient(0, 0, width, 0);
  topBarGrad.addColorStop(0, '#B87A14');
  topBarGrad.addColorStop(0.5, '#F9D66B');
  topBarGrad.addColorStop(1, '#B87A14');
  ctx.fillStyle = topBarGrad;
  ctx.fillRect(0, 0, width, 10);

  // ヘッダー領域
  const mediaLabel = getRankingMediaLabel(options.mediaKind);
  let cursorY = padTop;

  // 種別ピル（スロット / パチンコ）
  ctx.save();
  ctx.font = `700 22px ${sansFont}`;
  const badgeText = `${mediaLabel}  MY RANKING`;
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
  ctx.restore();

  // メインタイトル
  ctx.save();
  ctx.font = `800 50px ${sansFont}`;
  ctx.fillStyle = palette.textPrimary;
  ctx.textBaseline = 'top';
  ctx.fillText(`${options.eraLabel} TOP5`, padX, cursorY + 54);
  ctx.restore();

  // 右上の件数表示
  ctx.save();
  ctx.font = `600 24px ${numFont}`;
  ctx.fillStyle = palette.textMuted;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${options.items.length} / 5`, width - padX, cursorY + 20);
  ctx.restore();

  cursorY += headerHeight;

  // カード描画
  for (const layout of layouts) {
    const { entry, nameLines, metaText, hasStat, commentLines, height } = layout;
    const isTop1 = entry.rank === 1;
    const isTop2 = entry.rank === 2;
    const isTop3 = entry.rank === 3;

    ctx.save();
    drawRoundedRect(ctx, padX, cursorY, cardWidth, height, 24);
    if (isTop1 || isTop2 || isTop3) {
      const topGrad = ctx.createLinearGradient(padX, cursorY, padX + cardWidth, cursorY + height);
      topGrad.addColorStop(
        0,
        isTop1 ? palette.rank1BgTop : isTop2 ? palette.rank2BgTop : palette.rank3BgTop
      );
      topGrad.addColorStop(
        1,
        isTop1 ? palette.rank1BgBottom : isTop2 ? palette.rank2BgBottom : palette.rank3BgBottom
      );
      ctx.fillStyle = topGrad;
    } else {
      ctx.fillStyle = palette.cardBg;
    }
    ctx.fill();
    ctx.lineWidth = isTop1 ? 2.5 : 2;
    ctx.strokeStyle = isTop1
      ? palette.rank1Border
      : isTop2
        ? palette.rank2CardBorder
        : isTop3
          ? palette.rank3CardBorder
          : palette.cardBorder;
    ctx.stroke();

    // TOP3 カード左側のメダルカラー・アクセントバー
    if (isTop1 || isTop2 || isTop3) {
      ctx.save();
      drawRoundedRect(ctx, padX, cursorY, cardWidth, height, 24);
      ctx.clip();
      const barGrad = ctx.createLinearGradient(padX, cursorY, padX, cursorY + height);
      if (isTop1) {
        barGrad.addColorStop(0, '#FFF0A8');
        barGrad.addColorStop(0.5, '#F4C430');
        barGrad.addColorStop(1, '#B87A14');
      } else if (isTop2) {
        barGrad.addColorStop(0, '#F1F5F9');
        barGrad.addColorStop(0.5, '#CBD5E1');
        barGrad.addColorStop(1, '#64748B');
      } else {
        barGrad.addColorStop(0, '#FBD3B3');
        barGrad.addColorStop(0.5, '#D98A54');
        barGrad.addColorStop(1, '#8A441A');
      }
      ctx.fillStyle = barGrad;
      ctx.fillRect(padX, cursorY, 9, height);
      ctx.restore();
    }
    ctx.restore();

    // メダリオン（リボン分だけ少し下に配置して見栄え良く）
    const medallionCx = padX + cardPadX + medallionRadius + (isTop1 || isTop2 || isTop3 ? 4 : 0);
    const medallionCy = cursorY + cardPadY + medallionRadius + (isTop1 || isTop2 || isTop3 ? 6 : 0);
    drawRankMedallion(ctx, medallionCx, medallionCy, medallionRadius, entry.rank, palette, numFont);

    const textX = padX + contentLeftOffset;
    let innerY = cursorY + cardPadY;

    // 機種名
    const nameFontSize = isTop1 ? 36 : 32;
    const nameLineHeight = isTop1 ? 46 : 42;
    ctx.save();
    ctx.font = `700 ${nameFontSize}px ${sansFont}`;
    ctx.fillStyle = palette.textPrimary;
    ctx.textBaseline = 'top';
    for (const line of nameLines) {
      ctx.fillText(line, textX, innerY);
      innerY += nameLineHeight;
    }
    ctx.restore();

    // カテゴリ・メーカー・導入月
    if (entry.categoryLabel || metaText) {
      innerY += 12;
      let metaX = textX;

      if (entry.categoryLabel) {
        ctx.save();
        ctx.font = `600 20px ${sansFont}`;
        const catW = ctx.measureText(entry.categoryLabel).width + 22;
        drawRoundedRect(ctx, metaX, innerY, catW, 32, 8);
        ctx.fillStyle = palette.pillBg;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = palette.pillBorder;
        ctx.stroke();
        ctx.fillStyle = palette.textSecondary;
        ctx.textBaseline = 'middle';
        ctx.fillText(entry.categoryLabel, metaX + 11, innerY + 17);
        ctx.restore();
        metaX += catW + 14;
      }

      if (metaText) {
        ctx.save();
        ctx.font = `500 21px ${sansFont}`;
        ctx.fillStyle = palette.textMuted;
        ctx.textBaseline = 'middle';
        const availW = padX + cardWidth - cardPadX - metaX;
        const fittedMeta = wrapCanvasTextLines(
          metaText,
          Math.max(40, availW),
          (s) => ctx.measureText(s).width,
          1
        )[0];
        if (fittedMeta) {
          ctx.fillText(fittedMeta, metaX, innerY + 16);
        }
        ctx.restore();
      }

      innerY += 32;
    }

    // 実戦成績バッジ
    if (hasStat && entry.stat) {
      innerY += 16;
      const winRate = Math.round((entry.stat.wins / entry.stat.count) * 100);
      const profitText = formatYen(entry.stat.totalProfit, { showSign: true });
      const profitColor =
        entry.stat.totalProfit > 0
          ? palette.positive
          : entry.stat.totalProfit < 0
            ? palette.negative
            : palette.textPrimary;

      const part1 = `実戦 ${entry.stat.count}回`;
      const part2 = `勝率 ${winRate}%`;

      ctx.save();
      ctx.font = `600 22px ${numFont}`;
      const w1 = ctx.measureText(part1).width;
      const w2 = ctx.measureText(part2).width;
      ctx.font = `700 23px ${numFont}`;
      const w3 = ctx.measureText(profitText).width;
      const sepW = 28;
      const badgeBoxW = Math.min(contentWidth, 24 + w1 + sepW + w2 + sepW + w3 + 24);

      drawRoundedRect(ctx, textX, innerY, badgeBoxW, 44, 12);
      ctx.fillStyle = palette.pillBg;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = palette.pillBorder;
      ctx.stroke();

      let bx = textX + 20;
      const by = innerY + 23;
      ctx.textBaseline = 'middle';

      ctx.font = `600 22px ${numFont}`;
      ctx.fillStyle = palette.textSecondary;
      ctx.fillText(part1, bx, by);
      bx += w1 + sepW / 2;

      ctx.fillStyle = palette.divider;
      ctx.fillText('|', bx - 3, by - 1);
      bx += sepW / 2;

      ctx.fillStyle = palette.textSecondary;
      ctx.fillText(part2, bx, by);
      bx += w2 + sepW / 2;

      ctx.fillStyle = palette.divider;
      ctx.fillText('|', bx - 3, by - 1);
      bx += sepW / 2;

      ctx.font = `700 23px ${numFont}`;
      ctx.fillStyle = profitColor;
      ctx.fillText(profitText, bx, by);
      ctx.restore();

      innerY += 44;
    }

    // 推しコメント
    if (commentLines.length > 0) {
      innerY += 16;
      const boxH = commentLines.length * 34 + 26;
      ctx.save();
      drawRoundedRect(ctx, textX, innerY, contentWidth, boxH, 14);
      ctx.fillStyle = palette.commentBg;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = palette.commentBorder;
      ctx.stroke();

      ctx.font = `500 24px ${sansFont}`;
      ctx.fillStyle = palette.textPrimary;
      ctx.textBaseline = 'top';
      let cy = innerY + 14;
      for (const line of commentLines) {
        ctx.fillText(line, textX + 18, cy);
        cy += 34;
      }
      ctx.restore();
    }

    cursorY += height + cardGap;
  }

  // フッター区切り線＋クレジット＆日付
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

export async function createRankingShareBlob(options: RankingShareOptions): Promise<Blob> {
  const canvas = await renderRankingShareCanvas(options);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('画像の生成に失敗しました'));
          return;
        }
        resolve(blob);
      },
      'image/png',
      1
    );
  });
}

export function canShareImageFiles(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  if (typeof navigator.canShare !== 'function' || typeof File === 'undefined') {
    return false;
  }
  try {
    const dummy = new File([new Uint8Array([1])], 'test.png', { type: 'image/png' });
    return navigator.canShare({ files: [dummy] });
  } catch {
    return false;
  }
}

export function canCopyImageToClipboard(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.clipboard?.write) &&
    typeof ClipboardItem !== 'undefined'
  );
}

export async function shareRankingImageFile(
  blob: Blob,
  filename: string,
  title: string,
  text: string
): Promise<'shared' | 'cancelled'> {
  const file = new File([blob], filename, { type: 'image/png' });
  try {
    await navigator.share({
      files: [file],
      title,
      text,
    });
    return 'shared';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    throw err;
  }
}

export function downloadRankingImageBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyRankingImageToClipboard(blob: Blob): Promise<void> {
  if (!canCopyImageToClipboard()) {
    throw new Error('このブラウザでは画像のクリップボードコピーに対応していません');
  }
  const item = new ClipboardItem({ 'image/png': blob });
  await navigator.clipboard.write([item]);
}

export async function copyTextToClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  if (!ok) {
    throw new Error('クリップボードへのコピーに失敗しました');
  }
}
