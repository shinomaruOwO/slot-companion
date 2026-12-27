import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { AmountText } from '../../components/AmountText';
import { formatYen, type MonthSummary } from '../session/calculations';

interface MonthSummaryStripProps {
  year: number;
  monthIndex: number;
  isCurrentMonth: boolean;
  isSelectedToday?: boolean;
  syncHasError?: boolean;
  summary: MonthSummary;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onJumpToday: () => void;
  onOpenMonthPicker: () => void;
  onOpenSyncSettings?: () => void;
}

export function MonthSummaryStrip({
  year,
  monthIndex,
  isCurrentMonth,
  isSelectedToday = true,
  syncHasError = false,
  summary,
  onPrevMonth,
  onNextMonth,
  onJumpToday,
  onOpenMonthPicker,
  onOpenSyncSettings,
}: MonthSummaryStripProps) {
  const summaryHeading = isCurrentMonth
    ? '今月の合計収支'
    : `${monthIndex + 1}月の合計収支`;

  return (
    <section className="bg-obsidian pb-1">
      {/* iOS風ナビゲーションヘッダー */}
      <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-2 px-3 pt-2 pb-2 lg:px-6 lg:py-2.5">
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={onPrevMonth}
            aria-label="前の月"
            className="hit-44 flex h-9 w-8 shrink-0 items-center justify-center rounded-full text-pewter active:bg-panel-raised active:text-chalk"
          >
            <ChevronLeft className="h-5 w-5 shrink-0" />
          </button>
          <button
            type="button"
            onClick={onOpenMonthPicker}
            aria-label="年月を選択"
            className="hit-44 inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 font-num text-[18px] font-bold tracking-tight text-chalk active:bg-panel-raised"
          >
            <span className="whitespace-nowrap">
              {year}年{monthIndex + 1}月
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-brass" />
          </button>
          <button
            type="button"
            onClick={onNextMonth}
            aria-label="次の月"
            className="hit-44 flex h-9 w-8 shrink-0 items-center justify-center rounded-full text-pewter active:bg-panel-raised active:text-chalk"
          >
            <ChevronRight className="h-5 w-5 shrink-0" />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {syncHasError && onOpenSyncSettings && (
            <button
              type="button"
              onClick={onOpenSyncSettings}
              className="hit-44 h-9 shrink-0 whitespace-nowrap rounded-[8px] border border-crimson/40 bg-crimson/12 px-2.5 text-[11.5px] font-bold text-crimson active:opacity-80"
            >
              同期エラー
            </button>
          )}
          {(!isCurrentMonth || !isSelectedToday) && (
            <button
              type="button"
              onClick={onJumpToday}
              className="hit-44 h-9 shrink-0 whitespace-nowrap rounded-[8px] bg-panel px-3 text-[12px] font-semibold text-brass shadow-xs active:bg-panel-raised"
            >
              {isCurrentMonth ? '今日' : '今月'}
            </button>
          )}
        </div>
      </div>

      {/* Inset Grouped Hero Card */}
      <div className="mx-auto max-w-[1360px] px-3 lg:px-6">
        <div className="overflow-hidden rounded-[20px] bg-panel shadow-[var(--ios-card-shadow)] lg:flex lg:items-center lg:justify-between">
          <div className="flex items-end justify-between gap-3 px-4 pt-3.5 pb-3 lg:flex-1 lg:justify-start lg:gap-10 lg:px-5 lg:py-4">
            <div>
              <div className="text-[11.5px] font-medium text-pewter">{summaryHeading}</div>
              <AmountText
                amount={summary.totalProfit}
                className="mt-1 block text-[34px] font-bold leading-none tracking-tight lg:text-[36px]"
              />
            </div>

            <div className="text-right lg:text-left">
              <div className="text-[11.5px] font-medium text-pewter">勝率</div>
              <div className="mt-1 flex items-baseline justify-end gap-1.5 lg:justify-start">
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

          <div className="grid grid-cols-2 divide-x divide-hairline border-t border-hairline bg-panel-raised/35 lg:min-w-[340px] lg:border-t-0 lg:border-l">
            <div className="flex flex-col gap-0.5 px-4 py-2.5 lg:py-3.5">
              <span className="text-[11px] font-medium text-pewter">総投資</span>
              <span className="font-num text-[17px] font-bold leading-tight text-chalk">
                {formatYen(summary.totalInvestment)}
              </span>
            </div>
            <div className="flex flex-col gap-0.5 px-4 py-2.5 lg:py-3.5">
              <span className="text-[11px] font-medium text-pewter">総回収</span>
              <span className="font-num text-[17px] font-bold leading-tight text-chalk">
                {formatYen(summary.totalRecovery)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
