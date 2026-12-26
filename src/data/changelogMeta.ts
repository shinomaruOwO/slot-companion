import { readStorageItem, writeStorageItem } from '../db/storage';
import { STORAGE_KEYS } from '../db/storageKeys';

/**
 * 最新パッチノートのバージョン番号・タイトル（changelog.ts の CHANGELOG[0] と一致させる）
 */
export const LATEST_CHANGELOG_VERSION = 'v5.2.2';
export const LATEST_CHANGELOG_TITLE =
  '思い出ギャラリーの写真表示・並び順不具合を修正し、写真追加・タグ選択・同期の安定性を改善';

/**
 * 最後に確認したパッチノートのバージョンを取得
 */
export function getLastSeenChangelogVersion(): string | null {
  return readStorageItem(STORAGE_KEYS.LAST_SEEN_CHANGELOG_VERSION);
}

/**
 * 指定バージョン（省略時は最新）のパッチノートを既読として記録
 */
export function markChangelogSeen(version: string = LATEST_CHANGELOG_VERSION): void {
  writeStorageItem(STORAGE_KEYS.LAST_SEEN_CHANGELOG_VERSION, version);
}

/**
 * 最新バージョンのパッチノートが未読かどうかを判定
 */
export function hasUnreadChangelog(): boolean {
  return getLastSeenChangelogVersion() !== LATEST_CHANGELOG_VERSION;
}
