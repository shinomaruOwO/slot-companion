import { useEffect, useRef, useState } from 'react';
import { CalendarSearch, Newspaper } from 'lucide-react';
import type { CatalogAnnouncement, NewsletterIssue } from '../../db/catalogNews';
import { NewsSubPage } from '../home/NewsSubPage';
import { MyPageEventsSubPage } from '../mylist/MyPageEventsSubPage';

export type InfoSectionTab = 'news' | 'events';

export interface InfoSectionRequest {
  section: InfoSectionTab;
  newsSubTab?: 'news' | 'catalog';
  nonce: number;
}

interface InfoScreenProps {
  isActive?: boolean;
  announcements: readonly CatalogAnnouncement[];
  newsletters: readonly NewsletterIssue[];
  initialSectionRequest?: InfoSectionRequest | null;
  resetNonce?: number;
  onJumpToDate: (dateKey: string) => void;
  onOpenHalls: () => void;
  onOpenCatalog: () => void;
  onOpenCatalogMachine: (catalogId: string) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function InfoScreen({
  isActive = true,
  announcements,
  newsletters,
  initialSectionRequest = null,
  resetNonce = 0,
  onJumpToDate,
  onOpenHalls,
  onOpenCatalog,
  onOpenCatalogMachine,
  onNotify,
}: InfoScreenProps) {
  const [section, setSection] = useState<InfoSectionTab>('news');
  const [newsSubTab, setNewsSubTab] = useState<'news' | 'catalog'>('news');
  const lastHandledReqRef = useRef(0);
  const lastHandledResetRef = useRef(resetNonce);
  const childResetRef = useRef<(() => 'popped' | 'scrolled' | 'at_top') | null>(null);
  const sectionRef = useRef(section);
  sectionRef.current = section;

  useEffect(() => {
    if (!initialSectionRequest) return;
    if (initialSectionRequest.nonce === lastHandledReqRef.current) return;
    lastHandledReqRef.current = initialSectionRequest.nonce;
    setSection(initialSectionRequest.section);
    if (initialSectionRequest.newsSubTab) {
      setNewsSubTab(initialSectionRequest.newsSubTab);
    }
  }, [initialSectionRequest]);

  useEffect(() => {
    if (resetNonce === lastHandledResetRef.current) return;
    lastHandledResetRef.current = resetNonce;
    const res = childResetRef.current?.();
    if (res === 'scrolled' || res === 'popped') return;
    if (sectionRef.current === 'events') {
      setSection('news');
      setNewsSubTab('news');
    }
  }, [resetNonce]);

  const hasNewsContent = newsletters.length > 0 || announcements.length > 0;
  void isActive;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-obsidian">
      <header className="shrink-0 bg-obsidian px-4 pt-2.5 pb-2 lg:px-6 lg:pt-4">
        <div className="mx-auto w-full max-w-[1360px] space-y-2.5">
          <h1 className="text-[18px] font-bold tracking-tight text-chalk">情報</h1>
          <div className="ui-segment-track grid max-w-[420px] grid-cols-2">
            <button
              type="button"
              onClick={() => setSection('news')}
              className={`flex h-9 items-center justify-center gap-1.5 text-[12.5px] font-bold ${
                section === 'news' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
              }`}
            >
              <Newspaper className="h-3.5 w-3.5" />
              <span>ニュース・新台</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('events')}
              className={`flex h-9 items-center justify-center gap-1.5 text-[12.5px] font-bold ${
                section === 'events' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
              }`}
            >
              <CalendarSearch className="h-3.5 w-3.5" />
              <span>イベント・来店</span>
            </button>
          </div>
        </div>
      </header>

      {section === 'news' ? (
        hasNewsContent ? (
          <NewsSubPage
            embedded
            announcements={announcements}
            newsletters={newsletters}
            initialTab={newsSubTab}
            resetActionRef={childResetRef}
            onOpenMyList={onOpenCatalog}
            onOpenCatalogMachine={onOpenCatalogMachine}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center px-6 pb-28 text-center">
            <p className="text-[14px] font-semibold text-chalk">
              現在表示できるニュースはありません
            </p>
            <p className="mt-1 text-[12px] text-pewter">
              毎週日曜の定期更新や新台追加のお知らせがここに届きます。
            </p>
          </div>
        )
      ) : (
        <MyPageEventsSubPage
          embedded
          resetActionRef={childResetRef}
          onJumpToDate={onJumpToDate}
          onOpenHalls={onOpenHalls}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
