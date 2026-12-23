import { STORAGE_KEYS } from '../db/storageKeys';

/**
 * 最新パッチノートのバージョン番号（changelog.ts の CHANGELOG[0].version と一致させる）
 */
export const LATEST_CHANGELOG_VERSION = 'v4.4.1';

/**
 * 最後に確認したパッチノートのバージョンを取得
 */
export function getLastSeenChangelogVersion(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEYS.LAST_SEEN_CHANGELOG_VERSION);
  } catch {
    return null;
  }
}

/**
 * 指定バージョン（省略時は最新）のパッチノートを既読として記録
 */
export function markChangelogSeen(version: string = LATEST_CHANGELOG_VERSION): void {
  try {
    localStorage.setItem(STORAGE_KEYS.LAST_SEEN_CHANGELOG_VERSION, version);
  } catch {
    // ストレージ無効時は無視
  }
}

/**
 * 最新バージョンのパッチノートが未読かどうかを判定
 */
export function hasUnreadChangelog(): boolean {
  return getLastSeenChangelogVersion() !== LATEST_CHANGELOG_VERSION;
}
