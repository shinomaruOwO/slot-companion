export type ShareTheme = 'dark' | 'light';

export interface BaseSharePalette {
  bgTop: string;
  bgBottom: string;
  cardBg: string;
  cardBorder: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSoftBg: string;
  accentSoftBorder: string;
  pillBg: string;
  pillBorder: string;
  positive: string;
  negative: string;
  divider: string;
}

export const BASE_SHARE_DARK_PALETTE: BaseSharePalette = {
  bgTop: '#141619',
  bgBottom: '#191C22',
  cardBg: '#1D2025',
  cardBorder: '#2B3038',
  textPrimary: '#ECEEF0',
  textSecondary: '#B7BFC9',
  textMuted: '#8D96A3',
  accent: '#DFA94B',
  accentSoftBg: 'rgba(223, 169, 75, 0.16)',
  accentSoftBorder: 'rgba(223, 169, 75, 0.45)',
  pillBg: '#141619',
  pillBorder: '#2B3038',
  positive: '#3CC27E',
  negative: '#E05E5E',
  divider: '#2B3038',
};

export const BASE_SHARE_LIGHT_PALETTE: BaseSharePalette = {
  bgTop: '#F4F6F9',
  bgBottom: '#EAEFF6',
  cardBg: '#FFFFFF',
  cardBorder: '#DCE1E8',
  textPrimary: '#151921',
  textSecondary: '#3E4654',
  textMuted: '#5A6372',
  accent: '#B45000',
  accentSoftBg: 'rgba(180, 80, 0, 0.10)',
  accentSoftBorder: 'rgba(180, 80, 0, 0.35)',
  pillBg: '#F4F6F9',
  pillBorder: '#DCE1E8',
  positive: '#1D6CE0',
  negative: '#C81E32',
  divider: '#DCE1E8',
};

export function formatShareDateLabel(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}/${m}/${d}`;
}

export function formatShareDateCompact(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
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

export async function shareImageFile(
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

export function downloadImageBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyImageToClipboard(blob: Blob): Promise<void> {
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
