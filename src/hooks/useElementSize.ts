import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * 要素の現在の幅（px）を ResizeObserver で監視するフック。
 * SVG チャートの viewBox をコンテナ実幅と 1:1 に合わせる用途で使用する。
 */
export function useElementWidth<T extends HTMLElement = HTMLDivElement>(
  fallbackWidth = 360
): [RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState<number>(fallbackWidth);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const update = () => {
      const next = Math.round(el.clientWidth);
      if (next > 0) {
        setWidth((prev) => (prev === next ? prev : next));
      }
    };

    update();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }

    const observer = new ResizeObserver(() => {
      update();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return [ref, width];
}
