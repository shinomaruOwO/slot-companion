import { useEffect, useRef, useState } from 'react';
import { CalendarSearch, MapPin, Newspaper, Sparkles } from 'lucide-react';
import type { CatalogAnnouncement, NewsletterIssue } from '../../db/catalogNews';
import { formatActivityAreasSummary } from '../../db/uiPrefs';
import { useActivityAreas } from '../../hooks/useUserProfile';
import { NewsSubPage } from '../home/NewsSubPage';
import { MyPageEventsSubPage } from '../mylist/MyPageEventsSubPage';

export type InfoSectionTab = 'events' | 'news' | 'catalog';

export interface InfoSectionRequest {
  section: InfoSectionTab;
  newsSubTab?: 'news' | 'catalog';
  nonce: number;
}

interface InfoScreenProps {
  isActive?: boolean;
  announcements: readonly CatalogAnnouncement[];
  newsletters: readonly NewsletterIssue[];
  hasUnreadNews?: boolean;
  hasUnreadCatalog?: boolean;
  initialSectionRequest?: InfoSectionRequest | null;
  resetNonce?: number;
  onJumpToDate: (dateKey: string) => void;
  onOpenHalls: () => void;
  onOpenCatalog: () => void;
  onOpenCatalogMachine: (catalogId: string) => void;
  onOpenProfile?: () => void;
  onNewsletterSeen?: () => void;
  onCatalogAnnouncementSeen?: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function InfoScreen({
  isActive = true,
  announcements,
  newsletters,
  hasUnreadNews = false,
  hasUnreadCatalog = false,
  initialSectionRequest = null,
  resetNonce = 0,
  onJumpToDate,
  onOpenHalls,
  onOpenCatalog,
  onOpenCatalogMachine,
  onOpenProfile,
  onNewsletterSeen,
  onCatalogAnnouncementSeen,
  onNotify,
}: InfoScreenProps) {
  const activityAreasSummary = formatActivityAreasSummary(useActivityAreas());
  const [section, setSection] = useState<InfoSectionTab>('events');
  const lastHandledReqRef = useRef(0);
  const lastHandledResetRef = useRef(resetNonce);
  const childResetRef = useRef<(() => 'popped' | 'scrolled' | 'at_top') | null>(null);
  const sectionRef = useRef(section);
  sectionRef.current = section;

  useEffect(() => {
    if (!initialSectionRequest) return;
    if (initialSectionRequest.nonce === lastHandledReqRef.current) return;
    lastHandledReqRef.current = initialSectionRequest.nonce;
    if (initialSectionRequest.newsSubTab === 'catalog') {
      setSection('catalog');
      return;
    }
    setSection(initialSectionRequest.section);
  }, [initialSectionRequest]);

  useEffect(() => {
    if (resetNonce === lastHandledResetRef.current) return;
    lastHandledResetRef.current = resetNonce;
    const res = childResetRef.current?.();
    if (res === 'scrolled' || res === 'popped') return;
    if (sectionRef.current !== 'events') {
      setSection('events');
    }
  }, [resetNonce]);

  useEffect(() => {
    if (!isActive) return;
    if (section === 'news' && hasUnreadNews && newsletters.length > 0) {
      onNewsletterSeen?.();
    } else if (section === 'catalog' && hasUnreadCatalog && announcements.length > 0) {
      onCatalogAnnouncementSeen?.();
    }
  }, [
    isActive,
    section,
    hasUnreadNews,
    hasUnreadCatalog,
    newsletters.length,
    announcements.length,
    onNewsletterSeen,
    onCatalogAnnouncementSeen,
  ]);

  const hasNewsContent = newsletters.length > 0;
  const hasCatalogContent = announcements.length > 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-obsidian">
      <header className="shrink-0 bg-obsidian px-4 pt-2.5 pb-2 lg:px-6 lg:pt-4">
        <div className="mx-auto w-full max-w-[1360px] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-[18px] font-bold tracking-tight text-chalk">情報</h1>
            {onOpenProfile && (
              <button
                type="button"
                onClick={onOpenProfile}
                aria-label="活動エリアを変更"
                className="hit-44 inline-flex h-9 max-w-[200px] shrink-0 items-center gap-1 rounded-[9px] border border-hairline bg-panel px-2.5 text-[12px] font-semibold text-chalk shadow-xs active:bg-panel-raised"
              >
                <MapPin className="h-3.5 w-3.5 shrink-0 text-brass" />
                <span className="truncate">{activityAreasSummary}</span>
              </button>
            )}
          </div>

          <div
            role="tablist"
            aria-label="情報カテゴリ"
            className="ui-segment-track grid max-w-[460px] grid-cols-3"
          >
            <button
              type="button"
              role="tab"
              aria-selected={section === 'events'}
              onClick={() => setSection('events')}
              className={`flex h-9 items-center justify-center gap-1 text-[12.5px] font-bold ${
                section === 'events' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
              }`}
            >
              <CalendarSearch className="h-3.5 w-3.5 shrink-0" />
              <span>イベント</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'news'}
              onClick={() => setSection('news')}
              className={`relative flex h-9 items-center justify-center gap-1 text-[12.5px] font-bold ${
                section === 'news' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
              }`}
            >
              <Newspaper className="h-3.5 w-3.5 shrink-0" />
              <span>ニュース</span>
              {hasUnreadNews && section !== 'news' && (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-brass"
                />
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'catalog'}
              onClick={() => setSection('catalog')}
              className={`relative flex h-9 items-center justify-center gap-1 text-[12.5px] font-bold ${
                section === 'catalog' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>新台</span>
              {hasUnreadCatalog && section !== 'catalog' && (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-jade"
                />
              )}
            </button>
          </div>
        </div>
      </header>

      {section === 'events' ? (
        <MyPageEventsSubPage
          embedded
          resetActionRef={childResetRef}
          onJumpToDate={onJumpToDate}
          onOpenHalls={onOpenHalls}
          onNotify={onNotify}
        />
      ) : section === 'news' ? (
        hasNewsContent ? (
          <NewsSubPage
            embedded
            lockedTab="news"
            announcements={announcements}
            newsletters={newsletters}
            resetActionRef={childResetRef}
            onOpenMyList={onOpenCatalog}
            onOpenCatalogMachine={onOpenCatalogMachine}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center px-6 pb-10 text-center">
            <p className="text-[14px] font-semibold text-chalk">
              現在表示できるニュースはありません
            </p>
            <p className="mt-1 text-[12px] text-pewter">
              毎週日曜の定期更新や解析速報がここに届きます。
            </p>
          </div>
        )
      ) : hasCatalogContent ? (
        <NewsSubPage
          embedded
          lockedTab="catalog"
          announcements={announcements}
          newsletters={newsletters}
          resetActionRef={childResetRef}
          onOpenMyList={onOpenCatalog}
          onOpenCatalogMachine={onOpenCatalogMachine}
        />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center px-6 pb-10 text-center">
          <p className="text-[14px] font-semibold text-chalk">
            新台追加履歴はまだありません
          </p>
          <p className="mt-1 text-[12px] text-pewter">
            機種カタログに新台が追加されるとここに届きます。
          </p>
        </div>
      )}
    </div>
  );
}
