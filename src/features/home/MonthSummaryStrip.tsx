import { ChevronLeft, ChevronRight } from 'lucide-react';
import { AmountText } from '../../components/AmountText';
import { formatYen, type MonthSummary } from '../session/calculations';

interface MonthSummaryStripProps {
  year: number;
  monthIndex: number;
  isCurrentMonth: boolean;
  summary: MonthSummary;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onJumpToday: () => void;
}

export function MonthSummaryStrip({
  year,
  monthIndex,
  isCurrentMonth,
  summary,
  onPrevMonth,
  onNextMonth,
  onJumpToday,
}: MonthSummaryStripProps) {
  return (
    <section className="border-b border-hairline bg-panel">
      {/* 年月ナビ */}
      <div className="flex items-center justify-between border-b border-hairline px-3 py-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onPrevMonth}
            aria-label="前の月"
            className="flex h-9 w-9 items-center justify-center rounded-[6px] text-pewter active:bg-panel-raised active:text-chalk"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h1 className="min-w-[104px] text-center font-num text-[19px] font-semibold tracking-tight text-chalk">
            {year}年{monthIndex + 1}月
          </h1>
          <button
            type="button"
            onClick={onNextMonth}
            aria-label="次の月"
            className="flex h-9 w-9 items-center justify-center rounded-[6px] text-pewter active:bg-panel-raised active:text-chalk"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {!isCurrentMonth && (
          <button
            type="button"
            onClick={onJumpToday}
            className="h-8 rounded-[6px] border border-hairline bg-obsidian px-2.5 text-[12px] font-medium text-brass active:bg-panel-raised"
          >
            今月へ
          </button>
        )}
      </div>

      {/* 今月の合計収支・勝率 */}
      <div className="flex items-end justify-between gap-3 px-4 pt-3 pb-2.5">
        <div>
          <div className="text-[11px] font-medium text-pewter">今月の合計収支</div>
          <AmountText
            amount={summary.totalProfit}
            className="mt-0.5 block text-[34px] font-bold leading-none tracking-tight"
          />
        </div>

        <div className="text-right">
          <div className="text-[11px] font-medium text-pewter">勝率</div>
          <div className="mt-0.5 flex items-baseline justify-end gap-1.5">
            <span className="font-num text-[24px] font-semibold leading-none text-chalk">
              {summary.count > 0 ? `${summary.winRate}%` : '—'}
            </span>
          </div>
          <div className="mt-1 font-num text-[11px] text-pewter">
            {summary.count > 0
              ? `${summary.wins}勝 ${summary.losses}敗${summary.draws > 0 ? ` ${summary.draws}分` : ''}`
              : '実戦 0件'}
          </div>
        </div>
      </div>

      {/* 総投資 / 総回収 ストリップ */}
      <div className="grid grid-cols-2 divide-x divide-hairline border-t border-hairline bg-obsidian/55">
        <div className="flex items-baseline justify-between px-4 py-2">
          <span className="text-[11px] text-pewter">総投資</span>
          <span className="font-num text-[16px] font-semibold text-chalk">
            {formatYen(summary.totalInvestment)}
          </span>
        </div>
        <div className="flex items-baseline justify-between px-4 py-2">
          <span className="text-[11px] text-pewter">総回収</span>
          <span className="font-num text-[16px] font-semibold text-chalk">
            {formatYen(summary.totalRecovery)}
          </span>
        </div>
      </div>
    </section>
  );
}
