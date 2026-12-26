import { useEffect, useMemo, useState } from 'react';
import { CalendarCheck2, Check, Flame, Plus, RefreshCw, Search, Sparkles } from 'lucide-react';
import { CompactSelect } from '../../components/CompactSelect';
import {
  fetchHallEvents,
  getCachedHallEvents,
  isHallRegisteredInMyList,
  type HallEventItem,
  type HallEventsPayload,
} from '../../db/hallCatalog';
import { normalizeSearchKey } from '../../db/normalize';
import {
  formatActivityAreasSummary,
  getVisitPrefectureFilter,
  setVisitPrefectureFilter,
} from '../../db/uiPrefs';
import { useActivityAreas } from '../../hooks/useUserProfile';
import { INITIAL_TAB_POLICY } from '../../domain/policies';
import type { HallPreset } from '../../db/types';
import {
  extractVisitPrefectures,
  fetchVisitSchedule,
  getCachedVisitSchedule,
  groupVisitsByDateForMonth,
  type VisitMediaKind,
  type VisitScheduleItem,
  type VisitSchedulePayload,
} from '../../db/visitSchedule';
import type { DayHallHighlight } from '../mylist/hallEvents';
import { HomeEventsCandidatesTab } from './HomeEventsCandidatesTab';
import { HomeEventsRegisteredTab } from './HomeEventsRegisteredTab';

interface HomeEventsViewProps {
  year: number;
  monthIndex: number;
  todayDateKey: string;
  isCurrentMonth: boolean;
  halls: HallPreset[];
  monthHighlights: Map<string, DayHallHighlight[]>;
  scheduledMonthHighlights: Map<string, DayHallHighlight[]>;
  dailyTotals: Map<string, { profit: number; count: number }>;
  onSelectHall: (hallId: string) => void;
  onAddEventForDate: (dateKey?: string) => void;
  onToggleVisitInCalendar: (visit: VisitScheduleItem) => Promise<void> | void;
  onToggleHallEventInCalendar: (event: HallEventItem) => Promise<void> | void;
  onToggleSpecialDayInCalendar: (
    dateKey: string,
    hallId: string,
    hallName: string,
    specialDayLabels: string[]
  ) => Promise<void> | void;
  onDeleteScheduledEvent: (hallId: string, eventId: string, title: string) => Promise<void> | void;
  onJumpToDateCalendar: (dateKey: string) => void;
  onOpenMyList?: () => void;
}

type EventsMainTab = 'registered' | 'candidates';
type CandidateSourceFilter = 'all' | 'special' | 'hallEvents' | 'visits';
type EventScopeFilter = 'registered' | 'area';

export function HomeEventsView({
  year,
  monthIndex,
  todayDateKey,
  isCurrentMonth,
  halls,
  monthHighlights,
  scheduledMonthHighlights,
  dailyTotals,
  onSelectHall,
  onAddEventForDate,
  onToggleVisitInCalendar,
  onToggleHallEventInCalendar,
  onToggleSpecialDayInCalendar,
  onDeleteScheduledEvent,
  onJumpToDateCalendar,
  onOpenMyList,
}: HomeEventsViewProps) {
  const activityAreas = useActivityAreas();
  const [mainTab, setMainTab] = useState<EventsMainTab>(() =>
    scheduledMonthHighlights.size > 0
      ? INITIAL_TAB_POLICY.homeEventsWithRegistered
      : INITIAL_TAB_POLICY.homeEventsWhenRegisteredEmpty
  );
  const [eventScope, setEventScope] = useState<EventScopeFilter>('registered');
  const [eventQuery, setEventQuery] = useState('');
  const [candidateSource, setCandidateSource] = useState<CandidateSourceFilter>('all');
  const [upcomingOnly, setUpcomingOnly] = useState(true);
  const [selectedHallId, setSelectedHallId] = useState<string>('all');
  const [selectedSpecialHallId, setSelectedSpecialHallId] = useState<string>('all');
  const [visitPayload, setVisitPayload] = useState<VisitSchedulePayload | null>(() =>
    getCachedVisitSchedule()
  );
  const [visitLoading, setVisitLoading] = useState(false);
  const [visitRefreshing, setVisitRefreshing] = useState(false);
  const [visitError, setVisitError] = useState<string | null>(null);
  const [visitMediaFilter, setVisitMediaFilter] = useState<'all' | VisitMediaKind>('all');
  const [visitPrefecture, setVisitPrefecture] = useState<string>(() => {
    const saved = getVisitPrefectureFilter();
    if (saved === 'all' && activityAreas.length > 0) return 'activity';
    return saved;
  });
  const [hallEventsPayload, setHallEventsPayload] = useState<HallEventsPayload | null>(() =>
    getCachedHallEvents()
  );
  const [busyCandidateKey, setBusyCandidateKey] = useState<string | null>(null);
  const [deletingEventKey, setDeletingEventKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const hasCache = getCachedVisitSchedule() !== null;
    if (!hasCache) {
      setVisitLoading(true);
    }
    setVisitError(null);
    void fetchVisitSchedule(false)
      .then((data) => {
        if (active) setVisitPayload(data);
      })
      .catch((err) => {
        if (active) {
          setVisitError(
            err instanceof Error ? err.message : '来店スケジュールの読み込みに失敗しました'
          );
        }
      })
      .finally(() => {
        if (active) setVisitLoading(false);
      });
    void fetchHallEvents(false)
      .then((data) => {
        if (active) setHallEventsPayload(data);
      })
      .catch(() => {
        // 店舗イベント読込失敗時は空表示
      });
    return () => {
      active = false;
    };
  }, []);

  const handleReloadVisits = () => {
    if (visitLoading || visitRefreshing) return;
    setVisitRefreshing(true);
    setVisitError(null);
    void fetchVisitSchedule(true)
      .then((data) => setVisitPayload(data))
      .catch((err) => {
        setVisitError(
          err instanceof Error ? err.message : '来店スケジュールの読み込みに失敗しました'
        );
      })
      .finally(() => setVisitRefreshing(false));
  };

  const handleChangeVisitPrefecture = (nextPref: string) => {
    setVisitPrefecture(nextPref);
    setVisitPrefectureFilter(nextPref === 'activity' ? 'all' : nextPref);
  };

  const handleToggleHallEvent = async (event: HallEventItem) => {
    const busyKey = `hallEvent:${event.id}`;
    if (busyCandidateKey === busyKey) return;
    setBusyCandidateKey(busyKey);
    try {
      await onToggleHallEventInCalendar(event);
    } finally {
      setBusyCandidateKey(null);
    }
  };

  const handleToggleVisit = async (visit: VisitScheduleItem) => {
    const busyKey = `visit:${visit.id}`;
    if (busyCandidateKey === busyKey) return;
    setBusyCandidateKey(busyKey);
    try {
      await onToggleVisitInCalendar(visit);
    } finally {
      setBusyCandidateKey(null);
    }
  };

  const handleToggleSpecialDay = async (
    dateKey: string,
    hallId: string,
    hallName: string,
    specialDayLabels: string[]
  ) => {
    const busyKey = `special:${dateKey}:${hallId}`;
    if (busyCandidateKey === busyKey) return;
    setBusyCandidateKey(busyKey);
    try {
      await onToggleSpecialDayInCalendar(dateKey, hallId, hallName, specialDayLabels);
    } finally {
      setBusyCandidateKey(null);
    }
  };

  const handleDeleteEvent = async (hallId: string, eventId: string, title: string) => {
    const key = `${hallId}:${eventId}`;
    if (deletingEventKey === key) return;
    setDeletingEventKey(key);
    try {
      await onDeleteScheduledEvent(hallId, eventId, title);
    } finally {
      setDeletingEventKey(null);
    }
  };

  const hallById = useMemo(() => {
    const map = new Map<string, HallPreset>();
    for (const h of halls) map.set(h.id, h);
    return map;
  }, [halls]);

  // --- 登録済み（カレンダー表示） ---
  const scheduledMonthEntries = useMemo(
    () => Array.from(scheduledMonthHighlights.entries()).sort((a, b) => a[0].localeCompare(b[0])),
    [scheduledMonthHighlights]
  );

  const registeredHallOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const [, list] of scheduledMonthEntries) {
      for (const h of list) {
        if (!seen.has(h.hallId)) seen.set(h.hallId, h.hallName);
      }
    }
    return Array.from(seen.entries());
  }, [scheduledMonthEntries]);

  const effectiveSelectedHallId =
    selectedHallId !== 'all' && registeredHallOptions.some(([id]) => id === selectedHallId)
      ? selectedHallId
      : 'all';

  const scheduledTotalCount = useMemo(() => {
    let total = 0;
    for (const [, list] of scheduledMonthEntries) {
      for (const h of list) total += h.scheduledEvents.length;
    }
    return total;
  }, [scheduledMonthEntries]);

  const filteredRegisteredEntries = useMemo(() => {
    const applyUpcoming = isCurrentMonth && upcomingOnly;
    const rows: Array<{ dateKey: string; items: DayHallHighlight[] }> = [];
    for (const [dateKey, list] of scheduledMonthEntries) {
      if (applyUpcoming && dateKey < todayDateKey) continue;
      const items =
        effectiveSelectedHallId === 'all'
          ? list
          : list.filter((h) => h.hallId === effectiveSelectedHallId);
      if (items.length > 0) rows.push({ dateKey, items });
    }
    return rows;
  }, [scheduledMonthEntries, isCurrentMonth, upcomingOnly, todayDateKey, effectiveSelectedHallId]);

  const registeredHallSelectOptions = useMemo(
    () => [
      { value: 'all', label: `全店舗（${registeredHallOptions.length}店）` },
      ...registeredHallOptions.map(([hallId, hallName]) => ({ value: hallId, label: hallName })),
    ],
    [registeredHallOptions]
  );

  const hasPastRegisteredHidden =
    isCurrentMonth &&
    upcomingOnly &&
    scheduledMonthEntries.length > 0 &&
    filteredRegisteredEntries.length === 0;

  // --- 特定日・来店（候補） ---
  const specialMonthEntries = useMemo(() => {
    const rows: Array<{ dateKey: string; items: DayHallHighlight[] }> = [];
    const sorted = Array.from(monthHighlights.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    for (const [dateKey, list] of sorted) {
      const specials = list.filter((h) => h.specialDayLabels.length > 0);
      if (specials.length > 0) rows.push({ dateKey, items: specials });
    }
    return rows;
  }, [monthHighlights]);

  const specialHallOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const entry of specialMonthEntries) {
      for (const h of entry.items) {
        if (!seen.has(h.hallId)) seen.set(h.hallId, h.hallName);
      }
    }
    return Array.from(seen.entries());
  }, [specialMonthEntries]);

  const effectiveSelectedSpecialHallId =
    selectedSpecialHallId !== 'all' &&
    specialHallOptions.some(([id]) => id === selectedSpecialHallId)
      ? selectedSpecialHallId
      : 'all';

  const specialHallSelectOptions = useMemo(
    () => [
      { value: 'all', label: `全店舗（${specialHallOptions.length}店）` },
      ...specialHallOptions.map(([hallId, hallName]) => ({ value: hallId, label: hallName })),
    ],
    [specialHallOptions]
  );

  const monthVisitItems = useMemo(() => {
    const prefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`;
    return (visitPayload?.items ?? []).filter((item) => item.dateKey.startsWith(prefix));
  }, [visitPayload, year, monthIndex]);

  const visitPrefectureOptions = useMemo(() => {
    const prefs = extractVisitPrefectures(monthVisitItems);
    if (
      visitPrefecture !== 'all' &&
      visitPrefecture !== 'activity' &&
      !prefs.includes(visitPrefecture)
    ) {
      prefs.push(visitPrefecture);
    }
    const activityCnt =
      activityAreas.length > 0
        ? monthVisitItems.filter((item) => activityAreas.includes(item.prefecture)).length
        : monthVisitItems.length;
    return [
      ...(activityAreas.length > 0
        ? [
            {
              value: 'activity',
              label: `マイエリア：${formatActivityAreasSummary(activityAreas)}（${activityCnt}件）`,
            },
          ]
        : []),
      { value: 'all', label: `全国（${monthVisitItems.length}件）` },
      ...prefs.map((p) => {
        const cnt = monthVisitItems.filter((item) => item.prefecture === p).length;
        return { value: p, label: `${p}（${cnt}件）` };
      }),
    ];
  }, [monthVisitItems, visitPrefecture, activityAreas]);

  const monthHallEvents = useMemo(() => {
    const prefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`;
    return (hallEventsPayload?.items ?? []).filter((ev) => ev.dateKey.startsWith(prefix));
  }, [hallEventsPayload, year, monthIndex]);

  const candidateDateGroups = useMemo(() => {
    const applyUpcoming = isCurrentMonth && upcomingOnly;
    const normalizedQ = normalizeSearchKey(eventQuery);
    const map = new Map<
      string,
      {
        specials: DayHallHighlight[];
        hallEvents: HallEventItem[];
        visits: VisitScheduleItem[];
      }
    >();

    const ensureBucket = (dateKey: string) => {
      const existing = map.get(dateKey);
      if (existing) return existing;
      const created = {
        specials: [] as DayHallHighlight[],
        hallEvents: [] as HallEventItem[],
        visits: [] as VisitScheduleItem[],
      };
      map.set(dateKey, created);
      return created;
    };

    if (candidateSource === 'all' || candidateSource === 'special') {
      for (const entry of specialMonthEntries) {
        if (applyUpcoming && entry.dateKey < todayDateKey) continue;
        let filtered =
          candidateSource === 'special' && effectiveSelectedSpecialHallId !== 'all'
            ? entry.items.filter((h) => h.hallId === effectiveSelectedSpecialHallId)
            : entry.items;
        if (normalizedQ) {
          filtered = filtered.filter((h) =>
            normalizeSearchKey(`${h.hallName} ${h.specialDayLabels.join(' ')}`).includes(normalizedQ)
          );
        }
        if (filtered.length > 0) {
          ensureBucket(entry.dateKey).specials.push(...filtered);
        }
      }
    }

    if (candidateSource === 'all' || candidateSource === 'hallEvents') {
      for (const ev of monthHallEvents) {
        if (applyUpcoming && ev.dateKey < todayDateKey) continue;
        if (eventScope === 'registered') {
          if (!isHallRegisteredInMyList(ev.hallName, halls, ev.hallCatalogId)) continue;
        } else if (activityAreas.length > 0 && !activityAreas.includes(ev.prefecture)) {
          continue;
        }
        if (normalizedQ) {
          const hay = normalizeSearchKey(
            `${ev.hallName} ${ev.prefecture} ${ev.area ?? ''} ${ev.title} ${ev.media ?? ''}`
          );
          if (!hay.includes(normalizedQ)) continue;
        }
        ensureBucket(ev.dateKey).hallEvents.push(ev);
      }
    }

    if (candidateSource === 'all' || candidateSource === 'visits') {
      const groupedVisits = groupVisitsByDateForMonth(
        visitPayload?.items ?? [],
        year,
        monthIndex,
        {
          media: candidateSource === 'visits' ? visitMediaFilter : 'all',
          prefecture: visitPrefecture === 'activity' ? 'all' : visitPrefecture,
          prefectures: visitPrefecture === 'activity' ? activityAreas : undefined,
          minDateKey: applyUpcoming ? todayDateKey : undefined,
        }
      );
      for (const group of groupedVisits) {
        const filteredVisits = group.items.filter((item) => {
          if (eventScope === 'registered') {
            if (!item.hallName || !isHallRegisteredInMyList(item.hallName, halls)) return false;
          }
          if (normalizedQ) {
            const hay = normalizeSearchKey(
              `${item.hallName} ${item.prefecture} ${item.area ?? ''} ${item.performers.join(' ')}`
            );
            if (!hay.includes(normalizedQ)) return false;
          }
          return true;
        });
        if (filteredVisits.length > 0) {
          ensureBucket(group.dateKey).visits.push(...filteredVisits);
        }
      }
    }

    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([dateKey, bucket]) => ({ dateKey, ...bucket }));
  }, [
    candidateSource,
    isCurrentMonth,
    upcomingOnly,
    todayDateKey,
    eventScope,
    eventQuery,
    halls,
    activityAreas,
    specialMonthEntries,
    effectiveSelectedSpecialHallId,
    monthHallEvents,
    visitPayload,
    year,
    monthIndex,
    visitMediaFilter,
    visitPrefecture,
  ]);

  const hasAnySpecialRule = specialMonthEntries.length > 0;
  const hasPastCandidatesHidden =
    isCurrentMonth &&
    upcomingOnly &&
    candidateDateGroups.length === 0 &&
    ((candidateSource !== 'visits' && (hasAnySpecialRule || monthHallEvents.length > 0)) ||
      (candidateSource !== 'special' && monthVisitItems.length > 0));

  const listHeading = isCurrentMonth ? '今月のイベント日' : `${monthIndex + 1}月のイベント日`;
  const fallbackAddDateKey = isCurrentMonth
    ? todayDateKey
    : `${year}-${String(monthIndex + 1).padStart(2, '0')}-01`;

  return (
    <div className="mx-auto w-full max-w-[1040px] space-y-3 px-3 pt-3 pb-4 lg:px-6 lg:py-4">
      {/* 上部見出し・サマリー・追加ボタン */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <h2 className="text-[15px] font-bold text-chalk">{listHeading}</h2>
            <span className="truncate font-num text-[12px] text-pewter">
              {scheduledTotalCount > 0
                ? `カレンダー登録 ${scheduledTotalCount}件`
                : 'カレンダー未登録'}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onAddEventForDate(fallbackAddDateKey)}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[10px] bg-brass px-3.5 text-[13px] font-bold text-on-brass shadow-xs active:bg-brass-pressed"
        >
          <Plus className="h-4 w-4" />
          <span>予定追加</span>
        </button>
      </div>

      {/* メイン2タブ：「登録済み（カレンダー表示）」／「特定日・来店」 */}
      <div className="space-y-2">
        <div
          role="tablist"
          aria-label="イベント表示切替"
          className="ui-segment-track grid grid-cols-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mainTab === 'registered'}
            onClick={() => setMainTab('registered')}
            className={`inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap px-2 text-[13px] font-semibold transition-colors ${
              mainTab === 'registered' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
            }`}
          >
            <CalendarCheck2 className="h-3.5 w-3.5 shrink-0" />
            <span>登録済み</span>
            {scheduledTotalCount > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 font-num text-[10.5px] font-bold leading-none ${
                  mainTab === 'registered'
                    ? 'bg-brass/20 text-brass'
                    : 'bg-panel-raised text-pewter'
                }`}
              >
                {scheduledTotalCount}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mainTab === 'candidates'}
            onClick={() => setMainTab('candidates')}
            className={`inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap px-2 text-[13px] font-semibold transition-colors ${
              mainTab === 'candidates' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>特定日・来店</span>
          </button>
        </div>

        {/* タブ別フィルタコントロール */}
        {mainTab === 'registered' ? (
          scheduledMonthEntries.length > 0 &&
          (registeredHallOptions.length >= 2 || isCurrentMonth) && (
            <div className="flex items-center gap-2">
              {registeredHallOptions.length >= 2 && (
                <CompactSelect
                  ariaLabel="店舗で絞り込み"
                  value={effectiveSelectedHallId}
                  onChange={setSelectedHallId}
                  options={registeredHallSelectOptions}
                  className="h-10 min-w-0 flex-1 rounded-[12px] border-transparent bg-panel px-3 text-chalk shadow-xs"
                  textClassName="text-[13px] font-semibold"
                />
              )}

              {isCurrentMonth && (
                <button
                  type="button"
                  aria-pressed={upcomingOnly}
                  onClick={() => setUpcomingOnly((v) => !v)}
                  className={`inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[12px] px-3.5 text-[12.5px] font-semibold shadow-xs transition-colors ${
                    registeredHallOptions.length < 2 ? 'w-full' : ''
                  } ${
                    upcomingOnly
                      ? 'bg-jade/16 text-jade'
                      : 'bg-panel text-pewter active:text-chalk'
                  }`}
                >
                  {upcomingOnly && <Check className="h-3.5 w-3.5 shrink-0" />}
                  <span>今日以降のみ</span>
                </button>
              )}
            </div>
          )
        ) : (
          <div className="space-y-2">
            {/* 表示スコープ：登録店舗のみ ／ マイエリア検索 */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="grid min-w-0 flex-1 grid-cols-2 gap-1 rounded-[8px] border border-hairline bg-panel p-1">
                <button
                  type="button"
                  onClick={() => setEventScope('registered')}
                  className={`h-8 rounded-[6px] px-2 text-[12px] font-semibold transition-colors ${
                    eventScope === 'registered'
                      ? 'bg-brass text-on-brass'
                      : 'text-pewter active:text-chalk'
                  }`}
                >
                  登録店舗のみ
                </button>
                <button
                  type="button"
                  onClick={() => setEventScope('area')}
                  className={`h-8 rounded-[6px] px-2 text-[12px] font-semibold transition-colors ${
                    eventScope === 'area'
                      ? 'bg-brass text-on-brass'
                      : 'text-pewter active:text-chalk'
                  }`}
                >
                  エリア全体・検索
                </button>
              </div>
              {isCurrentMonth && (
                <button
                  type="button"
                  aria-pressed={upcomingOnly}
                  onClick={() => setUpcomingOnly((v) => !v)}
                  className={`inline-flex h-10 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[8px] px-3 text-[12px] font-semibold shadow-xs transition-colors ${
                    upcomingOnly
                      ? 'bg-jade/16 text-jade'
                      : 'bg-panel text-pewter active:text-chalk'
                  }`}
                >
                  {upcomingOnly && <Check className="h-3.5 w-3.5 shrink-0" />}
                  <span>今日以降</span>
                </button>
              )}
            </div>

            {eventScope === 'area' && (
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-pewter" />
                <input
                  type="text"
                  value={eventQuery}
                  onChange={(e) => setEventQuery(e.target.value)}
                  placeholder="店名・エリア・取材名・演者名で検索"
                  className="h-10 w-full rounded-[10px] border border-control-border bg-panel pr-3 pl-9 text-[16px] text-chalk placeholder:text-pewter/55 focus:border-brass focus:outline-none"
                />
              </div>
            )}

            {/* 1段目：すべて / 特定日 / 取材・周年 / 来店 */}
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  ['all', 'すべて'],
                  ['special', '特定日'],
                  ['hallEvents', '取材・周年'],
                  ['visits', '来店'],
                ] as const
              ).map(([key, label]) => {
                const active = candidateSource === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCandidateSource(key)}
                    className={`inline-flex h-9 items-center justify-center rounded-[8px] px-1.5 text-[11.5px] font-semibold shadow-xs transition-colors ${
                      active
                        ? 'bg-panel-raised text-chalk'
                        : 'bg-panel text-pewter active:text-chalk'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* 2段目：サブ切替に応じた絞り込み */}
            {candidateSource === 'special' ? (
              specialHallOptions.length >= 2 && (
                <CompactSelect
                  ariaLabel="店舗で絞り込み"
                  value={effectiveSelectedSpecialHallId}
                  onChange={setSelectedSpecialHallId}
                  options={specialHallSelectOptions}
                  className="h-10 w-full rounded-[12px] border-transparent bg-panel px-3 text-chalk shadow-xs"
                  textClassName="text-[13px] font-semibold"
                />
              )
            ) : candidateSource === 'visits' ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', '全媒体'],
                      ['slopachi', 'スロパチ'],
                      ['sevens', 'セブンズTV'],
                    ] as const
                  ).map(([key, label]) => {
                    const active = visitMediaFilter === key;
                    const activeClass =
                      key === 'slopachi'
                        ? 'bg-crimson/16 text-crimson'
                        : key === 'sevens'
                          ? 'bg-brass/18 text-brass'
                          : 'bg-panel-raised text-chalk';
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setVisitMediaFilter(key)}
                        className={`inline-flex h-9 items-center gap-1 rounded-[8px] px-3 text-[12px] font-semibold shadow-xs transition-colors ${
                          active ? activeClass : 'bg-panel text-pewter active:text-chalk'
                        }`}
                      >
                        {key === 'slopachi' && <Flame className="h-3 w-3 shrink-0" />}
                        {key === 'sevens' && <Sparkles className="h-3 w-3 shrink-0" />}
                        <span>{label}</span>
                      </button>
                    );
                  })}

                  <div className="ml-auto flex items-center gap-1.5">
                    {visitPayload?.updatedAt && (
                      <span className="font-num text-[10.5px] text-pewter/80">
                        更新 {visitPayload.updatedAt}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleReloadVisits}
                      disabled={visitLoading || visitRefreshing}
                      aria-label="来店スケジュールを再読み込み"
                      className="hit-44 inline-flex h-9 w-9 items-center justify-center rounded-full bg-panel text-pewter shadow-xs active:text-chalk disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${visitRefreshing ? 'animate-spin text-brass' : ''}`}
                      />
                    </button>
                  </div>
                </div>

                <CompactSelect
                  ariaLabel="都道府県で絞り込み"
                  value={visitPrefecture}
                  onChange={handleChangeVisitPrefecture}
                  options={visitPrefectureOptions}
                  className="h-10 w-full rounded-[12px] border-transparent bg-panel px-3 text-chalk shadow-xs"
                  textClassName="text-[13px] font-semibold"
                />
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <CompactSelect
                  ariaLabel="都道府県で絞り込み（来店）"
                  value={visitPrefecture}
                  onChange={handleChangeVisitPrefecture}
                  options={visitPrefectureOptions}
                  className="h-10 min-w-0 flex-1 rounded-[12px] border-transparent bg-panel px-3 text-chalk shadow-xs"
                  textClassName="text-[13px] font-semibold"
                />
                <div className="flex shrink-0 items-center gap-1.5">
                  {visitPayload?.updatedAt && (
                    <span className="hidden font-num text-[10.5px] text-pewter/80 sm:inline">
                      更新 {visitPayload.updatedAt}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleReloadVisits}
                    disabled={visitLoading || visitRefreshing}
                    aria-label="来店スケジュールを再読み込み"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-panel text-pewter shadow-xs active:text-chalk disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${visitRefreshing ? 'animate-spin text-brass' : ''}`}
                    />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* タブ本体 */}
      {mainTab === 'registered' ? (
        <HomeEventsRegisteredTab
          todayDateKey={todayDateKey}
          hallById={hallById}
          dailyTotals={dailyTotals}
          scheduledMonthEntriesLength={scheduledMonthEntries.length}
          filteredRegisteredEntries={filteredRegisteredEntries}
          hasPastRegisteredHidden={hasPastRegisteredHidden}
          deletingEventKey={deletingEventKey}
          fallbackAddDateKey={fallbackAddDateKey}
          onShowAllDates={() => setUpcomingOnly(false)}
          onOpenCandidates={() => setMainTab('candidates')}
          onResetFilters={() => {
            setSelectedHallId('all');
            setUpcomingOnly(false);
          }}
          onAddEventForDate={onAddEventForDate}
          onJumpToDateCalendar={onJumpToDateCalendar}
          onSelectHall={onSelectHall}
          onDeleteEvent={handleDeleteEvent}
        />
      ) : (
        <HomeEventsCandidatesTab
          todayDateKey={todayDateKey}
          halls={halls}
          hallById={hallById}
          candidateSource={candidateSource}
          visitLoading={visitLoading}
          visitError={visitError}
          visitPayload={visitPayload}
          candidateDateGroups={candidateDateGroups}
          hasPastCandidatesHidden={hasPastCandidatesHidden}
          hasAnySpecialRule={hasAnySpecialRule}
          busyCandidateKey={busyCandidateKey}
          onReloadVisits={handleReloadVisits}
          onShowAllDates={() => setUpcomingOnly(false)}
          onResetFilters={() => {
            setCandidateSource('all');
            setEventScope('registered');
            setEventQuery('');
            setVisitMediaFilter('all');
            handleChangeVisitPrefecture(activityAreas.length > 0 ? 'activity' : 'all');
            setSelectedSpecialHallId('all');
          }}
          onSelectHall={onSelectHall}
          onOpenMyList={onOpenMyList}
          onToggleSpecialDay={handleToggleSpecialDay}
          onToggleHallEvent={handleToggleHallEvent}
          onToggleVisit={handleToggleVisit}
        />
      )}
    </div>
  );
}
