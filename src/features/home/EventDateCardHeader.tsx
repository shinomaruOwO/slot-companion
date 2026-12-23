import type { ReactNode } from 'react';
import { CalendarDays } from 'lucide-react';
import { AmountText } from '../../components/AmountText';

interface EventDateCardHeaderProps {
  dateKey: string;
  label: string;
  weekdayTextClass: string;
  diffDays: number;
  dayStatProfit?: number;
  onJumpToDateCalendar?: (dateKey: string) => void;
  rightSlot?: ReactNode;
}

/**
 * イベント日画面の登録済みタブ・候補タブで共通利用する日付カードヘッダー
 */
export function EventDateCardHeader({
  dateKey,
  label,
  weekdayTextClass,
  diffDays,
  dayStatProfit,
  onJumpToDateCalendar,
  rightSlot,
}: EventDateCardHeaderProps) {
  const isToday = diffDays === 0;
  const isTomorrow = diffDays === 1;

  return (
    <div className="flex items-center justify-between gap-2 border-b border-hairline bg-panel-raised/30 px-3.5 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <span
          className={`shrink-0 whitespace-nowrap font-num text-[13.5px] font-bold ${weekdayTextClass}`}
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
        ) : dayStatProfit !== undefined && onJumpToDateCalendar ? (
          <button
            type="button"
            onClick={() => onJumpToDateCalendar(dateKey)}
            className="hit-44 inline-flex h-8 min-w-0 items-center gap-1 rounded-[8px] border border-brass/35 bg-obsidian/80 px-2.5 text-[11.5px] font-semibold active:opacity-80"
          >
            <CalendarDays className="h-3 w-3 shrink-0 text-brass" />
            <AmountText amount={dayStatProfit} className="font-num font-bold" />
          </button>
        ) : (
          <span className="shrink-0 text-[10.5px] text-pewter/75">終了</span>
        )}
      </div>

      {rightSlot && <div className="flex shrink-0 items-center gap-1.5">{rightSlot}</div>}
    </div>
  );
}
