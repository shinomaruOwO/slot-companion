let lastUpdateCheckMs = 0;
const watchedRegistrations = new WeakSet<ServiceWorkerRegistration>();
const JUST_UPDATED_UNTIL_KEY = 'slot-companion:pwa-just-updated-until';
const JUST_UPDATED_COOLDOWN_MS = 15000;

function isWithinUpdateCooldown(): boolean {
  try {
    const raw = window.sessionStorage.getItem(JUST_UPDATED_UNTIL_KEY);
    if (!raw) return false;
    const until = Number(raw);
    if (Number.isFinite(until) && Date.now() < until) {
      return true;
    }
    window.sessionStorage.removeItem(JUST_UPDATED_UNTIL_KEY);
  } catch {
    // sessionStorage が使えない環境は無視
  }
  return false;
}

function markJustUpdatedCooldown(): void {
  try {
    window.sessionStorage.setItem(
      JUST_UPDATED_UNTIL_KEY,
      String(Date.now() + JUST_UPDATED_COOLDOWN_MS)
    );
  } catch {
    // 無視
  }
}

function cleanupUpdateQueryParam(): void {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('_upd')) {
      url.searchParams.delete('_upd');
      const cleaned = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(null, '', cleaned || '.');
    }
  } catch {
    // 無視
  }
}

/**
 * PWA の Service Worker 更新を起動時・画面復帰時に監視し、
 * 新バージョンが待機中またはダウンロード完了した際にコールバックを呼ぶ。
 */
export function initPwaUpdateWatcher(onUpdateAvailable: () => void): () => void {
  if (typeof window !== 'undefined') {
    cleanupUpdateQueryParam();
  }
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }

  let disposed = false;

  const notifyIfReady = () => {
    if (disposed || isWithinUpdateCooldown()) return;
    onUpdateAvailable();
  };

  const inspectRegistration = (reg: ServiceWorkerRegistration) => {
    if (reg.waiting && navigator.serviceWorker.controller) {
      notifyIfReady();
    }
    if (watchedRegistrations.has(reg)) return;
    watchedRegistrations.add(reg);
    reg.addEventListener('updatefound', () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          notifyIfReady();
        }
      });
    });
  };

  const checkForUpdate = async (force = false) => {
    if (isWithinUpdateCooldown()) return;
    if (!force && Date.now() - lastUpdateCheckMs < 60000) return;
    lastUpdateCheckMs = Date.now();
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const reg of regs) {
        inspectRegistration(reg);
        await reg.update();
        if (reg.waiting && navigator.serviceWorker.controller) {
          notifyIfReady();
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

export type AppUpdateCheckResult = {
  status: 'update_ready' | 'up_to_date' | 'offline' | 'unsupported';
  error?: string;
};

/**
 * 手動で新しいアプリバージョンの配信有無を確認する（即リロードせず結果だけ返す）。
 */
export async function checkForAppUpdate(): Promise<AppUpdateCheckResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { status: 'offline', error: 'オフラインのため更新を確認できません' };
  }
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return { status: 'unsupported' };
  }

  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    if (regs.length === 0) {
      return { status: 'up_to_date' };
    }
    if (regs.some((reg) => reg.waiting && navigator.serviceWorker.controller)) {
      return { status: 'update_ready' };
    }

    const cleanups: (() => void)[] = [];
    let settled = false;
    const foundPromise = new Promise<boolean>((resolve) => {
      const done = (found: boolean) => {
        if (settled) return;
        settled = true;
        resolve(found);
      };

      for (const reg of regs) {
        const onUpdateFound = () => {
          const installing = reg.installing;
          if (!installing) return;
          const onStateChange = () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              done(true);
            }
          };
          installing.addEventListener('statechange', onStateChange);
          cleanups.push(() => installing.removeEventListener('statechange', onStateChange));
        };
        reg.addEventListener('updatefound', onUpdateFound);
        cleanups.push(() => reg.removeEventListener('updatefound', onUpdateFound));
      }

      const timer = window.setTimeout(() => done(false), 1800);
      cleanups.push(() => window.clearTimeout(timer));
    });

    await Promise.all(
      regs.map(async (reg) => {
        try {
          await reg.update();
        } catch {
          // 個別レジストレーション更新失敗は無視
        }
      })
    );

    if (regs.some((reg) => reg.waiting && navigator.serviceWorker.controller)) {
      for (const fn of cleanups) fn();
      return { status: 'update_ready' };
    }

    const found = await foundPromise;
    for (const fn of cleanups) fn();
    if (found || regs.some((reg) => reg.waiting && navigator.serviceWorker.controller)) {
      return { status: 'update_ready' };
    }
    return { status: 'up_to_date' };
  } catch {
    return { status: 'up_to_date' };
  }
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
      const waitingReg = regs.find((r) => r.waiting);
      if (waitingReg?.waiting) {
        // 待機中の新SWがある場合は SKIP_WAITING で切り替え、controllerchange 発火を追跡する
        const switched = await new Promise<boolean>((resolve) => {
          let done = false;
          const finish = (didSwitch: boolean) => {
            if (done) return;
            done = true;
            resolve(didSwitch);
          };
          navigator.serviceWorker.addEventListener('controllerchange', () => finish(true), {
            once: true,
          });
          waitingReg.waiting?.postMessage({ type: 'SKIP_WAITING' });
          window.setTimeout(() => finish(false), 2500);
        });

        markJustUpdatedCooldown();
        if (switched) {
          window.location.reload();
          return { ok: true };
        }

        // 2500ms 以内に controllerchange が発火しなかった場合は waiting 残留を防ぐため SW 解除＋キャッシュ削除
        await Promise.all(
          regs.map(async (reg) => {
            try {
              await reg.unregister();
            } catch {
              // 無視
            }
          })
        );
      } else {
        // 待機中SWがない手動強制更新時のみ最新チェック
        await Promise.all(
          regs.map(async (reg) => {
            try {
              await reg.update();
            } catch {
              // 無視
            }
          })
        );
        markJustUpdatedCooldown();
      }
    }

    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => !key.includes('google-fonts') && !key.includes('preset-catalog'))
          .map(async (key) => {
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
    markJustUpdatedCooldown();
    window.location.reload();
    return { ok: true };
  }
}
