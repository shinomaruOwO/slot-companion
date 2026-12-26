import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * URL ハッシュ（例: `#/settings/sync`）と連動する軽量サブ画面ナビゲーションフック。
 * スマホのスワイプ戻りやブラウザの「戻る」ボタンで自然に親画面へ戻れる。
 */
export function useHashSubRoute<T extends string>(
  prefix: string,
  allowedSubPages: readonly T[],
  options?: { ignorePrefixes?: readonly string[] }
): {
  subPage: T | null;
  openSubPage: (page: T) => void;
  closeSubPage: () => void;
  resetSubPage: () => void;
} {
  const ignorePrefixes = options?.ignorePrefixes;
  const readFromHash = useCallback((): T | null => {
    if (typeof window === 'undefined') return null;
    const raw = window.location.hash;
    const expectedPrefix = `#/${prefix}/`;
    if (!raw.startsWith(expectedPrefix)) return null;
    const slug = raw.slice(expectedPrefix.length).split('?')[0] ?? '';
    return (allowedSubPages as readonly string[]).includes(slug) ? (slug as T) : null;
  }, [prefix, allowedSubPages]);

  const [subPage, setSubPage] = useState<T | null>(() => readFromHash());
  const pushDepthRef = useRef(0);
  const lastProcessedHashRef = useRef<string>(
    typeof window !== 'undefined' ? window.location.hash : ''
  );

  useEffect(() => {
    const sync = () => {
      const currentHash = window.location.hash;
      if (currentHash === lastProcessedHashRef.current) return;
      if (ignorePrefixes?.some((p) => currentHash.startsWith(`#/${p}/`))) {
        return;
      }
      lastProcessedHashRef.current = currentHash;

      const next = readFromHash();
      setSubPage(next);
      if (next === null) {
        pushDepthRef.current = 0;
      } else if (pushDepthRef.current > 0) {
        pushDepthRef.current = Math.max(0, pushDepthRef.current - 1);
      }
    };
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, [readFromHash, ignorePrefixes]);

  const openSubPage = useCallback(
    (page: T) => {
      setSubPage(page);
      if (typeof window !== 'undefined') {
        const nextHash = `#/${prefix}/${page}`;
        if (window.location.hash !== nextHash) {
          window.history.pushState(null, '', nextHash);
          lastProcessedHashRef.current = nextHash;
          pushDepthRef.current += 1;
        }
      }
    },
    [prefix]
  );

  const closeSubPage = useCallback(() => {
    if (typeof window !== 'undefined') {
      if (pushDepthRef.current > 0) {
        window.history.back();
        return;
      }
      if (window.location.hash.startsWith(`#/${prefix}/`)) {
        const cleanUrl = window.location.pathname + window.location.search;
        window.history.replaceState(null, '', cleanUrl);
        lastProcessedHashRef.current = '';
      }
    }
    setSubPage(null);
  }, [prefix]);

  const resetSubPage = useCallback(() => {
    pushDepthRef.current = 0;
    if (typeof window !== 'undefined' && window.location.hash.startsWith(`#/${prefix}/`)) {
      const cleanUrl = window.location.pathname + window.location.search;
      window.history.replaceState(null, '', cleanUrl);
      lastProcessedHashRef.current = '';
    }
    setSubPage(null);
  }, [prefix]);

  return { subPage, openSubPage, closeSubPage, resetSubPage };
}
