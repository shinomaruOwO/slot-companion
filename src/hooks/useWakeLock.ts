import { useEffect, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: 'release', listener: () => void) => void;
  removeEventListener: (type: 'release', listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

export function isWakeLockSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & NavigatorWithWakeLock;
  return typeof nav.wakeLock?.request === 'function';
}

/**
 * 実戦中など長時間画面を見ながら操作する場面で、画面消灯を抑止する Wake Lock フック。
 * タブ復帰時に自動再取得し、アンマウントまたは無効化時に確実に解放する。
 */
export function useWakeLock(enabled: boolean): { supported: boolean; active: boolean } {
  const supported = isWakeLockSupported();
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!enabled || !supported) {
      setActive(false);
      return;
    }

    let disposed = false;
    let sentinel: WakeLockSentinelLike | null = null;

    const handleRelease = () => {
      if (!disposed) setActive(false);
    };

    const requestLock = async () => {
      if (disposed || document.visibilityState !== 'visible') return;
      if (sentinel && !sentinel.released) return;
      try {
        const nav = navigator as Navigator & NavigatorWithWakeLock;
        const acquired = await nav.wakeLock?.request('screen');
        if (!acquired) return;
        if (disposed) {
          void acquired.release().catch(() => {});
          return;
        }
        sentinel = acquired;
        acquired.addEventListener('release', handleRelease);
        setActive(true);
      } catch {
        // 省電力モード・iOS制限・ユーザー拒否時は静かにフォールバック
        if (!disposed) setActive(false);
      }
    };

    void requestLock();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void requestLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (sentinel) {
        sentinel.removeEventListener('release', handleRelease);
        const current = sentinel;
        sentinel = null;
        if (!current.released) {
          void current.release().catch(() => {});
        }
      }
      setActive(false);
    };
  }, [enabled, supported]);

  return { supported, active };
}
