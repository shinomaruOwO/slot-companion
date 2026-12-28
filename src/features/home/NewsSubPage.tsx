import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Newspaper,
  Sparkles,
  Table2,
} from 'lucide-react';
import { SubPageHeader } from '../../components/SubPageHeader';
import {
  getCatalogCategoryLabel,
  markCatalogAnnouncementSeen,
  markNewsletterSeen,
  type CatalogAnnouncement,
  type NewsletterCategory,
  type NewsletterIssue,
} from '../../db/presetCatalog';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { prefersReducedMotion, scrollElementToTop } from '../../utils/scrollHelpers';

interface NewsSubPageProps {
  announcements: readonly CatalogAnnouncement[];
  newsletters?: readonly NewsletterIssue[];
  initialTab?: 'news' | 'catalog';
  lockedTab?: 'news' | 'catalog';
  embedded?: boolean;
  resetActionRef?: MutableRefObject<(() => 'popped' | 'scrolled' | 'at_top') | null>;
  onBack?: () => void;
  onOpenMyList?: () => void;
  onOpenCatalogMachine?: (catalogId: string) => void;
}

const NEWS_CATEGORY_META: Record<
  NewsletterCategory,
  {
    label: string;
    dotClass: string;
    textClass: string;
    iconBgClass: string;
    Icon: typeof BarChart3;
  }
> = {
  analysis: {
    label: '解析速報',
    dotClass: 'bg-brass',
    textClass: 'text-brass',
    iconBgClass: 'bg-brass/14 text-brass',
    Icon: BarChart3,
  },
  new_machine: {
    label: '新台情報',
    dotClass: 'bg-jade',
    textClass: 'text-jade',
    iconBgClass: 'bg-jade/14 text-jade',
    Icon: Sparkles,
  },
  topic: {
    label: 'トピック',
    dotClass: 'bg-saturday',
    textClass: 'text-saturday',
    iconBgClass: 'bg-saturday/14 text-saturday',
    Icon: CalendarDays,
  },
};

function formatIssueShortDate(raw: string): string {
  const match = raw.match(/(\d{1,2})[-./](\d{1,2})$/);
  if (match) return `${Number(match[1])}/${Number(match[2])}号`;
  return raw;
}

export function NewsSubPage({
  announcements,
  newsletters = [],
  initialTab,
  lockedTab,
  embedded = false,
  resetActionRef,
  onBack,
  onOpenMyList,
  onOpenCatalogMachine,
}: NewsSubPageProps) {
  const hasNews = newsletters.length > 0;
  const hasCatalog = announcements.length > 0;
  const [internalTab, setInternalTab] = useState<'news' | 'catalog'>(
    initialTab ?? (hasNews ? 'news' : 'catalog')
  );
  const activeTab = lockedTab ?? internalTab;

  useEffect(() => {
    if (initialTab && !lockedTab) {
      setInternalTab(initialTab);
    }
  }, [initialTab, lockedTab]);
  const [issueIndex, setIssueIndex] = useState(0);
  const [slideAnim, setSlideAnim] = useState<{ dir: 'left' | 'right'; key: number } | null>(
    null
  );
  const [expandedItems, setExpandedItems] = useState<Set<string>>(() => new Set());
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const latestAnnouncement = announcements[0];
  const latestNewsletter = newsletters[0];

  const safeIssueIndex =
    newsletters.length > 0 ? Math.min(Math.max(0, issueIndex), newsletters.length - 1) : 0;
  const activeIssue = hasNews ? (newsletters[safeIssueIndex] ?? null) : null;

  const allTopicKeys = useMemo(() => {
    if (!activeIssue) return [];
    const keys: string[] = [];
    for (const sec of activeIssue.sections) {
      for (const item of sec.items) {
        keys.push(`${activeIssue.id}::${sec.title}::${item.headline}`);
      }
    }
    return keys;
  }, [activeIssue]);

  const allExpanded =
    allTopicKeys.length > 0 && allTopicKeys.every((k) => expandedItems.has(k));

  const toggleItem = (key: string) => {
    setExpandedItems((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleToggleAll = () => {
    setExpandedItems((prev) => {
      const next = new Set(prev);
      if (allExpanded) {
        for (const k of allTopicKeys) next.delete(k);
      } else {
        for (const k of allTopicKeys) next.add(k);
      }
      return next;
    });
  };

  const goToIssueIndex = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= newsletters.length || nextIdx === safeIssueIndex) return;
    setSlideAnim({ dir: nextIdx > safeIssueIndex ? 'right' : 'left', key: Date.now() });
    setIssueIndex(nextIdx);
    setExpandedItems(new Set());
    scrollRef.current?.scrollTo({
      top: 0,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  };

  const issueSwipe = useHorizontalSwipe({
    enabled: activeTab === 'news' && newsletters.length > 1,
    canSwipeLeft: safeIssueIndex < newsletters.length - 1,
    canSwipeRight: safeIssueIndex > 0,
    onSwipeLeft: () => goToIssueIndex(safeIssueIndex + 1),
    onSwipeRight: () => goToIssueIndex(safeIssueIndex - 1),
  });

  useEffect(() => {
    if (!resetActionRef) return;
    resetActionRef.current = () => {
      if (scrollElementToTop(scrollRef.current)) {
        return 'scrolled';
      }
      if (lockedTab) {
        if (lockedTab === 'news' && (safeIssueIndex !== 0 || expandedItems.size > 0)) {
          setIssueIndex(0);
          setExpandedItems(new Set());
          return 'popped';
        }
        return 'at_top';
      }
      if (activeTab !== 'news' || safeIssueIndex !== 0 || expandedItems.size > 0) {
        setInternalTab(hasNews ? 'news' : 'catalog');
        setIssueIndex(0);
        setExpandedItems(new Set());
        return 'popped';
      }
      return 'at_top';
    };
    return () => {
      resetActionRef.current = null;
    };
  }, [resetActionRef, lockedTab, activeTab, safeIssueIndex, expandedItems.size, hasNews]);

  const handleJumpToMachine = (catalogId: string) => {
    onOpenCatalogMachine?.(catalogId);
  };

  useEffect(() => {
    if (latestAnnouncement) markCatalogAnnouncementSeen(latestAnnouncement.id);
    if (latestNewsletter) markNewsletterSeen(latestNewsletter.id);
  }, [latestAnnouncement, latestNewsletter]);

  const pageTitle =
    activeTab === 'news' && hasNews ? 'パチスロニュース' : '新台追加履歴';
  const pageSubtitle =
    activeTab === 'news' && activeIssue
      ? newsletters.length > 1
        ? `${activeIssue.date} 号（${safeIssueIndex + 1} / ${newsletters.length}）`
        : `${activeIssue.date} 号`
      : latestAnnouncement
        ? `最新更新 ${latestAnnouncement.date}（+${latestAnnouncement.addedCount}機種）`
        : 'カタログ・解析更新情報';

  const slideClass =
    slideAnim?.dir === 'right'
      ? 'slide-in-right'
      : slideAnim?.dir === 'left'
        ? 'slide-in-left'
        : '';

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-obsidian">
      {!embedded && (
        <>
          <div className="safe-top shrink-0 bg-obsidian lg:hidden" aria-hidden="true" />
          <SubPageHeader
            title={pageTitle}
            subtitle={pageSubtitle}
            onBack={onBack ?? (() => {})}
            maxWidthClass="max-w-[760px]"
            rightSlot={
              activeTab === 'news' && newsletters.length > 1 && activeIssue ? (
                <div className="flex items-center gap-0.5 rounded-full bg-panel p-0.5 shadow-xs">
                  <button
                    type="button"
                    disabled={safeIssueIndex === 0}
                    onClick={() => goToIssueIndex(safeIssueIndex - 1)}
                    aria-label="新しい号へ"
                    className="hit-44 flex h-8 w-8 items-center justify-center rounded-full text-brass active:bg-panel-raised disabled:opacity-30"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="px-1.5 font-num text-[11.5px] font-bold text-chalk">
                    {formatIssueShortDate(activeIssue.date)}
                  </span>
                  <button
                    type="button"
                    disabled={safeIssueIndex >= newsletters.length - 1}
                    onClick={() => goToIssueIndex(safeIssueIndex + 1)}
                    aria-label="過去の号へ"
                    className="hit-44 flex h-8 w-8 items-center justify-center rounded-full text-brass active:bg-panel-raised disabled:opacity-30"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              ) : undefined
            }
          />
        </>
      )}

      {embedded && activeTab === 'news' && newsletters.length > 1 && activeIssue && (
        <div className="shrink-0 bg-obsidian px-4 pb-2">
          <div className="mx-auto flex max-w-[760px] items-center justify-between gap-2">
            <span className="font-num text-[12px] text-pewter">
              {safeIssueIndex === 0 ? '最新号 · ' : ''}
              {activeIssue.date}
            </span>
            <div className="flex items-center gap-0.5 rounded-full bg-panel p-0.5 shadow-xs">
              <button
                type="button"
                disabled={safeIssueIndex === 0}
                onClick={() => goToIssueIndex(safeIssueIndex - 1)}
                aria-label="新しい号へ"
                className="hit-44 flex h-8 w-8 items-center justify-center rounded-full text-brass active:bg-panel-raised disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-1.5 font-num text-[11.5px] font-bold text-chalk">
                {safeIssueIndex + 1}/{newsletters.length}
              </span>
              <button
                type="button"
                disabled={safeIssueIndex >= newsletters.length - 1}
                onClick={() => goToIssueIndex(safeIssueIndex + 1)}
                aria-label="過去の号へ"
                className="hit-44 flex h-8 w-8 items-center justify-center rounded-full text-brass active:bg-panel-raised disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {!lockedTab && hasNews && hasCatalog && (
        <div className="shrink-0 bg-obsidian px-4 pb-2.5">
          <div className="mx-auto max-w-[760px]">
            <div className="ui-segment-track grid grid-cols-2">
              <button
                type="button"
                onClick={() => setInternalTab('news')}
                className={`flex h-9 items-center justify-center gap-1.5 text-[12.5px] font-bold ${
                  activeTab === 'news' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
                }`}
              >
                <Newspaper className="h-3.5 w-3.5" />
                <span>パチスロニュース</span>
              </button>
              <button
                type="button"
                onClick={() => setInternalTab('catalog')}
                className={`flex h-9 items-center justify-center gap-1.5 text-[12.5px] font-bold ${
                  activeTab === 'catalog' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>新台追加履歴</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <div
        ref={scrollRef}
        {...issueSwipe.handlers}
        className={`min-h-0 flex-1 overflow-x-clip overflow-y-auto px-4 py-3 ${
          embedded ? 'pb-28 lg:pb-8' : 'pb-12'
        }`}
      >
        <div
          key={slideAnim?.key ?? 'news-init'}
          className={`mx-auto max-w-[760px] ${activeTab === 'news' ? slideClass : ''}`}
          style={
            activeTab === 'news' && newsletters.length > 1
              ? {
                  transform:
                    issueSwipe.dragOffset !== 0
                      ? `translateX(${issueSwipe.dragOffset}px)`
                      : undefined,
                  transition: issueSwipe.isSwiping
                    ? 'none'
                    : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                }
              : undefined
          }
        >
          {activeTab === 'news' && activeIssue ? (
            <article className="space-y-5">
              {/* 特集ヒーローカード */}
              <header className="space-y-2.5 rounded-[20px] bg-gradient-to-br from-brass/14 via-panel to-panel p-4 shadow-[var(--ios-card-shadow)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {activeIssue.id === latestNewsletter?.id && (
                      <span className="rounded-full bg-brass px-2.5 py-0.5 text-[11px] font-bold text-on-brass">
                        最新号
                      </span>
                    )}
                    <span className="font-num text-[12px] font-semibold text-pewter">
                      {activeIssue.date}
                    </span>
                  </div>

                  {allTopicKeys.length > 0 && (
                    <button
                      type="button"
                      onClick={handleToggleAll}
                      className="inline-flex h-9 items-center rounded-[8px] bg-obsidian/50 px-3 text-[12px] font-semibold text-brass active:opacity-75"
                    >
                      {allExpanded ? 'すべて閉じる' : 'すべて開く'}
                    </button>
                  )}
                </div>

                <h2 className="text-[19px] font-bold leading-snug tracking-tight text-chalk">
                  {activeIssue.title}
                </h2>

                {activeIssue.summary && (
                  <p className="text-[13.5px] leading-[1.7] text-chalk/85">
                    {activeIssue.summary}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex flex-wrap gap-1.5">
                    {activeIssue.sections.map((sec) => {
                      const meta = NEWS_CATEGORY_META[sec.category] ?? NEWS_CATEGORY_META.topic;
                      return (
                        <span
                          key={sec.title}
                          className="inline-flex items-center gap-1 rounded-full bg-obsidian/55 px-2.5 py-0.5 text-[10.5px] font-semibold text-chalk"
                        >
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`}
                          />
                          <span>{meta.label}</span>
                          <span className="font-num text-pewter">{sec.items.length}</span>
                        </span>
                      );
                    })}
                  </div>
                  {newsletters.length > 1 && (
                    <span className="text-[10.5px] text-pewter">⇄ 左右スワイプで号移動</span>
                  )}
                </div>
              </header>

              {/* セクションごとのアイコン付き Inset Grouped パネル */}
              <div className="space-y-5">
                {activeIssue.sections.map((sec) => {
                  const meta = NEWS_CATEGORY_META[sec.category] ?? NEWS_CATEGORY_META.topic;
                  const CategoryIcon = meta.Icon;
                  return (
                    <section key={sec.title} className="space-y-2">
                      <div className="flex items-center gap-2 px-2">
                        <span
                          aria-hidden="true"
                          className={`h-2 w-2 shrink-0 rounded-full ${meta.dotClass}`}
                        />
                        <span className={`text-[11.5px] font-bold ${meta.textClass}`}>
                          {meta.label}
                        </span>
                        <h3 className="min-w-0 truncate text-[13px] font-semibold text-pewter">
                          {sec.title}
                        </h3>
                      </div>

                      <div className="divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]">
                        {sec.items.map((item) => {
                          const key = `${activeIssue.id}::${sec.title}::${item.headline}`;
                          const isOpen = expandedItems.has(key);
                          const canJumpMachine = Boolean(item.catalogId && onOpenCatalogMachine);

                          return (
                            <div key={key}>
                              <button
                                type="button"
                                aria-expanded={isOpen}
                                onClick={() => toggleItem(key)}
                                className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors active:bg-panel-raised/50"
                              >
                                <span
                                  aria-hidden="true"
                                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${meta.iconBgClass}`}
                                >
                                  <CategoryIcon className="h-[18px] w-[18px]" />
                                </span>

                                <div className="min-w-0 flex-1">
                                  <div className="text-[14px] font-semibold leading-snug text-chalk">
                                    {item.headline}
                                  </div>
                                  {item.table && (
                                    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-brass/12 px-2 py-0.5 text-[10.5px] font-semibold text-brass">
                                      <Table2 className="h-3 w-3" />
                                      <span>設定差表あり</span>
                                    </span>
                                  )}
                                </div>

                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-panel-raised/60 text-pewter">
                                  {isOpen ? (
                                    <ChevronUp className="h-4 w-4 text-brass" />
                                  ) : (
                                    <ChevronDown className="h-4 w-4" />
                                  )}
                                </span>
                              </button>

                              {isOpen && (
                                <div className="min-w-0 space-y-3 px-4 pt-0.5 pb-4">
                                  <p className="text-[13.5px] leading-[1.7] text-chalk/90">
                                    {item.detail}
                                  </p>

                                  {item.paragraphs?.map((p, i) => (
                                    <p
                                      key={i}
                                      className="text-[13px] leading-[1.7] text-pewter"
                                    >
                                      {p}
                                    </p>
                                  ))}

                                  {item.table && (
                                    <div className="overflow-x-auto rounded-[12px] bg-obsidian/55">
                                      {item.table.caption && (
                                        <div className="bg-obsidian/70 px-3.5 py-2 text-[12px] font-bold text-chalk">
                                          {item.table.caption}
                                        </div>
                                      )}
                                      <table className="w-full border-collapse text-center text-[12.5px]">
                                        <thead>
                                          <tr className="bg-obsidian/45 text-brass">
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
                                                className={`border-t border-hairline/50 ${
                                                  isSetting6
                                                    ? 'bg-brass/12 font-bold text-brass'
                                                    : ri % 2 === 1
                                                      ? 'bg-panel-raised/20 text-chalk'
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

                                  {canJumpMachine && item.catalogId && (
                                    <div className="pt-0.5">
                                      <button
                                        type="button"
                                        onClick={() => handleJumpToMachine(item.catalogId as string)}
                                        className="flex h-10 w-full items-center justify-center gap-1.5 rounded-[12px] bg-jade/14 px-3.5 text-[12.5px] font-semibold text-jade active:opacity-75"
                                      >
                                        <span>この機種の詳細スペックを見る</span>
                                        <ChevronRight className="h-4 w-4 shrink-0" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>

              {/* ドットインジケータ＆バックナンバー一覧（2号以上ある場合のみ） */}
              {newsletters.length > 1 && (
                <>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    {newsletters.map((iss, idx) => (
                      <button
                        key={iss.id}
                        type="button"
                        onClick={() => goToIssueIndex(idx)}
                        aria-label={`${formatIssueShortDate(iss.date)}を表示`}
                        className={`hit-44 h-2 rounded-full transition-all ${
                          idx === safeIssueIndex ? 'w-5 bg-brass' : 'w-2 bg-pewter/40'
                        }`}
                      />
                    ))}
                  </div>

                  <section className="space-y-2 pt-1">
                    <h3 className="px-2 text-[12px] font-medium text-pewter">バックナンバー</h3>
                    <div className="divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]">
                      {newsletters.map((issue, idx) => {
                        const isCurrent = issue.id === activeIssue.id;
                        const totalTopics = issue.sections.reduce(
                          (sum, s) => sum + s.items.length,
                          0
                        );
                        return (
                          <button
                            key={issue.id}
                            type="button"
                            onClick={() => goToIssueIndex(idx)}
                            className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors active:bg-panel-raised/50 ${
                              isCurrent ? 'text-brass' : 'text-chalk'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-num text-[12px] font-semibold text-pewter">
                                  {issue.date}
                                </span>
                                {idx === 0 && (
                                  <span className="rounded-full bg-brass/15 px-2 py-0.5 text-[10px] font-bold text-brass">
                                    最新
                                  </span>
                                )}
                                {isCurrent && (
                                  <span className="text-[10.5px] font-bold text-brass">表示中</span>
                                )}
                              </div>
                              <div className="mt-0.5 truncate text-[13.5px] font-semibold">
                                {issue.title}
                              </div>
                            </div>
                            <span className="shrink-0 font-num text-[11.5px] text-pewter">
                              {totalTopics}件
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </>
              )}

              {onOpenMyList && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenMyList();
                    }}
                    className="flex h-11 w-full items-center justify-center rounded-[14px] bg-panel text-[13px] font-bold text-brass shadow-[var(--ios-card-shadow)] active:opacity-75"
                  >
                    マイページの機種一覧を開く
                  </button>
                </div>
              )}
            </article>
          ) : (
            <div className="space-y-5">
              {announcements.map((ann, idx) => (
                <section key={ann.id} className="space-y-2">
                  <div className="flex items-center justify-between gap-2 px-2">
                    <div className="flex items-center gap-2">
                      {idx === 0 && (
                        <span className="rounded-full bg-jade px-2 py-0.5 text-[11px] font-bold text-on-brass">
                          NEW
                        </span>
                      )}
                      <span className="font-num text-[13px] font-bold text-chalk">{ann.date}</span>
                    </div>
                    <span className="font-num text-[12px] font-semibold text-jade">
                      +{ann.addedCount}機種
                    </span>
                  </div>

                  <ul className="divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]">
                    {ann.machines.map((m) => {
                      const clickable = Boolean(m.catalogId && onOpenCatalogMachine);
                      return (
                        <li key={`${ann.id}-${m.catalogId || m.name}`}>
                          {clickable ? (
                            <button
                              type="button"
                              onClick={() => handleJumpToMachine(m.catalogId)}
                              className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left active:bg-panel-raised/50"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-[14px] font-semibold text-chalk">{m.name}</div>
                                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] text-pewter">
                                  <span className="font-semibold text-brass">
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
                            <div className="px-4 py-3">
                              <div className="text-[14px] font-semibold text-chalk">{m.name}</div>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] text-pewter">
                                <span className="font-semibold text-brass">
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
      </div>
    </div>
  );
}
