/**
 * アプリ全体で使用する localStorage キーの一元管理
 */
export const STORAGE_KEYS = {
  TOP_INSET_EXTRA: 'slot-companion:top-inset-extra',
  THEME_PREF: 'slot-companion:theme-pref',
  HOME_VIEW_MODE: 'slot-companion:home-view-mode',
  COUNTER_VIEW_MODE: 'slot-companion:counter-view-mode',
  LAST_BACKUP_AT: 'slot-companion:last-backup-at',
  BACKUP_REMINDER_DAYS: 'slot-companion:backup-reminder-days',
  GITHUB_REPO_SYNC_CONFIG: 'slot-companion:github-repo-sync-config',
  SYNC_TOMBSTONES: 'slot-companion:sync-tombstones',
  LAST_SEEN_CHANGELOG_VERSION: 'slot-companion:last-seen-changelog-version',
  SHOW_WHATS_NEW_BANNER: 'slot-companion:show-whats-new-banner',
  LAST_SEEN_CATALOG_ANNOUNCEMENT_ID: 'slot-companion:last-seen-catalog-announcement-id',
  LAST_SEEN_NEWSLETTER_ID: 'slot-companion:last-seen-newsletter-id',
  MACHINE_INFO_SITE: 'slot-companion:machine-info-site',
  MACHINE_INFO_OPEN_MODE: 'slot-companion:machine-info-open-mode',
  VISIT_PREFECTURE_FILTER: 'slot-companion:visit-prefecture-filter',
  VISIT_SCHEDULE_CACHE: 'slot-companion:visit-schedule-cache',
  MY_ACTIVITY_AREAS: 'slot-companion:my-activity-areas',
  MY_NICKNAME: 'slot-companion:my-nickname',
  MIGRATED_MYLIST_FAVORITES_V1: 'slot-companion:migrated-mylist-favorites-v1',
  DIAGNOSTIC_LOGS: 'slot-companion:diagnostic-logs',
  FINISH_DETAILS_USED: 'slot-companion:finish-details-used',
  KEEP_SCREEN_AWAKE: 'slot-companion:keep-screen-awake',
} as const;
