import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SubPageHeader } from '../../components/SubPageHeader';
import { db } from '../../db/database';
import {
  findMatchingHallScheduledEvent,
  formatHallEventTitle,
  type HallEventItem,
} from '../../db/hallCatalog';
import {
  addScheduledEventForHallName,
  deleteHallScheduledEventWithCleanup,
} from '../../db/repositories/halls';
import {
  fetchVisitSchedule,
  findMatchingScheduledEvent,
  formatVisitEventTitle,
  resolveVisitTargetHallName,
  type VisitScheduleItem,
} from '../../db/visitSchedule';
import { useTodayDate } from '../../hooks/useTodayDate';
import { scrollElementToTop } from '../../utils/scrollHelpers';
import { HomeEventsView } from '../home/HomeEventsView';
import {
  calcEffectiveDayResult,
  getMonthPrefix,
  groupSessionsByEffectiveDay,
} from '../session/calculations';
import {
  collectHallEventsForMonth,
  collectScheduledEventsForMonth,
  findMatchingSpecialDayScheduledEvent,
  formatSpecialDayEventTitle,
} from './hallEvents';

const HallGuideSubPage = lazy(() =>
  import('./HallGuideSubPage').then((m) => ({ default: m.HallGuideSubPage }))
);
const DayEventAddSheet = lazy(() =>
  import('./DayEventAddSheet').then((m) => ({ default: m.DayEventAddSheet }))
);

interface MyPageEventsSubPageProps {
  embedded?: boolean;
  resetActionRef?: MutableRefObject<(() => 'popped' | 'scrolled' | 'at_top') | null>;
  onBack?: () => void;
  onJumpToDate: (dateKey: string) => void;
  onOpenHalls: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

function formatShortDate(dateKey: string): string {
  const [, m = '', d = ''] = dateKey.split('-');
  return `${Number(m)}/${Number(d)}`;
}

export function MyPageEventsSubPage({
  embedded = false,
  resetActionRef,
  onBack,
  onJumpToDate,
  onOpenHalls,
  onNotify,
}: MyPageEventsSubPageProps) {
  const { today, todayDateKey } = useTodayDate();
  const [viewYear, setViewYear] = useState(() => today.getFullYear());
  const [viewMonthIndex, setViewMonthIndex] = useState(() => today.getMonth());
  const [guideHallId, setGuideHallId] = useState<string | null>(null);
  const [addEventDateKey, setAddEventDateKey] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void fetchVisitSchedule(false).catch(() => {});
  }, []);

  const monthPrefix = getMonthPrefix(viewYear, viewMonthIndex);
  const isCurrentMonth =
    viewYear === today.getFullYear() && viewMonthIndex === today.getMonth();

  useEffect(() => {
    if (!resetActionRef) return;
    resetActionRef.current = () => {
      if (guideHallId !== null || addEventDateKey !== null) {
        setGuideHallId(null);
        setAddEventDateKey(null);
        return 'popped';
      }
      if (scrollElementToTop(scrollContainerRef.current)) {
        return 'scrolled';
      }
      if (!isCurrentMonth) {
        setViewYear(today.getFullYear());
        setViewMonthIndex(today.getMonth());
        return 'popped';
      }
      return 'at_top';
    };
    return () => {
      resetActionRef.current = null;
    };
  }, [resetActionRef, guideHallId, addEventDateKey, isCurrentMonth, today]);

  const allHalls = useLiveQuery(() => db.halls.toArray(), []) ?? [];
  const monthSessions =
    useLiveQuery(
      () =>
        db.sessions
          .where('dateKey')
          .between(`${monthPrefix}-01`, `${monthPrefix}-31`, true, true)
          .toArray(),
      [monthPrefix]
    ) ?? [];
  const monthSettlements =
    useLiveQuery(
      () =>
        db.dayGroupSettlements
          .where('dateKey')
          .between(`${monthPrefix}-01`, `${monthPrefix}-31`, true, true)
          .toArray(),
      [monthPrefix]
    ) ?? [];

  const monthHighlights = useMemo(
    () => collectHallEventsForMonth(viewYear, viewMonthIndex, allHalls),
    [viewYear, viewMonthIndex, allHalls]
  );
  const scheduledMonthHighlights = useMemo(
    () => collectScheduledEventsForMonth(viewYear, viewMonthIndex, allHalls),
    [viewYear, viewMonthIndex, allHalls]
  );

  const dailyTotals = useMemo(() => {
    const completed = monthSessions.filter((s) => s.status === 'completed');
    const days = groupSessionsByEffectiveDay(completed, monthSettlements);
    const map = new Map<string, { profit: number; count: number }>();
    for (const d of days) {
      map.set(d.dateKey, { profit: d.finalProfit, count: d.playCount });
    }
    return map;
  }, [monthSessions, monthSettlements]);

  const guideHall = useMemo(
    () => (guideHallId ? allHalls.find((h) => h.id === guideHallId) ?? null : null),
    [guideHallId, allHalls]
  );

  const shiftMonth = useCallback(
    (delta: number) => {
      const next = new Date(viewYear, viewMonthIndex + delta, 1);
      setViewYear(next.getFullYear());
      setViewMonthIndex(next.getMonth());
    },
    [viewYear, viewMonthIndex]
  );

  const handleToggleVisitInCalendar = useCallback(
    async (visit: VisitScheduleItem) => {
      const targetHallName = resolveVisitTargetHallName(visit);
      const matched = findMatchingScheduledEvent(allHalls, visit);
      if (matched) {
        const res = await deleteHallScheduledEventWithCleanup(matched.hallId, matched.eventId);
        if (res.deleted) {
          onNotify(`${formatShortDate(visit.dateKey)} ${targetHallName}の予定を解除しました`);
        }
        return;
      }

      const res = await addScheduledEventForHallName({
        hallName: targetHallName,
        dateKey: visit.dateKey,
        title: formatVisitEventTitle(visit),
      });
      if (res) {
        onNotify(`${formatShortDate(visit.dateKey)} ${res.hall.name}を予定に追加しました`);
      }
    },
    [allHalls, onNotify]
  );

  const handleToggleHallEventInCalendar = useCallback(
    async (event: HallEventItem) => {
      const matched = findMatchingHallScheduledEvent(allHalls, event);
      if (matched) {
        const res = await deleteHallScheduledEventWithCleanup(matched.hallId, matched.eventId);
        if (res.deleted) {
          onNotify(`${formatShortDate(event.dateKey)} ${event.hallName}の予定を解除しました`);
        }
        return;
      }
      const res = await addScheduledEventForHallName({
        hallName: event.hallName,
        dateKey: event.dateKey,
        title: formatHallEventTitle(event),
        memo: event.note,
      });
      if (res) {
        onNotify(`${formatShortDate(event.dateKey)} ${res.hall.name}を予定に追加しました`);
      }
    },
    [allHalls, onNotify]
  );

  const handleDeleteScheduledEvent = useCallback(
    async (hallId: string, eventId: string, title: string) => {
      const res = await deleteHallScheduledEventWithCleanup(hallId, eventId);
      if (res.deleted) {
        onNotify(`「${title}」を削除しました`);
      }
    },
    [onNotify]
  );

  const handleToggleSpecialDayInCalendar = useCallback(
    async (dateKey: string, hallId: string, hallName: string, specialDayLabels: string[]) => {
      const title = formatSpecialDayEventTitle(specialDayLabels);
      if (!title) return;
      const hall = allHalls.find((h) => h.id === hallId);
      const matched = findMatchingSpecialDayScheduledEvent(hall, dateKey, specialDayLabels);
      if (matched) {
        const res = await deleteHallScheduledEventWithCleanup(matched.hallId, matched.eventId);
        if (res.deleted) {
          onNotify(`${formatShortDate(dateKey)} ${hallName}の予定を解除しました`);
        }
        return;
      }
      const res = await addScheduledEventForHallName({
        hallId,
        dateKey,
        title,
      });
      if (res) {
        onNotify(`${formatShortDate(dateKey)} ${hallName}を予定に追加しました`);
      }
    },
    [allHalls, onNotify]
  );

  if (guideHall) {
    return (
      <Suspense fallback={null}>
        <HallGuideSubPage
          hall={guideHall}
          defaultDateKey={isCurrentMonth ? todayDateKey : `${monthPrefix}-01`}
          onBack={() => setGuideHallId(null)}
          onNotify={onNotify}
        />
      </Suspense>
    );
  }

  return (
    <div className={embedded ? 'flex min-h-0 flex-1 flex-col' : 'subpage-enter flex min-h-0 flex-1 flex-col'}>
      {embedded ? (
        <div className="shrink-0 bg-obsidian px-4 pb-2">
          <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-2">
            <span className="truncate text-[12px] font-medium text-pewter">表示月</span>
            <div className="flex shrink-0 items-center gap-1">
              {!isCurrentMonth && (
                <button
                  type="button"
                  onClick={() => {
                    setViewYear(today.getFullYear());
                    setViewMonthIndex(today.getMonth());
                  }}
                  className="hit-44 h-9 rounded-[8px] bg-panel px-2.5 text-[12px] font-semibold text-brass active:bg-panel-raised"
                >
                  今月
                </button>
              )}
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="前の月"
                className="hit-44 flex h-9 w-8 items-center justify-center rounded-full text-pewter active:bg-panel-raised active:text-chalk"
              >
                <ChevronLeft className="h-4.5 w-4.5" />
              </button>
              <span className="min-w-[74px] text-center font-num text-[13px] font-bold text-chalk">
                {viewYear}年{viewMonthIndex + 1}月
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="次の月"
                className="hit-44 flex h-9 w-8 items-center justify-center rounded-full text-pewter active:bg-panel-raised active:text-chalk"
              >
                <ChevronRight className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <SubPageHeader
          title="イベント・来店を探す"
          subtitle="特定日・取材・来店からカレンダー登録"
          onBack={onBack ?? (() => {})}
          maxWidthClass="max-w-[1360px]"
          rightSlot={
            <div className="flex items-center gap-1">
              {!isCurrentMonth && (
                <button
                  type="button"
                  onClick={() => {
                    setViewYear(today.getFullYear());
                    setViewMonthIndex(today.getMonth());
                  }}
                  className="hit-44 h-9 rounded-[8px] bg-panel px-2.5 text-[12px] font-semibold text-brass active:bg-panel-raised"
                >
                  今月
                </button>
              )}
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="前の月"
                className="hit-44 flex h-9 w-8 items-center justify-center rounded-full text-pewter active:bg-panel-raised active:text-chalk"
              >
                <ChevronLeft className="h-4.5 w-4.5" />
              </button>
              <span className="min-w-[74px] text-center font-num text-[13px] font-bold text-chalk">
                {viewYear}年{viewMonthIndex + 1}月
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="次の月"
                className="hit-44 flex h-9 w-8 items-center justify-center rounded-full text-pewter active:bg-panel-raised active:text-chalk"
              >
                <ChevronRight className="h-4.5 w-4.5" />
              </button>
            </div>
          }
        />
      )}

      <div
        ref={scrollContainerRef}
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-28 lg:pb-8"
      >
        <HomeEventsView
          year={viewYear}
          monthIndex={viewMonthIndex}
          todayDateKey={todayDateKey}
          isCurrentMonth={isCurrentMonth}
          halls={allHalls}
          monthHighlights={monthHighlights}
          scheduledMonthHighlights={scheduledMonthHighlights}
          dailyTotals={dailyTotals}
          onSelectHall={(hallId) => setGuideHallId(hallId)}
          onAddEventForDate={(targetDateKey) => {
            const resolved =
              targetDateKey ?? (isCurrentMonth ? todayDateKey : `${monthPrefix}-01`);
            setAddEventDateKey(resolved);
          }}
          onToggleVisitInCalendar={handleToggleVisitInCalendar}
          onToggleHallEventInCalendar={handleToggleHallEventInCalendar}
          onToggleSpecialDayInCalendar={handleToggleSpecialDayInCalendar}
          onDeleteScheduledEvent={handleDeleteScheduledEvent}
          onJumpToDateCalendar={onJumpToDate}
          onOpenMyList={onOpenHalls}
        />
      </div>

      {addEventDateKey !== null && (
        <Suspense fallback={null}>
          <DayEventAddSheet
            open={addEventDateKey !== null}
            dateKey={addEventDateKey}
            todayDateKey={todayDateKey}
            halls={allHalls}
            onDeleteScheduledEvent={handleDeleteScheduledEvent}
            onClose={() => setAddEventDateKey(null)}
            onNotify={onNotify}
          />
        </Suspense>
      )}
    </div>
  );
}

// 未使用警告防止のため calcEffectiveDayResult は参照しないが将来拡張用に保たない
void calcEffectiveDayResult;
