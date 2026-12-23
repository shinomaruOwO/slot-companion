/**
 * 安全な localStorage アクセスヘルパー（SSR / プライベートブラウズ / 容量超過時の例外を吸収）
 */
export function readStorageItem(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorageItem(key: string, value: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, value);
  } catch {
    // 容量超過やアクセス制限時は無視
  }
}

export function removeStorageItem(key: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(key);
  } catch {
    // 無視
  }
}
