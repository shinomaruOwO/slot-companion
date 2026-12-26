import type { BaseSharePalette } from './shareHelpers';

export const SHARE_SANS_FONT =
  "'IBM Plex Sans JP', -apple-system, BlinkMacSystemFont, 'Hiragino Kaku Gothic ProN', 'Yu Gothic', sans-serif";

export const SHARE_NUM_FONT = `'Barlow Semi Condensed', ${SHARE_SANS_FONT}`;

/**
 * Web フォントの読み込み完了を安全に待機する
 */
export async function waitForShareFonts(): Promise<void> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // システムフォントで続行
    }
  }
}

/**
 * シェアカード用の高解像度 Canvas と 2D コンテキストを生成する
 */
export function createShareCanvas(
  width: number,
  height: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D コンテキストを初期化できませんでした');
  }
  return { canvas, ctx };
}

/**
 * 指定幅に収まるよう末尾を "…" で省略する
 */
export function ellipsisToFit(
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

/**
 * 1行テキストを最大幅に収める（超過時は末尾を "…" で省略）
 */
export function fitSingleLineText(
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

/**
 * 縦方向グラデーション背景を描画する
 */
export function fillShareBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: Pick<BaseSharePalette, 'bgTop' | 'bgBottom'>
): void {
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, palette.bgTop);
  bgGrad.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);
}
