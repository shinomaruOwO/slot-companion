import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { db } from '../../db/database';
import { AmountText } from '../../components/AmountText';
import {
  formatCompactCalendarYen,
  formatYen,
  groupSessionsByEffectiveDay,
  toDateKey,
  type EffectiveDayResult,
  type MonthSummary,
} from '../session/calculations';

interface HomeDashboardViewProps {
  monthIndex: number;
  isCurrentMonth: boolean;
  summary: MonthSummary;
  effectiveDays: EffectiveDayResult[];
  selectedDateKey: string;
  todayDateKey: string;
  onSelectDate: (dateKey: string) => void;
  onShiftWeek: (deltaDays: number) => void;
}

const WEEKDAYS_SHORT = ['日', '月', '火', '水', '木', '金', '土'] as const;

function parseDateKeyLocal(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

function getWeekDaysFor(anchorDateKey: string): {
  startKey: string;
  endKey: string;
  rangeLabel: string;
  days: {
    dateKey: string;
    month: number;
    day: number;
    weekdayIndex: number;
    weekdayLabel: string;
  }[];
} {
  const anchor = parseDateKeyLocal(anchorDateKey);
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - anchor.getDay());
  const days = Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    return {
      dateKey: toDateKey(dt),
      month: dt.getMonth() + 1,
      day: dt.getDate(),
      weekdayIndex: dt.getDay(),
      weekdayLabel: WEEKDAYS_SHORT[dt.getDay()],
    };
  });
  const first = days[0];
  const last = days[6];
  return {
    startKey: first.dateKey,
    endKey: last.dateKey,
    rangeLabel: `${first.month}/${first.day}（${first.weekdayLabel}）〜 ${last.month}/${last.day}（${last.weekdayLabel}）`,
    days,
  };
}

export function HomeDashboardView({
  monthIndex,
  isCurrentMonth,
  summary,
  effectiveDays,
  selectedDateKey,
  todayDateKey,
  onSelectDate,
  onShiftWeek,
}: HomeDashboardViewProps) {
  const week = useMemo(() => getWeekDaysFor(selectedDateKey), [selectedDateKey]);

  // 月またぎの週でも正確に各日の収支を出せるよう表示週（7日間）だけ取得
  const weekSessions =
    useLiveQuery(
      () =>
        db.sessions
          .where('dateKey')
          .between(week.startKey, week.endKey, true, true)
          .toArray(),
      [week.startKey, week.endKey]
    ) ?? [];

  const weekSettlements =
    useLiveQuery(
      () =>
        db.dayGroupSettlements
          .where('dateKey')
          .between(week.startKey, week.endKey, true, true)
          .toArray(),
      [week.startKey, week.endKey]
    ) ?? [];

  const weekDailyMap = useMemo(() => {
    const completed = weekSessions.filter((s) => s.status === 'completed');
    const grouped = groupSessionsByEffectiveDay(completed, weekSettlements);
    const map = new Map<string, { profit: number; count: number; isGroup: boolean }>();
    for (const d of grouped) {
      map.set(d.dateKey, {
        profit: d.finalProfit,
        count: d.playCount,
        isGroup: d.isGroupDay,
      });
    }
    return map;
  }, [weekSessions, weekSettlements]);

  // 回収率と投資/回収比率バー
  const returnRate =
    summary.totalInvestment > 0
      ? Math.round((summary.totalRecovery / summary.totalInvestment) * 100)
      : null;

  const barTotal = summary.totalInvestment + summary.totalRecovery;
  const invRatio = barTotal > 0 ? Math.max(4, Math.round((summary.totalInvestment / barTotal) * 100)) : 50;
  const recRatio = barTotal > 0 ? Math.max(4, 100 - invRatio) : 50;

  // 今月の連勝/連敗（最新稼働日から遡る）と最高勝ち日
  const kpiExtra = useMemo(() => {
    const sorted = [...effectiveDays].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    let streakType: 'win' | 'loss' | null = null;
    let streakCount = 0;
    for (let i = sorted.length - 1; i >= 0; i -= 1) {
      const p = sorted[i].finalProfit;
      if (p === 0) break;
      const t = p > 0 ? 'win' : 'loss';
      if (streakType === null) {
        streakType = t;
        streakCount = 1;
      } else if (streakType === t) {
        streakCount += 1;
      } else {
        break;
      }
    }

    let bestDay: { dateKey: string; profit: number; machine: string } | null = null;
    for (const d of sorted) {
      if (d.finalProfit <= 0) continue;
      if (!bestDay || d.finalProfit > bestDay.profit) {
        const topSession = [...d.playSessions].sort((a, b) => b.netProfit - a.netProfit)[0];
        bestDay = {
          dateKey: d.dateKey,
          profit: d.finalProfit,
          machine: topSession?.machineName ?? 'ノリ打ち精算',
        };
      }
    }

    return {
      streakType,
      streakCount,
      bestDay,
      activeDays: sorted.length,
    };
  }, [effectiveDays]);

  const summaryHeading = isCurrentMonth ? '今月の合計収支' : `${monthIndex + 1}月の合計収支`;

  const bestDayShortDate = kpiExtra.bestDay
    ? (() => {
        const [, m, d] = kpiExtra.bestDay.dateKey.split('-').map(Number);
        return `${m}/${d}`;
      })()
    : '';

  return (
    <div className="space-y-2.5 px-3.5 pt-3 pb-2">
      {/* 1. 月収支ヒーローカード */}
      <section className="space-y-2 rounded-[12px] border border-hairline bg-panel p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-pewter">{summaryHeading}</span>
          {returnRate !== null && (
            <span
              className={`rounded-full px-2 py-0.5 font-num text-[10.5px] font-bold ${
                returnRate >= 100
                  ? 'bg-jade/15 text-jade'
                  : 'bg-crimson/15 text-crimson'
              }`}
            >
              回収率 {returnRate}%
            </span>
          )}
        </div>

        <AmountText
          amount={summary.totalProfit}
          className="block text-[32px] font-bold leading-none tracking-tight"
        />

        {/* 投資 vs 回収 比率バー */}
        <div className="space-y-1.5 pt-0.5">
          <div className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full bg-panel-raised">
            {barTotal > 0 ? (
              <>
                <div
                  className="h-full rounded-full bg-pewter/55 transition-all"
                  style={{ width: `${invRatio}%` }}
                />
                <div
                  className={`h-full rounded-full transition-all ${
                    summary.totalProfit >= 0 ? 'bg-jade' : 'bg-crimson'
                  }`}
                  style={{ width: `${recRatio}%` }}
                />
              </>
            ) : (
              <div className="h-full w-full rounded-full bg-hairline/70" />
            )}
          </div>
          <div className="flex items-center justify-between font-num text-[11px] text-pewter">
            <span>
              総投資 <strong className="font-semibold text-chalk">{formatYen(summary.totalInvestment)}</strong>
            </span>
            <span>
              総回収 <strong className="font-semibold text-chalk">{formatYen(summary.totalRecovery)}</strong>
            </span>
          </div>
        </div>
      </section>

      {/* 2. 2列ミニKPIカード */}
      <section className="grid grid-cols-2 gap-2.5">
        <div className="rounded-[12px] border border-hairline bg-panel px-3.5 py-2.5">
          <div className="text-[10.5px] font-medium text-pewter">勝率 / 連続</div>
          <div className="mt-0.5 font-num text-[22px] font-bold leading-tight text-chalk">
            {summary.count > 0 ? `${summary.winRate}%` : '—'}
          </div>
          <div className="mt-0.5 truncate font-num text-[10.5px] text-pewter">
            {kpiExtra.streakCount >= 2 ? (
              <span className={kpiExtra.streakType === 'win' ? 'font-semibold text-jade' : 'font-semibold text-crimson'}>
                {kpiExtra.streakCount}連{kpiExtra.streakType === 'win' ? '勝' : '敗'}中 ·{' '}
              </span>
            ) : null}
            {summary.count > 0
              ? `${summary.wins}勝${summary.losses}敗${summary.draws > 0 ? `${summary.draws}分` : ''}`
              : '実戦 0件'}
          </div>
        </div>

        <div className="rounded-[12px] border border-hairline bg-panel px-3.5 py-2.5">
          <div className="text-[10.5px] font-medium text-pewter">
            {isCurrentMonth ? '今月の最高勝ち' : `${monthIndex + 1}月の最高勝ち`}
          </div>
          {kpiExtra.bestDay ? (
            <>
              <div className="mt-0.5 font-num text-[22px] font-bold leading-tight text-jade">
                {formatCompactCalendarYen(kpiExtra.bestDay.profit)}
              </div>
              <div className="mt-0.5 truncate text-[10.5px] text-pewter">
                {bestDayShortDate} {kpiExtra.bestDay.machine}
              </div>
            </>
          ) : (
            <>
              <div className="mt-0.5 font-num text-[22px] font-bold leading-tight text-pewter">—</div>
              <div className="mt-0.5 font-num text-[10.5px] text-pewter">
                稼働 {kpiExtra.activeDays}日
              </div>
            </>
          )}
        </div>
      </section>

      {/* 3. 週バー（7日間ストリップ・前週/翌週切替＋日付タップ） */}
      <section className="space-y-2 rounded-[12px] border border-hairline bg-panel p-2.5">
        <div className="flex items-center justify-between gap-1 px-0.5">
          <button
            type="button"
            onClick={() => onShiftWeek(-7)}
            className="inline-flex h-7 items-center gap-0.5 rounded-[6px] bg-panel-raised px-2 text-[11px] font-semibold text-pewter active:text-chalk"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>前週</span>
          </button>
          <span className="font-num text-[11px] font-semibold text-chalk">
            {week.rangeLabel}
          </span>
          <button
            type="button"
            onClick={() => onShiftWeek(7)}
            className="inline-flex h-7 items-center gap-0.5 rounded-[6px] bg-panel-raised px-2 text-[11px] font-semibold text-pewter active:text-chalk"
          >
            <span>翌週</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1">
          {week.days.map((item) => {
            const dInfo = weekDailyMap.get(item.dateKey);
            const isSelected = item.dateKey === selectedDateKey;
            const isToday = item.dateKey === todayDateKey;
            const isSun = item.weekdayIndex === 0;
            const isSat = item.weekdayIndex === 6;

            return (
              <button
                key={item.dateKey}
                type="button"
                onClick={() => onSelectDate(item.dateKey)}
                className={`flex flex-col items-center gap-1 rounded-[9px] px-0.5 py-2 transition-colors ${
                  isSelected
                    ? 'bg-brass text-on-brass'
                    : dInfo
                      ? 'bg-panel-raised text-chalk active:bg-hairline'
                      : 'text-pewter active:bg-panel-raised'
                }`}
              >
                <span
                  className={`text-[10px] font-medium leading-none ${
                    isSelected
                      ? 'text-on-brass/90'
                      : isSun
                        ? 'text-crimson/85'
                        : isSat
                          ? 'text-sky-500/85'
                          : 'text-pewter'
                  }`}
                >
                  {item.weekdayLabel}
                </span>

                <span className="relative font-num text-[13.5px] font-bold leading-none">
                  {item.day}
                  {isToday && !isSelected && (
                    <span className="absolute -top-0.5 -right-1.5 h-1 w-1 rounded-full bg-brass" />
                  )}
                </span>

                <span
                  className={`font-num text-[9.5px] font-bold leading-none tracking-tight ${
                    !dInfo
                      ? 'opacity-0'
                      : isSelected
                        ? 'text-on-brass'
                        : dInfo.profit > 0
                          ? 'text-jade'
                          : dInfo.profit < 0
                            ? 'text-crimson'
                            : 'text-pewter'
                  }`}
                >
                  {dInfo ? formatCompactCalendarYen(dInfo.profit) : '0'}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
