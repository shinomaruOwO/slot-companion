import { useEffect, useState } from 'react';
import { Newspaper, Sparkles } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import {
  getCatalogCategoryLabel,
  markCatalogAnnouncementSeen,
  markNewsletterSeen,
  type CatalogAnnouncement,
  type NewsletterCategory,
  type NewsletterIssue,
} from '../db/presetCatalog';

interface CatalogAnnouncementSheetProps {
  open: boolean;
  announcements: readonly CatalogAnnouncement[];
  newsletters?: readonly NewsletterIssue[];
  initialTab?: 'news' | 'catalog';
  onClose: () => void;
  onOpenMyList?: () => void;
}

const NEWS_CATEGORY_META: Record<NewsletterCategory, { label: string; badgeClass: string }> = {
  analysis: {
    label: '解析速報',
    badgeClass: 'border-brass/40 bg-brass/15 text-brass',
  },
  new_machine: {
    label: '新台情報',
    badgeClass: 'border-jade/40 bg-jade/15 text-jade',
  },
  topic: {
    label: 'トピック',
    badgeClass: 'border-saturday/40 bg-saturday/15 text-saturday',
  },
};

export function CatalogAnnouncementSheet({
  open,
  announcements,
  newsletters = [],
  initialTab,
  onClose,
  onOpenMyList,
}: CatalogAnnouncementSheetProps) {
  const hasNews = newsletters.length > 0;
  const hasCatalog = announcements.length > 0;
  const [activeTab, setActiveTab] = useState<'news' | 'catalog'>(
    initialTab ?? (hasNews ? 'news' : 'catalog')
  );

  useEffect(() => {
    if (!open) return;
    if (initialTab) {
      setActiveTab(initialTab);
    } else {
      setActiveTab(hasNews ? 'news' : 'catalog');
    }
  }, [open, initialTab, hasNews]);

  const latestAnnouncement = announcements[0];
  const latestNewsletter = newsletters[0];

  useEffect(() => {
    if (!open) return;
    if (latestAnnouncement) {
      markCatalogAnnouncementSeen(latestAnnouncement.id);
    }
    if (latestNewsletter) {
      markNewsletterSeen(latestNewsletter.id);
    }
  }, [open, latestAnnouncement, latestNewsletter]);

  const sheetTitle =
    activeTab === 'news' && hasNews ? 'スロログ 解析ニュース' : '新台追加のお知らせ';
  const sheetSubtitle =
    activeTab === 'news' && latestNewsletter
      ? `${latestNewsletter.date} 号`
      : latestAnnouncement
        ? `最新更新 ${latestAnnouncement.date}（+${latestAnnouncement.addedCount}機種）`
        : 'カタログ・解析更新情報';

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={sheetTitle}
      subtitle={sheetSubtitle}
      footer={
        <div className="flex gap-2">
          {onOpenMyList && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMyList();
              }}
              className="flex h-11 flex-1 items-center justify-center rounded-[8px] border border-brass/50 bg-brass/12 text-[13px] font-bold text-brass transition-colors active:bg-brass/20"
            >
              マイリストを開く
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 flex-1 items-center justify-center rounded-[8px] bg-brass text-[13px] font-bold text-on-brass transition-colors active:bg-brass-pressed"
          >
            閉じる
          </button>
        </div>
      }
    >
      <div className="space-y-3 pb-1">
        {hasNews && hasCatalog && (
          <div className="grid grid-cols-2 gap-1.5 rounded-[9px] border border-hairline bg-obsidian p-1">
            <button
              type="button"
              onClick={() => setActiveTab('news')}
              className={`flex h-8 items-center justify-center gap-1.5 rounded-[7px] text-[12px] font-bold transition-colors ${
                activeTab === 'news' ? 'bg-panel text-brass' : 'text-pewter active:text-chalk'
              }`}
            >
              <Newspaper className="h-3.5 w-3.5" />
              <span>解析ニュース</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className={`flex h-8 items-center justify-center gap-1.5 rounded-[7px] text-[12px] font-bold transition-colors ${
                activeTab === 'catalog' ? 'bg-panel text-jade' : 'text-pewter active:text-chalk'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>新台追加履歴</span>
            </button>
          </div>
        )}

        {activeTab === 'news' && hasNews ? (
          <div className="space-y-3">
            {newsletters.map((issue, idx) => (
              <article
                key={issue.id}
                className={`rounded-[10px] border p-3 ${
                  idx === 0 ? 'border-brass/40 bg-brass/8' : 'border-hairline bg-obsidian/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {idx === 0 && (
                      <span className="rounded-[4px] bg-brass px-1.5 py-0.5 text-[10px] font-bold text-on-brass">
                        NEW
                      </span>
                    )}
                    <span className="font-num text-[11.5px] font-bold text-pewter">
                      {issue.date}
                    </span>
                  </div>
                </div>
                <h3 className="mt-1.5 text-[13.5px] font-bold leading-snug text-chalk">
                  {issue.title}
                </h3>
                {issue.summary && (
                  <p className="mt-1 text-[12px] leading-relaxed text-chalk/85">
                    {issue.summary}
                  </p>
                )}

                <div className="mt-3 space-y-2.5">
                  {issue.sections.map((sec) => {
                    const meta = NEWS_CATEGORY_META[sec.category] ?? NEWS_CATEGORY_META.topic;
                    return (
                      <div
                        key={`${issue.id}-${sec.title}`}
                        className="rounded-[8px] border border-hairline/80 bg-panel/80 p-2.5"
                      >
                        <div className="mb-1.5 flex items-center gap-1.5">
                          <span
                            className={`rounded-[4px] border px-1.5 py-0.5 text-[9.5px] font-bold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          <span className="text-[11.5px] font-bold text-chalk">{sec.title}</span>
                        </div>
                        <ul className="space-y-2">
                          {sec.items.map((item) => (
                            <li
                              key={`${sec.title}-${item.headline}`}
                              className="border-t border-hairline/60 pt-1.5 first:border-t-0 first:pt-0"
                            >
                              <div className="text-[12px] font-semibold text-chalk">
                                {item.headline}
                              </div>
                              <div className="mt-0.5 text-[11.5px] leading-relaxed text-pewter">
                                {item.detail}
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {announcements.map((ann, idx) => (
              <section
                key={ann.id}
                className={`rounded-[10px] border p-3 ${
                  idx === 0 ? 'border-brass/40 bg-brass/8' : 'border-hairline bg-slate/40'
                }`}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {idx === 0 && (
                      <span className="rounded-[4px] bg-brass px-1.5 py-0.5 text-[10px] font-bold text-on-brass">
                        NEW
                      </span>
                    )}
                    <span className="font-num text-[12px] font-bold text-chalk">{ann.date}</span>
                  </div>
                  <span className="text-[11px] font-medium text-pewter">
                    新台 {ann.addedCount}機種を追加
                  </span>
                </div>

                <ul className="space-y-1.5">
                  {ann.machines.map((m) => (
                    <li
                      key={`${ann.id}-${m.catalogId || m.name}`}
                      className="rounded-[7px] border border-hairline/70 bg-obsidian/70 px-2.5 py-2"
                    >
                      <div className="text-[12px] font-semibold text-chalk">{m.name}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-pewter">
                        <span className="text-brass">{getCatalogCategoryLabel(m.category)}</span>
                        {m.maker && <span>{m.maker}</span>}
                        {m.releaseMonth && <span className="font-num">{m.releaseMonth}導入</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
