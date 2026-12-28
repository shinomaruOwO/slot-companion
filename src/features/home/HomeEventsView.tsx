import { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck2,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { BottomSheet } from '../../components/BottomSheet';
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
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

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

  const candidateTotalHits = useMemo(
    () =>
      candidateDateGroups.reduce(
        (sum, g) => sum + g.specials.length + g.hallEvents.length + g.visits.length,
        0
      ),
    [candidateDateGroups]
  );

  const defaultPrefecture = activityAreas.length > 0 ? 'activity' : 'all';
  const activeCandidateChips: { id: string; label: string; onClear: () => void }[] = [];
  if (candidateSource !== 'all') {
    const labelMap: Record<CandidateSourceFilter, string> = {
      all: 'すべて',
      special: '特定日',
      hallEvents: '取材・周年',
      visits: '来店',
    };
    activeCandidateChips.push({
      id: 'source',
      label: labelMap[candidateSource],
      onClear: () => setCandidateSource('all'),
    });
  }
  if (eventQuery.trim()) {
    activeCandidateChips.push({
      id: 'query',
      label: `「${eventQuery.trim()}」`,
      onClear: () => setEventQuery(''),
    });
  }
  if (candidateSource === 'visits' && visitMediaFilter !== 'all') {
    activeCandidateChips.push({
      id: 'media',
      label: visitMediaFilter === 'slopachi' ? 'スロパチ' : 'セブンズTV',
      onClear: () => setVisitMediaFilter('all'),
    });
  }
  if (isCurrentMonth && !upcomingOnly) {
    activeCandidateChips.push({
      id: 'past',
      label: '過去日含む',
      onClear: () => setUpcomingOnly(true),
    });
  }
  if (candidateSource !== 'special' && visitPrefecture !== defaultPrefecture) {
    activeCandidateChips.push({
      id: 'pref',
      label: visitPrefecture === 'all' ? '全国' : visitPrefecture.replace(/[都府県]$/, ''),
      onClear: () => handleChangeVisitPrefecture(defaultPrefecture),
    });
  }

  const resetAllCandidateFilters = () => {
    setCandidateSource('all');
    setUserEventScope(null);
    setEventQuery('');
    setVisitMediaFilter('all');
    handleChangeVisitPrefecture(defaultPrefecture);
    setSelectedSpecialHallId('all');
    setUpcomingOnly(true);
  };

  const hasRegisteredFilterControls =
    scheduledMonthEntries.length > 0 &&
    (registeredHallOptions.length >= 2 || isCurrentMonth);

  return (
    <div className="mx-auto w-full max-w-[1040px] space-y-2 px-3 pt-0.5 pb-4 lg:px-6 lg:py-4">
      {/* 統合コントロールバー（埋込時は月ナビ＋登録済/探す＋絞り込み＋追加を1行に圧縮） */}
      <div className="space-y-2">
        {onShiftMonth ? (
          <div className="flex items-center gap-1.5">
            <div className="flex shrink-0 items-center">
              <button
                type="button"
                onClick={() => onShiftMonth(-1)}
                aria-label="前の月"
                className="hit-44 flex h-9 w-7 shrink-0 items-center justify-center rounded-full text-pewter active:bg-panel-raised active:text-chalk"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <h2 className="min-w-[38px] shrink-0 text-center font-num text-[14.5px] font-bold text-chalk">
                {monthIndex + 1}月
              </h2>
              <button
                type="button"
                onClick={() => onShiftMonth(1)}
                aria-label="次の月"
                className="hit-44 flex h-9 w-7 shrink-0 items-center justify-center rounded-full text-pewter active:bg-panel-raised active:text-chalk"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div
              role="tablist"
              aria-label="イベント表示切替"
              className="ui-segment-track grid min-w-0 flex-1 grid-cols-2"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mainTab === 'registered'}
                onClick={() => setMainTab('registered')}
                className={`inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap px-1.5 text-[12px] font-semibold transition-colors ${
                  mainTab === 'registered' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
                }`}
              >
                <span>登録済</span>
                {scheduledTotalCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-num text-[10px] font-bold leading-none ${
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
                className={`inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap px-1.5 text-[12px] font-semibold transition-colors ${
                  mainTab === 'candidates' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
                }`}
              >
                <span>探す</span>
              </button>
            </div>

            {mainTab === 'candidates' && (
              <button
                type="button"
                aria-label="イベントを絞り込み"
                onClick={() => setFilterSheetOpen(true)}
                className={`hit-44 relative inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-[10px] px-2.5 text-[12px] font-semibold shadow-xs transition-colors ${
                  activeCandidateChips.length > 0
                    ? 'bg-brass/16 text-brass ring-1 ring-brass/40'
                    : 'bg-panel text-chalk active:bg-panel-raised'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-brass" />
                {activeCandidateChips.length > 0 && (
                  <span className="rounded-full bg-brass px-1.5 py-0.5 font-num text-[10px] font-bold leading-none text-on-brass">
                    {activeCandidateChips.length}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => onAddEventForDate(fallbackAddDateKey)}
              aria-label="予定を追加"
              className="hit-44 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brass text-on-brass shadow-xs active:bg-brass-pressed"
            >
              <Plus className="h-4.5 w-4.5" />
            </button>
          </div>
        ) : (
          <>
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
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[10px] bg-brass px-3 text-[12.5px] font-bold text-on-brass shadow-xs active:bg-brass-pressed"
              >
                <Plus className="h-4 w-4" />
                <span>予定追加</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <div
                role="tablist"
                aria-label="イベント表示切替"
                className="ui-segment-track grid min-w-0 flex-1 grid-cols-2"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mainTab === 'registered'}
                  onClick={() => setMainTab('registered')}
                  className={`inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap px-2 text-[12.5px] font-semibold transition-colors ${
                    mainTab === 'registered' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
                  }`}
                >
                  <CalendarCheck2 className="h-3.5 w-3.5 shrink-0" />
                  <span>登録済</span>
                  {scheduledTotalCount > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-num text-[10px] font-bold leading-none ${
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
                  className={`inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap px-2 text-[12.5px] font-semibold transition-colors ${
                    mainTab === 'candidates' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span>探す</span>
                </button>
              </div>

              {mainTab === 'candidates' && (
                <>
                  <button
                    type="button"
                    aria-label="イベントを絞り込み"
                    onClick={() => setFilterSheetOpen(true)}
                    className={`hit-44 relative inline-flex h-9 shrink-0 items-center gap-1 rounded-[10px] px-3 text-[12px] font-semibold shadow-xs transition-colors ${
                      activeCandidateChips.length > 0
                        ? 'bg-brass/16 text-brass ring-1 ring-brass/40'
                        : 'bg-panel text-chalk active:bg-panel-raised'
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-brass" />
                    <span>絞り込み</span>
                    {activeCandidateChips.length > 0 && (
                      <span className="rounded-full bg-brass px-1.5 py-0.5 font-num text-[10px] font-bold leading-none text-on-brass">
                        {activeCandidateChips.length}
                      </span>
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
                </>
              )}
            </div>
          </>
        )}

        {onShiftMonth && !isCurrentMonth && onJumpCurrentMonth && (
          <div className="flex items-center justify-between px-0.5 text-[11.5px] text-pewter">
            <span className="font-num font-semibold">{year}年{monthIndex + 1}月を表示中</span>
            <button
              type="button"
              onClick={onJumpCurrentMonth}
              className="font-semibold text-brass active:opacity-75"
            >
              今月に戻る
            </button>
          </div>
        )}

        {/* 登録済みタブの補助フィルタ */}
        {mainTab === 'registered' && hasRegisteredFilterControls && (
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
        )}

        {/* 適用中の絞り込みコンテキストピル（適用時のみ1行表示） */}
        {mainTab === 'candidates' && activeCandidateChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 px-0.5">
            {activeCandidateChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={chip.onClear}
                aria-label={`${chip.label}の絞り込みを解除`}
                className="hit-44 inline-flex h-9 items-center gap-1 rounded-[8px] border border-brass/35 bg-brass/12 px-2.5 text-[11.5px] font-semibold text-brass active:opacity-75"
              >
                <span className="max-w-[140px] truncate">{chip.label}</span>
                <X className="h-3 w-3 shrink-0" />
              </button>
            ))}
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
            onResetFilters={resetAllCandidateFilters}
            onSelectHall={onSelectHall}
            onOpenMyList={onOpenMyList}
            onToggleSpecialDay={handleToggleSpecialDay}
            onToggleHallEvent={handleToggleHallEvent}
            onToggleVisit={handleToggleVisit}
          />
        )}
      </div>

      {/* イベント絞り込みボトムシート */}
      <BottomSheet
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title="イベント絞り込み"
        subtitle={
          visitPayload?.updatedAt ? `来店データ更新 ${visitPayload.updatedAt}` : undefined
        }
        headerAction={
          <button
            type="button"
            onClick={handleReloadVisits}
            disabled={visitLoading || visitRefreshing}
            aria-label="来店スケジュールを再読み込み"
            className="hit-44 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-panel-raised text-pewter active:text-chalk disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${visitRefreshing ? 'animate-spin text-brass' : ''}`}
            />
          </button>
        }
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={resetAllCandidateFilters}
              className="h-11 shrink-0 rounded-[10px] border border-hairline bg-panel px-4 text-[13px] font-semibold text-pewter active:text-chalk"
            >
              リセット
            </button>
            <button
              type="button"
              onClick={() => setFilterSheetOpen(false)}
              className="h-11 flex-1 rounded-[10px] bg-brass text-[14px] font-bold text-on-brass active:bg-brass-pressed"
            >
              この条件で表示（{candidateTotalHits}件）
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* キーワード検索 */}
          <div>
            <label htmlFor="event-filter-query" className="mb-1.5 block text-[12px] font-medium text-pewter">
              キーワード検索
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-pewter" />
              <input
                id="event-filter-query"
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
                className="h-11 w-full rounded-[10px] border border-control-border bg-obsidian pr-3 pl-9 text-[16px] text-chalk placeholder:text-pewter/55 focus:border-brass focus:outline-none"
              />
            </div>
          </div>

          {/* 種類4均等グリッド */}
          <div>
            <span className="mb-1.5 block text-[12px] font-medium text-pewter">イベント種類</span>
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
                    className={`inline-flex h-10 items-center justify-center rounded-[8px] border px-1.5 text-[12px] font-semibold transition-colors ${
                      active
                        ? 'border-brass bg-brass/16 text-brass'
                        : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 対象範囲・今日以降 */}
          <div className="space-y-2">
            <span className="block text-[12px] font-medium text-pewter">対象範囲・期間</span>
            <div className="grid grid-cols-2 gap-1.5 rounded-[10px] border border-hairline bg-obsidian p-1">
              <button
                type="button"
                onClick={() => setUserEventScope('registered')}
                className={`h-9 rounded-[7px] px-2 text-[12.5px] font-semibold transition-colors ${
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
                className={`h-9 rounded-[7px] px-2 text-[12.5px] font-semibold transition-colors ${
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
                className={`flex h-10 w-full items-center justify-center gap-1.5 rounded-[10px] border text-[12.5px] font-semibold transition-colors ${
                  upcomingOnly
                    ? 'border-brass bg-brass/16 text-brass'
                    : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                }`}
              >
                {upcomingOnly && <Check className="h-4 w-4 shrink-0" />}
                <span>今日以降の予定のみ表示</span>
              </button>
            )}
          </div>

          {/* 媒体（来店選択時） */}
          {candidateSource === 'visits' && (
            <div>
              <span className="mb-1.5 block text-[12px] font-medium text-pewter">来店媒体</span>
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
                      ? 'border-crimson/45 bg-crimson/16 text-crimson'
                      : key === 'sevens'
                        ? 'border-brass/45 bg-brass/18 text-brass'
                        : 'border-brass bg-panel-raised text-chalk';
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setVisitMediaFilter(key)}
                      className={`inline-flex h-10 items-center justify-center gap-1 rounded-[8px] border px-2 text-[12px] font-semibold transition-colors ${
                        active
                          ? activeClass
                          : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                      }`}
                    >
                      {key === 'slopachi' && <Flame className="h-3.5 w-3.5 shrink-0" />}
                      {key === 'sevens' && <Sparkles className="h-3.5 w-3.5 shrink-0" />}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* エリア / 店舗 */}
          <div>
            <span className="mb-1.5 block text-[12px] font-medium text-pewter">
              {candidateSource === 'special' ? '店舗で絞り込み' : 'エリアで絞り込み'}
            </span>
            {candidateSource === 'special' ? (
              specialHallOptions.length >= 2 ? (
                <CompactSelect
                  ariaLabel="店舗で絞り込み"
                  value={effectiveSelectedSpecialHallId}
                  onChange={setSelectedSpecialHallId}
                  options={specialHallSelectOptions}
                  className="h-11 w-full rounded-[10px] border-hairline bg-obsidian px-3 text-chalk"
                  textClassName="text-[13px] font-semibold"
                />
              ) : (
                <p className="text-[12px] text-pewter">特定日登録店舗が2店舗以上で選択できます</p>
              )
            ) : (
              <CompactSelect
                ariaLabel="都道府県で絞り込み"
                value={visitPrefecture}
                onChange={handleChangeVisitPrefecture}
                options={visitPrefectureOptions}
                className="h-11 w-full rounded-[10px] border-hairline bg-obsidian px-3 text-chalk"
                textClassName="text-[13px] font-semibold"
              />
            )}
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
