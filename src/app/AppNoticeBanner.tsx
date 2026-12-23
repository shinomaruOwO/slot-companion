import type { CatalogAnnouncement, NewsletterIssue } from '../db/catalogNews';
import { LATEST_CHANGELOG_VERSION } from '../data/changelogMeta';

interface AppNoticeBannerProps {
  showAppUpdate: boolean;
  updatingApp: boolean;
  onApplyAppUpdate: () => void;
  onDismissAppUpdate: () => void;
  showWhatsNew: boolean;
  onOpenWhatsNew: () => void;
  onDismissWhatsNew: () => void;
  showNewsletter: boolean;
  latestNewsletter: NewsletterIssue | null;
  onOpenNewsletter: () => void;
  onDismissNewsletter: () => void;
  showCatalogAnnouncement: boolean;
  latestCatalogAnnouncement: CatalogAnnouncement | null;
  onOpenCatalogAnnouncement: () => void;
  onDismissCatalogAnnouncement: () => void;
  showBackupReminder: boolean;
  daysSinceBackup: number | null;
  onOpenSettings: () => void;
  onDismissBackupReminder: () => void;
}

/**
 * 画面上部に表示する排他通知バナー（更新 / パッチノート / ニュース / 新台 / バックアップ）
 */
export function AppNoticeBanner({
  showAppUpdate,
  updatingApp,
  onApplyAppUpdate,
  onDismissAppUpdate,
  showWhatsNew,
  onOpenWhatsNew,
  onDismissWhatsNew,
  showNewsletter,
  latestNewsletter,
  onOpenNewsletter,
  onDismissNewsletter,
  showCatalogAnnouncement,
  latestCatalogAnnouncement,
  onOpenCatalogAnnouncement,
  onDismissCatalogAnnouncement,
  showBackupReminder,
  daysSinceBackup,
  onOpenSettings,
  onDismissBackupReminder,
}: AppNoticeBannerProps) {
  if (showAppUpdate) {
    return (
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-jade/35 bg-jade/15 px-3.5 py-2 text-[11px]">
        <span className="truncate font-medium text-chalk">
          新しいバージョンのアプリが配信されています
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={updatingApp}
            onClick={onApplyAppUpdate}
            className="h-9 rounded-[8px] bg-jade px-3 text-[12px] font-bold text-on-brass disabled:opacity-50"
          >
            {updatingApp ? '更新中…' : '今すぐ更新'}
          </button>
          <button
            type="button"
            onClick={onDismissAppUpdate}
            className="hit-44 flex h-8 w-8 items-center justify-center rounded-[6px] text-pewter active:bg-obsidian/40"
            aria-label="閉じる"
          >
            ✕
          </button>
        </div>
      </div>
    );
  }

  if (showWhatsNew) {
    return (
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-brass/35 bg-brass/12 px-3.5 py-2 text-[11px]">
        <span className="truncate font-medium text-chalk">
          <span className="font-num font-bold text-brass">{LATEST_CHANGELOG_VERSION}</span>{' '}
          に更新されました
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenWhatsNew}
            className="h-9 rounded-[8px] bg-brass px-3 text-[12px] font-bold text-on-brass active:bg-brass-pressed"
          >
            パッチノートを見る
          </button>
          <button
            type="button"
            onClick={onDismissWhatsNew}
            className="hit-44 flex h-8 w-8 items-center justify-center rounded-[6px] text-pewter active:bg-obsidian/40"
            aria-label="閉じる"
          >
            ✕
          </button>
        </div>
      </div>
    );
  }

  if (showNewsletter && latestNewsletter) {
    return (
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-brass/35 bg-brass/12 px-3.5 py-2 text-[11px]">
        <span className="truncate font-medium text-chalk">
          パチスロニュース{' '}
          <span className="font-num font-bold text-brass">{latestNewsletter.date}号</span>{' '}
          が届いています
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenNewsletter}
            className="h-9 rounded-[8px] bg-brass px-3 text-[12px] font-bold text-on-brass active:bg-brass-pressed"
          >
            読む
          </button>
          <button
            type="button"
            onClick={onDismissNewsletter}
            className="hit-44 flex h-8 w-8 items-center justify-center rounded-[6px] text-pewter active:bg-obsidian/40"
            aria-label="閉じる"
          >
            ✕
          </button>
        </div>
      </div>
    );
  }

  if (showCatalogAnnouncement && latestCatalogAnnouncement) {
    return (
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-jade/35 bg-jade/12 px-3.5 py-2 text-[11px]">
        <span className="truncate font-medium text-chalk">
          機種一覧に新台{' '}
          <span className="font-num font-bold text-jade">
            {latestCatalogAnnouncement.addedCount}機種
          </span>{' '}
          が追加されました
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenCatalogAnnouncement}
            className="h-9 rounded-[8px] bg-jade px-3 text-[12px] font-bold text-on-brass"
          >
            詳細を見る
          </button>
          <button
            type="button"
            onClick={onDismissCatalogAnnouncement}
            className="hit-44 flex h-8 w-8 items-center justify-center rounded-[6px] text-pewter active:bg-obsidian/40"
            aria-label="閉じる"
          >
            ✕
          </button>
        </div>
      </div>
    );
  }

  if (showBackupReminder) {
    return (
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-brass/30 bg-brass/12 px-3.5 py-2 text-[11px]">
        <span className="truncate text-chalk">
          {daysSinceBackup === null
            ? 'バックアップがまだ未保存です'
            : `前回のバックアップから ${daysSinceBackup}日経過しています`}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenSettings}
            className="h-9 rounded-[8px] bg-brass px-3 text-[12px] font-bold text-on-brass"
          >
            保存する
          </button>
          <button
            type="button"
            onClick={onDismissBackupReminder}
            className="hit-44 flex h-8 w-8 items-center justify-center rounded-[6px] text-pewter active:bg-obsidian/40"
            aria-label="閉じる"
          >
            ✕
          </button>
        </div>
      </div>
    );
  }

  return null;
}
