import { useEffect, useState } from 'react';
import { ChevronDown, ExternalLink, Newspaper, Sparkles } from 'lucide-react';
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
  const [expandedItems, setExpandedItems] = useState<Set<string>>(() => new Set());

  const toggleItem = (key: string) => {
    setExpandedItems((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  useEffect(() => {
    if (!open) return;
    if (initialTab) {
      setActiveTab(initialTab);
    } else {
      setActiveTab(hasNews ? 'news' : 'catalog');
    }
    setExpandedItems(new Set());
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
    activeTab === 'news' && hasNews ? 'パチスロニュース' : '新台追加のお知らせ';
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
              <span>パチスロニュース</span>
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
                        <ul className="divide-y divide-hairline/60">
                          {sec.items.map((item) => {
                            const itemKey = `${issue.id}::${sec.title}::${item.headline}`;
                            const isOpen = expandedItems.has(itemKey);
                            return (
                              <li key={itemKey} className="first:pt-0">
                                <button
                                  type="button"
                                  aria-expanded={isOpen}
                                  onClick={() => toggleItem(itemKey)}
                                  className="flex w-full items-center justify-between gap-2 py-2 text-left transition-colors active:opacity-80"
                                >
                                  <span className="text-[12px] font-semibold leading-snug text-chalk">
                                    {item.headline}
                                  </span>
                                  <ChevronDown
                                    className={`h-4 w-4 shrink-0 text-pewter transition-transform ${
                                      isOpen ? 'rotate-180 text-brass' : ''
                                    }`}
                                  />
                                </button>
                                {isOpen && (
                                  <div className="space-y-2 pb-2 text-[11.5px] leading-relaxed text-pewter">
                                    <p>{item.detail}</p>
                                    {item.paragraphs?.map((p, i) => (
                                      <p key={i}>{p}</p>
                                    ))}
                                    {item.table && (
                                      <div className="overflow-x-auto rounded-[6px] border border-hairline/80">
                                        {item.table.caption && (
                                          <div className="bg-obsidian/70 px-2 py-1 text-[10.5px] font-bold text-chalk">
                                            {item.table.caption}
                                          </div>
                                        )}
                                        <table className="w-full border-collapse text-center text-[11px]">
                                          <thead>
                                            <tr className="bg-obsidian/70 text-brass">
                                              {item.table.headers.map((h, i) => (
                                                <th key={i} className="px-2 py-1 font-bold whitespace-nowrap">
                                                  {h}
                                                </th>
                                              ))}
                                            </tr>
                                          </thead>
                                          <tbody className="font-num text-chalk">
                                            {item.table.rows.map((row, ri) => (
                                              <tr key={ri} className="border-t border-hairline/60">
                                                {row.map((cell, ci) => (
                                                  <td key={ci} className="px-2 py-1 whitespace-nowrap">
                                                    {cell}
                                                  </td>
                                                ))}
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    )}
                                    {item.sourceUrl && (
                                      <a
                                        href={item.sourceUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-brass underline-offset-2 active:underline"
                                      >
                                        <ExternalLink className="h-3 w-3" />
                                        {item.sourceLabel ?? '元記事を見る'}
                                      </a>
                                    )}
                                  </div>
                                )}
                              </li>
                            );
                          })}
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
