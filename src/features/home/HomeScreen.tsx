import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import type { SessionRecord } from '../../db/types';
import {
  calcMonthSummary,
  getMonthPrefix,
  toDateKey,
} from '../session/calculations';
import { MonthSummaryStrip } from './MonthSummaryStrip';
import { MonthCalendar } from './MonthCalendar';
import { DaySessionList } from './DaySessionList';
import { SessionDetailModal } from '../session/SessionDetailModal';
import { ManualSessionSheet } from '../session/ManualSessionSheet';

interface HomeScreenProps {
  selectedDateKey: string;
  onSelectDateKey: (dateKey: string) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function HomeScreen({
  selectedDateKey,
  onSelectDateKey,
  onNotify,
}: HomeScreenProps) {
  const today = useMemo(() => new Date(), []);
  const todayDateKey = useMemo(() => toDateKey(today), [today]);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonthIndex, setViewMonthIndex] = useState(today.getMonth());
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [manualSheetOpen, setManualSheetOpen] = useState(false);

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

  const completedMonthSessions = useMemo(
    () =>
      monthSessions
        .filter((s) => s.status === 'completed')
        .sort((a, b) => b.startedAt - a.startedAt),
    [monthSessions]
  );

  const summary = useMemo(
    () => calcMonthSummary(completedMonthSessions),
    [completedMonthSessions]
  );

  const dailyTotals = useMemo(() => {
    const map = new Map<string, { profit: number; count: number }>();
    for (const s of completedMonthSessions) {
      const prev = map.get(s.dateKey);
      if (prev) {
        prev.profit += s.netProfit;
        prev.count += 1;
      } else {
        map.set(s.dateKey, { profit: s.netProfit, count: 1 });
      }
    }
    return map;
  }, [completedMonthSessions]);

  const selectedDaySessions = useMemo(
    () => completedMonthSessions.filter((s) => s.dateKey === selectedDateKey),
    [completedMonthSessions, selectedDateKey]
  );

  const selectedSession = useLiveQuery(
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
    <div className="flex flex-1 flex-col overflow-y-auto pb-28">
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
        onSelectSession={handleSelectSession}
        onAddPastSession={() => setManualSheetOpen(true)}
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
    </div>
  );
}
