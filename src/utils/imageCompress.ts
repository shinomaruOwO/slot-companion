export interface CompressImageOptions {
  maxEdge: number;
  quality: number;
}

export interface CompressedImageResult {
  blob: Blob;
  mimeType: string;
  width: number;
  height: number;
}

const IMAGE_FILE_EXT_RE = /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp|tiff?)$/i;
const DIRECT_DISPLAY_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const FALLBACK_DIRECT_MAX_BYTES = 5 * 1024 * 1024;

export function isImageFileCandidate(file: Pick<File, 'type' | 'name'>): boolean {
  const mime = (file.type ?? '').trim().toLowerCase();
  if (mime.startsWith('image/')) return true;
  // iOS / ファイルアプリ経由では HEIC や画像ファイルの type が空文字や octet-stream になることがある
  if (!mime || mime === 'application/octet-stream') {
    return IMAGE_FILE_EXT_RE.test((file.name ?? '').trim());
  }
  return false;
}

interface DecodedImageSource {
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  release: () => void;
}

async function loadImageViaBitmap(file: File): Promise<DecodedImageSource | null> {
  if (typeof createImageBitmap !== 'function') return null;
  try {
    const bitmap = await createImageBitmap(file);
    if (bitmap.width <= 0 || bitmap.height <= 0) {
      bitmap.close();
      return null;
    }
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      release: () => bitmap.close(),
    };
  } catch {
    return null;
  }
}

async function loadImageViaElement(file: File): Promise<DecodedImageSource> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('画像の読み込みに失敗しました（未対応形式の可能性があります）'));
      el.src = objectUrl;
    });
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (width <= 0 || height <= 0) {
      throw new Error('画像のサイズを取得できませんでした');
    }
    return {
      width,
      height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      release: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    } catch {
      resolve(null);
    }
  });
}

async function renderAndCompressSource(
  source: DecodedImageSource,
  options: CompressImageOptions
): Promise<CompressedImageResult | null> {
  const srcW = Math.max(1, source.width);
  const srcH = Math.max(1, source.height);
  const longest = Math.max(srcW, srcH);
  const scale = longest > options.maxEdge ? options.maxEdge / longest : 1;
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    source.draw(ctx, targetW, targetH);

    const webpBlob = await canvasToBlob(canvas, 'image/webp', options.quality);
    if (webpBlob && webpBlob.type === 'image/webp' && webpBlob.size > 0) {
      return {
        blob: webpBlob,
        mimeType: 'image/webp',
        width: targetW,
        height: targetH,
      };
    }

    const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', options.quality);
    if (jpegBlob && jpegBlob.size > 0) {
      return {
        blob: jpegBlob,
        mimeType: jpegBlob.type || 'image/jpeg',
        width: targetW,
        height: targetH,
      };
    }
    return null;
  } finally {
    // iOS Safari の Canvas メモリ上限対策（複数枚連続圧縮時の0バイト/真っ白化を防止）
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * 選択された画像ファイルを指定の長辺サイズ・画質へリサイズ＆圧縮する
 * WebP を優先し、非対応環境では JPEG にフォールバックする
 */
export async function compressImageFile(
  file: File,
  options: CompressImageOptions
): Promise<CompressedImageResult> {
  if (!isImageFileCandidate(file)) {
    throw new Error('画像ファイルを選択してください');
  }
  if (file.size === 0) {
    throw new Error('空の画像ファイルは追加できません');
  }

  let fallbackWidth = 0;
  let fallbackHeight = 0;

  // 1. createImageBitmap 経路を優先し、失敗・0バイト時は HTMLImageElement へフォールバック
  const bitmapSource = await loadImageViaBitmap(file);
  if (bitmapSource) {
    fallbackWidth = bitmapSource.width;
    fallbackHeight = bitmapSource.height;
    try {
      const result = await renderAndCompressSource(bitmapSource, options);
      if (result) return result;
    } finally {
      bitmapSource.release();
    }
  }

  // 2. HTMLImageElement 経路でデコード＆圧縮
  const elementSource = await loadImageViaElement(file);
  fallbackWidth = elementSource.width;
  fallbackHeight = elementSource.height;
  try {
    const result = await renderAndCompressSource(elementSource, options);
    if (result) return result;
  } finally {
    elementSource.release();
  }

  // 3. Canvas 圧縮のみ失敗した場合でも、標準画像かつ5MB以下なら元画像を安全に保持
  const normalizedMime = (file.type ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  if (
    DIRECT_DISPLAY_MIME_TYPES.has(normalizedMime) &&
    file.size > 0 &&
    file.size <= FALLBACK_DIRECT_MAX_BYTES
  ) {
    return {
      blob: file,
      mimeType: normalizedMime,
      width: fallbackWidth,
      height: fallbackHeight,
    };
  }

  throw new Error('画像の圧縮処理に失敗しました');
}
