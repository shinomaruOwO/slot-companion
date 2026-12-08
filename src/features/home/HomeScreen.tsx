import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import type { SessionRecord } from '../../db/types';
import {
  calcEffectiveDayResult,
  calcMonthSummary,
  getMonthPrefix,
  groupSessionsByEffectiveDay,
  toDateKey,
} from '../session/calculations';
import { MonthSummaryStrip } from './MonthSummaryStrip';
import { MonthCalendar } from './MonthCalendar';
import { DaySessionList } from './DaySessionList';
import { SessionDetailModal } from '../session/SessionDetailModal';
import { ManualSessionSheet } from '../session/ManualSessionSheet';
import { DayGroupSettlementSheet } from '../session/DayGroupSettlementSheet';

interface HomeScreenProps {
  selectedDateKey: string;
  onSelectDateKey: (dateKey: string) => void;
  openGroupSettlementRequest?: { dateKey: string; nonce: number } | null;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function HomeScreen({
  selectedDateKey,
  onSelectDateKey,
  openGroupSettlementRequest,
  onNotify,
}: HomeScreenProps) {
  const today = useMemo(() => new Date(), []);
  const todayDateKey = useMemo(() => toDateKey(today), [today]);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonthIndex, setViewMonthIndex] = useState(today.getMonth());
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [manualSheetOpen, setManualSheetOpen] = useState(false);
  const [groupSheetOpen, setGroupSheetOpen] = useState(false);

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

  const monthPrefix = getMonthPrefix(viewYear, viewMonthIndex);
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

  const dailyTotals = useMemo(() => {
    const map = new Map<string, { profit: number; count: number; isGroup?: boolean }>();
    for (const d of effectiveDays) {
      map.set(d.dateKey, {
        profit: d.finalProfit,
        count: d.playCount,
        isGroup: d.isGroupDay,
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

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonthIndex + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonthIndex(next.getMonth());
    const nextPrefix = getMonthPrefix(next.getFullYear(), next.getMonth());
    if (todayDateKey.startsWith(nextPrefix)) {
      onSelectDateKey(todayDateKey);
    } else {
      onSelectDateKey(`${nextPrefix}-01`);
    }
  };

  const handleJumpToday = () => {
    setViewYear(today.getFullYear());
    setViewMonthIndex(today.getMonth());
    onSelectDateKey(todayDateKey);
  };

  const handleSelectSession = (session: SessionRecord) => {
    setSelectedSessionId(session.id);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-28">
      <MonthSummaryStrip
        year={viewYear}
        monthIndex={viewMonthIndex}
        isCurrentMonth={isCurrentMonth}
        summary={summary}
        onPrevMonth={() => shiftMonth(-1)}
        onNextMonth={() => shiftMonth(1)}
        onJumpToday={handleJumpToday}
      />

      <MonthCalendar
        year={viewYear}
        monthIndex={viewMonthIndex}
        selectedDateKey={selectedDateKey}
        todayDateKey={todayDateKey}
        dailyTotals={dailyTotals}
        onSelectDate={onSelectDateKey}
      />

      <DaySessionList
        dateKey={selectedDateKey}
        sessions={selectedDaySessions}
        effectiveDay={selectedEffectiveDay}
        onSelectSession={handleSelectSession}
        onAddPastSession={() => setManualSheetOpen(true)}
        onOpenGroupSettlement={() => setGroupSheetOpen(true)}
      />

      <SessionDetailModal
        session={selectedSession}
        onClose={() => setSelectedSessionId(null)}
        onNotify={onNotify}
      />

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

      <DayGroupSettlementSheet
        open={groupSheetOpen}
        dateKey={selectedDateKey}
        daySessions={selectedDaySessions}
        existingSettlement={selectedDaySettlement}
        onClose={() => setGroupSheetOpen(false)}
        onNotify={onNotify}
      />
    </div>
  );
}
