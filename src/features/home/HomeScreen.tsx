import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { getHomeViewMode, setHomeViewMode, type HomeViewMode } from '../../db/uiPrefs';
import {
  findMatchingHallScheduledEvent,
  formatHallEventTitle,
  type HallEventItem,
} from '../../db/hallCatalog';
import {
  fetchVisitSchedule,
  findMatchingScheduledEvent,
  formatVisitEventTitle,
  resolveVisitTargetHallName,
  type VisitScheduleItem,
} from '../../db/visitSchedule';
import {
  addScheduledEventForHallName,
  deleteHallScheduledEventWithCleanup,
} from '../../db/repositories/halls';
import type { SessionRecord } from '../../db/types';
import { resolveSessionMediaKey } from '../../db/repositories/mediaAssets';
import { useActiveLiveQuery } from '../../hooks/useActiveLiveQuery';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { useTodayDate } from '../../hooks/useTodayDate';
import { pickBestDaySettingBadge, type DaySettingBadge } from '../session/settingTags';
import {
  calcEffectiveDayResult,
  calcMonthSummary,
  getMonthPrefix,
  groupSessionsByEffectiveDay,
  toDateKey,
} from '../session/calculations';
import { parseMonthKey } from '../analytics/analytics';
import { MonthSummaryStrip } from './MonthSummaryStrip';
import { MonthCalendar } from './MonthCalendar';
import { DaySessionList } from './DaySessionList';
import {
  collectHallEventsForMonth,
  collectScheduledEventsForDate,
  collectScheduledEventsForMonth,
  findMatchingSpecialDayScheduledEvent,
  formatSpecialDayEventTitle,
} from '../mylist/hallEvents';

// 大型ビュー・シート・サブページは開くタイミングまで遅延読み込みして初回バンドルを軽量化
const HomeEventsView = lazy(() =>
  import('./HomeEventsView').then((m) => ({ default: m.HomeEventsView }))
);
const MonthPickerSheet = lazy(() =>
  import('../../components/MonthPickerSheet').then((m) => ({ default: m.MonthPickerSheet }))
);
const HallGuideSubPage = lazy(() =>
  import('../mylist/HallGuideSubPage').then((m) => ({ default: m.HallGuideSubPage }))
);
const DayEventAddSheet = lazy(() =>
  import('../mylist/DayEventAddSheet').then((m) => ({ default: m.DayEventAddSheet }))
);
const SessionDetailModal = lazy(() =>
  import('../session/SessionDetailModal').then((m) => ({ default: m.SessionDetailModal }))
);
const ManualSessionSheet = lazy(() =>
  import('../session/ManualSessionSheet').then((m) => ({ default: m.ManualSessionSheet }))
);
const DayGroupSettlementSheet = lazy(() =>
  import('../session/DayGroupSettlementSheet').then((m) => ({
    default: m.DayGroupSettlementSheet,
  }))
);

interface HomeScreenProps {
  isActive?: boolean;
  selectedDateKey: string;
  onSelectDateKey: (dateKey: string) => void;
  openGroupSettlementRequest?: { dateKey: string; nonce: number } | null;
  jumpToDateRequest?: { dateKey: string; nonce: number } | null;
  resetToTodayNonce?: number;
  photoCount?: number;
  hasUnreadNews?: boolean;
  latestNewsDate?: string | null;
  onOpenPhotoAlbum: () => void;
  onOpenNews?: () => void;
  onOpenMyList?: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

function formatShortDate(dateKey: string): string {
  const [, m = '', d = ''] = dateKey.split('-');
  return `${Number(m)}/${Number(d)}`;
}

export function HomeScreen({
  isActive = true,
  selectedDateKey,
  onSelectDateKey,
  openGroupSettlementRequest,
  jumpToDateRequest,
  resetToTodayNonce = 0,
  photoCount = 0,
  hasUnreadNews = false,
  latestNewsDate = null,
  onOpenPhotoAlbum,
  onOpenNews,
  onOpenMyList,
  onNotify,
}: HomeScreenProps) {
  const { today, todayDateKey } = useTodayDate();

  const [viewYear, setViewYear] = useState<number>(() => {
    const [y] = selectedDateKey.split('-').map(Number);
    return typeof y === 'number' && Number.isFinite(y) && y > 1990 ? y : today.getFullYear();
  });
  const [viewMonthIndex, setViewMonthIndex] = useState<number>(() => {
    const [, m] = selectedDateKey.split('-').map(Number);
    return typeof m === 'number' && Number.isFinite(m) && m >= 1 && m <= 12
      ? m - 1
      : today.getMonth();
  });
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [manualSheetOpen, setManualSheetOpen] = useState(false);
  const [groupSheetOpen, setGroupSheetOpen] = useState(false);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [homeViewMode, setHomeViewModeState] = useState<HomeViewMode>(() => getHomeViewMode());
  const [guideHallId, setGuideHallId] = useState<string | null>(null);
  const [addEventDateKey, setAddEventDateKey] = useState<string | null>(null);

  const handleChangeHomeViewMode = useCallback((nextMode: HomeViewMode) => {
    setHomeViewModeState(nextMode);
    setHomeViewMode(nextMode);
  }, []);

  // ホーム表示中に来店スケジュールを先読みして「来店」タブ切替時の待ち時間を無くす
  useEffect(() => {
    if (!isActive) return;
    void fetchVisitSchedule(false).catch(() => {});
  }, [isActive]);

  // 月切替アニメーション
  const [monthSlide, setMonthSlide] = useState<{ dir: 'left' | 'right'; key: number } | null>(null);
  // 日切替アニメーション
  const [daySlide, setDaySlide] = useState<{ dir: 'left' | 'right'; key: number } | null>(null);

  const lastHandledResetRef = useRef(resetToTodayNonce);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // 「記録してノリ打ち精算」からの遷移リクエストを処理
  useEffect(() => {
    if (!openGroupSettlementRequest) return;
    const [y, m] = openGroupSettlementRequest.dateKey.split('-').map(Number);
    if (y && m) {
      setViewYear(y);
      setViewMonthIndex(m - 1);
    }
    onSelectDateKey(openGroupSettlementRequest.dateKey);
    setGroupSheetOpen(true);
  }, [openGroupSettlementRequest, onSelectDateKey]);

  // 分析画面などからの特定日ジャンプリクエストを処理
  useEffect(() => {
    if (!jumpToDateRequest) return;
    const [y, m] = jumpToDateRequest.dateKey.split('-').map(Number);
    if (y && m) {
      setViewYear(y);
      setViewMonthIndex(m - 1);
    }
    onSelectDateKey(jumpToDateRequest.dateKey);
    handleChangeHomeViewMode('calendar');
  }, [jumpToDateRequest, onSelectDateKey, handleChangeHomeViewMode]);

  // 下部「カレンダー」タブ再タップでカレンダー初期表示・今月・今日へリセット
  useEffect(() => {
    if (resetToTodayNonce === lastHandledResetRef.current) return;
    lastHandledResetRef.current = resetToTodayNonce;
    handleChangeHomeViewMode('calendar');
    setViewYear(today.getFullYear());
    setViewMonthIndex(today.getMonth());
    onSelectDateKey(todayDateKey);
    setSelectedSessionId(null);
    setManualSheetOpen(false);
    setGroupSheetOpen(false);
    setMonthPickerOpen(false);
    setGuideHallId(null);
    setAddEventDateKey(null);
    setMonthSlide({ dir: 'right', key: Date.now() });
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [resetToTodayNonce, today, todayDateKey, onSelectDateKey, handleChangeHomeViewMode]);

  const monthPrefix = getMonthPrefix(viewYear, viewMonthIndex);
  const rawMonthSessions = useActiveLiveQuery(
    () =>
      db.sessions
        .where('dateKey')
        .between(`${monthPrefix}-01`, `${monthPrefix}-31`, true, true)
        .toArray(),
    [monthPrefix],
    isActive
  );
  const monthSessionsLoading = rawMonthSessions === undefined;
  const monthSessions = rawMonthSessions ?? [];

  const monthSettlements =
    useActiveLiveQuery(
      () =>
        db.dayGroupSettlements
          .where('dateKey')
          .between(`${monthPrefix}-01`, `${monthPrefix}-31`, true, true)
          .toArray(),
      [monthPrefix],
      isActive
    ) ?? [];

  const allHalls = useActiveLiveQuery(() => db.halls.toArray(), [], isActive) ?? [];
  const monthHighlights = useMemo(
    () => collectHallEventsForMonth(viewYear, viewMonthIndex, allHalls),
    [viewYear, viewMonthIndex, allHalls]
  );
  const calendarMonthScheduled = useMemo(
    () => collectScheduledEventsForMonth(viewYear, viewMonthIndex, allHalls),
    [viewYear, viewMonthIndex, allHalls]
  );
  const calendarSelectedDayScheduled = useMemo(
    () => collectScheduledEventsForDate(selectedDateKey, allHalls),
    [selectedDateKey, allHalls]
  );
  const guideHall = useMemo(
    () => (guideHallId ? allHalls.find((h) => h.id === guideHallId) ?? null : null),
    [guideHallId, allHalls]
  );

  // 年月ピッカーを開いている間のみ全期間を取得して各月インジケータ表示
  const pickerSessions =
    useLiveQuery(() => (monthPickerOpen ? db.sessions.toArray() : []), [monthPickerOpen]) ?? [];
  const pickerSettlements =
    useLiveQuery(
      () => (monthPickerOpen ? db.dayGroupSettlements.toArray() : []),
      [monthPickerOpen]
    ) ?? [];

  const completedMonthSessions = useMemo(
    () =>
      monthSessions
        .filter((s) => s.status === 'completed')
        .sort((a, b) => b.startedAt - a.startedAt),
    [monthSessions]
  );

  const summary = useMemo(
    () => calcMonthSummary(completedMonthSessions, monthSettlements),
    [completedMonthSessions, monthSettlements]
  );

  const effectiveDays = useMemo(
    () => groupSessionsByEffectiveDay(completedMonthSessions, monthSettlements),
    [completedMonthSessions, monthSettlements]
  );

  const monthOwnerKeys = useMemo(
    () => monthSessions.map((s) => resolveSessionMediaKey(s.id)),
    [monthSessions]
  );
  const monthPhotos = useActiveLiveQuery(
    async () => {
      if (monthOwnerKeys.length === 0) return [];
      const pairs: [string, 'session_photo'][] = monthOwnerKeys.map((k) => [k, 'session_photo']);
      return db.mediaAssets.where('[ownerKey+kind]').anyOf(pairs).toArray();
    },
    [monthOwnerKeys],
    isActive
  );
  const { photoCountByDate, photoCountBySessionId } = useMemo(() => {
    const countByKey = new Map<string, number>();
    for (const p of monthPhotos ?? []) {
      countByKey.set(p.ownerKey, (countByKey.get(p.ownerKey) ?? 0) + 1);
    }
    const byDate = new Map<string, number>();
    const bySession = new Map<string, number>();
    for (const s of monthSessions) {
      const n = countByKey.get(resolveSessionMediaKey(s.id));
      if (n) {
        byDate.set(s.dateKey, (byDate.get(s.dateKey) ?? 0) + n);
        bySession.set(s.id, n);
      }
    }
    return { photoCountByDate: byDate, photoCountBySessionId: bySession };
  }, [monthPhotos, monthSessions]);

  const dailyTotals = useMemo(() => {
    const map = new Map<
      string,
      { profit: number; count: number; isGroup?: boolean; settingBadge?: DaySettingBadge | null }
    >();
    for (const d of effectiveDays) {
      map.set(d.dateKey, {
        profit: d.finalProfit,
        count: d.playCount,
        isGroup: d.isGroupDay,
        settingBadge: pickBestDaySettingBadge(d.playSessions),
      });
    }
    return map;
  }, [effectiveDays]);

  const selectedDaySessions = useMemo(
    () => completedMonthSessions.filter((s) => s.dateKey === selectedDateKey),
    [completedMonthSessions, selectedDateKey]
  );

  const selectedDaySettlement = useMemo(
    () => monthSettlements.find((st) => st.dateKey === selectedDateKey) ?? null,
    [monthSettlements, selectedDateKey]
  );

  const selectedEffectiveDay = useMemo(() => {
    if (selectedDaySessions.length === 0 && !selectedDaySettlement) return null;
    return calcEffectiveDayResult(selectedDateKey, selectedDaySessions, selectedDaySettlement);
  }, [selectedDateKey, selectedDaySessions, selectedDaySettlement]);

  const selectedSession =
    useLiveQuery(
      () => (selectedSessionId ? db.sessions.get(selectedSessionId) : undefined),
      [selectedSessionId]
    ) ?? null;

  const isCurrentMonth =
    viewYear === today.getFullYear() && viewMonthIndex === today.getMonth();

  const shiftMonth = useCallback(
    (delta: number) => {
      const next = new Date(viewYear, viewMonthIndex + delta, 1);
      setViewYear(next.getFullYear());
      setViewMonthIndex(next.getMonth());
      setMonthSlide({ dir: delta > 0 ? 'right' : 'left', key: Date.now() });
      const nextPrefix = getMonthPrefix(next.getFullYear(), next.getMonth());
      if (todayDateKey.startsWith(nextPrefix)) {
        onSelectDateKey(todayDateKey);
      } else {
        onSelectDateKey(`${nextPrefix}-01`);
      }
    },
    [viewYear, viewMonthIndex, todayDateKey, onSelectDateKey]
  );

  const shiftSelectedDay = useCallback(
    (deltaDays: number) => {
      const [y, m, d] = selectedDateKey.split('-').map(Number);
      const nextDate = new Date(y || viewYear, (m || viewMonthIndex + 1) - 1, (d || 1) + deltaDays);
      const nextDateKey = toDateKey(nextDate);
      const nextY = nextDate.getFullYear();
      const nextM = nextDate.getMonth();
      if (nextY !== viewYear || nextM !== viewMonthIndex) {
        setViewYear(nextY);
        setViewMonthIndex(nextM);
        setMonthSlide({ dir: deltaDays > 0 ? 'right' : 'left', key: Date.now() });
      }
      onSelectDateKey(nextDateKey);
      setDaySlide({ dir: deltaDays > 0 ? 'right' : 'left', key: Date.now() });
    },
    [selectedDateKey, viewYear, viewMonthIndex, onSelectDateKey]
  );

  const handleJumpToday = useCallback(() => {
    const dir =
      viewYear > today.getFullYear() ||
      (viewYear === today.getFullYear() && viewMonthIndex > today.getMonth())
        ? 'left'
        : 'right';
    setViewYear(today.getFullYear());
    setViewMonthIndex(today.getMonth());
    onSelectDateKey(todayDateKey);
    setMonthSlide({ dir, key: Date.now() });
  }, [today, todayDateKey, viewYear, viewMonthIndex, onSelectDateKey]);

  const handleSelectPickerMonth = (monthKey: string) => {
    const { year, month } = parseMonthKey(monthKey);
    const nextIdx = month - 1;
    const isForward = year > viewYear || (year === viewYear && nextIdx >= viewMonthIndex);
    setViewYear(year);
    setViewMonthIndex(nextIdx);
    setMonthSlide({ dir: isForward ? 'right' : 'left', key: Date.now() });
    if (todayDateKey.startsWith(monthKey)) {
      onSelectDateKey(todayDateKey);
    } else {
      onSelectDateKey(`${monthKey}-01`);
    }
  };

  const handleSelectDateKey = useCallback(
    (dateKey: string) => {
      const [y, m] = dateKey.split('-').map(Number);
      if (y && m && (y !== viewYear || m - 1 !== viewMonthIndex)) {
        setViewYear(y);
        setViewMonthIndex(m - 1);
      }
      onSelectDateKey(dateKey);
    },
    [viewYear, viewMonthIndex, onSelectDateKey]
  );

  const handleSelectSession = (session: SessionRecord) => {
    setSelectedSessionId(session.id);
  };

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

      const title = formatVisitEventTitle(visit);
      const res = await addScheduledEventForHallName({
        hallName: targetHallName,
        dateKey: visit.dateKey,
        title,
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

  // カレンダー＋サマリー領域の左右スワイプ（右スワイプで前月・左スワイプで翌月）
  const monthSwipe = useHorizontalSwipe({
    onSwipeRight: () => shiftMonth(-1),
    onSwipeLeft: () => shiftMonth(1),
  });

  // 選択日の実戦リスト領域の左右スワイプ（右スワイプで前日・左スワイプで翌日）
  const daySwipe = useHorizontalSwipe({
    onSwipeRight: () => shiftSelectedDay(-1),
    onSwipeLeft: () => shiftSelectedDay(1),
  });

  const monthAnimClass =
    monthSlide?.dir === 'right'
      ? 'slide-in-right'
      : monthSlide?.dir === 'left'
        ? 'slide-in-left'
        : '';

  const dayAnimClass =
    daySlide?.dir === 'right'
      ? 'slide-in-right'
      : daySlide?.dir === 'left'
        ? 'slide-in-left'
        : '';

  return (
    <div
      ref={scrollContainerRef}
      className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-28 lg:pb-8"
    >
      {/* サマリー＋カレンダー（左右スワイプで月移動） */}
      <div {...monthSwipe.handlers} className="overflow-x-clip">
        <div
          key={monthSlide?.key ?? 'month-init'}
          className={monthAnimClass}
          style={{
            transform:
              monthSwipe.dragOffset !== 0 ? `translateX(${monthSwipe.dragOffset}px)` : undefined,
            transition: monthSwipe.isSwiping
              ? 'none'
              : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <MonthSummaryStrip
            year={viewYear}
            monthIndex={viewMonthIndex}
            isCurrentMonth={isCurrentMonth}
            summary={summary}
            viewMode={homeViewMode}
            photoCount={photoCount}
            hasUnreadNews={hasUnreadNews}
            latestNewsDate={latestNewsDate}
            onChangeViewMode={handleChangeHomeViewMode}
            onPrevMonth={() => shiftMonth(-1)}
            onNextMonth={() => shiftMonth(1)}
            onJumpToday={handleJumpToday}
            onOpenMonthPicker={() => setMonthPickerOpen(true)}
            onOpenPhotoAlbum={onOpenPhotoAlbum}
            onOpenNews={onOpenNews}
          />

          {homeViewMode === 'calendar' ? (
            <div className="lg:mx-auto lg:grid lg:max-w-[1360px] lg:grid-cols-[minmax(0,1.4fr)_minmax(360px,0.95fr)] lg:items-start lg:gap-6 lg:px-6 lg:py-5">
              <MonthCalendar
                year={viewYear}
                monthIndex={viewMonthIndex}
                selectedDateKey={selectedDateKey}
                todayDateKey={todayDateKey}
                dailyTotals={dailyTotals}
                dayHighlights={calendarMonthScheduled}
                photoCounts={photoCountByDate}
                onSelectDate={handleSelectDateKey}
              />

              {/* PC時はカレンダー右横に選択日の実戦リストを並列・追従表示 */}
              <div className="hidden lg:sticky lg:top-5 lg:block">
                <DaySessionList
                  dateKey={selectedDateKey}
                  sessions={selectedDaySessions}
                  effectiveDay={selectedEffectiveDay}
                  dayHighlights={calendarSelectedDayScheduled}
                  photoCountsBySession={photoCountBySessionId}
                  hasHalls={allHalls.length > 0}
                  loading={monthSessionsLoading}
                  onPrevDay={() => shiftSelectedDay(-1)}
                  onNextDay={() => shiftSelectedDay(1)}
                  onSelectSession={handleSelectSession}
                  onAddPastSession={() => setManualSheetOpen(true)}
                  onOpenGroupSettlement={() => setGroupSheetOpen(true)}
                  onSelectHallHighlight={(hallId) => setGuideHallId(hallId)}
                  onAddDayEvent={() => setAddEventDateKey(selectedDateKey)}
                  onDeleteScheduledEvent={(hallId, eventId, title) => {
                    void handleDeleteScheduledEvent(hallId, eventId, title);
                  }}
                />
              </div>
            </div>
          ) : (
            <Suspense fallback={null}>
              <HomeEventsView
                year={viewYear}
                monthIndex={viewMonthIndex}
                todayDateKey={todayDateKey}
                isCurrentMonth={isCurrentMonth}
                halls={allHalls}
                monthHighlights={monthHighlights}
                scheduledMonthHighlights={calendarMonthScheduled}
                dailyTotals={dailyTotals}
                onSelectHall={(hallId) => setGuideHallId(hallId)}
                onAddEventForDate={(targetDateKey) => {
                  const resolvedDateKey =
                    targetDateKey ??
                    (isCurrentMonth
                      ? todayDateKey
                      : selectedDateKey.startsWith(monthPrefix)
                        ? selectedDateKey
                        : `${monthPrefix}-01`);
                  handleSelectDateKey(resolvedDateKey);
                  setAddEventDateKey(resolvedDateKey);
                }}
                onToggleVisitInCalendar={handleToggleVisitInCalendar}
                onToggleHallEventInCalendar={handleToggleHallEventInCalendar}
                onToggleSpecialDayInCalendar={handleToggleSpecialDayInCalendar}
                onDeleteScheduledEvent={handleDeleteScheduledEvent}
                onJumpToDateCalendar={(targetDateKey) => {
                  handleSelectDateKey(targetDateKey);
                  handleChangeHomeViewMode('calendar');
                }}
                onOpenMyList={onOpenMyList}
              />
            </Suspense>
          )}
        </div>
      </div>

      {/* モバイル・タブレットのカレンダー表示時のみ、選択日の実戦リスト（左右スワイプで前日・翌日移動）を下部に表示 */}
      {homeViewMode === 'calendar' && (
        <div {...daySwipe.handlers} className="overflow-x-clip lg:hidden">
          <div
            key={daySlide?.key ?? 'day-init'}
            className={dayAnimClass}
            style={{
              transform:
                daySwipe.dragOffset !== 0 ? `translateX(${daySwipe.dragOffset}px)` : undefined,
              transition: daySwipe.isSwiping
                ? 'none'
                : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <DaySessionList
              dateKey={selectedDateKey}
              sessions={selectedDaySessions}
              effectiveDay={selectedEffectiveDay}
              dayHighlights={calendarSelectedDayScheduled}
              photoCountsBySession={photoCountBySessionId}
              hasHalls={allHalls.length > 0}
              loading={monthSessionsLoading}
              onPrevDay={() => shiftSelectedDay(-1)}
              onNextDay={() => shiftSelectedDay(1)}
              onSelectSession={handleSelectSession}
              onAddPastSession={() => setManualSheetOpen(true)}
              onOpenGroupSettlement={() => setGroupSheetOpen(true)}
              onSelectHallHighlight={(hallId) => setGuideHallId(hallId)}
              onAddDayEvent={() => setAddEventDateKey(selectedDateKey)}
              onDeleteScheduledEvent={(hallId, eventId, title) => {
                void handleDeleteScheduledEvent(hallId, eventId, title);
              }}
            />
          </div>
        </div>
      )}

      {monthPickerOpen && (
        <Suspense fallback={null}>
          <MonthPickerSheet
            open={monthPickerOpen}
            onClose={() => setMonthPickerOpen(false)}
            title="表示する年月を選択"
            subtitle="手元収支ベースで月別状況を表示しています"
            selectedMonthKey={monthPrefix}
            sessions={pickerSessions}
            settlements={pickerSettlements}
            basis="settled"
            onSelectMonth={handleSelectPickerMonth}
          />
        </Suspense>
      )}

      {selectedSession && (
        <Suspense fallback={null}>
          <SessionDetailModal
            session={selectedSession}
            onClose={() => setSelectedSessionId(null)}
            onNotify={onNotify}
          />
        </Suspense>
      )}

      {manualSheetOpen && (
        <Suspense fallback={null}>
          <ManualSessionSheet
            open={manualSheetOpen}
            defaultDateKey={selectedDateKey}
            onClose={() => setManualSheetOpen(false)}
            onCreated={(createdDateKey, keepOpen) => {
              const [y, m] = createdDateKey.split('-').map(Number);
              if (y && m) {
                setViewYear(y);
                setViewMonthIndex(m - 1);
              }
              onSelectDateKey(createdDateKey);
              if (!keepOpen) {
                setManualSheetOpen(false);
              }
            }}
            onNotify={onNotify}
          />
        </Suspense>
      )}

      {groupSheetOpen && (
        <Suspense fallback={null}>
          <DayGroupSettlementSheet
            open={groupSheetOpen}
            dateKey={selectedDateKey}
            daySessions={selectedDaySessions}
            existingSettlement={selectedDaySettlement}
            onClose={() => setGroupSheetOpen(false)}
            onNotify={onNotify}
          />
        </Suspense>
      )}

      {guideHall && (
        <Suspense fallback={null}>
          <HallGuideSubPage
            hall={guideHall}
            defaultDateKey={selectedDateKey}
            onBack={() => setGuideHallId(null)}
            onNotify={onNotify}
          />
        </Suspense>
      )}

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
