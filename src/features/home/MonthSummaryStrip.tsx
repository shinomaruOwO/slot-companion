import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { AmountText } from '../../components/AmountText';
import { formatYen, type MonthSummary } from '../session/calculations';

interface MonthSummaryStripProps {
  year: number;
  monthIndex: number;
  isCurrentMonth: boolean;
  isSelectedToday?: boolean;
  syncHasError?: boolean;
  sparklineValues?: readonly number[];
  summary: MonthSummary;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onJumpToday: () => void;
  onOpenMonthPicker: () => void;
  onOpenSyncSettings?: () => void;
}

function MiniSparkline({ values, profit }: { values: readonly number[]; profit: number }) {
  const width = 86;
  const height = 34;
  const padX = 4;
  const padY = 4;
  const minVal = Math.min(0, ...values);
  const maxVal = Math.max(0, ...values);
  const span = Math.max(1, maxVal - minVal);
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;
  const toX = (i: number) =>
    values.length <= 1 ? padX : padX + (i / (values.length - 1)) * plotW;
  const toY = (v: number) => padY + (1 - (v - minVal) / span) * plotH;

  const line = values
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(v).toFixed(1)}`)
    .join(' ');
  const zeroY = toY(0);
  const lastX = toX(values.length - 1);
  const lastY = toY(values[values.length - 1] ?? 0);
  const strokeColor =
    profit > 0 ? 'var(--color-jade)' : profit < 0 ? 'var(--color-crimson)' : 'var(--color-pewter)';

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className="shrink-0 overflow-visible"
    >
      <line
        x1={padX}
        y1={zeroY}
        x2={width - padX}
        y2={zeroY}
        stroke="var(--color-hairline)"
        strokeDasharray="2 2"
        strokeWidth="1"
      />
      <path
        d={line}
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={lastX} cy={lastY} r="2.75" fill={strokeColor} />
    </svg>
  );
}

export function MonthSummaryStrip({
  year,
  monthIndex,
  isCurrentMonth,
  isSelectedToday = true,
  syncHasError = false,
  sparklineValues = [],
  summary,
  onPrevMonth,
  onNextMonth,
  onJumpToday,
  onOpenMonthPicker,
  onOpenSyncSettings,
}: MonthSummaryStripProps) {
  const summaryHeading = isCurrentMonth ? '今月の収支' : `${monthIndex + 1}月の収支`;

  return (
    <section className="bg-obsidian pb-0.5">
      {/* 1行統合ヘッダー */}
      <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-2 px-3 pt-1.5 pb-1.5 lg:px-6 lg:py-2.5">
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
            className="hit-44 inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 font-num text-[19px] font-bold tracking-tight text-chalk active:bg-panel-raised"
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

      {/* 案B×案A: M3 Expressive コックピット型ヒーローカード */}
      <div className="mx-auto max-w-[1360px] px-3 lg:px-6">
        <div className="overflow-hidden rounded-[26px] border border-hairline/80 bg-panel shadow-[var(--ios-card-shadow)]">
          <div className="flex items-end justify-between gap-2.5 px-4 pt-3.5 pb-3 lg:px-5 lg:py-4">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold tracking-wide text-pewter">{summaryHeading}</div>
              <AmountText
                amount={summary.totalProfit}
                className="mt-1 block text-[34px] font-extrabold leading-none tracking-tight whitespace-nowrap sm:text-[36px] lg:text-[42px]"
              />
            </div>

            {sparklineValues.length >= 2 ? (
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <MiniSparkline values={sparklineValues} profit={summary.totalProfit} />
                <span className="inline-flex items-center gap-1 rounded-full bg-panel-raised px-2.5 py-0.5 font-num text-[11px] font-semibold whitespace-nowrap text-pewter">
                  勝率 <span className="text-chalk">{summary.winRate}%</span>（{summary.wins}勝{summary.losses}敗）
                </span>
              </div>
            ) : (
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="inline-flex items-center rounded-full bg-panel-raised px-2.5 py-1 font-num text-[11.5px] font-bold text-chalk">
                  {summary.count > 0 ? `勝率 ${summary.winRate}%` : '勝率 —'}
                </span>
                <span className="font-num text-[11px] whitespace-nowrap text-pewter">
                  {summary.count > 0 ? `${summary.wins}勝 ${summary.losses}敗` : '実戦 0件'}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 divide-x divide-hairline/70 border-t border-hairline/70 bg-surface-container/75 font-num text-[12px] lg:flex lg:justify-start lg:gap-8 lg:divide-x-0 lg:px-5">
            <div className="flex flex-col items-center gap-0.5 px-2 py-2 lg:flex-row lg:items-baseline lg:gap-1.5 lg:px-0">
              <span className="font-sans text-[11px] font-medium text-pewter">投資</span>
              <span className="font-bold text-chalk">{formatYen(summary.totalInvestment)}</span>
            </div>
            <div className="flex flex-col items-center gap-0.5 px-2 py-2 lg:flex-row lg:items-baseline lg:gap-1.5 lg:px-0">
              <span className="font-sans text-[11px] font-medium text-pewter">回収</span>
              <span className="font-bold text-chalk">{formatYen(summary.totalRecovery)}</span>
            </div>
            <div className="flex flex-col items-center gap-0.5 px-2 py-2 lg:flex-row lg:items-baseline lg:gap-1.5 lg:px-0">
              <span className="font-sans text-[11px] font-medium text-pewter">稼働</span>
              <span className="font-bold text-chalk">{summary.count}台</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
