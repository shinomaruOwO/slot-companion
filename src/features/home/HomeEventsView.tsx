import { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck2,
  CalendarDays,
  Check,
  ChevronRight,
  Coins,
  Flame,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import { AmountText } from '../../components/AmountText';
import { CompactSelect } from '../../components/CompactSelect';
import { normalizeCompareKey } from '../../db/normalize';
import { getVisitPrefectureFilter, setVisitPrefectureFilter } from '../../db/uiPrefs';
import type { HallPreset } from '../../db/types';
import {
  extractVisitPrefectures,
  fetchVisitSchedule,
  findMatchingScheduledEvent,
  getCachedVisitSchedule,
  groupVisitsByDateForMonth,
  type VisitMediaKind,
  type VisitScheduleItem,
  type VisitSchedulePayload,
} from '../../db/visitSchedule';
import {
  detectStrongMediaKind,
  findMatchingSpecialDayScheduledEvent,
  type DayHallHighlight,
} from '../mylist/hallEvents';
import { formatMedals } from '../session/calculations';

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
type CandidateSourceFilter = 'all' | 'special' | 'visits';

const WEEKDAYS_SHORT = ['日', '月', '火', '水', '木', '金', '土'] as const;

function parseLocalDate(dateKey: string): Date {
  const [y = 2026, m = 1, d = 1] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function formatDateHeading(dateKey: string): { label: string; weekdayIndex: number } {
  const dt = parseLocalDate(dateKey);
  const wd = dt.getDay();
  return {
    label: `${dt.getMonth() + 1}/${dt.getDate()}（${WEEKDAYS_SHORT[wd] ?? ''}）`,
    weekdayIndex: wd,
  };
}

function diffDaysFromToday(dateKey: string, todayDateKey: string): number {
  const target = parseLocalDate(dateKey);
  const today = parseLocalDate(todayDateKey);
  target.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function weekdayTextClass(weekdayIndex: number): string {
  if (weekdayIndex === 0) return 'text-crimson/90';
  if (weekdayIndex === 6) return 'text-saturday';
  return 'text-chalk';
}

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
  onToggleSpecialDayInCalendar,
  onDeleteScheduledEvent,
  onJumpToDateCalendar,
  onOpenMyList,
}: HomeEventsViewProps) {
  const [mainTab, setMainTab] = useState<EventsMainTab>('registered');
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
  const [visitPrefecture, setVisitPrefecture] = useState<string>(() => getVisitPrefectureFilter());
  const [busyCandidateKey, setBusyCandidateKey] = useState<string | null>(null);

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
    setVisitPrefectureFilter(nextPref);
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

  const hallById = useMemo(() => {
    const map = new Map<string, HallPreset>();
    for (const h of halls) map.set(h.id, h);
    return map;
  }, [halls]);

  const hallNameKeys = useMemo(() => {
    const set = new Set<string>();
    for (const h of halls) {
      const key = normalizeCompareKey(h.name);
      if (key) set.add(key);
    }
    return set;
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
    if (visitPrefecture !== 'all' && !prefs.includes(visitPrefecture)) {
      prefs.push(visitPrefecture);
    }
    return [
      { value: 'all', label: `全国（${monthVisitItems.length}件）` },
      ...prefs.map((p) => {
        const cnt = monthVisitItems.filter((item) => item.prefecture === p).length;
        return { value: p, label: `${p}（${cnt}件）` };
      }),
    ];
  }, [monthVisitItems, visitPrefecture]);

  const candidateDateGroups = useMemo(() => {
    const applyUpcoming = isCurrentMonth && upcomingOnly;
    const map = new Map<
      string,
      { specials: DayHallHighlight[]; visits: VisitScheduleItem[] }
    >();

    const ensureBucket = (dateKey: string) => {
      const existing = map.get(dateKey);
      if (existing) return existing;
      const created = { specials: [] as DayHallHighlight[], visits: [] as VisitScheduleItem[] };
      map.set(dateKey, created);
      return created;
    };

    if (candidateSource === 'all' || candidateSource === 'special') {
      for (const entry of specialMonthEntries) {
        if (applyUpcoming && entry.dateKey < todayDateKey) continue;
        const filtered =
          candidateSource === 'special' && effectiveSelectedSpecialHallId !== 'all'
            ? entry.items.filter((h) => h.hallId === effectiveSelectedSpecialHallId)
            : entry.items;
        if (filtered.length > 0) {
          ensureBucket(entry.dateKey).specials.push(...filtered);
        }
      }
    }

    if (candidateSource === 'all' || candidateSource === 'visits') {
      const groupedVisits = groupVisitsByDateForMonth(
        visitPayload?.items ?? [],
        year,
        monthIndex,
        {
          media: candidateSource === 'visits' ? visitMediaFilter : 'all',
          prefecture: visitPrefecture,
          minDateKey: applyUpcoming ? todayDateKey : undefined,
        }
      );
      for (const group of groupedVisits) {
        ensureBucket(group.dateKey).visits.push(...group.items);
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
    specialMonthEntries,
    effectiveSelectedSpecialHallId,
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
    ((candidateSource !== 'visits' && hasAnySpecialRule) ||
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
                  className="h-10 min-w-0 flex-1 rounded-[10px] border border-hairline bg-panel px-3 text-chalk"
                  textClassName="text-[13px] font-semibold"
                />
              )}

              {isCurrentMonth && (
                <button
                  type="button"
                  aria-pressed={upcomingOnly}
                  onClick={() => setUpcomingOnly((v) => !v)}
                  className={`inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3.5 text-[12.5px] font-semibold transition-colors ${
                    registeredHallOptions.length < 2 ? 'w-full' : ''
                  } ${
                    upcomingOnly
                      ? 'border-jade/50 bg-jade/14 text-jade'
                      : 'border-hairline bg-panel text-pewter active:text-chalk'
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
            {/* 1段目：すべて / 特定日 / 来店 ＋ 今日以降のみ */}
            <div className="flex items-center gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                {(
                  [
                    ['all', 'すべて'],
                    ['special', '特定日'],
                    ['visits', '来店'],
                  ] as const
                ).map(([key, label]) => {
                  const active = candidateSource === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCandidateSource(key)}
                      className={`inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-[12px] font-semibold transition-colors ${
                        active
                          ? 'border-chalk/40 bg-panel-raised text-chalk'
                          : 'border-hairline bg-panel text-pewter active:text-chalk'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {isCurrentMonth && (
                <button
                  type="button"
                  aria-pressed={upcomingOnly}
                  onClick={() => setUpcomingOnly((v) => !v)}
                  className={`inline-flex h-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border px-3 text-[11.5px] font-semibold transition-colors ${
                    upcomingOnly
                      ? 'border-jade/50 bg-jade/14 text-jade'
                      : 'border-hairline bg-panel text-pewter active:text-chalk'
                  }`}
                >
                  {upcomingOnly && <Check className="h-3 w-3 shrink-0" />}
                  <span>今日以降</span>
                </button>
              )}
            </div>

            {/* 2段目：サブ切替に応じた絞り込み */}
            {candidateSource === 'special' ? (
              specialHallOptions.length >= 2 && (
                <CompactSelect
                  ariaLabel="店舗で絞り込み"
                  value={effectiveSelectedSpecialHallId}
                  onChange={setSelectedSpecialHallId}
                  options={specialHallSelectOptions}
                  className="h-10 w-full rounded-[10px] border border-hairline bg-panel px-3 text-chalk"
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
                        ? 'border-crimson/55 bg-crimson/15 text-crimson'
                        : key === 'sevens'
                          ? 'border-brass/60 bg-brass/20 text-brass'
                          : 'border-chalk/40 bg-panel-raised text-chalk';
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setVisitMediaFilter(key)}
                        className={`inline-flex h-8 items-center gap-1 rounded-full border px-3 text-[12px] font-semibold transition-colors ${
                          active
                            ? activeClass
                            : 'border-hairline bg-panel text-pewter active:text-chalk'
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
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-hairline bg-panel text-pewter active:border-brass active:text-chalk disabled:opacity-50"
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
                  className="h-10 w-full rounded-[10px] border border-hairline bg-panel px-3 text-chalk"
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
                  className="h-10 min-w-0 flex-1 rounded-[10px] border border-hairline bg-panel px-3 text-chalk"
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
                    className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-hairline bg-panel text-pewter active:border-brass active:text-chalk disabled:opacity-50"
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
        filteredRegisteredEntries.length === 0 ? (
          <div className="flex flex-col items-center gap-2.5 rounded-[18px] bg-panel px-4 py-9 text-center shadow-[var(--ios-card-shadow)]">
            <CalendarCheck2 className="h-7 w-7 text-brass/75" />
            <div className="text-[13.5px] font-semibold text-chalk">
              {hasPastRegisteredHidden
                ? '今日以降の登録予定はありません'
                : scheduledMonthEntries.length === 0
                  ? 'カレンダーに登録済みの予定はありません'
                  : '条件に一致する予定がありません'}
            </div>

            {hasPastRegisteredHidden ? (
              <button
                type="button"
                onClick={() => setUpcomingOnly(false)}
                className="mt-1 inline-flex h-9 items-center gap-1 rounded-full border border-jade/45 bg-jade/12 px-4 text-[12px] font-semibold text-jade active:opacity-80"
              >
                今月の過去日も表示する
              </button>
            ) : scheduledMonthEntries.length === 0 ? (
              <>
                <p className="max-w-[300px] text-[12px] leading-relaxed text-pewter">
                  特定日や来店スケジュールから1タップで追加するか、手動で予定を登録できます。
                </p>
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMainTab('candidates')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brass px-4 text-[12px] font-bold text-on-brass active:bg-brass-pressed"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>特定日・来店から探す</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddEventForDate(fallbackAddDateKey)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-hairline bg-obsidian px-4 text-[12px] font-semibold text-chalk active:border-brass"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>手動で予定を追加</span>
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSelectedHallId('all');
                  setUpcomingOnly(false);
                }}
                className="mt-1 inline-flex h-9 items-center rounded-full border border-hairline bg-obsidian px-4 text-[12px] font-semibold text-pewter active:text-chalk"
              >
                絞り込みをリセット
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
            {filteredRegisteredEntries.map(({ dateKey, items }) => {
              const { label, weekdayIndex } = formatDateHeading(dateKey);
              const diffDays = diffDaysFromToday(dateKey, todayDateKey);
              const isToday = diffDays === 0;
              const isTomorrow = diffDays === 1;
              const isPast = diffDays < 0;
              const dayStat = dailyTotals.get(dateKey);

              return (
                <section
                  key={`reg-${dateKey}`}
                  className={`overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)] ${
                    isToday ? 'ring-1 ring-brass/45' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-hairline bg-panel-raised/30 px-3.5 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`shrink-0 whitespace-nowrap font-num text-[13.5px] font-bold ${weekdayTextClass(
                          weekdayIndex
                        )}`}
                      >
                        {label}
                      </span>

                      {isToday ? (
                        <span className="shrink-0 rounded-full bg-brass px-2 py-0.5 text-[10px] font-bold text-on-brass">
                          今日
                        </span>
                      ) : isTomorrow ? (
                        <span className="shrink-0 rounded-full bg-jade/18 px-2 py-0.5 text-[10px] font-bold text-jade">
                          明日
                        </span>
                      ) : diffDays > 1 ? (
                        <span className="shrink-0 font-num text-[11px] font-medium text-pewter">
                          あと{diffDays}日
                        </span>
                      ) : dayStat ? (
                        <button
                          type="button"
                          onClick={() => onJumpToDateCalendar(dateKey)}
                          className="inline-flex min-w-0 items-center gap-1 rounded-full bg-obsidian/70 px-2 py-0.5 text-[10.5px] font-semibold active:opacity-80"
                        >
                          <AmountText amount={dayStat.profit} className="font-num font-bold" />
                          <span className="shrink-0 text-pewter">実戦</span>
                        </button>
                      ) : (
                        <span className="shrink-0 text-[10.5px] text-pewter/75">終了</span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {!isPast && dayStat && (
                        <button
                          type="button"
                          onClick={() => onJumpToDateCalendar(dateKey)}
                          className="inline-flex h-9 items-center gap-1 rounded-[8px] bg-obsidian/80 px-2.5 text-[12px] font-semibold text-chalk active:opacity-80"
                        >
                          <CalendarDays className="h-3.5 w-3.5 text-brass" />
                          <AmountText amount={dayStat.profit} className="font-num" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onAddEventForDate(dateKey)}
                        aria-label={`${label}に取材・予定を追加`}
                        className="inline-flex h-9 items-center gap-1 rounded-[8px] border border-brass/35 bg-brass/12 px-3 text-[12px] font-semibold text-brass active:bg-brass/20"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>予定</span>
                      </button>
                    </div>
                  </div>

                  <ul className="divide-y divide-hairline">
                    {items.map((item) => {
                      const hall = hallById.get(item.hallId);
                      const storedMedals = hall?.storedMedals ?? 0;
                      const tendencyMemo = hall?.tendencyMemo?.trim();

                      return (
                        <li
                          key={`reg-${dateKey}-${item.hallId}`}
                          className="space-y-2 px-3.5 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectHall(item.hallId)}
                            className="flex w-full items-center justify-between gap-2 text-left transition-opacity active:opacity-75"
                          >
                            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="truncate text-[14px] font-semibold text-chalk">
                                {item.hallName}
                              </span>
                              {hall?.exchangeRateLabel && (
                                <span className="shrink-0 text-[10.5px] text-pewter">
                                  {hall.exchangeRateLabel}
                                </span>
                              )}
                              {storedMedals > 0 && (
                                <span className="inline-flex shrink-0 items-center gap-0.5 font-num text-[10.5px] font-medium text-jade">
                                  <Coins className="h-3 w-3" />
                                  <span>貯{formatMedals(storedMedals)}</span>
                                </span>
                              )}
                            </div>
                            <ChevronRight
                              className="h-4 w-4 shrink-0 text-pewter/50"
                              aria-hidden="true"
                            />
                          </button>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {item.scheduledEvents.map((ev) => {
                              const mediaKind = detectStrongMediaKind(ev.title);
                              const badgeClass =
                                mediaKind === 'slopachi'
                                  ? 'border border-crimson/45 bg-crimson/15 text-crimson'
                                  : mediaKind === 'sevens'
                                    ? 'border border-brass/60 bg-brass/22 text-brass'
                                    : 'border border-brass/30 bg-brass/16 text-brass';
                              const dividerClass =
                                mediaKind === 'slopachi'
                                  ? 'border-crimson/30'
                                  : mediaKind === 'sevens'
                                    ? 'border-brass/40'
                                    : 'border-brass/25';
                              return (
                                <span
                                  key={ev.id}
                                  className={`inline-flex max-w-full items-center rounded-[6px] text-[11px] font-bold ${badgeClass}`}
                                >
                                  <span className="inline-flex min-w-0 items-center gap-1 py-1 pl-2 pr-1.5">
                                    {mediaKind === 'slopachi' ? (
                                      <Flame className="h-3 w-3 shrink-0" />
                                    ) : (
                                      <Sparkles className="h-3 w-3 shrink-0" />
                                    )}
                                    <span className="truncate">{ev.title}</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void onDeleteScheduledEvent(item.hallId, ev.id, ev.title)
                                    }
                                    aria-label={`「${ev.title}」を削除`}
                                    className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-r-[6px] border-l ${dividerClass} opacity-75 active:bg-crimson/20 active:text-crimson`}
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </span>
                              );
                            })}
                          </div>

                          {item.scheduledEvents.some((ev) => ev.memo) && (
                            <div className="space-y-0.5">
                              {item.scheduledEvents
                                .filter((ev) => ev.memo)
                                .map((ev) => (
                                  <p
                                    key={`${ev.id}-memo`}
                                    className="truncate text-[11px] text-chalk/80"
                                  >
                                    {ev.title}: {ev.memo}
                                  </p>
                                ))}
                            </div>
                          )}

                          {tendencyMemo && (
                            <p className="truncate text-[11px] text-pewter">
                              傾向：{tendencyMemo}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        )
      ) : candidateSource === 'visits' && visitLoading && !visitPayload ? (
        <div className="flex items-center justify-center gap-2 rounded-[18px] bg-panel px-4 py-10 text-[13px] text-pewter shadow-[var(--ios-card-shadow)]">
          <Loader2 className="h-4 w-4 animate-spin text-brass" />
          <span>来店スケジュールを読み込み中…</span>
        </div>
      ) : candidateSource === 'visits' && visitError && !visitPayload ? (
        <div className="space-y-2.5 rounded-[18px] border border-crimson/35 bg-crimson/10 px-4 py-8 text-center">
          <p className="text-[12.5px] text-crimson">{visitError}</p>
          <button
            type="button"
            onClick={handleReloadVisits}
            className="h-9 rounded-full border border-hairline bg-panel px-4 text-[12px] font-semibold text-chalk"
          >
            再読み込み
          </button>
        </div>
      ) : candidateDateGroups.length === 0 ? (
        <div className="flex flex-col items-center gap-2.5 rounded-[18px] bg-panel px-4 py-8 text-center shadow-[var(--ios-card-shadow)]">
          <Sparkles className="h-7 w-7 text-brass/75" />
          <div className="text-[13px] font-semibold text-chalk">
            {hasPastCandidatesHidden
              ? '今日以降の候補はありません'
              : candidateSource === 'special' && !hasAnySpecialRule
                ? '特定日が登録された店舗がまだありません'
                : '条件に一致する候補がありません'}
          </div>

          {hasPastCandidatesHidden ? (
            <button
              type="button"
              onClick={() => setUpcomingOnly(false)}
              className="inline-flex h-9 items-center rounded-full border border-jade/45 bg-jade/12 px-4 text-[12px] font-semibold text-jade active:opacity-80"
            >
              今月の過去日も表示する
            </button>
          ) : candidateSource === 'special' && !hasAnySpecialRule ? (
            <>
              <p className="max-w-[300px] text-[11.5px] leading-relaxed text-pewter">
                マイホールの設定で特定日ルール（5の付く日・ゾロ目・曜日・毎月◯日）を登録すると、ここに候補が表示されます。
              </p>
              {halls.length > 0 ? (
                <div className="mt-1 flex max-w-full flex-wrap justify-center gap-1.5">
                  {halls.slice(0, 6).map((hall) => (
                    <button
                      key={hall.id}
                      type="button"
                      onClick={() => onSelectHall(hall.id)}
                      className="inline-flex h-8 max-w-[180px] items-center gap-1 rounded-full border border-hairline bg-obsidian px-3 text-[11.5px] font-medium text-chalk active:border-brass"
                    >
                      <Store className="h-3 w-3 shrink-0 text-brass" />
                      <span className="truncate">{hall.name}</span>
                    </button>
                  ))}
                </div>
              ) : (
                onOpenMyList && (
                  <button
                    type="button"
                    onClick={onOpenMyList}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brass px-4 text-[12px] font-semibold text-on-brass active:bg-brass-pressed"
                  >
                    <Store className="h-3.5 w-3.5" />
                    <span>マイリストで店舗を登録</span>
                  </button>
                )
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setCandidateSource('all');
                setVisitMediaFilter('all');
                handleChangeVisitPrefecture('all');
                setSelectedSpecialHallId('all');
              }}
              className="inline-flex h-9 items-center rounded-full border border-hairline bg-obsidian px-4 text-[12px] font-semibold text-pewter active:text-chalk"
            >
              絞り込みをリセット
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
          {candidateDateGroups.map(({ dateKey, specials, visits }) => {
            const { label, weekdayIndex } = formatDateHeading(dateKey);
            const diffDays = diffDaysFromToday(dateKey, todayDateKey);
            const isToday = diffDays === 0;
            const isTomorrow = diffDays === 1;
            const totalCount = specials.length + visits.length;

            return (
              <section
                key={`cand-${dateKey}`}
                className={`overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)] ${
                  isToday ? 'ring-1 ring-brass/45' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2 border-b border-hairline bg-panel-raised/30 px-3.5 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`shrink-0 whitespace-nowrap font-num text-[13.5px] font-bold ${weekdayTextClass(
                        weekdayIndex
                      )}`}
                    >
                      {label}
                    </span>
                    {isToday ? (
                      <span className="shrink-0 rounded-full bg-brass px-2 py-0.5 text-[10px] font-bold text-on-brass">
                        今日
                      </span>
                    ) : isTomorrow ? (
                      <span className="shrink-0 rounded-full bg-jade/18 px-2 py-0.5 text-[10px] font-bold text-jade">
                        明日
                      </span>
                    ) : diffDays > 1 ? (
                      <span className="shrink-0 font-num text-[11px] font-medium text-pewter">
                        あと{diffDays}日
                      </span>
                    ) : (
                      <span className="shrink-0 text-[10.5px] text-pewter/75">終了</span>
                    )}
                  </div>
                  <span className="shrink-0 font-num text-[11.5px] font-semibold text-pewter">
                    {totalCount}件
                  </span>
                </div>

                <ul className="divide-y divide-hairline">
                  {specials.map((item) => {
                    const hall = hallById.get(item.hallId);
                    const storedMedals = hall?.storedMedals ?? 0;
                    const tendencyMemo = hall?.tendencyMemo?.trim();
                    const matched = findMatchingSpecialDayScheduledEvent(
                      hall,
                      dateKey,
                      item.specialDayLabels
                    );
                    const isAdded = matched !== null;
                    const isBusy = busyCandidateKey === `special:${dateKey}:${item.hallId}`;

                    return (
                      <li
                        key={`sp-${dateKey}-${item.hallId}`}
                        className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 transition-colors ${
                          isAdded ? 'bg-jade/[0.04]' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectHall(item.hallId)}
                          className="min-w-0 flex-1 space-y-1 text-left active:opacity-75"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex shrink-0 items-center rounded-[5px] border border-jade/45 bg-jade/14 px-1.5 py-0.5 text-[10.5px] font-bold text-jade">
                              特定日
                            </span>
                            <span className="truncate text-[13.5px] font-bold text-chalk">
                              {item.hallName}
                            </span>
                            {hall?.exchangeRateLabel && (
                              <span className="shrink-0 text-[10.5px] text-pewter">
                                {hall.exchangeRateLabel}
                              </span>
                            )}
                            {storedMedals > 0 && (
                              <span className="inline-flex shrink-0 items-center gap-0.5 font-num text-[10.5px] font-medium text-jade">
                                <Coins className="h-3 w-3" />
                                <span>貯{formatMedals(storedMedals)}</span>
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                            <span className="font-semibold text-jade">
                              {item.specialDayLabels.join('・')}
                            </span>
                            {tendencyMemo && (
                              <span className="truncate text-[11px] text-pewter">
                                傾向：{tendencyMemo}
                              </span>
                            )}
                          </div>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleToggleSpecialDay(
                              dateKey,
                              item.hallId,
                              item.hallName,
                              item.specialDayLabels
                            )
                          }
                          aria-pressed={isAdded}
                          aria-label={
                            isAdded
                              ? `${item.hallName}の特定日予定を解除`
                              : `${item.hallName}の特定日をカレンダー予定に追加`
                          }
                          className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] border px-2.5 text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                            isAdded
                              ? 'border-jade/55 bg-jade/15 text-jade active:bg-jade/25'
                              : 'border-brass/40 bg-brass/12 text-brass active:bg-brass/22'
                          }`}
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : isAdded ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" />
                          )}
                          <span>{isAdded ? '追加済' : '追加'}</span>
                        </button>
                      </li>
                    );
                  })}

                  {visits.map((item) => {
                    const isSlopachi = item.media === 'slopachi';
                    const isMyHall = Boolean(
                      item.hallName && hallNameKeys.has(normalizeCompareKey(item.hallName))
                    );
                    const locationLabel = `${item.prefecture}${item.area ? ` ${item.area}` : ''}`;
                    const matchedEvent = findMatchingScheduledEvent(halls, item);
                    const isAdded = matchedEvent !== null;
                    const isBusy = busyCandidateKey === `visit:${item.id}`;

                    return (
                      <li
                        key={item.id}
                        className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 transition-colors ${
                          isAdded ? 'bg-jade/[0.04]' : ''
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded-[5px] border px-1.5 py-0.5 text-[10.5px] font-bold ${
                                isSlopachi
                                  ? 'border-crimson/45 bg-crimson/15 text-crimson'
                                  : 'border-brass/60 bg-brass/22 text-brass'
                              }`}
                            >
                              {isSlopachi ? (
                                <Flame className="h-3 w-3 shrink-0" />
                              ) : (
                                <Sparkles className="h-3 w-3 shrink-0" />
                              )}
                              <span>{isSlopachi ? 'スロパチ' : 'セブンズTV'}</span>
                            </span>
                            <span className="text-[13.5px] font-bold text-chalk">
                              {item.performers.join('・')}
                            </span>
                            {isMyHall && (
                              <span className="shrink-0 rounded-[4px] bg-jade/14 px-1.5 py-0.5 text-[10px] font-semibold text-jade">
                                マイホール
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
                            <span
                              className={
                                item.hallName ? 'font-medium text-chalk/90' : 'text-pewter'
                              }
                            >
                              {item.hallName || `${locationLabel}（店舗名未公開）`}
                            </span>
                            {item.hallName && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] text-pewter">
                                <MapPin className="h-3 w-3 shrink-0" />
                                <span>{locationLabel}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleVisit(item)}
                          aria-pressed={isAdded}
                          aria-label={
                            isAdded
                              ? `${item.performers.join('・')}の来店予定を解除`
                              : `${item.performers.join('・')}の来店をカレンダー予定に追加`
                          }
                          className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] border px-2.5 text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                            isAdded
                              ? 'border-jade/55 bg-jade/15 text-jade active:bg-jade/25'
                              : 'border-brass/40 bg-brass/12 text-brass active:bg-brass/22'
                          }`}
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : isAdded ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" />
                          )}
                          <span>{isAdded ? '追加済' : '追加'}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
