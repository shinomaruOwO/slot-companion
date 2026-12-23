import { useEffect, useMemo, useState } from 'react';
import {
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
import { detectStrongMediaKind, type DayHallHighlight } from '../mylist/hallEvents';
import { formatMedals } from '../session/calculations';

interface HomeEventsViewProps {
  year: number;
  monthIndex: number;
  todayDateKey: string;
  isCurrentMonth: boolean;
  halls: HallPreset[];
  monthHighlights: Map<string, DayHallHighlight[]>;
  dailyTotals: Map<string, { profit: number; count: number }>;
  onSelectHall: (hallId: string) => void;
  onAddEventForDate: (dateKey?: string) => void;
  onToggleVisitInCalendar: (visit: VisitScheduleItem) => Promise<void> | void;
  onDeleteScheduledEvent: (hallId: string, eventId: string, title: string) => Promise<void> | void;
  onJumpToDateCalendar: (dateKey: string) => void;
  onOpenMyList?: () => void;
}

type EventKindFilter = 'all' | 'scheduled' | 'special' | 'visits';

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
  dailyTotals,
  onSelectHall,
  onAddEventForDate,
  onToggleVisitInCalendar,
  onDeleteScheduledEvent,
  onJumpToDateCalendar,
  onOpenMyList,
}: HomeEventsViewProps) {
  const [kindFilter, setKindFilter] = useState<EventKindFilter>('all');
  const [upcomingOnly, setUpcomingOnly] = useState(true);
  const [selectedHallId, setSelectedHallId] = useState<string>('all');
  const [visitPayload, setVisitPayload] = useState<VisitSchedulePayload | null>(() =>
    getCachedVisitSchedule()
  );
  const [visitLoading, setVisitLoading] = useState(false);
  const [visitRefreshing, setVisitRefreshing] = useState(false);
  const [visitError, setVisitError] = useState<string | null>(null);
  const [visitMediaFilter, setVisitMediaFilter] = useState<'all' | VisitMediaKind>('all');
  const [visitPrefecture, setVisitPrefecture] = useState<string>(() => getVisitPrefectureFilter());
  const [busyVisitId, setBusyVisitId] = useState<string | null>(null);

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

  const handleToggleVisit = async (visit: VisitScheduleItem) => {
    if (busyVisitId === visit.id) return;
    setBusyVisitId(visit.id);
    try {
      await onToggleVisitInCalendar(visit);
    } finally {
      setBusyVisitId(null);
    }
  };

  const handleChangeVisitPrefecture = (nextPref: string) => {
    setVisitPrefecture(nextPref);
    setVisitPrefectureFilter(nextPref);
  };

  const hallNameKeys = useMemo(() => {
    const set = new Set<string>();
    for (const h of halls) {
      const key = normalizeCompareKey(h.name);
      if (key) set.add(key);
    }
    return set;
  }, [halls]);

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

  const groupedVisits = useMemo(
    () =>
      groupVisitsByDateForMonth(visitPayload?.items ?? [], year, monthIndex, {
        media: visitMediaFilter,
        prefecture: visitPrefecture,
        minDateKey: isCurrentMonth && upcomingOnly ? todayDateKey : undefined,
      }),
    [visitPayload, year, monthIndex, visitMediaFilter, visitPrefecture, isCurrentMonth, upcomingOnly, todayDateKey]
  );

  const hasPastVisitsHidden =
    isCurrentMonth && upcomingOnly && monthVisitItems.length > 0 && groupedVisits.length === 0;

  const hallById = useMemo(() => {
    const map = new Map<string, HallPreset>();
    for (const h of halls) map.set(h.id, h);
    return map;
  }, [halls]);

  const monthEntries = useMemo(() => {
    return Array.from(monthHighlights.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [monthHighlights]);

  const activeHallOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const [, list] of monthEntries) {
      for (const h of list) {
        if (!seen.has(h.hallId)) seen.set(h.hallId, h.hallName);
      }
    }
    return Array.from(seen.entries());
  }, [monthEntries]);

  const effectiveSelectedHallId =
    selectedHallId !== 'all' && activeHallOptions.some(([id]) => id === selectedHallId)
      ? selectedHallId
      : 'all';

  const summaryCounts = useMemo(() => {
    let scheduledTotal = 0;
    for (const [, list] of monthEntries) {
      for (const h of list) {
        scheduledTotal += h.scheduledEvents.length;
      }
    }
    return {
      dayCount: monthEntries.length,
      scheduledTotal,
    };
  }, [monthEntries]);

  const filteredEntries = useMemo(() => {
    const applyUpcoming = isCurrentMonth && upcomingOnly;
    const rows: Array<{ dateKey: string; items: DayHallHighlight[] }> = [];

    for (const [dateKey, list] of monthEntries) {
      if (applyUpcoming && dateKey < todayDateKey) continue;
      const items = list.filter((h) => {
        if (effectiveSelectedHallId !== 'all' && h.hallId !== effectiveSelectedHallId) return false;
        if (kindFilter === 'scheduled') return h.scheduledEvents.length > 0;
        if (kindFilter === 'special') return h.specialDayLabels.length > 0;
        return true;
      });
      if (items.length > 0) {
        rows.push({ dateKey, items });
      }
    }
    return rows;
  }, [monthEntries, isCurrentMonth, upcomingOnly, todayDateKey, effectiveSelectedHallId, kindFilter]);

  const hallSelectOptions = useMemo(
    () => [
      { value: 'all', label: `全店舗（${activeHallOptions.length}店）` },
      ...activeHallOptions.map(([hallId, hallName]) => ({ value: hallId, label: hallName })),
    ],
    [activeHallOptions]
  );

  const listHeading = isCurrentMonth ? '今月のイベント日' : `${monthIndex + 1}月のイベント日`;
  const hasPastEntriesHidden =
    isCurrentMonth && upcomingOnly && monthEntries.length > 0 && filteredEntries.length === 0;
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
            {summaryCounts.dayCount > 0 && (
              <span className="truncate font-num text-[12px] text-pewter">
                {summaryCounts.dayCount}日
                {summaryCounts.scheduledTotal > 0 ? ` · 取材${summaryCounts.scheduledTotal}件` : ''}
              </span>
            )}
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

      {/* 4タブ切替（マイホール未登録でも「来店」タブを閲覧可能） */}
      <div className="space-y-2">
        <div className="ui-segment-track grid grid-cols-4">
          {(
            [
              ['all', 'すべて'],
              ['scheduled', '取材・予定'],
              ['special', '特定日'],
              ['visits', '来店'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setKindFilter(key)}
              className={`h-10 whitespace-nowrap px-1.5 text-[12.5px] font-semibold transition-colors ${
                kindFilter === key ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {kindFilter === 'visits' ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', 'すべて'],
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
                      active ? activeClass : 'border-hairline bg-panel text-pewter active:text-chalk'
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

            <div className="flex items-center gap-2">
              <CompactSelect
                ariaLabel="都道府県で絞り込み"
                value={visitPrefecture}
                onChange={handleChangeVisitPrefecture}
                options={visitPrefectureOptions}
                className="h-10 min-w-0 flex-1 rounded-[10px] border border-hairline bg-panel px-3 text-chalk"
                textClassName="text-[13px] font-semibold"
              />

              {isCurrentMonth && (
                <button
                  type="button"
                  aria-pressed={upcomingOnly}
                  onClick={() => setUpcomingOnly((v) => !v)}
                  className={`inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3.5 text-[12.5px] font-semibold transition-colors ${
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
          </div>
        ) : (
          monthEntries.length > 0 &&
          (activeHallOptions.length >= 2 || isCurrentMonth) && (
            <div className="flex items-center gap-2">
              {activeHallOptions.length >= 2 && (
                <CompactSelect
                  ariaLabel="店舗で絞り込み"
                  value={effectiveSelectedHallId}
                  onChange={setSelectedHallId}
                  options={hallSelectOptions}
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
                    activeHallOptions.length < 2 ? 'w-full' : ''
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
        )}
      </div>

      {/* タイムライン本体 / 空状態 */}
      {kindFilter === 'visits' ? (
        visitLoading && !visitPayload ? (
          <div className="flex items-center justify-center gap-2 rounded-[18px] bg-panel px-4 py-10 text-[13px] text-pewter shadow-[var(--ios-card-shadow)]">
            <Loader2 className="h-4 w-4 animate-spin text-brass" />
            <span>来店スケジュールを読み込み中…</span>
          </div>
        ) : visitError && !visitPayload ? (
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
        ) : groupedVisits.length === 0 ? (
          <div className="flex flex-col items-center gap-2.5 rounded-[18px] bg-panel px-4 py-8 text-center shadow-[var(--ios-card-shadow)]">
            <Sparkles className="h-7 w-7 text-brass/75" />
            <div className="text-[13px] font-semibold text-chalk">
              {hasPastVisitsHidden
                ? '今日以降の来店予定はありません'
                : monthVisitItems.length === 0
                  ? `${monthIndex + 1}月の来店データはまだありません`
                  : '条件に一致する来店予定がありません'}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {hasPastVisitsHidden && (
                <button
                  type="button"
                  onClick={() => setUpcomingOnly(false)}
                  className="inline-flex h-9 items-center rounded-full border border-jade/45 bg-jade/12 px-4 text-[12px] font-semibold text-jade active:opacity-80"
                >
                  今月の過去日も表示する
                </button>
              )}
              {(visitMediaFilter !== 'all' || visitPrefecture !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setVisitMediaFilter('all');
                    handleChangeVisitPrefecture('all');
                  }}
                  className="inline-flex h-9 items-center rounded-full border border-hairline bg-obsidian px-4 text-[12px] font-semibold text-pewter active:text-chalk"
                >
                  全国・全媒体に戻す
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
            {groupedVisits.map(({ dateKey, items }) => {
              const { label, weekdayIndex } = formatDateHeading(dateKey);
              const diffDays = diffDaysFromToday(dateKey, todayDateKey);
              const isToday = diffDays === 0;
              const isTomorrow = diffDays === 1;

              return (
                <section
                  key={`visit-${dateKey}`}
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
                      {items.length}件
                    </span>
                  </div>

                  <ul className="divide-y divide-hairline">
                    {items.map((item) => {
                      const isSlopachi = item.media === 'slopachi';
                      const isMyHall = Boolean(
                        item.hallName && hallNameKeys.has(normalizeCompareKey(item.hallName))
                      );
                      const locationLabel = `${item.prefecture}${item.area ? ` ${item.area}` : ''}`;
                      const matchedEvent = findMatchingScheduledEvent(halls, item);
                      const isAdded = matchedEvent !== null;
                      const isBusy = busyVisitId === item.id;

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
        )
      ) : halls.length === 0 ? (
        <div className="flex flex-col items-center gap-2.5 rounded-[18px] bg-panel px-4 py-10 text-center shadow-[var(--ios-card-shadow)]">
          <Store className="h-8 w-8 text-brass/80" />
          <div className="text-[13.5px] font-semibold text-chalk">
            まだ店舗が登録されていません
          </div>
          <p className="max-w-[280px] text-[12px] leading-relaxed text-pewter">
            マイリストにマイホールを登録し、特定日（5の付く日・ゾロ目など）や取材予定を入れると、この画面に一覧表示されます。
          </p>
          {onOpenMyList && (
            <button
              type="button"
              onClick={onOpenMyList}
              className="mt-1 inline-flex h-9 items-center gap-1.5 rounded-full bg-brass px-4 text-[12px] font-semibold text-on-brass active:bg-brass-pressed"
            >
              <Store className="h-3.5 w-3.5" />
              <span>マイリストで店舗を登録</span>
            </button>
          )}
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="flex flex-col items-center gap-2.5 rounded-[18px] bg-panel px-4 py-8 text-center shadow-[var(--ios-card-shadow)]">
          <Sparkles className="h-7 w-7 text-brass/75" />
          <div className="text-[13px] font-semibold text-chalk">
            {hasPastEntriesHidden
              ? '今日以降のイベント日はまだありません'
              : monthEntries.length === 0
                ? 'この月の特定日・取材予定はありません'
                : '条件に一致する予定がありません'}
          </div>

          {hasPastEntriesHidden ? (
            <button
              type="button"
              onClick={() => setUpcomingOnly(false)}
              className="mt-1 inline-flex h-9 items-center gap-1 rounded-full border border-jade/45 bg-jade/12 px-4 text-[12px] font-semibold text-jade active:opacity-80"
            >
              今月の過去日も表示する
            </button>
          ) : monthEntries.length === 0 ? (
            <>
              <p className="max-w-[300px] text-[11.5px] leading-relaxed text-pewter">
                取材予定を追加するか、下の店舗をタップして特定日ルール（5の付く日・ゾロ目・曜日）を設定できます。
              </p>
              <button
                type="button"
                onClick={() => onAddEventForDate(fallbackAddDateKey)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brass/15 px-4 text-[12px] font-semibold text-brass active:bg-brass/25"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>取材・予定を追加する</span>
              </button>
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
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setKindFilter('all');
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
          {filteredEntries.map(({ dateKey, items }) => {
            const { label, weekdayIndex } = formatDateHeading(dateKey);
            const diffDays = diffDaysFromToday(dateKey, todayDateKey);
            const isToday = diffDays === 0;
            const isTomorrow = diffDays === 1;
            const isPast = diffDays < 0;
            const dayStat = dailyTotals.get(dateKey);

            return (
              <section
                key={dateKey}
                className={`overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)] ${
                  isToday ? 'ring-1 ring-brass/45' : ''
                }`}
              >
                {/* 日付ヘッダー帯 */}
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

                {/* 店舗ごとのイベント一覧 */}
                <ul className="divide-y divide-hairline">
                  {items.map((item) => {
                    const hall = hallById.get(item.hallId);
                    const storedMedals = hall?.storedMedals ?? 0;
                    const tendencyMemo = hall?.tendencyMemo?.trim();

                    return (
                      <li key={`${dateKey}-${item.hallId}`} className="space-y-2 px-3.5 py-2.5">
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
                          {item.specialDayLabels.map((spLabel) => (
                            <button
                              key={spLabel}
                              type="button"
                              onClick={() => onSelectHall(item.hallId)}
                              className="inline-flex items-center rounded-[6px] bg-jade/12 px-2 py-1 text-[11px] font-semibold text-jade active:bg-jade/20"
                            >
                              {spLabel}
                            </button>
                          ))}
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
      )}
    </div>
  );
}
