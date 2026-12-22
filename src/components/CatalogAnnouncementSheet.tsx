import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Newspaper,
  Sparkles,
  Table2,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import {
  getCatalogCategoryLabel,
  markCatalogAnnouncementSeen,
  markNewsletterSeen,
  type CatalogAnnouncement,
  type NewsletterCategory,
  type NewsletterIssue,
  type NewsletterItem,
} from '../db/presetCatalog';

interface CatalogAnnouncementSheetProps {
  open: boolean;
  announcements: readonly CatalogAnnouncement[];
  newsletters?: readonly NewsletterIssue[];
  initialTab?: 'news' | 'catalog';
  onClose: () => void;
  onOpenMyList?: () => void;
  onOpenCatalogMachine?: (catalogId: string) => void;
}

const NEWS_CATEGORY_META: Record<
  NewsletterCategory,
  { label: string; badgeClass: string; accentClass: string; dotClass: string }
> = {
  analysis: {
    label: '解析速報',
    badgeClass: 'border-brass/40 bg-brass/15 text-brass',
    accentClass: 'bg-brass',
    dotClass: 'bg-brass',
  },
  new_machine: {
    label: '新台情報',
    badgeClass: 'border-jade/40 bg-jade/15 text-jade',
    accentClass: 'bg-jade',
    dotClass: 'bg-jade',
  },
  topic: {
    label: 'トピック',
    badgeClass: 'border-saturday/40 bg-saturday/15 text-saturday',
    accentClass: 'bg-saturday',
    dotClass: 'bg-saturday',
  },
};

function hasExtraDetail(item: NewsletterItem): boolean {
  return Boolean(
    (item.paragraphs && item.paragraphs.length > 0) || item.table || item.sourceUrl
  );
}

function formatIssueShortDate(raw: string): string {
  const match = raw.match(/(\d{1,2})[-./](\d{1,2})$/);
  if (match) return `${Number(match[1])}/${Number(match[2])}号`;
  return raw;
}

export function CatalogAnnouncementSheet({
  open,
  announcements,
  newsletters = [],
  initialTab,
  onClose,
  onOpenMyList,
  onOpenCatalogMachine,
}: CatalogAnnouncementSheetProps) {
  const hasNews = newsletters.length > 0;
  const hasCatalog = announcements.length > 0;
  const [activeTab, setActiveTab] = useState<'news' | 'catalog'>(
    initialTab ?? (hasNews ? 'news' : 'catalog')
  );
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'all' | NewsletterCategory>('all');
  const [expandedItems, setExpandedItems] = useState<Set<string>>(() => new Set());

  const latestAnnouncement = announcements[0];
  const latestNewsletter = newsletters[0];

  const activeIssue = useMemo(() => {
    if (!hasNews) return null;
    if (selectedIssueId) {
      const found = newsletters.find((n) => n.id === selectedIssueId);
      if (found) return found;
    }
    return newsletters[0] ?? null;
  }, [hasNews, newsletters, selectedIssueId]);

  const flatArticles = useMemo(() => {
    if (!activeIssue) return [];
    const list: Array<{
      key: string;
      category: NewsletterCategory;
      sectionTitle: string;
      item: NewsletterItem;
      hasExtra: boolean;
    }> = [];
    for (const sec of activeIssue.sections) {
      for (const item of sec.items) {
        list.push({
          key: `${activeIssue.id}::${sec.title}::${item.headline}`,
          category: sec.category,
          sectionTitle: sec.title,
          item,
          hasExtra: hasExtraDetail(item),
        });
      }
    }
    return list;
  }, [activeIssue]);

  const categoryCounts = useMemo(() => {
    const counts: Record<NewsletterCategory, number> = {
      analysis: 0,
      new_machine: 0,
      topic: 0,
    };
    for (const art of flatArticles) {
      counts[art.category] += 1;
    }
    return counts;
  }, [flatArticles]);

  const visibleArticles = useMemo(
    () =>
      categoryFilter === 'all'
        ? flatArticles
        : flatArticles.filter((a) => a.category === categoryFilter),
    [flatArticles, categoryFilter]
  );

  const visibleExpandableKeys = useMemo(
    () => visibleArticles.filter((a) => a.hasExtra).map((a) => a.key),
    [visibleArticles]
  );
  const allVisibleExpanded =
    visibleExpandableKeys.length > 0 &&
    visibleExpandableKeys.every((k) => expandedItems.has(k));

  const toggleItem = (key: string) => {
    setExpandedItems((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleToggleAllVisible = () => {
    setExpandedItems((prev) => {
      const next = new Set(prev);
      if (allVisibleExpanded) {
        for (const k of visibleExpandableKeys) next.delete(k);
      } else {
        for (const k of visibleExpandableKeys) next.add(k);
      }
      return next;
    });
  };

  const handleJumpToMachine = (catalogId: string) => {
    onClose();
    onOpenCatalogMachine?.(catalogId);
  };

  useEffect(() => {
    if (!open) return;
    if (initialTab) setActiveTab(initialTab);
    else setActiveTab(hasNews ? 'news' : 'catalog');
    setSelectedIssueId(latestNewsletter?.id ?? null);
    setCategoryFilter('all');
  }, [open, initialTab, hasNews, latestNewsletter?.id]);

  useEffect(() => {
    if (!open || !activeIssue) return;
    const firstExtraKey = (() => {
      for (const sec of activeIssue.sections) {
        for (const item of sec.items) {
          if (hasExtraDetail(item)) {
            return `${activeIssue.id}::${sec.title}::${item.headline}`;
          }
        }
      }
      return null;
    })();
    setExpandedItems(firstExtraKey ? new Set([firstExtraKey]) : new Set());
  }, [open, activeIssue]);

  useEffect(() => {
    if (!open) return;
    if (latestAnnouncement) markCatalogAnnouncementSeen(latestAnnouncement.id);
    if (latestNewsletter) markNewsletterSeen(latestNewsletter.id);
  }, [open, latestAnnouncement, latestNewsletter]);

  const sheetTitle =
    activeTab === 'news' && hasNews ? 'パチスロニュース' : '新台追加のお知らせ';
  const sheetSubtitle =
    activeTab === 'news' && activeIssue
      ? `${activeIssue.date} 号`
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
              className="flex h-11 flex-1 items-center justify-center rounded-[10px] border border-brass/50 bg-brass/12 text-[13px] font-bold text-brass transition-colors active:bg-brass/20"
            >
              マイリストを開く
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 flex-1 items-center justify-center rounded-[10px] bg-brass text-[13px] font-bold text-on-brass transition-colors active:bg-brass-pressed"
          >
            閉じる
          </button>
        </div>
      }
    >
      <div className="space-y-3 pb-1">
        {hasNews && hasCatalog && (
          <div className="grid grid-cols-2 gap-1 rounded-[10px] border border-hairline bg-obsidian p-1">
            <button
              type="button"
              onClick={() => setActiveTab('news')}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-[7px] text-[12.5px] font-bold transition-colors ${
                activeTab === 'news' ? 'bg-panel text-brass shadow-xs' : 'text-pewter active:text-chalk'
              }`}
            >
              <Newspaper className="h-3.5 w-3.5" />
              <span>パチスロニュース</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-[7px] text-[12.5px] font-bold transition-colors ${
                activeTab === 'catalog' ? 'bg-panel text-jade shadow-xs' : 'text-pewter active:text-chalk'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>新台追加履歴</span>
            </button>
          </div>
        )}

        {activeTab === 'news' && activeIssue ? (
          <div className="space-y-3">
            {/* 号セレクター（複数号ある場合のみ表示） */}
            {newsletters.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {newsletters.map((issue, idx) => {
                  const selected = issue.id === activeIssue.id;
                  return (
                    <button
                      key={issue.id}
                      type="button"
                      onClick={() => {
                        setSelectedIssueId(issue.id);
                        setCategoryFilter('all');
                      }}
                      className={`h-8 shrink-0 whitespace-nowrap rounded-full border px-3 font-num text-[12px] font-semibold transition-colors ${
                        selected
                          ? 'border-brass bg-brass text-on-brass'
                          : 'border-hairline bg-panel text-pewter active:text-chalk'
                      }`}
                    >
                      {idx === 0 ? '最新 ' : ''}
                      {formatIssueShortDate(issue.date)}
                    </button>
                  );
                })}
              </div>
            )}

            {/* 号ヒーローカード */}
            <header className="rounded-[14px] border border-brass/35 bg-brass/8 p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                {activeIssue.id === latestNewsletter?.id && (
                  <span className="rounded-full bg-brass px-2 py-0.5 text-[11px] font-bold text-on-brass">
                    最新号
                  </span>
                )}
                <span className="font-num text-[12px] font-bold text-pewter">
                  {activeIssue.date}
                </span>
              </div>
              <h3 className="mt-1.5 text-[16px] font-bold leading-snug text-chalk">
                {activeIssue.title}
              </h3>
              {activeIssue.summary && (
                <p className="mt-1.5 text-[13px] leading-[1.6] text-chalk/90">
                  {activeIssue.summary}
                </p>
              )}
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-brass/20 pt-2 text-[11.5px] font-medium text-pewter">
                {(['analysis', 'new_machine', 'topic'] as const).map((cat) => {
                  const count = categoryCounts[cat];
                  if (count === 0) return null;
                  const meta = NEWS_CATEGORY_META[cat];
                  return (
                    <span key={cat} className="inline-flex items-center gap-1">
                      <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} aria-hidden="true" />
                      <span>{meta.label}</span>
                      <span className="font-num font-bold text-chalk">{count}</span>
                    </span>
                  );
                })}
              </div>
            </header>

            {/* カテゴリ絞り込みチップ ＋ 全展開トグル */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-[12px] font-semibold transition-colors ${
                    categoryFilter === 'all'
                      ? 'border-chalk/40 bg-panel-raised text-chalk'
                      : 'border-hairline bg-panel text-pewter active:text-chalk'
                  }`}
                >
                  すべて <span className="font-num">{flatArticles.length}</span>
                </button>
                {(['analysis', 'new_machine', 'topic'] as const).map((cat) => {
                  const count = categoryCounts[cat];
                  if (count === 0) return null;
                  const meta = NEWS_CATEGORY_META[cat];
                  const active = categoryFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-[12px] font-semibold transition-colors ${
                        active
                          ? meta.badgeClass
                          : 'border-hairline bg-panel text-pewter active:text-chalk'
                      }`}
                    >
                      {meta.label} <span className="font-num">{count}</span>
                    </button>
                  );
                })}
              </div>

              {visibleExpandableKeys.length > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleToggleAllVisible}
                    className="inline-flex h-7 items-center rounded-full px-2.5 text-[11.5px] font-semibold text-brass active:bg-brass/10"
                  >
                    {allVisibleExpanded ? '詳細を閉じる' : '詳細をすべて開く'}
                  </button>
                </div>
              )}
            </div>

            {/* 記事フィード（大きめ文字で読みやすく・機種詳細への直接連携） */}
            <div className="space-y-2.5">
              {visibleArticles.map(({ key, category, sectionTitle, item, hasExtra }) => {
                const meta = NEWS_CATEGORY_META[category] ?? NEWS_CATEGORY_META.topic;
                const isOpen = expandedItems.has(key);
                const canJumpMachine = Boolean(item.catalogId && onOpenCatalogMachine);

                return (
                  <article
                    key={key}
                    className="relative overflow-hidden rounded-[14px] border border-hairline bg-panel py-3.5 pr-3.5 pl-4"
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute inset-y-0 left-0 w-[4px] ${meta.accentClass}`}
                    />

                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold leading-none ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        <span className="truncate text-[11px] text-pewter">{sectionTitle}</span>
                      </div>

                      {item.table && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brass/12 px-2 py-0.5 text-[11px] font-semibold text-brass">
                          <Table2 className="h-3 w-3" />
                          <span>表あり</span>
                        </span>
                      )}
                    </div>

                    <h4 className="mt-2 text-[14.5px] font-bold leading-snug text-chalk">
                      {item.headline}
                    </h4>

                    <p className="mt-1.5 text-[13px] leading-[1.65] text-chalk/90">{item.detail}</p>

                    {hasExtra && (
                      <div className="mt-3 border-t border-hairline/70 pt-2.5">
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => toggleItem(key)}
                          className="inline-flex h-8 items-center gap-1 text-[12.5px] font-semibold text-brass active:opacity-75"
                        >
                          {isOpen ? (
                            <>
                              <ChevronUp className="h-4 w-4" />
                              <span>詳細解説を閉じる</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-4 w-4" />
                              <span>
                                {item.table ? '詳細解説・設定別の表を見る' : '詳細解説を読む'}
                              </span>
                            </>
                          )}
                        </button>

                        {isOpen && (
                          <div className="mt-2.5 space-y-2.5 text-[13px] leading-[1.65] text-pewter">
                            {item.paragraphs?.map((p, i) => (
                              <p key={i}>{p}</p>
                            ))}

                            {item.table && (
                              <div className="overflow-x-auto rounded-[10px] border border-hairline bg-obsidian/50">
                                {item.table.caption && (
                                  <div className="border-b border-hairline/80 bg-obsidian/80 px-3 py-2 text-[12px] font-bold text-chalk">
                                    {item.table.caption}
                                  </div>
                                )}
                                <table className="w-full border-collapse text-center text-[12.5px]">
                                  <thead>
                                    <tr className="bg-obsidian/70 text-brass">
                                      {item.table.headers.map((h, i) => (
                                        <th
                                          key={i}
                                          className="whitespace-nowrap px-2.5 py-2 font-bold"
                                        >
                                          {h}
                                        </th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody className="font-num">
                                    {item.table.rows.map((row, ri) => {
                                      const isSetting6 = Boolean(
                                        row[0] && /設定\s*6/.test(row[0])
                                      );
                                      return (
                                        <tr
                                          key={ri}
                                          className={`border-t border-hairline/60 ${
                                            isSetting6
                                              ? 'bg-brass/12 font-bold text-brass'
                                              : ri % 2 === 1
                                                ? 'bg-panel-raised/30 text-chalk'
                                                : 'text-chalk'
                                          }`}
                                        >
                                          {row.map((cell, ci) => (
                                            <td
                                              key={ci}
                                              className="whitespace-nowrap px-2.5 py-2"
                                            >
                                              {cell}
                                            </td>
                                          ))}
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {item.sourceUrl && (
                              <a
                                href={item.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-brass/40 bg-brass/10 px-3.5 text-[12px] font-semibold text-brass active:bg-brass/20"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>{item.sourceLabel ?? '元記事を見る'}</span>
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {canJumpMachine && item.catalogId && (
                      <button
                        type="button"
                        onClick={() => handleJumpToMachine(item.catalogId as string)}
                        className="mt-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-[9px] border border-jade/40 bg-jade/10 px-3 text-[12.5px] font-semibold text-jade active:bg-jade/20"
                      >
                        <span>この機種の詳細スペックを見る</span>
                        <ChevronRight className="h-4 w-4 shrink-0" />
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {announcements.map((ann, idx) => (
              <section
                key={ann.id}
                className={`rounded-[14px] border p-3.5 ${
                  idx === 0 ? 'border-jade/40 bg-jade/8' : 'border-hairline bg-panel'
                }`}
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {idx === 0 && (
                      <span className="rounded-full bg-jade px-2 py-0.5 text-[11px] font-bold text-on-brass">
                        NEW
                      </span>
                    )}
                    <span className="font-num text-[13px] font-bold text-chalk">{ann.date}</span>
                  </div>
                  <span className="rounded-full bg-obsidian/70 px-2 py-0.5 font-num text-[11px] font-semibold text-jade">
                    +{ann.addedCount}機種
                  </span>
                </div>

                <ul className="space-y-1.5">
                  {ann.machines.map((m) => {
                    const clickable = Boolean(m.catalogId && onOpenCatalogMachine);
                    return (
                      <li key={`${ann.id}-${m.catalogId || m.name}`}>
                        {clickable ? (
                          <button
                            type="button"
                            onClick={() => handleJumpToMachine(m.catalogId)}
                            className="flex w-full items-center justify-between gap-2 rounded-[10px] border border-hairline/70 bg-obsidian/70 px-3 py-2.5 text-left active:border-jade/60"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-[13.5px] font-semibold text-chalk">{m.name}</div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-pewter">
                                <span className="rounded-full bg-brass/14 px-2 py-0.5 font-semibold text-brass">
                                  {getCatalogCategoryLabel(m.category)}
                                </span>
                                {m.maker && <span>{m.maker}</span>}
                                {m.releaseMonth && (
                                  <span className="font-num text-chalk/80">
                                    {m.releaseMonth}導入
                                  </span>
                                )}
                              </div>
                            </div>
                            <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />
                          </button>
                        ) : (
                          <div className="rounded-[10px] border border-hairline/70 bg-obsidian/70 px-3 py-2.5">
                            <div className="text-[13.5px] font-semibold text-chalk">{m.name}</div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-pewter">
                              <span className="rounded-full bg-brass/14 px-2 py-0.5 font-semibold text-brass">
                                {getCatalogCategoryLabel(m.category)}
                              </span>
                              {m.maker && <span>{m.maker}</span>}
                              {m.releaseMonth && (
                                <span className="font-num text-chalk/80">
                                  {m.releaseMonth}導入
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
