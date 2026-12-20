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

async function loadImageSource(
  file: File
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; release: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        release: () => bitmap.close(),
      };
    } catch {
      // createImageBitmap が失敗した場合は HTMLImageElement フォールバックへ
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('画像の読み込みに失敗しました'));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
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
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * 選択された画像ファイルを指定の長辺サイズ・画質へリサイズ＆圧縮する
 * WebP を優先し、非対応環境では JPEG にフォールバックする
 */
export async function compressImageFile(
  file: File,
  options: CompressImageOptions
): Promise<CompressedImageResult> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('画像ファイルを選択してください');
  }

  const source = await loadImageSource(file);
  try {
    const srcW = Math.max(1, source.width);
    const srcH = Math.max(1, source.height);
    const longest = Math.max(srcW, srcH);
    const scale = longest > options.maxEdge ? options.maxEdge / longest : 1;
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('画像の描画コンテキストを取得できませんでした');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    source.draw(ctx, targetW, targetH);

    const webpBlob = await canvasToBlob(canvas, 'image/webp', options.quality);
    if (webpBlob && webpBlob.type === 'image/webp') {
      return {
        blob: webpBlob,
        mimeType: 'image/webp',
        width: targetW,
        height: targetH,
      };
    }

    const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', options.quality);
    if (!jpegBlob) {
      throw new Error('画像の圧縮処理に失敗しました');
    }
    return {
      blob: jpegBlob,
      mimeType: jpegBlob.type || 'image/jpeg',
      width: targetW,
      height: targetH,
    };
  } finally {
    source.release();
  }
}
