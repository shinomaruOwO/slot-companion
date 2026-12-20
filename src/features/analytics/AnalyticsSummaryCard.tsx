import type { ReactNode } from 'react';
import { AmountText } from '../../components/AmountText';
import { useDesignPref } from '../../hooks/useDesignPref';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { formatYen } from '../session/calculations';
import type { AnalyticsScope, AnalyticsSummary, ProfitBasis } from './analytics';

interface AnalyticsSummaryCardProps {
  scope: AnalyticsScope;
  scopeTitle: string;
  profitBasis: ProfitBasis;
  basisLabel: string;
  summary: AnalyticsSummary;
  slideAnim: { dir: 'left' | 'right'; key: number } | null;
  onSwipePrev: () => void;
  onSwipeNext: () => void;
  chartModeControls?: ReactNode;
  chartExtraControls?: ReactNode;
  chartContent?: ReactNode;
}

export function AnalyticsSummaryCard({
  scope,
  scopeTitle,
  profitBasis,
  basisLabel,
  summary,
  slideAnim,
  onSwipePrev,
  onSwipeNext,
  chartModeControls,
  chartExtraControls,
  chartContent,
}: AnalyticsSummaryCardProps) {
  const isRefined = useDesignPref() === 'refined';
  const canSwipePeriod = scope === 'month' || scope === 'year';

  const summarySwipe = useHorizontalSwipe({
    enabled: canSwipePeriod,
    onSwipeRight: onSwipePrev,
    onSwipeLeft: onSwipeNext,
  });

  const slideAnimClass =
    slideAnim?.dir === 'right'
      ? 'slide-in-right'
      : slideAnim?.dir === 'left'
        ? 'slide-in-left'
        : '';

  return (
    <section
      className={
        isRefined
          ? 'mx-3 mt-1 overflow-hidden rounded-[20px] bg-panel shadow-[var(--ios-card-shadow)] lg:mx-0 lg:mt-0'
          : 'overflow-x-clip border-b border-hairline bg-panel lg:rounded-[10px] lg:border'
      }
    >
      <div
        key={slideAnim?.key ?? 'init'}
        className={slideAnimClass}
        style={{
          transform:
            summarySwipe.dragOffset !== 0
              ? `translateX(${summarySwipe.dragOffset}px)`
              : undefined,
          transition: summarySwipe.isSwiping
            ? 'none'
            : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* 合計収支＋グラフ切替（左右スワイプで月/年切替対応） */}
        <div
          {...summarySwipe.handlers}
          className="px-4 pt-3 pb-2.5 lg:flex lg:items-center lg:justify-between lg:gap-4 lg:px-5 lg:py-3.5"
        >
          <div className="flex items-end justify-between gap-2 lg:flex-1 lg:items-center">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-pewter lg:text-[12px]">
                <span>{scopeTitle}</span>
                <span className="rounded-[4px] bg-obsidian px-1.5 py-0.5 text-[10px] font-semibold text-brass lg:text-[11px]">
                  {basisLabel}
                </span>
              </div>
              <AmountText
                amount={summary.totalProfit}
                className="mt-1 block text-[34px] font-bold leading-none tracking-tight lg:text-[40px]"
              />
            </div>

            {chartModeControls && <div className="shrink-0 lg:hidden">{chartModeControls}</div>}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5 lg:mt-0 lg:shrink-0 lg:gap-2.5">
            {chartExtraControls}
            {chartModeControls && <div className="hidden shrink-0 lg:block">{chartModeControls}</div>}
          </div>
        </div>

        {/* 主役：収支推移グラフ（スランプ / 日別棒 / 月別棒） */}
        {chartContent && <div>{chartContent}</div>}

        {/* 6指標コンパクトグリッド（モバイル3列×2行 / PC6列×1行） */}
        <div
          className={
            isRefined
              ? 'grid grid-cols-3 gap-x-2 gap-y-3 border-t border-hairline/60 px-4 py-3 lg:grid-cols-6 lg:px-5'
              : 'grid grid-cols-3 gap-px border-t border-hairline bg-hairline lg:grid-cols-6'
          }
        >
          <div className={isRefined ? '' : 'bg-panel px-3 py-2 lg:px-4 lg:py-2.5'}>
            <div className="text-[10.5px] text-pewter lg:text-[11px]">総投資</div>
            <div className="mt-0.5 font-num text-[14.5px] font-semibold text-chalk lg:text-[16px]">
              {formatYen(summary.totalInvestment)}
            </div>
          </div>
          <div className={isRefined ? '' : 'bg-panel px-3 py-2 lg:px-4 lg:py-2.5'}>
            <div className="text-[10.5px] text-pewter lg:text-[11px]">総回収</div>
            <div className="mt-0.5 font-num text-[14.5px] font-semibold text-chalk lg:text-[16px]">
              {formatYen(summary.totalRecovery)}
            </div>
          </div>
          <div className={isRefined ? '' : 'bg-panel px-3 py-2 lg:px-4 lg:py-2.5'}>
            <div className="text-[10.5px] text-pewter lg:text-[11px]">回収率</div>
            <div
              className={`mt-0.5 font-num text-[14.5px] font-semibold lg:text-[16px] ${
                summary.returnRate === null
                  ? 'text-pewter'
                  : isRefined
                    ? 'text-chalk'
                    : summary.returnRate >= 100
                      ? 'text-jade'
                      : 'text-crimson'
              }`}
            >
              {summary.returnRate === null ? '—' : `${summary.returnRate.toFixed(1)}%`}
            </div>
          </div>

          <div className={isRefined ? '' : 'bg-panel px-3 py-2 lg:px-4 lg:py-2.5'}>
            <div className="text-[10.5px] text-pewter lg:text-[11px]">日別勝率</div>
            <div className="mt-0.5 font-num text-[14.5px] font-semibold text-chalk lg:text-[16px]">
              {summary.activeDays > 0 ? (
                <>
                  {summary.dayWinRate}%
                  <span className="ml-1 text-[10px] font-normal text-pewter lg:text-[11px]">
                    {summary.dayWins}-{summary.dayLosses}
                    {summary.dayDraws > 0 ? `-${summary.dayDraws}` : ''}
                  </span>
                </>
              ) : (
                '—'
              )}
            </div>
          </div>
          <div className={isRefined ? '' : 'bg-panel px-3 py-2 lg:px-4 lg:py-2.5'}>
            <div className="text-[10.5px] text-pewter lg:text-[11px]">1日平均</div>
            <div className="mt-0.5">
              {summary.activeDays > 0 ? (
                <AmountText
                  amount={summary.avgProfitPerDay}
                  className="text-[14.5px] font-semibold lg:text-[16px]"
                />
              ) : (
                <span className="font-num text-[14.5px] text-pewter lg:text-[16px]">—</span>
              )}
            </div>
          </div>
          <div className={isRefined ? '' : 'bg-panel px-3 py-2 lg:px-4 lg:py-2.5'}>
            <div className="text-[10.5px] text-pewter lg:text-[11px]">稼働 / 台数</div>
            <div className="mt-0.5 font-num text-[14.5px] font-semibold text-chalk lg:text-[16px]">
              {summary.activeDays}日
              <span className="ml-1 text-[10.5px] font-normal text-pewter lg:text-[11.5px]">
                / {summary.count}台
              </span>
            </div>
          </div>
        </div>

        {/* 補助指標（台別勝率・1台平均・最高/最低・ノリ精算参考） */}
        <div
          className={`space-y-1 border-t border-hairline/60 px-4 py-2.5 text-[11px] text-pewter lg:flex lg:flex-wrap lg:items-center lg:justify-between lg:gap-x-6 lg:gap-y-1 lg:space-y-0 lg:px-5 lg:py-2.5 lg:text-[12px] ${
            isRefined ? 'bg-panel-raised/35' : 'bg-obsidian/55'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 lg:gap-x-5">
            <span className="font-num">
              台別勝率{' '}
              <strong className="font-semibold text-chalk">
                {summary.count > 0
                  ? `${summary.winRate}%（${summary.wins}勝${summary.losses}敗）`
                  : '—'}
              </strong>
            </span>
            <span className="font-num">
              1台平均{' '}
              {summary.count > 0 ? (
                <AmountText
                  amount={summary.avgProfitPerSession}
                  className="text-[12px] font-semibold lg:text-[13px]"
                />
              ) : (
                <strong className="font-semibold text-pewter">—</strong>
              )}
            </span>
          </div>

          {summary.bestSession && summary.worstSession && (
            <div className="flex items-center justify-between border-t border-hairline/60 pt-1 lg:gap-5 lg:border-t-0 lg:pt-0">
              <span>
                1台最高{' '}
                <AmountText
                  amount={summary.bestSession.profit}
                  className="text-[12px] font-semibold lg:text-[13px]"
                />
              </span>
              <span>
                1台最低{' '}
                <AmountText
                  amount={summary.worstSession.profit}
                  className="text-[12px] font-semibold lg:text-[13px]"
                />
              </span>
            </div>
          )}

          {summary.hasGroupAdjustment && (
            <div className="flex items-center justify-between border-t border-hairline/60 pt-1 lg:gap-3 lg:border-t-0 lg:pt-0">
              <span>
                {profitBasis === 'personal'
                  ? '参考：精算込み手元収支'
                  : '参考：精算除外個人実収支'}
              </span>
              <div className="flex items-baseline gap-2">
                <AmountText
                  amount={
                    profitBasis === 'personal'
                      ? summary.settledTotalProfit
                      : summary.personalTotalProfit
                  }
                  className="text-[12px] font-semibold lg:text-[13px]"
                />
                <span className="font-num text-[10px] text-pewter lg:text-[11px]">
                  （精算 {formatYen(summary.totalTransferAmount, { showSign: true })}）
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
