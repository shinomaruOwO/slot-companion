import {
  exportBackupPayload,
  importBackupPayload,
  reconcileAndApplyRemotePayload,
  recordLastBackupNow,
  validateBackupJson,
} from './backup';
import { normalizeBackupPayload } from './normalize';
import { recordDiagnostic } from './diagnostics';
import { STORAGE_KEYS } from './storageKeys';
import type { BackupPayload } from './types';

const REPO_SYNC_CONFIG_KEY = STORAGE_KEYS.GITHUB_REPO_SYNC_CONFIG;
const FETCH_TIMEOUT_MS = 15000;

async function fetchWithTimeout(input: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`通信がタイムアウトしました（${Math.round(FETCH_TIMEOUT_MS / 1000)}秒）`);
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export type SyncDirection = 'up' | 'down' | 'both' | 'noop';

export interface GitRepoSyncConfig {
  enabled: boolean;
  repo: string; // 例: username/slot-companion-data
  branch: string; // 例: main または data
  filePath: string; // 例: slot-companion-data.json
  token: string; // Fine-grained PAT (Contents: Read and write)
  autoSync: boolean;
  lastSha: string | null;
  lastSyncedAt: string | null;
  lastDirection: SyncDirection | null;
  lastSummary: string | null;
  lastError: string | null;
  tokenExpiresAt?: string | null;
}

const DEFAULT_CONFIG: GitRepoSyncConfig = {
  enabled: false,
  repo: '',
  branch: 'main',
  filePath: 'slot-companion-data.json',
  token: '',
  autoSync: true,
  lastSha: null,
  lastSyncedAt: null,
  lastDirection: null,
  lastSummary: null,
  lastError: null,
  tokenExpiresAt: null,
};

export function loadRepoSyncConfig(): GitRepoSyncConfig {
  try {
    const raw = window.localStorage.getItem(REPO_SYNC_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw) as Partial<GitRepoSyncConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      repo: typeof parsed.repo === 'string' ? parsed.repo : '',
      branch:
        typeof parsed.branch === 'string' && parsed.branch.trim()
          ? parsed.branch.trim()
          : 'main',
      filePath:
        typeof parsed.filePath === 'string' && parsed.filePath.trim()
          ? parsed.filePath.trim()
          : 'slot-companion-data.json',
      token: typeof parsed.token === 'string' ? parsed.token : '',
      autoSync: parsed.autoSync !== false,
      lastSha: typeof parsed.lastSha === 'string' ? parsed.lastSha : null,
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
      lastDirection: parsed.lastDirection ?? null,
      lastSummary: typeof parsed.lastSummary === 'string' ? parsed.lastSummary : null,
      lastError: typeof parsed.lastError === 'string' ? parsed.lastError : null,
      tokenExpiresAt: typeof parsed.tokenExpiresAt === 'string' ? parsed.tokenExpiresAt : null,
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveRepoSyncConfig(config: GitRepoSyncConfig): void {
  try {
    window.localStorage.setItem(REPO_SYNC_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // 無視
  }
}

function parseRepoSlug(repo: string): { owner: string; name: string } | null {
  const cleaned = repo
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/').filter(Boolean);
  const owner = parts[0];
  const name = parts[1];
  if (parts.length !== 2 || !owner || !name) return null;
  return { owner, name };
}

function encodeUtf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function decodeBase64ToUtf8(base64: string): string {
  const cleaned = base64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function githubHeaders(token: string): HeadersInit {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

function encodePathSegments(filePath: string): string {
  return filePath
    .replace(/^\/+/, '')
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function captureTokenExpirationHeader(res: Response): void {
  const raw = res.headers.get('github-authentication-token-expiration');
  if (!raw) return;
  const trimmed = raw.trim();
  if (!trimmed) return;
  const latest = loadRepoSyncConfig();
  if (latest.tokenExpiresAt !== trimmed) {
    saveRepoSyncConfig({ ...latest, tokenExpiresAt: trimmed });
  }
}

export function getTokenExpirationWarning(
  tokenExpiresAt: string | null | undefined,
  nowMs = Date.now()
): { level: 'expired' | 'soon'; message: string; daysRemaining: number } | null {
  if (!tokenExpiresAt) return null;
  const normalized = tokenExpiresAt.replace(' UTC', 'Z').replace(' ', 'T');
  const expiresMs = Date.parse(normalized);
  if (Number.isNaN(expiresMs)) return null;
  const diffDays = Math.ceil((expiresMs - nowMs) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) {
    return {
      level: 'expired',
      daysRemaining: diffDays,
      message: 'GitHubトークンの有効期限が切れています。新しいトークンを発行して更新してください。',
    };
  }
  if (diffDays <= 14) {
    return {
      level: 'soon',
      daysRemaining: diffDays,
      message: `GitHubトークンの有効期限まで残り約${diffDays}日です。期限前にトークンを更新してください。`,
    };
  }
  return null;
}

async function fetchRemoteFile(
  owner: string,
  name: string,
  branch: string,
  filePath: string,
  token: string
): Promise<
  | { ok: true; exists: false }
  | { ok: true; exists: true; sha: string; payload: BackupPayload }
  | { ok: false; error: string }
> {
  const encodedPath = encodePathSegments(filePath);
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    name
  )}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`;

  const res = await fetchWithTimeout(url, {
    method: 'GET',
    headers: githubHeaders(token),
    cache: 'no-store',
  });
  captureTokenExpirationHeader(res);

  if (res.status === 404) {
    return { ok: true, exists: false };
  }

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errJson = (await res.json()) as { message?: string };
      if (errJson?.message) detail = `${errJson.message} (${res.status})`;
    } catch {
      // 無視
    }
    return { ok: false, error: `GitHub取得エラー: ${detail}` };
  }

  const data = (await res.json()) as {
    sha?: string;
    content?: string;
    encoding?: string;
  };
  if (!data.sha) {
    return { ok: false, error: 'リモートファイルのSHAを取得できませんでした' };
  }

  let rawText = '';
  if (typeof data.content === 'string' && data.content.trim()) {
    rawText = decodeBase64ToUtf8(data.content);
  } else {
    // 1MB超ファイル対応：Git Blobs APIから直接取得
    const blobRes = await fetchWithTimeout(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
        name
      )}/git/blobs/${encodeURIComponent(data.sha)}`,
      {
        method: 'GET',
        headers: githubHeaders(token),
        cache: 'no-store',
      }
    );
    if (!blobRes.ok) {
      return { ok: false, error: `大容量ファイル取得エラー (HTTP ${blobRes.status})` };
    }
    const blobJson = (await blobRes.json()) as { content?: string };
    if (!blobJson.content) {
      return { ok: false, error: 'リモートデータの中身が空でした' };
    }
    rawText = decodeBase64ToUtf8(blobJson.content);
  }

  const validated = validateBackupJson(rawText);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  return {
    ok: true,
    exists: true,
    sha: data.sha,
    payload: validated.payload,
  };
}

async function putRemoteFile(
  owner: string,
  name: string,
  branch: string,
  filePath: string,
  token: string,
  payload: BackupPayload,
  sha: string | undefined,
  commitMessage: string
): Promise<
  | { ok: true; sha: string }
  | { ok: false; conflict: boolean; error: string }
> {
  const encodedPath = encodePathSegments(filePath);
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    name
  )}/contents/${encodedPath}`;

  const body: Record<string, unknown> = {
    message: commitMessage,
    content: encodeUtf8ToBase64(JSON.stringify(payload, null, 2)),
    branch,
  };
  if (sha) body.sha = sha;

  const res = await fetchWithTimeout(url, {
    method: 'PUT',
    headers: githubHeaders(token),
    body: JSON.stringify(body),
  });
  captureTokenExpirationHeader(res);

  if (res.status === 409) {
    return { ok: false, conflict: true, error: '他端末と更新が競合しました' };
  }

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errJson = (await res.json()) as { message?: string };
      if (errJson?.message) detail = `${errJson.message} (${res.status})`;
    } catch {
      // 無視
    }
    return { ok: false, conflict: false, error: `GitHub送信エラー: ${detail}` };
  }

  const json = (await res.json()) as { content?: { sha?: string } };
  return { ok: true, sha: json.content?.sha ?? sha ?? '' };
}

export interface RepoSyncResult {
  ok: boolean;
  skipped?: boolean;
  direction?: SyncDirection;
  pulledCount?: number;
  pushedCount?: number;
  summary?: string;
  error?: string;
}

let inFlight = false;
let pendingSaveSync = false;
let pendingOfflineSync = false;
let onlineListenerAttached = false;
let lastAttemptMs = 0;

function ensureOnlineRetryListener(): void {
  if (onlineListenerAttached || typeof window === 'undefined') return;
  onlineListenerAttached = true;
  window.addEventListener('online', () => {
    if (!pendingOfflineSync) return;
    pendingOfflineSync = false;
    scheduleAutoRepoSync();
  });
}

function patchRepoSyncStatus(
  fallbackConfig: GitRepoSyncConfig,
  patch: Partial<GitRepoSyncConfig>
): void {
  const latest = loadRepoSyncConfig();
  const base = latest.repo || latest.token ? latest : fallbackConfig;
  if (patch.lastError) {
    recordDiagnostic('error', 'sync', patch.lastError);
  }
  saveRepoSyncConfig({
    ...base,
    ...patch,
  });
}

export function clearRepoSyncConfig(): GitRepoSyncConfig {
  const cleared: GitRepoSyncConfig = {
    enabled: false,
    repo: '',
    branch: 'main',
    filePath: 'slot-companion-data.json',
    token: '',
    autoSync: true,
    lastSha: null,
    lastSyncedAt: null,
    lastDirection: null,
    lastSummary: null,
    lastError: null,
  };
  saveRepoSyncConfig(cleared);
  return cleared;
}

function stripActiveForRemote(rawPayload: BackupPayload): BackupPayload {
  const payload = normalizeBackupPayload(rawPayload).payload;
  const activeIds = new Set(
    payload.data.sessions.filter((s) => s.status === 'active').map((s) => s.id)
  );
  if (activeIds.size === 0) return payload;
  return {
    ...payload,
    data: {
      ...payload.data,
      sessions: payload.data.sessions.filter((s) => s.status !== 'active'),
      counterRecords: payload.data.counterRecords.filter((c) => !activeIds.has(c.sessionId)),
    },
  };
}

/**
 * GitHub リポジトリとの双方向自動同期（Pull → レコード単位マージ → 必要時のみPush）
 * 競合（409）発生時は自動で1回再取得・再マージしてリトライする
 */
export async function syncWithGitHubRepo(
  trigger: 'manual' | 'startup' | 'resume' | 'save',
  configInput?: GitRepoSyncConfig
): Promise<RepoSyncResult> {
  const config = configInput ?? loadRepoSyncConfig();

  if (trigger !== 'manual') {
    if (!config.enabled || !config.autoSync) {
      return { ok: true, skipped: true };
    }
    if (trigger === 'resume' && Date.now() - lastAttemptMs < 180000) {
      return { ok: true, skipped: true };
    }
    if (trigger === 'startup' && Date.now() - lastAttemptMs < 30000) {
      return { ok: true, skipped: true };
    }
  }

  const slug = parseRepoSlug(config.repo);
  if (!slug) {
    const err = 'リポジトリは「ユーザー名/リポジトリ名」形式で入力してください';
    if (trigger === 'manual') saveRepoSyncConfig({ ...config, lastError: err });
    return { ok: false, error: err };
  }
  if (!config.token.trim()) {
    const err = 'GitHub Personal Access Token が未入力です';
    if (trigger === 'manual') saveRepoSyncConfig({ ...config, lastError: err });
    return { ok: false, error: err };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (trigger === 'save') {
      pendingOfflineSync = true;
      ensureOnlineRetryListener();
    }
    return { ok: false, skipped: trigger !== 'manual', error: 'オフラインのため同期を保留しました' };
  }
  if (inFlight) {
    if (trigger === 'save') {
      pendingSaveSync = true;
    }
    return { ok: true, skipped: true };
  }

  inFlight = true;
  lastAttemptMs = Date.now();

  try {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const remoteRes = await fetchRemoteFile(
        slug.owner,
        slug.name,
        config.branch,
        config.filePath,
        config.token
      );

      if (!remoteRes.ok) {
        patchRepoSyncStatus(config, { lastError: remoteRes.error });
        return { ok: false, error: remoteRes.error };
      }

      // リモートにファイルがまだ無い場合 → 初回コミット作成（進行中セッションは送信しない）
      if (!remoteRes.exists) {
        const localPayload = await exportBackupPayload();
        const stamp = new Date().toLocaleString('ja-JP');
        const initialRemotePayload = stripActiveForRemote(localPayload);
        const putRes = await putRemoteFile(
          slug.owner,
          slug.name,
          config.branch,
          config.filePath,
          config.token,
          initialRemotePayload,
          undefined,
          `chore(sync): initial backup (${stamp})`
        );
        if (!putRes.ok) {
          if (putRes.conflict && attempt === 0) continue;
          patchRepoSyncStatus(config, { lastError: putRes.error });
          return { ok: false, error: putRes.error };
        }
        const syncedAt = recordLastBackupNow();
        const summary = '初回データをクラウドへ作成しました';
        const autoEnableOnFirst = trigger === 'manual' && !config.lastSyncedAt;
        patchRepoSyncStatus(config, {
          ...(autoEnableOnFirst ? { enabled: true, autoSync: true } : {}),
          lastSha: putRes.sha,
          lastSyncedAt: syncedAt,
          lastDirection: 'up',
          lastSummary: summary,
          lastError: null,
        });
        return { ok: true, direction: 'up', pushedCount: localPayload.data.sessions.length, summary };
      }

      // Dexie トランザクション内で最新ローカルを再読込して原子的に双方向マージ＆適用
      const reconciled = await reconcileAndApplyRemotePayload(remoteRes.payload);

      let finalSha = remoteRes.sha;
      if (reconciled.remoteChanged) {
        const stamp = new Date().toLocaleString('ja-JP');
        const putRes = await putRemoteFile(
          slug.owner,
          slug.name,
          config.branch,
          config.filePath,
          config.token,
          reconciled.remotePayload,
          remoteRes.sha,
          `chore(sync): update data (${stamp})`
        );
        if (!putRes.ok) {
          if (putRes.conflict && attempt === 0) {
            continue;
          }
          patchRepoSyncStatus(config, { lastError: putRes.error });
          return { ok: false, error: putRes.error };
        }
        finalSha = putRes.sha;
      }

      const direction: SyncDirection =
        reconciled.localChanged && reconciled.remoteChanged
          ? 'both'
          : reconciled.localChanged
            ? 'down'
            : reconciled.remoteChanged
              ? 'up'
              : 'noop';

      const summary =
        direction === 'noop'
          ? '最新状態です（差分なし）'
          : direction === 'down'
            ? `リモートから最新データを取り込みました`
            : direction === 'up'
              ? `変更をクラウドへ同期しました`
              : `双方向マージしてクラウドへ同期しました`;

      const syncedAt = recordLastBackupNow();
      const autoEnableOnFirst = trigger === 'manual' && !config.lastSyncedAt;
      patchRepoSyncStatus(config, {
        ...(autoEnableOnFirst ? { enabled: true, autoSync: true } : {}),
        lastSha: finalSha,
        lastSyncedAt: syncedAt,
        lastDirection: direction,
        lastSummary: summary,
        lastError: null,
      });

      return {
        ok: true,
        direction,
        pulledCount: reconciled.pulledCount,
        pushedCount: reconciled.pushedCount,
        summary,
      };
    }

    return { ok: false, error: '競合が解消できませんでした。もう一度同期をお試しください。' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '通信エラーが発生しました';
    const nextErr = `通信エラー: ${msg}`;
    patchRepoSyncStatus(config, { lastError: nextErr });
    return { ok: false, error: nextErr };
  } finally {
    inFlight = false;
    if (pendingSaveSync) {
      pendingSaveSync = false;
      scheduleAutoRepoSync();
    }
  }
}

/**
 * 緊急用：リモートの内容でローカルを完全上書き復元
 */
export async function forcePullFromGitHubRepo(
  configInput?: GitRepoSyncConfig
): Promise<RepoSyncResult> {
  const config = configInput ?? loadRepoSyncConfig();
  const slug = parseRepoSlug(config.repo);
  if (!slug || !config.token.trim()) {
    return { ok: false, error: 'リポジトリとトークンを入力してください' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, error: 'オフラインのためリモートから取得できません' };
  }
  if (inFlight) {
    return { ok: false, error: '別の同期処理が進行中です。少し待ってからお試しください' };
  }

  inFlight = true;
  try {
    const remoteRes = await fetchRemoteFile(
      slug.owner,
      slug.name,
      config.branch,
      config.filePath,
      config.token
    );
    if (!remoteRes.ok) {
      saveRepoSyncConfig({ ...config, lastError: remoteRes.error });
      return { ok: false, error: remoteRes.error };
    }
    if (!remoteRes.exists) {
      return { ok: false, error: 'リモートリポジトリにまだデータファイルが存在しません' };
    }
    await importBackupPayload(remoteRes.payload);
    const syncedAt = recordLastBackupNow();
    const summary = 'リモートの内容で端末データを上書き復元しました';
    saveRepoSyncConfig({
      ...config,
      lastSha: remoteRes.sha,
      lastSyncedAt: syncedAt,
      lastDirection: 'down',
      lastSummary: summary,
      lastError: null,
    });
    return { ok: true, direction: 'down', summary };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '通信エラーが発生しました';
    const nextErr = `通信エラー: ${msg}`;
    saveRepoSyncConfig({ ...config, lastError: nextErr });
    return { ok: false, error: nextErr };
  } finally {
    inFlight = false;
  }
}

/**
 * 緊急用：端末の内容でリモートを強制上書き送信
 */
export async function forcePushToGitHubRepo(
  configInput?: GitRepoSyncConfig
): Promise<RepoSyncResult> {
  const config = configInput ?? loadRepoSyncConfig();
  const slug = parseRepoSlug(config.repo);
  if (!slug || !config.token.trim()) {
    return { ok: false, error: 'リポジトリとトークンを入力してください' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, error: 'オフラインのためリモートへ送信できません' };
  }
  if (inFlight) {
    return { ok: false, error: '別の同期処理が進行中です。少し待ってからお試しください' };
  }

  inFlight = true;
  try {
    const [localPayload, remoteRes] = await Promise.all([
      exportBackupPayload(),
      fetchRemoteFile(slug.owner, slug.name, config.branch, config.filePath, config.token),
    ]);
    if (!remoteRes.ok) {
      saveRepoSyncConfig({ ...config, lastError: remoteRes.error });
      return { ok: false, error: remoteRes.error };
    }
    const stamp = new Date().toLocaleString('ja-JP');
    const putRes = await putRemoteFile(
      slug.owner,
      slug.name,
      config.branch,
      config.filePath,
      config.token,
      stripActiveForRemote(localPayload),
      remoteRes.exists ? remoteRes.sha : undefined,
      `chore(sync): force overwrite from device (${stamp})`
    );
    if (!putRes.ok) {
      saveRepoSyncConfig({ ...config, lastError: putRes.error });
      return { ok: false, error: putRes.error };
    }
    const syncedAt = recordLastBackupNow();
    const summary = '端末データでクラウドを上書き保存しました';
    saveRepoSyncConfig({
      ...config,
      lastSha: putRes.sha,
      lastSyncedAt: syncedAt,
      lastDirection: 'up',
      lastSummary: summary,
      lastError: null,
    });
    return { ok: true, direction: 'up', summary };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '通信エラーが発生しました';
    const nextErr = `通信エラー: ${msg}`;
    saveRepoSyncConfig({ ...config, lastError: nextErr });
    return { ok: false, error: nextErr };
  } finally {
    inFlight = false;
  }
}

let debounceTimer: number | null = null;

/**
 * データ保存・編集・削除時に3秒デバウンスで自動双方向同期をスケジュール
 */
export function scheduleAutoRepoSync(): void {
  if (typeof window === 'undefined') return;
  const config = loadRepoSyncConfig();
  if (!config.enabled || !config.autoSync || !config.repo.trim() || !config.token.trim()) {
    return;
  }
  if (debounceTimer !== null) {
    window.clearTimeout(debounceTimer);
  }
  debounceTimer = window.setTimeout(() => {
    debounceTimer = null;
    void syncWithGitHubRepo('save');
  }, 3000);
}
