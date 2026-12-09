let lastUpdateCheckMs = 0;

/**
 * PWA の Service Worker 更新を起動時・画面復帰時に監視し、
 * 新バージョンが待機中またはダウンロード完了した際にコールバックを呼ぶ。
 */
export function initPwaUpdateWatcher(onUpdateAvailable: () => void): () => void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }

  let disposed = false;

  const inspectRegistration = (reg: ServiceWorkerRegistration) => {
    if (reg.waiting && navigator.serviceWorker.controller) {
      if (!disposed) onUpdateAvailable();
    }
    reg.addEventListener('updatefound', () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (
          installing.state === 'installed' &&
          navigator.serviceWorker.controller &&
          !disposed
        ) {
          onUpdateAvailable();
        }
      });
    });
  };

  const checkForUpdate = async (force = false) => {
    if (!force && Date.now() - lastUpdateCheckMs < 60000) return;
    lastUpdateCheckMs = Date.now();
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const reg of regs) {
        inspectRegistration(reg);
        await reg.update();
        if (reg.waiting && navigator.serviceWorker.controller && !disposed) {
          onUpdateAvailable();
        }
      }
    } catch {
      // オフライン時などは無視
    }
  };

  void checkForUpdate(true);

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      void checkForUpdate(false);
    }
  };
  const handleOnline = () => {
    void checkForUpdate(false);
  };

  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('online', handleOnline);

  return () => {
    disposed = true;
    document.removeEventListener('visibilitychange', handleVisibility);
    window.removeEventListener('online', handleOnline);
  };
}

/**
 * アプリを最新バージョンへ強制更新して再読み込みする。
 * Service Worker と Cache Storage（HTML/JS/CSSキャッシュ）のみをクリアするため、
 * IndexedDB（実戦記録・プリセット）や localStorage（GitHub同期設定）は一切消えない。
 */
export async function updateAndReloadApp(): Promise<{ ok: boolean; error?: string }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, error: 'オフラインのため最新版を取得できません' };
  }

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        regs.map(async (reg) => {
          try {
            await reg.unregister();
          } catch {
            // 無視
          }
        })
      );
    }

    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      await Promise.all(
        keys.map(async (key) => {
          try {
            await caches.delete(key);
          } catch {
            // 無視
          }
        })
      );
    }

    // キャッシュを回避して現在URLを再読み込み
    const url = new URL(window.location.href);
    url.searchParams.set('_upd', String(Date.now()));
    window.location.replace(url.toString());
    return { ok: true };
  } catch {
    window.location.reload();
    return { ok: true };
  }
}
