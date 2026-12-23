const DEFAULT_FETCH_TIMEOUT_MS = 10000;

export function resolveStaticAssetUrl(relativePath: string, bustCache = false): string {
  const base =
    typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = relativePath.replace(/^\/+/, '');
  return bustCache ? `${normalizedBase}${cleanPath}?t=${Date.now()}` : `${normalizedBase}${cleanPath}`;
}

export interface FetchStaticJsonOptions {
  bustCache?: boolean;
  cacheMode?: RequestCache;
  timeoutMs?: number;
  errorLabel?: string;
}

/**
 * public/ 配下の静的 JSON をタイムアウト制御付きで安全に取得する共通ヘルパー
 */
export async function fetchStaticJson(
  relativePath: string,
  options: FetchStaticJsonOptions = {}
): Promise<unknown> {
  const {
    bustCache = false,
    cacheMode = bustCache ? 'no-cache' : 'default',
    timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
    errorLabel = 'データ',
  } = options;

  const url = resolveStaticAssetUrl(relativePath, bustCache);
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      cache: cacheMode,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`${errorLabel}の読み込みに失敗しました（HTTP ${res.status}）`);
    }
    return (await res.json()) as unknown;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`${errorLabel}の読み込みがタイムアウトしました`);
    }
    throw err instanceof Error ? err : new Error(`${errorLabel}の読み込みに失敗しました`);
  } finally {
    globalThis.clearTimeout(timer);
  }
}
