import { useMemo } from 'react';
import { Camera } from 'lucide-react';
import { formatCompactCalendarYen, toDateKey } from '../session/calculations';
import type { DaySettingBadge } from '../session/settingTags';
import type { DayHallHighlight } from '../mylist/hallEvents';

interface MonthCalendarProps {
  year: number;
  monthIndex: number;
  selectedDateKey: string;
  todayDateKey: string;
  dailyTotals: Map<
    string,
    { profit: number; count: number; isGroup?: boolean; settingBadge?: DaySettingBadge | null }
  >;
  dayHighlights?: Map<string, DayHallHighlight[]>;
  /** 日付ごとの実戦写真枚数（写真がある日にカメラ印を表示） */
  photoCounts?: Map<string, number>;
  onSelectDate: (dateKey: string) => void;
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

export function MonthCalendar({
  year,
  monthIndex,
  selectedDateKey,
  todayDateKey,
  dailyTotals,
  dayHighlights,
  photoCounts,
  onSelectDate,
}: MonthCalendarProps) {
  const cells = useMemo(() => {
    const firstDay = new Date(year, monthIndex, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

    const list: ({ dateKey: string; day: number; weekday: number } | null)[] = [];
    for (let i = 0; i < startWeekday; i++) {
      list.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, monthIndex, day);
      list.push({
        dateKey: toDateKey(d),
        day,
        weekday: d.getDay(),
      });
    }
    while (list.length % 7 !== 0) {
      list.push(null);
    }
    return list;
  }, [year, monthIndex]);

  return (
    <section className="mx-3 mt-2 rounded-[24px] bg-panel px-2 pt-2.5 pb-2 shadow-[var(--ios-card-shadow)] lg:mx-0 lg:mt-0 lg:p-4">
      {/* 曜日ヘッダー */}
      <div className="grid grid-cols-7 pb-1 text-center lg:pb-2">
        {WEEKDAYS.map((w, idx) => (
          <div
            key={w}
            className={`text-[11px] font-medium lg:text-[12px] ${
              idx === 0 ? 'text-crimson/80' : idx === 6 ? 'text-saturday' : 'text-pewter'
            }`}
          >
            {w}
          </div>
        ))}
      </div>

      {/* 日付グリッド */}
      <div className="grid grid-cols-7 gap-1">
        {cells.map((cell, idx) => {
          if (!cell) {
            return <div key={`empty-${idx}`} className="h-[62px] lg:h-[88px]" />;
          }

          const stat = dailyTotals.get(cell.dateKey);
          const highlights = dayHighlights?.get(cell.dateKey) ?? [];
          const hasScheduledEvent = highlights.some((h) => h.hasScheduledEvent);
          const photoCount = photoCounts?.get(cell.dateKey) ?? 0;
          const isSelected = cell.dateKey === selectedDateKey;
          const isToday = cell.dateKey === todayDateKey;

          const profitColor =
            !stat
              ? ''
              : stat.profit > 0
                ? 'text-jade'
                : stat.profit < 0
                  ? 'text-crimson'
                  : 'text-pewter';

          return (
            <button
              key={cell.dateKey}
              type="button"
              onClick={() => onSelectDate(cell.dateKey)}
              aria-current={isToday ? 'date' : undefined}
              aria-pressed={isSelected}
              aria-label={`${cell.dateKey}${isToday ? ' 今日' : ''}${
                stat ? ` 収支 ${formatCompactCalendarYen(stat.profit)}` : ' 稼働なし'
              }${photoCount > 0 ? ` 写真 ${photoCount}枚` : ''}`}
              className={`relative flex h-[62px] min-w-0 flex-col items-center justify-between rounded-[14px] px-0.5 py-1 transition-colors lg:h-[88px] lg:px-2 lg:py-2.5 ${
                isSelected
                  ? 'bg-brass/12 ring-1 ring-brass/65'
                  : 'bg-transparent hover:bg-panel-raised/40 active:bg-panel-raised/60'
              }`}
            >
              {photoCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 left-1.5 text-brass"
                  title={`写真 ${photoCount}枚`}
                >
                  <Camera className="h-2.5 w-2.5 lg:h-3.5 lg:w-3.5" />
                </span>
              )}
              {highlights.length > 0 && (
                <span
                  aria-hidden="true"
                  title={highlights.map((h) => `${h.hallName}: ${h.tags.join('・')}`).join('\n')}
                  className={`absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full ${
                    hasScheduledEvent ? 'bg-brass' : 'bg-jade/85'
                  }`}
                />
              )}
              <div className="flex items-center justify-center">
                <span
                  className={`inline-flex h-[21px] w-[21px] items-center justify-center rounded-full font-num text-[12px] leading-none lg:h-7 lg:w-7 lg:text-[14px] ${
                    isSelected
                      ? 'bg-brass font-bold text-on-brass'
                      : isToday
                        ? 'font-bold text-brass ring-[1.5px] ring-brass'
                        : 'font-medium text-chalk/90'
                  }`}
                >
                  {cell.day}
                </span>
                {isToday && <span className="sr-only">今日</span>}
              </div>

              <div className="flex h-[15px] items-center justify-center">
                {stat?.settingBadge ? (
                  <span
                    className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-1.5 py-[1px] font-num text-[10px] font-bold leading-none ${stat.settingBadge.calendarClass}`}
                    title={stat.settingBadge.title}
                  >
                    {stat.settingBadge.compactLabel}
                  </span>
                ) : (
                  stat?.isGroup && (
                    <span
                      className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-brass/20 px-1.5 py-[1px] text-[10px] font-bold leading-none text-brass"
                      title="ノリ打ち日"
                    >
                      ノリ
                    </span>
                  )
                )}
              </div>

              <div className="flex h-[14px] w-full items-center justify-center">
                <span
                  className={`w-full truncate text-center font-num text-[11px] font-bold leading-none lg:text-[14px] ${profitColor}`}
                >
                  {stat ? formatCompactCalendarYen(stat.profit) : ''}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
