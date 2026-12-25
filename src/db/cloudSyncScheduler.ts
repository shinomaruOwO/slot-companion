import { loadRepoSyncConfig } from './cloudSyncState';

let debounceTimer: number | null = null;

/**
 * データ保存・編集・削除時に3秒デバウンスで自動双方向同期をスケジュール。
 * 初期バンドル軽量化のため、cloudSync 本体は同期実行時のみ動的 import する。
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
    void import('./cloudSync')
      .then(({ syncWithGitHubRepo }) => syncWithGitHubRepo('save'))
      .catch(() => {
        // バックグラウンド自動同期の読込エラーはサイレント無視
      });
  }, 3000);
}
