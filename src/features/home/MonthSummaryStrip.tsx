import { ChevronDown, ChevronLeft, ChevronRight, Images } from 'lucide-react';
import { AmountText } from '../../components/AmountText';
import type { HomeViewMode } from '../../db/uiPrefs';
import { useDesignPref } from '../../hooks/useDesignPref';
import { formatYen, type MonthSummary } from '../session/calculations';

interface MonthSummaryStripProps {
  year: number;
  monthIndex: number;
  isCurrentMonth: boolean;
  summary: MonthSummary;
  viewMode: HomeViewMode;
  onChangeViewMode: (mode: HomeViewMode) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onJumpToday: () => void;
  onOpenMonthPicker: () => void;
  onOpenPhotoAlbum: () => void;
}

export function MonthSummaryStrip({
  year,
  monthIndex,
  isCurrentMonth,
  summary,
  viewMode,
  onChangeViewMode,
  onPrevMonth,
  onNextMonth,
  onJumpToday,
  onOpenMonthPicker,
  onOpenPhotoAlbum,
}: MonthSummaryStripProps) {
  const isRefined = useDesignPref() === 'refined';
  const summaryHeading = isCurrentMonth
    ? '今月の合計収支'
    : `${monthIndex + 1}月の合計収支`;

  if (isRefined) {
    return (
      <section className="bg-obsidian pb-1">
        {/* iOS風ナビゲーションヘッダー */}
        <div className="mx-auto flex max-w-[1360px] flex-col gap-2 px-3 pt-2 pb-2 lg:flex-row lg:items-center lg:justify-between lg:gap-3 lg:px-6 lg:py-2.5">
          {/* 1段目: 年月ナビ ＋（モバイル時）今月・思い出ギャラリーボタン */}
          <div className="flex items-center justify-between gap-2">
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

            <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
              {!isCurrentMonth && (
                <button
                  type="button"
                  onClick={onJumpToday}
                  className="hit-44 h-8 shrink-0 whitespace-nowrap rounded-full bg-panel px-3 text-[11px] font-semibold text-brass shadow-xs active:bg-panel-raised"
                >
                  今月
                </button>
              )}
              <button
                type="button"
                onClick={onOpenPhotoAlbum}
                aria-label="思い出ギャラリーを開く"
                title="思い出ギャラリーを開く"
                className="hit-44 inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-panel px-2.5 text-[11px] font-semibold text-brass shadow-xs active:bg-panel-raised"
              >
                <Images className="h-3.5 w-3.5 shrink-0" />
                <span>
                  思い出
                  <span className={isCurrentMonth ? '' : 'hidden sm:inline'}>ギャラリー</span>
                </span>
              </button>
            </div>
          </div>

          {/* 2段目（モバイルは全幅セグメント、PCは右側横並び） */}
          <div className="flex items-center gap-1.5">
            {!isCurrentMonth && (
              <button
                type="button"
                onClick={onJumpToday}
                className="hit-44 hidden h-8 shrink-0 whitespace-nowrap rounded-full bg-panel px-3 text-[11px] font-semibold text-brass shadow-xs active:bg-panel-raised lg:inline-flex lg:items-center"
              >
                今月
              </button>
            )}
            <div
              role="tablist"
              aria-label="ホーム表示切替"
              className="ui-segment-track grid h-8 w-full grid-cols-2 items-center rounded-[9px] bg-panel-raised/80 p-0.5 text-[12px] font-semibold lg:inline-flex lg:w-auto lg:text-[11px]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'calendar'}
                onClick={() => onChangeViewMode('calendar')}
                className={`hit-44 h-full whitespace-nowrap rounded-[7px] px-2.5 transition-colors ${
                  viewMode === 'calendar'
                    ? 'bg-panel text-chalk shadow-xs'
                    : 'text-pewter active:text-chalk'
                }`}
              >
                カレンダー
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'board'}
                onClick={() => onChangeViewMode('board')}
                className={`hit-44 h-full whitespace-nowrap rounded-[7px] px-2.5 transition-colors ${
                  viewMode === 'board'
                    ? 'bg-panel text-chalk shadow-xs'
                    : 'text-pewter active:text-chalk'
                }`}
              >
                ボード
              </button>
            </div>
            <button
              type="button"
              onClick={onOpenPhotoAlbum}
              aria-label="思い出ギャラリーを開く"
              title="思い出ギャラリーを開く"
              className="hit-44 hidden h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-panel px-3 text-[11px] font-semibold text-brass shadow-xs active:bg-panel-raised lg:inline-flex"
            >
              <Images className="h-3.5 w-3.5 shrink-0" />
              <span>思い出ギャラリー</span>
            </button>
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

  return (
    <section className="border-b border-hairline bg-panel">
      {/* 年月ナビ（今月ボタン表示時でも年月が絶対に途中改行しないよう空白・幅を最適化） */}
      <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-1 border-b border-hairline px-2 py-2 lg:border-b-0 lg:px-6 lg:py-2.5">
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={onPrevMonth}
            aria-label="前の月"
            className="hit-44 flex h-9 w-7 shrink-0 items-center justify-center rounded-[6px] text-pewter active:bg-panel-raised active:text-chalk lg:w-8"
          >
            <ChevronLeft className="h-5 w-5 shrink-0" />
          </button>
          <button
            type="button"
            onClick={onOpenMonthPicker}
            aria-label="年月を選択"
            className="hit-44 inline-flex h-9 shrink-0 items-center gap-0.5 whitespace-nowrap rounded-[7px] px-1 font-num text-[14.5px] font-semibold tracking-tight text-chalk active:bg-panel-raised sm:px-1.5 sm:text-[16px]"
          >
            <span className="whitespace-nowrap">
              {year}年{monthIndex + 1}月
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-brass" />
          </button>
          <button
            type="button"
            onClick={onNextMonth}
            aria-label="次の月"
            className="hit-44 flex h-9 w-7 shrink-0 items-center justify-center rounded-[6px] text-pewter active:bg-panel-raised active:text-chalk lg:w-8"
          >
            <ChevronRight className="h-5 w-5 shrink-0" />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {!isCurrentMonth && (
            <button
              type="button"
              onClick={onJumpToday}
              className="hit-44 h-8 shrink-0 whitespace-nowrap rounded-[6px] border border-control-border bg-obsidian px-1.5 text-[11px] font-semibold text-brass active:bg-panel-raised sm:px-2"
            >
              今月
            </button>
          )}
          {/* カレンダー / ボード切替 */}
          <div
            role="tablist"
            aria-label="ホーム表示切替"
            className="ui-segment-track inline-flex h-8 shrink-0 items-center rounded-[7px] border border-control-border bg-obsidian p-0.5 text-[11px] font-semibold"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'calendar'}
              onClick={() => onChangeViewMode('calendar')}
              className={`hit-44 h-full whitespace-nowrap rounded-[5px] px-1.5 transition-colors sm:px-2 ${
                viewMode === 'calendar'
                  ? 'bg-panel text-brass shadow-xs'
                  : 'text-pewter active:text-chalk'
              }`}
            >
              カレンダー
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'board'}
              onClick={() => onChangeViewMode('board')}
              className={`hit-44 h-full whitespace-nowrap rounded-[5px] px-1.5 transition-colors sm:px-2 ${
                viewMode === 'board'
                  ? 'bg-panel text-brass shadow-xs'
                  : 'text-pewter active:text-chalk'
              }`}
            >
              ボード
            </button>
          </div>
          <button
            type="button"
            onClick={onOpenPhotoAlbum}
            aria-label="思い出ギャラリーを開く"
            title="思い出ギャラリーを開く"
            className="hit-44 inline-flex h-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[6px] border border-control-border bg-obsidian px-1.5 text-[11px] font-semibold text-brass active:border-brass active:bg-panel-raised sm:px-2"
          >
            <Images className="h-3.5 w-3.5 shrink-0" />
            <span className={isCurrentMonth ? '' : 'hidden sm:inline'}>
              思い出<span className="hidden lg:inline">ギャラリー</span>
            </span>
          </button>
        </div>
      </div>

      {/* 合計収支・勝率・総投資/総回収（カレンダー / ボード共通で上部に固定表示） */}
      <div className="lg:border-t lg:border-hairline">
        <div className="mx-auto max-w-[1360px] lg:flex lg:items-center lg:justify-between lg:px-6">
          <div className="flex items-end justify-between gap-3 px-4 pt-3 pb-2.5 lg:flex-1 lg:justify-start lg:gap-10 lg:px-0 lg:py-3.5">
            <div>
              <div className="text-[11px] font-medium text-pewter">{summaryHeading}</div>
              <AmountText
                amount={summary.totalProfit}
                className="mt-0.5 block text-[34px] font-bold leading-none tracking-tight lg:text-[36px]"
              />
            </div>

            <div className="text-right lg:text-left">
              <div className="text-[11px] font-medium text-pewter">勝率</div>
              <div className="mt-0.5 flex items-baseline justify-end gap-1.5 lg:justify-start">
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

          <div className="grid grid-cols-2 divide-x divide-hairline border-t border-hairline bg-obsidian/55 lg:min-w-[360px] lg:rounded-[8px] lg:border lg:bg-obsidian/70">
            <div className="flex items-baseline justify-between gap-3 px-4 py-2">
              <span className="text-[11px] text-pewter">総投資</span>
              <span className="font-num text-[16px] font-semibold text-chalk">
                {formatYen(summary.totalInvestment)}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-3 px-4 py-2">
              <span className="text-[11px] text-pewter">総回収</span>
              <span className="font-num text-[16px] font-semibold text-chalk">
                {formatYen(summary.totalRecovery)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
