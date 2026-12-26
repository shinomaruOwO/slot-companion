import { useEffect, useRef, useState } from 'react';

interface MediaAssetImageProps {
  src: string;
  alt: string;
  className?: string;
  onError?: () => void;
}

/**
 * ローカル ObjectURL（blob:）向けの安定した画像表示コンポーネント
 * - 既にブラウザ側でデコード済みの場合は即座に可視化する（onLoad 取りこぼし防止）
 * - loading="lazy" を付けないことで iOS Safari の遅延不発・グレー固着を防ぐ
 * - 読み込みエラー時は必ず onError を呼び出し、破損キャッシュ修復・再試行UIへ引き継ぐ
 */
export function MediaAssetImage({ src, alt, className = '', onError }: MediaAssetImageProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const isLoaded = loadedSrc === src;

  useEffect(() => {
    const el = imgRef.current;
    if (el?.complete && el.naturalWidth > 0) {
      setLoadedSrc(src);
    }
  }, [src]);

  return (
    <>
      {!isLoaded && <div aria-hidden="true" className="skeleton-shimmer absolute inset-0" />}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        decoding="async"
        onLoad={() => setLoadedSrc(src)}
        onError={() => onError?.()}
        className={`${className} ${isLoaded ? 'img-fade-in opacity-100' : 'opacity-0'}`}
      />
    </>
  );
}
