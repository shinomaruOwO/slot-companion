import { readStorageItem, writeStorageItem } from './storage';
import { STORAGE_KEYS } from './storageKeys';

const REPO_SYNC_CONFIG_KEY = STORAGE_KEYS.GITHUB_REPO_SYNC_CONFIG;

export type SyncDirection = 'up' | 'down' | 'both' | 'noop';

export interface GitRepoSyncConfig {
  enabled: boolean;
  repo: string; // 例: username/slot-companion-data
  branch: string; // 例: main または data
  filePath: string; // 例: slot-companion-data.json
  token: string; // Fine-grained PAT (Contents: Read and write)
  autoSync: boolean;
  syncPhotos: boolean; // 実戦写真もリポジトリ内の media/ フォルダへ差分同期するか
  lastSha: string | null;
  lastSyncedAt: string | null;
  lastDirection: SyncDirection | null;
  lastSummary: string | null;
  lastError: string | null;
  tokenExpiresAt?: string | null;
}

export const DEFAULT_REPO_SYNC_CONFIG: GitRepoSyncConfig = {
  enabled: false,
  repo: '',
  branch: 'main',
  filePath: 'slot-companion-data.json',
  token: '',
  autoSync: true,
  syncPhotos: true,
  lastSha: null,
  lastSyncedAt: null,
  lastDirection: null,
  lastSummary: null,
  lastError: null,
  tokenExpiresAt: null,
};

export function loadRepoSyncConfig(): GitRepoSyncConfig {
  try {
    const raw = readStorageItem(REPO_SYNC_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_REPO_SYNC_CONFIG };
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
      syncPhotos: parsed.syncPhotos !== false,
      lastSha: typeof parsed.lastSha === 'string' ? parsed.lastSha : null,
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
      lastDirection: parsed.lastDirection ?? null,
      lastSummary: typeof parsed.lastSummary === 'string' ? parsed.lastSummary : null,
      lastError: typeof parsed.lastError === 'string' ? parsed.lastError : null,
      tokenExpiresAt: typeof parsed.tokenExpiresAt === 'string' ? parsed.tokenExpiresAt : null,
    };
  } catch {
    return { ...DEFAULT_REPO_SYNC_CONFIG };
  }
}

export function saveRepoSyncConfig(config: GitRepoSyncConfig): void {
  try {
    writeStorageItem(REPO_SYNC_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // 無視
  }
}
