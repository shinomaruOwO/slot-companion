import { loadRepoSyncConfig, saveRepoSyncConfig } from './cloudSyncState';
import type { MediaAssetMeta } from './types';

export const FETCH_TIMEOUT_MS = 15000;
export const FETCH_MEDIA_TIMEOUT_MS = 30000;

export async function fetchWithTimeout(
  input: string,
  init: RequestInit,
  timeoutMs = FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`通信がタイムアウトしました（${Math.round(timeoutMs / 1000)}秒）`);
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export function parseRepoSlug(repo: string): { owner: string; name: string } | null {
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

export function normalizeRepoPath(filePath: string): string {
  return filePath
    .trim()
    .replace(/\\/g, '/')
    .replace(/\/+/g, '/')
    .replace(/^\/+|\/+$/g, '');
}

export function encodePathSegments(filePath: string): string {
  return normalizeRepoPath(filePath)
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

export function resolveMediaDir(filePath: string): string {
  const normalized = normalizeRepoPath(filePath);
  const slashIndex = normalized.lastIndexOf('/');
  if (slashIndex > 0) {
    return `${normalized.slice(0, slashIndex)}/media`;
  }
  return 'media';
}

export function mediaExtFromMimeType(mimeType: string): string {
  const normalized = mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (normalized === 'image/webp') return 'webp';
  if (normalized === 'image/png') return 'png';
  if (normalized === 'image/gif') return 'gif';
  return 'jpg';
}

export function buildRemoteMediaPath(
  filePath: string,
  asset: Pick<MediaAssetMeta, 'id' | 'mimeType' | 'createdAt'>
): string {
  const dir = resolveMediaDir(filePath);
  const ts = Number.isFinite(asset.createdAt) ? asset.createdAt : Date.now();
  const ym = new Date(ts).toISOString().slice(0, 7);
  const safeId = asset.id.replace(/[^a-zA-Z0-9_-]/g, '_') || 'asset';
  const ext = mediaExtFromMimeType(asset.mimeType);
  return `${dir}/${ym}/${safeId}.${ext}`;
}

export function buildGitHubFolderUrl(repo: string, branch: string, dirPath: string): string | null {
  const slug = parseRepoSlug(repo);
  if (!slug) return null;
  const trimmedBranch = branch.trim() || 'main';
  const encodedDir = encodePathSegments(dirPath);
  const base = `https://github.com/${encodeURIComponent(slug.owner)}/${encodeURIComponent(
    slug.name
  )}/tree/${encodeURIComponent(trimmedBranch)}`;
  return encodedDir ? `${base}/${encodedDir}` : base;
}

export function githubHeaders(token: string): HeadersInit {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

export function captureTokenExpirationHeader(res: Response): void {
  const raw = res.headers.get('github-authentication-token-expiration');
  if (!raw) return;
  const trimmed = raw.trim();
  if (!trimmed) return;
  const latest = loadRepoSyncConfig();
  if (latest.tokenExpiresAt !== trimmed) {
    saveRepoSyncConfig({ ...latest, tokenExpiresAt: trimmed });
  }
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x4000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const cleaned = base64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeUtf8ToBase64(text: string): string {
  return bytesToBase64(new TextEncoder().encode(text));
}

export function decodeBase64ToUtf8(base64: string): string {
  return new TextDecoder('utf-8').decode(base64ToBytes(base64));
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  return bytesToBase64(new Uint8Array(buffer));
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const bytes = base64ToBytes(base64);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: mimeType || 'application/octet-stream' });
}

async function formatApiErrorDetail(res: Response): Promise<string> {
  let detail = `HTTP ${res.status}`;
  try {
    const errJson = (await res.json()) as { message?: string };
    if (errJson?.message) detail = `${errJson.message} (${res.status})`;
  } catch {
    // 無視
  }
  return detail;
}

export interface GitTreeEntry {
  path: string;
  mode: '100644';
  type: 'blob';
  sha: string | null;
}

export async function createGitBlob(
  owner: string,
  name: string,
  token: string,
  content: string,
  encoding: 'utf-8' | 'base64',
  timeoutMs = FETCH_MEDIA_TIMEOUT_MS
): Promise<{ ok: true; sha: string } | { ok: false; error: string }> {
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    name
  )}/git/blobs`;
  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: githubHeaders(token),
      body: JSON.stringify({ content, encoding }),
    },
    timeoutMs
  );
  captureTokenExpirationHeader(res);
  if (!res.ok) {
    const detail = await formatApiErrorDetail(res);
    return { ok: false, error: `GitHub Blob送信エラー: ${detail}` };
  }
  const json = (await res.json()) as { sha?: string };
  if (!json.sha) {
    return { ok: false, error: 'GitHub BlobのSHAを取得できませんでした' };
  }
  return { ok: true, sha: json.sha };
}

export async function fetchGitBlobBase64(
  owner: string,
  name: string,
  token: string,
  sha: string
): Promise<{ ok: true; content: string } | { ok: false; status: number; error: string }> {
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    name
  )}/git/blobs/${encodeURIComponent(sha)}`;
  const res = await fetchWithTimeout(
    url,
    {
      method: 'GET',
      headers: githubHeaders(token),
      cache: 'no-store',
    },
    FETCH_MEDIA_TIMEOUT_MS
  );
  captureTokenExpirationHeader(res);
  if (!res.ok) {
    const detail = await formatApiErrorDetail(res);
    return { ok: false, status: res.status, error: `GitHub Blob取得エラー: ${detail}` };
  }
  const json = (await res.json()) as { content?: string; encoding?: string };
  if (typeof json.content !== 'string' || !json.content.trim()) {
    return { ok: false, status: res.status, error: 'リモートデータの中身が空でした' };
  }
  return { ok: true, content: json.content };
}

export async function fetchContentsFileBase64(
  owner: string,
  name: string,
  branch: string,
  filePath: string,
  token: string
): Promise<
  | { ok: true; exists: false }
  | { ok: true; exists: true; sha: string; content: string }
  | { ok: false; status: number; error: string }
> {
  const encodedPath = encodePathSegments(filePath);
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    name
  )}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`;
  const res = await fetchWithTimeout(
    url,
    {
      method: 'GET',
      headers: githubHeaders(token),
      cache: 'no-store',
    },
    FETCH_MEDIA_TIMEOUT_MS
  );
  captureTokenExpirationHeader(res);

  if (res.status === 404) {
    return { ok: true, exists: false };
  }
  if (!res.ok) {
    const detail = await formatApiErrorDetail(res);
    return { ok: false, status: res.status, error: `GitHub取得エラー: ${detail}` };
  }

  const data = (await res.json()) as {
    sha?: string;
    content?: string;
    encoding?: string;
  };
  if (!data.sha) {
    return { ok: false, status: res.status, error: 'リモートファイルのSHAを取得できませんでした' };
  }

  if (typeof data.content === 'string' && data.content.trim()) {
    return { ok: true, exists: true, sha: data.sha, content: data.content };
  }

  // 1MB超ファイル対応：Git Blobs APIから直接取得
  const blobRes = await fetchGitBlobBase64(owner, name, token, data.sha);
  if (!blobRes.ok) {
    return { ok: false, status: blobRes.status, error: blobRes.error };
  }
  return { ok: true, exists: true, sha: data.sha, content: blobRes.content };
}

export async function getBranchHeadCommit(
  owner: string,
  name: string,
  branch: string,
  token: string
): Promise<
  | { ok: true; exists: false }
  | { ok: true; exists: true; commitSha: string }
  | { ok: false; error: string }
> {
  const encodedBranch = encodePathSegments(branch);
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    name
  )}/git/ref/heads/${encodedBranch}`;
  const res = await fetchWithTimeout(url, {
    method: 'GET',
    headers: githubHeaders(token),
    cache: 'no-store',
  });
  captureTokenExpirationHeader(res);
  if (res.status === 404 || res.status === 409) {
    return { ok: true, exists: false };
  }
  if (!res.ok) {
    const detail = await formatApiErrorDetail(res);
    return { ok: false, error: `GitHubブランチ参照エラー: ${detail}` };
  }
  const json = (await res.json()) as { object?: { sha?: string } };
  const commitSha = json.object?.sha;
  if (!commitSha) {
    return { ok: false, error: 'ブランチの最新コミットSHAを取得できませんでした' };
  }
  return { ok: true, exists: true, commitSha };
}

export async function getCommitTreeSha(
  owner: string,
  name: string,
  commitSha: string,
  token: string
): Promise<{ ok: true; treeSha: string } | { ok: false; error: string }> {
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    name
  )}/git/commits/${encodeURIComponent(commitSha)}`;
  const res = await fetchWithTimeout(url, {
    method: 'GET',
    headers: githubHeaders(token),
    cache: 'no-store',
  });
  captureTokenExpirationHeader(res);
  if (!res.ok) {
    const detail = await formatApiErrorDetail(res);
    return { ok: false, error: `GitHubコミット取得エラー: ${detail}` };
  }
  const json = (await res.json()) as { tree?: { sha?: string } };
  const treeSha = json.tree?.sha;
  if (!treeSha) {
    return { ok: false, error: 'コミットのTree SHAを取得できませんでした' };
  }
  return { ok: true, treeSha };
}

export async function listTreeBlobPaths(
  owner: string,
  name: string,
  treeSha: string,
  token: string
): Promise<{ ok: true; paths: Set<string>; truncated: boolean } | { ok: false; error: string }> {
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    name
  )}/git/trees/${encodeURIComponent(treeSha)}?recursive=1`;
  const res = await fetchWithTimeout(url, {
    method: 'GET',
    headers: githubHeaders(token),
    cache: 'no-store',
  });
  captureTokenExpirationHeader(res);
  if (!res.ok) {
    const detail = await formatApiErrorDetail(res);
    return { ok: false, error: `GitHubツリー一覧取得エラー: ${detail}` };
  }
  const json = (await res.json()) as {
    tree?: Array<{ path?: string; type?: string }>;
    truncated?: boolean;
  };
  const paths = new Set<string>();
  for (const item of json.tree ?? []) {
    if (item.type === 'blob' && typeof item.path === 'string' && item.path) {
      paths.add(item.path);
    }
  }
  return { ok: true, paths, truncated: Boolean(json.truncated) };
}

export async function createGitTree(
  owner: string,
  name: string,
  token: string,
  baseTreeSha: string,
  entries: GitTreeEntry[]
): Promise<{ ok: true; treeSha: string } | { ok: false; error: string }> {
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    name
  )}/git/trees`;
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: githubHeaders(token),
    body: JSON.stringify({
      base_tree: baseTreeSha,
      tree: entries.map((entry) => ({
        path: normalizeRepoPath(entry.path),
        mode: entry.mode,
        type: entry.type,
        sha: entry.sha,
      })),
    }),
  });
  captureTokenExpirationHeader(res);
  if (!res.ok) {
    const detail = await formatApiErrorDetail(res);
    return { ok: false, error: `GitHubツリー作成エラー: ${detail}` };
  }
  const json = (await res.json()) as { sha?: string };
  if (!json.sha) {
    return { ok: false, error: '作成したTree SHAを取得できませんでした' };
  }
  return { ok: true, treeSha: json.sha };
}

export async function createGitCommit(
  owner: string,
  name: string,
  token: string,
  message: string,
  treeSha: string,
  parentSha: string
): Promise<{ ok: true; commitSha: string } | { ok: false; error: string }> {
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    name
  )}/git/commits`;
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: githubHeaders(token),
    body: JSON.stringify({
      message,
      tree: treeSha,
      parents: [parentSha],
    }),
  });
  captureTokenExpirationHeader(res);
  if (!res.ok) {
    const detail = await formatApiErrorDetail(res);
    return { ok: false, error: `GitHubコミット作成エラー: ${detail}` };
  }
  const json = (await res.json()) as { sha?: string };
  if (!json.sha) {
    return { ok: false, error: '作成したコミットSHAを取得できませんでした' };
  }
  return { ok: true, commitSha: json.sha };
}

export async function updateBranchRef(
  owner: string,
  name: string,
  branch: string,
  token: string,
  commitSha: string
): Promise<{ ok: true } | { ok: false; conflict: boolean; error: string }> {
  const encodedBranch = encodePathSegments(branch);
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    name
  )}/git/refs/heads/${encodedBranch}`;
  const res = await fetchWithTimeout(url, {
    method: 'PATCH',
    headers: githubHeaders(token),
    body: JSON.stringify({ sha: commitSha, force: false }),
  });
  captureTokenExpirationHeader(res);
  if (res.status === 409 || res.status === 422) {
    return { ok: false, conflict: true, error: '他端末と更新が競合しました' };
  }
  if (!res.ok) {
    const detail = await formatApiErrorDetail(res);
    return { ok: false, conflict: false, error: `GitHubブランチ更新エラー: ${detail}` };
  }
  return { ok: true };
}
