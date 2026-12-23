import { ChevronDown, ChevronLeft, ChevronRight, Images, Newspaper } from 'lucide-react';
import { AmountText } from '../../components/AmountText';
import type { HomeViewMode } from '../../db/uiPrefs';
import { formatYen, type MonthSummary } from '../session/calculations';

interface MonthSummaryStripProps {
  year: number;
  monthIndex: number;
  isCurrentMonth: boolean;
  summary: MonthSummary;
  viewMode: HomeViewMode;
  photoCount?: number;
  hasUnreadNews?: boolean;
  latestNewsDate?: string | null;
  onChangeViewMode: (mode: HomeViewMode) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onJumpToday: () => void;
  onOpenMonthPicker: () => void;
  onOpenPhotoAlbum: () => void;
  onOpenNews?: () => void;
}

function formatNewsShortDate(raw: string | null | undefined): string {
  if (!raw) return '新台・解析';
  const match = raw.match(/(\d{1,2})[-./](\d{1,2})$/);
  if (match) {
    return `${Number(match[1])}/${Number(match[2])}号`;
  }
  return raw;
}

export function MonthSummaryStrip({
  year,
  monthIndex,
  isCurrentMonth,
  summary,
  viewMode,
  photoCount = 0,
  hasUnreadNews = false,
  latestNewsDate = null,
  onChangeViewMode,
  onPrevMonth,
  onNextMonth,
  onJumpToday,
  onOpenMonthPicker,
  onOpenPhotoAlbum,
  onOpenNews,
}: MonthSummaryStripProps) {
  const summaryHeading = isCurrentMonth
    ? '今月の合計収支'
    : `${monthIndex + 1}月の合計収支`;
  const isCalendarView = viewMode === 'calendar';

  return (
    <section className={isCalendarView ? 'bg-obsidian pb-1' : 'bg-obsidian'}>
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
                aria-selected={viewMode === 'events'}
                onClick={() => onChangeViewMode('events')}
                className={`hit-44 h-full whitespace-nowrap rounded-[7px] px-2.5 transition-colors ${
                  viewMode === 'events'
                    ? 'bg-panel text-chalk shadow-xs'
                    : 'text-pewter active:text-chalk'
                }`}
              >
                イベント日
              </button>
            </div>
          </div>
        </div>

        {isCalendarView && (
          <>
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

            {/* モバイル用クイック導線：思い出ギャラリー & ニュース */}
            <div
              className={`mx-auto mt-2.5 grid max-w-[1360px] gap-2.5 px-3 lg:hidden ${
                onOpenNews ? 'grid-cols-2' : 'grid-cols-1'
              }`}
            >
              <button
                type="button"
                onClick={onOpenPhotoAlbum}
                aria-label="思い出ギャラリーを開く"
                className="flex items-center gap-2.5 rounded-[16px] bg-panel px-3 py-2.5 text-left shadow-[var(--ios-card-shadow)] active:bg-panel-raised"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-brass/14 text-brass">
                  <Images className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-semibold leading-tight text-chalk">
                    思い出ギャラリー
                  </span>
                  <span className="mt-0.5 block truncate font-num text-[10.5px] text-pewter">
                    {photoCount > 0 ? `全 ${photoCount}枚` : '写真を残す'}
                  </span>
                </span>
              </button>

              {onOpenNews && (
                <button
                  type="button"
                  onClick={onOpenNews}
                  aria-label="パチスロニュースを開く"
                  className="flex items-center gap-2.5 rounded-[16px] bg-panel px-3 py-2.5 text-left shadow-[var(--ios-card-shadow)] active:bg-panel-raised"
                >
                  <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-jade/12 text-jade">
                    <Newspaper className="h-4 w-4" aria-hidden="true" />
                    {hasUnreadNews && (
                      <span
                        aria-hidden="true"
                        className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-crimson ring-2 ring-panel"
                      />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-semibold leading-tight text-chalk">
                      ニュース
                    </span>
                    <span className="mt-0.5 block truncate font-num text-[10.5px] text-pewter">
                      {hasUnreadNews
                        ? `未読 · ${formatNewsShortDate(latestNewsDate)}`
                        : formatNewsShortDate(latestNewsDate)}
                    </span>
                  </span>
                </button>
              )}
            </div>
          </>
        )}
      </section>
  );
}
