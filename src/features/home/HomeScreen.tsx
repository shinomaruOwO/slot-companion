import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import {
  addHallScheduledEvent,
  deleteHallScheduledEventWithCleanup,
} from '../../db/repositories/halls';
import { markSessionAsCarryOut } from '../../db/repositories/sessions';
import type { SessionRecord } from '../../db/types';
import type { ToastAction } from '../../components/Toast';
import { resolveSessionMediaKey } from '../../db/repositories/mediaAssets';
import { useActiveLiveQuery } from '../../hooks/useActiveLiveQuery';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { useTodayDate } from '../../hooks/useTodayDate';
import { shouldShowGroupSettlementButton } from '../../domain/uxVisibility';
import { scrollElementIntoSafeView, scrollElementToTop } from '../../utils/scrollHelpers';
import { pickBestDaySettingBadge, type DaySettingBadge } from '../session/settingTags';
import {
  calcEffectiveDayResult,
  calcMonthSummary,
  findPendingCarryOutSession,
  formatMedals,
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
} from '../mylist/hallEvents';

// 大型ビュー・シート・サブページは開くタイミングまで遅延読み込みして初回バンドルを軽量化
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
const SettleCarryOutSheet = lazy(() =>
  import('../session/SettleCarryOutSheet').then((m) => ({
    default: m.SettleCarryOutSheet,
  }))
);

interface HomeScreenProps {
  isActive?: boolean;
  selectedDateKey: string;
  onSelectDateKey: (dateKey: string) => void;
  isFirstTimeUser?: boolean;
  syncHasError?: boolean;
  openGroupSettlementRequest?: { dateKey: string; nonce: number } | null;
  jumpToDateRequest?: { dateKey: string; nonce: number } | null;
  resetToTodayNonce?: number;
  onStartLiveSession?: () => void;
  onStartWithPreset?: (preset: {
    hallId?: string | null;
    machineId?: string | null;
    machineName?: string | null;
  }) => void;
  onOpenMachineHistory?: (machineName: string) => void;
  onOpenSyncSettings?: () => void;
  onResumeActiveSession?: () => void;
  onFinishActiveSession?: () => void;
  onStartFromCarryOut?: (meta: {
    hallId: string | null;
    carryInMedals: number;
    playStyle: 'solo' | 'group';
  }) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error', action?: ToastAction) => void;
}

export function HomeScreen({
  isActive = true,
  selectedDateKey,
  onSelectDateKey,
  isFirstTimeUser = false,
  syncHasError = false,
  openGroupSettlementRequest,
  jumpToDateRequest,
  resetToTodayNonce = 0,
  onStartLiveSession,
  onStartWithPreset,
  onOpenMachineHistory,
  onOpenSyncSettings,
  onResumeActiveSession,
  onFinishActiveSession,
  onStartFromCarryOut,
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
  const [settleCarryOutTarget, setSettleCarryOutTarget] = useState<SessionRecord | null>(null);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [guideHallId, setGuideHallId] = useState<string | null>(null);
  const [addEventDateKey, setAddEventDateKey] = useState<string | null>(null);

  // 月切替アニメーション
  const [monthSlide, setMonthSlide] = useState<{ dir: 'left' | 'right'; key: number } | null>(null);
  // 日切替アニメーション
  const [daySlide, setDaySlide] = useState<{ dir: 'left' | 'right'; key: number } | null>(null);

  const lastHandledResetRef = useRef(resetToTodayNonce);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const dayListRef = useRef<HTMLDivElement | null>(null);
  const hasOverlayOpen = Boolean(
    selectedSessionId ||
      manualSheetOpen ||
      groupSheetOpen ||
      settleCarryOutTarget ||
      monthPickerOpen ||
      guideHallId ||
      addEventDateKey
  );
  const resetContextRef = useRef({
    hasOverlayOpen,
    today,
    todayDateKey,
    onSelectDateKey,
  });
  resetContextRef.current = {
    hasOverlayOpen,
    today,
    todayDateKey,
    onSelectDateKey,
  };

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
  }, [jumpToDateRequest, onSelectDateKey]);

  // 下部「カレンダー」タブ再タップ：3段階（①シート閉じ → ②先頭スクロール → ③今月・今日へリセット）
  useEffect(() => {
    if (resetToTodayNonce === lastHandledResetRef.current) return;
    lastHandledResetRef.current = resetToTodayNonce;
    const ctx = resetContextRef.current;
    if (ctx.hasOverlayOpen) {
      setSelectedSessionId(null);
      setManualSheetOpen(false);
      setGroupSheetOpen(false);
      setSettleCarryOutTarget(null);
      setMonthPickerOpen(false);
      setGuideHallId(null);
      setAddEventDateKey(null);
      return;
    }
    if (scrollElementToTop(scrollContainerRef.current)) {
      return;
    }
    setViewYear(ctx.today.getFullYear());
    setViewMonthIndex(ctx.today.getMonth());
    ctx.onSelectDateKey(ctx.todayDateKey);
    setMonthSlide({ dir: 'right', key: Date.now() });
  }, [resetToTodayNonce]);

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
  const memberCount = useActiveLiveQuery(() => db.members.count(), [], isActive) ?? 0;
  const anyGroupSessionCount =
    useActiveLiveQuery(
      () => db.sessions.filter((s) => s.playStyle === 'group').count(),
      [],
      isActive
    ) ?? 0;
  const calendarMonthScheduled = useMemo(
    () => collectScheduledEventsForMonth(viewYear, viewMonthIndex, allHalls),
    [viewYear, viewMonthIndex, allHalls]
  );
  const calendarSelectedDayScheduled = useMemo(
    () => collectScheduledEventsForDate(selectedDateKey, allHalls),
    [selectedDateKey, allHalls]
  );
  const calendarMonthHallEvents = useMemo(
    () => collectHallEventsForMonth(viewYear, viewMonthIndex, allHalls),
    [viewYear, viewMonthIndex, allHalls]
  );
  const selectedDaySpecialHalls = useMemo(() => {
    const items = calendarMonthHallEvents.get(selectedDateKey) ?? [];
    return items.filter(
      (h) => h.specialDayLabels.length > 0 && h.scheduledEvents.length === 0
    );
  }, [calendarMonthHallEvents, selectedDateKey]);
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

  const monthSparklineValues = useMemo(() => {
    if (effectiveDays.length === 0) return [];
    const sorted = [...effectiveDays].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    const vals: number[] = [0];
    let acc = 0;
    for (const d of sorted) {
      acc += d.finalProfit;
      vals.push(acc);
    }
    return vals;
  }, [effectiveDays]);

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

  const selectedDayActiveSession = useMemo(
    () =>
      monthSessions.find((s) => s.status === 'active' && s.dateKey === selectedDateKey) ?? null,
    [monthSessions, selectedDateKey]
  );

  const selectedDayPendingCarryOut = useMemo(
    () => findPendingCarryOutSession(selectedDateKey, monthSessions, selectedDayActiveSession),
    [selectedDateKey, monthSessions, selectedDayActiveSession]
  );

  const selectedDaySettlement = useMemo(
    () => monthSettlements.find((st) => st.dateKey === selectedDateKey) ?? null,
    [monthSettlements, selectedDateKey]
  );

  const selectedEffectiveDay = useMemo(() => {
    if (selectedDaySessions.length === 0 && !selectedDaySettlement) return null;
    return calcEffectiveDayResult(selectedDateKey, selectedDaySessions, selectedDaySettlement);
  }, [selectedDateKey, selectedDaySessions, selectedDaySettlement]);

  const showGroupSettlementAction = shouldShowGroupSettlementButton({
    hasDaySettlement: Boolean(selectedDaySettlement),
    hasDayGroupSession:
      selectedDaySessions.some((s) => s.playStyle === 'group') ||
      selectedDayActiveSession?.playStyle === 'group',
    hasAnyGroupSession: anyGroupSessionCount > 0,
    memberCount,
  });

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
      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          scrollElementIntoSafeView(dayListRef.current, { topMarginPx: 64, bottomMarginPx: 116 });
        });
      }
    },
    [viewYear, viewMonthIndex, onSelectDateKey]
  );

  const handleSelectSession = (session: SessionRecord) => {
    setSelectedSessionId(session.id);
  };

  const handleFixCarryOut = useCallback(
    async (sessionId: string, medals: number) => {
      await markSessionAsCarryOut(sessionId, medals);
      onNotify(`持ち玉 ${formatMedals(medals)} の台移動として修正しました`);
    },
    [onNotify]
  );

  const handleDeleteScheduledEvent = useCallback(
    async (hallId: string, eventId: string, title: string) => {
      const targetHall = allHalls.find((h) => h.id === hallId);
      const targetEvent = targetHall?.scheduledEvents?.find((ev) => ev.id === eventId);
      const res = await deleteHallScheduledEventWithCleanup(hallId, eventId);
      if (res.deleted) {
        if (targetEvent) {
          onNotify(`「${title}」を削除しました`, 'neutral', {
            label: '元に戻す',
            onClick: () => {
              void addHallScheduledEvent(hallId, {
                dateKey: targetEvent.dateKey,
                title: targetEvent.title,
                memo: targetEvent.memo,
              });
            },
          });
        } else {
          onNotify(`「${title}」を削除しました`);
        }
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
      className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-6 lg:pb-8"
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
            isSelectedToday={selectedDateKey === todayDateKey}
            syncHasError={syncHasError}
            sparklineValues={monthSparklineValues}
            summary={summary}
            onPrevMonth={() => shiftMonth(-1)}
            onNextMonth={() => shiftMonth(1)}
            onJumpToday={handleJumpToday}
            onOpenMonthPicker={() => setMonthPickerOpen(true)}
            onOpenSyncSettings={onOpenSyncSettings}
          />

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
                todayDateKey={todayDateKey}
                sessions={selectedDaySessions}
                activeSession={selectedDayActiveSession}
                pendingCarryOutSession={selectedDayPendingCarryOut}
                effectiveDay={selectedEffectiveDay}
                dayHighlights={calendarSelectedDayScheduled}
                specialDayHalls={selectedDaySpecialHalls}
                photoCountsBySession={photoCountBySessionId}
                hasHalls={allHalls.length > 0}
                isFirstTimeUser={isFirstTimeUser}
                showGroupSettlementAction={showGroupSettlementAction}
                loading={monthSessionsLoading}
                onPrevDay={() => shiftSelectedDay(-1)}
                onNextDay={() => shiftSelectedDay(1)}
                onSelectSession={handleSelectSession}
                onStartLiveSession={onStartLiveSession}
                onResumeActiveSession={onResumeActiveSession}
                onContinueFromCarryOut={(s) =>
                  onStartFromCarryOut?.({
                    hallId: s.hallId,
                    carryInMedals: s.recoveryMedals ?? 0,
                    playStyle: s.playStyle,
                  })
                }
                onSettleCarryOut={(s) => setSettleCarryOutTarget(s)}
                onFixCarryOut={(sessionId, medals) => void handleFixCarryOut(sessionId, medals)}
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
        </div>
      </div>

      {/* モバイル・タブレットの選択日実戦リスト（左右スワイプで前日・翌日移動） */}
      <div ref={dayListRef} {...daySwipe.handlers} className="overflow-x-clip lg:hidden">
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
              todayDateKey={todayDateKey}
              sessions={selectedDaySessions}
              activeSession={selectedDayActiveSession}
              pendingCarryOutSession={selectedDayPendingCarryOut}
              effectiveDay={selectedEffectiveDay}
              dayHighlights={calendarSelectedDayScheduled}
              specialDayHalls={selectedDaySpecialHalls}
              photoCountsBySession={photoCountBySessionId}
              hasHalls={allHalls.length > 0}
              isFirstTimeUser={isFirstTimeUser}
              showGroupSettlementAction={showGroupSettlementAction}
              loading={monthSessionsLoading}
              onPrevDay={() => shiftSelectedDay(-1)}
              onNextDay={() => shiftSelectedDay(1)}
              onSelectSession={handleSelectSession}
              onStartLiveSession={onStartLiveSession}
              onResumeActiveSession={onResumeActiveSession}
              onFinishActiveSession={onFinishActiveSession}
              onContinueFromCarryOut={(s) =>
                onStartFromCarryOut?.({
                  hallId: s.hallId,
                  carryInMedals: s.recoveryMedals ?? 0,
                  playStyle: s.playStyle,
                })
              }
              onSettleCarryOut={(s) => setSettleCarryOutTarget(s)}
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
            onRepeatSession={
              onStartWithPreset
                ? (s) =>
                    onStartWithPreset({
                      hallId: s.hallId,
                      machineId: s.machineId,
                      machineName: s.machineName,
                    })
                : undefined
            }
            onOpenMachineHistory={onOpenMachineHistory}
            onOpenHallGuide={(hallId) => {
              setSelectedSessionId(null);
              setGuideHallId(hallId);
            }}
            onSettleUnresolved={(s) => {
              setSelectedSessionId(null);
              setSettleCarryOutTarget(s);
            }}
            onFixCarryOut={(sessionId, medals) => void handleFixCarryOut(sessionId, medals)}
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
            activeDaySession={selectedDayActiveSession}
            pendingCarryOutSession={selectedDayPendingCarryOut}
            existingSettlement={selectedDaySettlement}
            onSettleCarryOut={(s) => {
              setGroupSheetOpen(false);
              setSettleCarryOutTarget(s);
            }}
            onClose={() => setGroupSheetOpen(false)}
            onNotify={onNotify}
          />
        </Suspense>
      )}

      {settleCarryOutTarget && (
        <Suspense fallback={null}>
          <SettleCarryOutSheet
            open={Boolean(settleCarryOutTarget)}
            session={settleCarryOutTarget}
            onClose={() => setSettleCarryOutTarget(null)}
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
