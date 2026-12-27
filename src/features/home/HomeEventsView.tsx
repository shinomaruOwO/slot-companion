import { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Flame,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { CompactSelect } from '../../components/CompactSelect';
import {
  fetchHallEvents,
  getCachedHallEvents,
  type HallEventItem,
  type HallEventsPayload,
} from '../../db/hallCatalog';
import {
  formatActivityAreasSummary,
  getVisitPrefectureFilter,
  setVisitPrefectureFilter,
} from '../../db/uiPrefs';
import { useActivityAreas } from '../../hooks/useUserProfile';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { INITIAL_TAB_POLICY } from '../../domain/policies';
import type { HallPreset } from '../../db/types';
import {
  extractVisitPrefectures,
  fetchVisitSchedule,
  getCachedVisitSchedule,
  type VisitMediaKind,
  type VisitScheduleItem,
  type VisitSchedulePayload,
} from '../../db/visitSchedule';
import type { DayHallHighlight } from '../mylist/hallEvents';
import {
  buildCandidateDateGroups,
  type CandidateSourceFilter,
  type EventScopeFilter,
} from './homeEventsAggregation';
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
  onShiftMonth?: (delta: number) => void;
  onJumpCurrentMonth?: () => void;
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

export function HomeEventsView({
  year,
  monthIndex,
  todayDateKey,
  isCurrentMonth,
  halls,
  monthHighlights,
  scheduledMonthHighlights,
  dailyTotals,
  onShiftMonth,
  onJumpCurrentMonth,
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
  const [userEventScope, setUserEventScope] = useState<EventScopeFilter | null>(null);
  const eventScope: EventScopeFilter =
    userEventScope ?? (halls.length > 0 ? 'registered' : 'area');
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
  const [filterPanelOpen, setFilterPanelOpen] = useState(false);

  const tabSwipe = useHorizontalSwipe({
    canSwipeLeft: mainTab === 'registered',
    canSwipeRight: mainTab === 'candidates',
    onSwipeLeft: () => {
      if (mainTab === 'registered') setMainTab('candidates');
    },
    onSwipeRight: () => {
      if (mainTab === 'candidates') setMainTab('registered');
    },
  });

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

  const candidateDateGroups = useMemo(
    () =>
      buildCandidateDateGroups({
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
        visitItems: visitPayload?.items ?? [],
        year,
        monthIndex,
        visitMediaFilter,
        visitPrefecture,
      }),
    [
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
    ]
  );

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

  const areaSummaryShort =
    visitPrefecture === 'all'
      ? '全国'
      : visitPrefecture === 'activity'
        ? formatActivityAreasSummary(activityAreas)
        : visitPrefecture.replace(/[都府県]$/, '');
  const filterSummaryParts: string[] = [
    eventScope === 'registered' ? '登録店舗' : 'エリア全体',
  ];
  if (isCurrentMonth && upcomingOnly) filterSummaryParts.push('今日以降');
  if (candidateSource === 'visits' && visitMediaFilter !== 'all') {
    filterSummaryParts.push(visitMediaFilter === 'slopachi' ? 'スロパチ' : 'セブンズTV');
  }
  if (candidateSource !== 'special') {
    filterSummaryParts.push(areaSummaryShort);
  }
  if (eventQuery.trim()) {
    filterSummaryParts.push(`「${eventQuery.trim()}」`);
  }
  const filterSummaryText = filterSummaryParts.join('・');

  return (
    <div className="mx-auto w-full max-w-[1040px] space-y-2.5 px-3 pt-1.5 pb-4 lg:px-6 lg:py-4">
      {/* 1行目：月ナビ（埋込時）または見出し ＋ 予定追加 */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        {onShiftMonth ? (
          <div className="flex min-w-0 items-center gap-0.5">
            <button
              type="button"
              onClick={() => onShiftMonth(-1)}
              aria-label="前の月"
              className="hit-44 flex h-9 w-8 shrink-0 items-center justify-center rounded-full text-pewter active:bg-panel-raised active:text-chalk"
            >
              <ChevronLeft className="h-4.5 w-4.5" />
            </button>
            <h2 className="shrink-0 font-num text-[15px] font-bold text-chalk">
              {year}年{monthIndex + 1}月
            </h2>
            <button
              type="button"
              onClick={() => onShiftMonth(1)}
              aria-label="次の月"
              className="hit-44 flex h-9 w-8 shrink-0 items-center justify-center rounded-full text-pewter active:bg-panel-raised active:text-chalk"
            >
              <ChevronRight className="h-4.5 w-4.5" />
            </button>
            {!isCurrentMonth && onJumpCurrentMonth && (
              <button
                type="button"
                onClick={onJumpCurrentMonth}
                className="hit-44 ml-1 h-9 shrink-0 rounded-[8px] bg-panel px-2.5 text-[12px] font-semibold text-brass shadow-xs active:bg-panel-raised"
              >
                今月
              </button>
            )}
          </div>
        ) : (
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
        )}
        <button
          type="button"
          onClick={() => onAddEventForDate(fallbackAddDateKey)}
          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[10px] bg-brass px-3 text-[12.5px] font-bold text-on-brass shadow-xs active:bg-brass-pressed"
        >
          <Plus className="h-4 w-4" />
          <span>予定追加</span>
        </button>
      </div>

      {/* 2行目：メイン2タブ（「登録済み」／「特定日・来店」） */}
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
            className={`inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap px-2 text-[12.5px] font-semibold transition-colors ${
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
            className={`inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap px-2 text-[12.5px] font-semibold transition-colors ${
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
                  className="h-9 min-w-0 flex-1 rounded-[10px] border-transparent bg-panel px-3 text-chalk shadow-xs"
                  textClassName="text-[12.5px] font-semibold"
                />
              )}

              {isCurrentMonth && (
                <button
                  type="button"
                  aria-pressed={upcomingOnly}
                  onClick={() => setUpcomingOnly((v) => !v)}
                  className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-[12px] font-semibold shadow-xs transition-colors ${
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
            {/* 3行目：種別4均等グリッド */}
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

            {/* 1行コンパクト検索・絞り込みサマリーバー */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-expanded={filterPanelOpen}
                onClick={() => setFilterPanelOpen((v) => !v)}
                className={`flex h-9 min-w-0 flex-1 items-center justify-between gap-2 rounded-[10px] px-3 text-[12px] font-semibold shadow-xs transition-colors ${
                  filterPanelOpen || eventQuery.trim()
                    ? 'bg-brass/14 text-brass ring-1 ring-brass/35'
                    : 'bg-panel text-chalk active:bg-panel-raised'
                }`}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-brass" />
                  <span className="truncate">{filterSummaryText}</span>
                </span>
                {filterPanelOpen ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-pewter" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-pewter" />
                )}
              </button>

              <button
                type="button"
                onClick={handleReloadVisits}
                disabled={visitLoading || visitRefreshing}
                aria-label="来店スケジュールを再読み込み"
                className="hit-44 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-panel text-pewter shadow-xs active:text-chalk disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-4 w-4 ${visitRefreshing ? 'animate-spin text-brass' : ''}`}
                />
              </button>
            </div>

            {/* 折りたたみ絞り込みパネル */}
            {filterPanelOpen && (
              <div className="space-y-2.5 rounded-[14px] bg-panel p-3 shadow-[var(--ios-card-shadow)]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="grid min-w-0 flex-1 grid-cols-2 gap-1 rounded-[9px] border border-hairline bg-obsidian p-0.5">
                    <button
                      type="button"
                      onClick={() => setUserEventScope('registered')}
                      className={`h-9 rounded-[7px] px-2 text-[12px] font-semibold transition-colors ${
                        eventScope === 'registered'
                          ? 'bg-brass text-on-brass'
                          : 'text-pewter active:text-chalk'
                      }`}
                    >
                      登録店舗のみ
                    </button>
                    <button
                      type="button"
                      onClick={() => setUserEventScope('area')}
                      className={`h-9 rounded-[7px] px-2 text-[12px] font-semibold transition-colors ${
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
                      className={`inline-flex h-9 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[8px] px-3 text-[12px] font-semibold transition-colors ${
                        upcomingOnly
                          ? 'bg-jade/16 text-jade'
                          : 'bg-obsidian text-pewter active:text-chalk'
                      }`}
                    >
                      {upcomingOnly && <Check className="h-3.5 w-3.5 shrink-0" />}
                      <span>今日以降</span>
                    </button>
                  )}
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-pewter" />
                  <input
                    type="text"
                    value={eventQuery}
                    onChange={(e) => {
                      const next = e.target.value;
                      setEventQuery(next);
                      if (next.trim() && eventScope !== 'area') {
                        setUserEventScope('area');
                      }
                    }}
                    placeholder="店名・エリア・取材名・演者名で検索"
                    className="h-10 w-full rounded-[10px] border border-control-border bg-obsidian pr-3 pl-9 text-[16px] text-chalk placeholder:text-pewter/55 focus:border-brass focus:outline-none"
                  />
                </div>

                {candidateSource === 'visits' && (
                  <div className="grid grid-cols-3 gap-1.5">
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
                          className={`inline-flex h-9 items-center justify-center gap-1 rounded-[8px] px-2 text-[12px] font-semibold transition-colors ${
                            active ? activeClass : 'bg-obsidian text-pewter active:text-chalk'
                          }`}
                        >
                          {key === 'slopachi' && <Flame className="h-3 w-3 shrink-0" />}
                          {key === 'sevens' && <Sparkles className="h-3 w-3 shrink-0" />}
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {candidateSource === 'special' ? (
                  specialHallOptions.length >= 2 && (
                    <CompactSelect
                      ariaLabel="店舗で絞り込み"
                      value={effectiveSelectedSpecialHallId}
                      onChange={setSelectedSpecialHallId}
                      options={specialHallSelectOptions}
                      className="h-10 w-full rounded-[10px] border-hairline bg-obsidian px-3 text-chalk"
                      textClassName="text-[13px] font-semibold"
                    />
                  )
                ) : (
                  <CompactSelect
                    ariaLabel="都道府県で絞り込み"
                    value={visitPrefecture}
                    onChange={handleChangeVisitPrefecture}
                    options={visitPrefectureOptions}
                    className="h-10 w-full rounded-[10px] border-hairline bg-obsidian px-3 text-chalk"
                    textClassName="text-[13px] font-semibold"
                  />
                )}

                {visitPayload?.updatedAt && (
                  <div className="text-right font-num text-[10.5px] text-pewter/80">
                    来店データ更新：{visitPayload.updatedAt}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* タブ本体 */}
      <div
        {...tabSwipe.handlers}
        style={{
          transform: tabSwipe.dragOffset ? `translateX(${tabSwipe.dragOffset}px)` : undefined,
          transition: tabSwipe.isSwiping ? 'none' : 'transform 160ms ease-out',
        }}
      >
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
            setUserEventScope(null);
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
    </div>
  );
}
