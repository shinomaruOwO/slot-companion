import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { AmountText } from '../../components/AmountText';
import type { PeriodInsight } from '../../domain/analyticsInsight';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { formatYen } from '../session/calculations';
import type { AnalyticsScope, AnalyticsSummary, ProfitBasis } from './analytics';

interface AnalyticsSummaryCardProps {
  scope: AnalyticsScope;
  scopeTitle: string;
  profitBasis: ProfitBasis;
  basisLabel: string;
  summary: AnalyticsSummary;
  headlineInsight?: PeriodInsight | null;
  onSelectInsight?: (insight: PeriodInsight) => void;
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
  headlineInsight = null,
  onSelectInsight,
  slideAnim,
  onSwipePrev,
  onSwipeNext,
  chartModeControls,
  chartExtraControls,
  chartContent,
}: AnalyticsSummaryCardProps) {
  const [detailsOpen, setDetailsOpen] = useState(false);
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
    <section className="mx-3 mt-1 overflow-hidden rounded-[26px] border border-hairline/80 bg-panel shadow-[var(--ios-card-shadow)] lg:mx-0 lg:mt-0">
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
                <span className="rounded-full bg-panel-raised px-2 py-0.5 text-[11px] font-semibold text-brass">
                  {basisLabel}
                </span>
              </div>
              <AmountText
                amount={summary.totalProfit}
                className="mt-1 block text-[36px] font-extrabold leading-none tracking-tight lg:text-[42px]"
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

        {/* 結論1行インサイト（タップで該当機種/店舗をドリルダウン） */}
        {headlineInsight && (
          <button
            type="button"
            disabled={!headlineInsight.targetKind || !onSelectInsight}
            onClick={() => onSelectInsight?.(headlineInsight)}
            className="flex min-h-[40px] w-full items-center justify-between gap-2 border-t border-hairline/60 bg-panel-raised/25 px-4 py-2 text-left transition-colors active:bg-panel-raised/50 disabled:cursor-default lg:px-5"
          >
            <span className="truncate text-[12px] font-semibold text-chalk">
              {headlineInsight.label}
            </span>
            <span className="flex shrink-0 items-center gap-1">
              <span
                className={`font-num text-[13.5px] font-bold ${
                  headlineInsight.tone === 'positive'
                    ? 'text-jade'
                    : headlineInsight.tone === 'negative'
                      ? 'text-crimson'
                      : 'text-pewter'
                }`}
              >
                {headlineInsight.valueText}
              </span>
              {headlineInsight.targetKind && onSelectInsight && (
                <ChevronRight className="h-3.5 w-3.5 text-pewter" />
              )}
            </span>
          </button>
        )}

        {/* 主要4指標（モバイル2列×2行 / PC4列×1行） */}
        <div className="grid grid-cols-2 gap-x-3 gap-y-3 border-t border-hairline/60 px-4 py-3 lg:grid-cols-4 lg:px-5">
          <div>
            <div className="text-[10.5px] text-pewter lg:text-[11px]">総投資</div>
            <div className="mt-0.5 font-num text-[15px] font-semibold text-chalk lg:text-[16px]">
              {formatYen(summary.totalInvestment)}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-pewter lg:text-[11px]">総回収</div>
            <div className="mt-0.5 font-num text-[15px] font-semibold text-chalk lg:text-[16px]">
              {formatYen(summary.totalRecovery)}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-pewter lg:text-[11px]">回収率</div>
            <div
              className={`mt-0.5 font-num text-[15px] font-semibold lg:text-[16px] ${
                summary.returnRate === null ? 'text-pewter' : 'text-chalk'
              }`}
            >
              {summary.returnRate === null ? '—' : `${summary.returnRate.toFixed(1)}%`}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-pewter lg:text-[11px]">日別勝率</div>
            <div className="mt-0.5 font-num text-[15px] font-semibold text-chalk lg:text-[16px]">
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
        </div>

        {/* 詳細指標の開閉トグル */}
        <button
          type="button"
          aria-expanded={detailsOpen}
          onClick={() => setDetailsOpen((v) => !v)}
          className="flex h-9 w-full items-center justify-center gap-1 border-t border-hairline/60 bg-panel-raised/25 text-[11.5px] font-semibold text-brass active:bg-panel-raised/45"
        >
          <span>
            {summary.hasGroupAdjustment
              ? '詳細指標・精算内訳を見る'
              : '平均・稼働日数・最高/最低を見る'}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${detailsOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {/* 補助指標（展開時のみ表示） */}
        {detailsOpen && (
          <div className="space-y-2 border-t border-hairline/60 bg-panel-raised/35 px-4 py-2.5 text-[11px] text-pewter lg:px-5">
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 lg:grid-cols-4">
              <div>
                <div className="text-[10.5px] text-pewter">1日平均</div>
                <div className="mt-0.5">
                  {summary.activeDays > 0 ? (
                    <AmountText
                      amount={summary.avgProfitPerDay}
                      className="text-[13.5px] font-semibold"
                    />
                  ) : (
                    <span className="font-num text-[13.5px] text-pewter">—</span>
                  )}
                </div>
              </div>
              <div>
                <div className="text-[10.5px] text-pewter">稼働 / 台数</div>
                <div className="mt-0.5 font-num text-[13.5px] font-semibold text-chalk">
                  {summary.activeDays}日
                  <span className="ml-1 text-[10.5px] font-normal text-pewter">
                    / {summary.count}台
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[10.5px] text-pewter">台別勝率</div>
                <div className="mt-0.5 font-num text-[13.5px] font-semibold text-chalk">
                  {summary.count > 0
                    ? `${summary.winRate}%（${summary.wins}勝${summary.losses}敗）`
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-[10.5px] text-pewter">1台平均</div>
                <div className="mt-0.5">
                  {summary.count > 0 ? (
                    <AmountText
                      amount={summary.avgProfitPerSession}
                      className="text-[13.5px] font-semibold"
                    />
                  ) : (
                    <span className="font-num text-[13.5px] text-pewter">—</span>
                  )}
                </div>
              </div>
            </div>

            {summary.bestSession && summary.worstSession && (
              <div className="flex items-center justify-between border-t border-hairline/60 pt-1.5 lg:justify-start lg:gap-5">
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
              <div className="flex items-center justify-between border-t border-hairline/60 pt-1.5 lg:justify-start lg:gap-3">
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
        )}
      </div>
    </section>
  );
}
