import { AmountText } from '../../components/AmountText';
import { useHorizontalSwipe } from '../../components/useHorizontalSwipe';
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
}: AnalyticsSummaryCardProps) {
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
      {...summarySwipe.handlers}
      className="overflow-x-clip border-b border-hairline bg-panel"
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
        <div className="flex items-end justify-between gap-3 px-4 pt-3.5 pb-3">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-pewter">
              <span>{scopeTitle}</span>
              <span className="rounded-[4px] bg-obsidian px-1.5 py-0.5 text-[10px] font-semibold text-brass">
                {basisLabel}
              </span>
            </div>
            <AmountText
              amount={summary.totalProfit}
              className="mt-1 block text-[36px] font-bold leading-none tracking-tight"
            />
          </div>

          <div className="text-right">
            <div className="text-[11px] font-medium text-pewter">日別勝率</div>
            <div className="mt-0.5 font-num text-[24px] font-semibold leading-none text-chalk">
              {summary.activeDays > 0 ? `${summary.dayWinRate}%` : '—'}
            </div>
            <div className="mt-1 font-num text-[11px] text-pewter">
              {summary.activeDays > 0
                ? `${summary.dayWins}勝 ${summary.dayLosses}敗${summary.dayDraws > 0 ? ` ${summary.dayDraws}分` : ''}`
                : '稼働 0日'}
            </div>
          </div>
        </div>

        {/* 6指標グリッド */}
        <div className="grid grid-cols-2 gap-px border-t border-hairline bg-hairline">
          <div className="flex items-baseline justify-between bg-obsidian/70 px-4 py-2">
            <span className="text-[11px] text-pewter">総投資</span>
            <span className="font-num text-[15px] font-semibold text-chalk">
              {formatYen(summary.totalInvestment)}
            </span>
          </div>
          <div className="flex items-baseline justify-between bg-obsidian/70 px-4 py-2">
            <span className="text-[11px] text-pewter">総回収</span>
            <span className="font-num text-[15px] font-semibold text-chalk">
              {formatYen(summary.totalRecovery)}
            </span>
          </div>
          <div className="flex items-baseline justify-between bg-obsidian/70 px-4 py-2">
            <span className="text-[11px] text-pewter">回収率</span>
            <span
              className={`font-num text-[15px] font-semibold ${
                summary.returnRate === null
                  ? 'text-pewter'
                  : summary.returnRate >= 100
                    ? 'text-jade'
                    : 'text-crimson'
              }`}
            >
              {summary.returnRate === null ? '—' : `${summary.returnRate.toFixed(1)}%`}
            </span>
          </div>
          <div className="flex items-baseline justify-between bg-obsidian/70 px-4 py-2">
            <span className="text-[11px] text-pewter">1日平均</span>
            {summary.activeDays > 0 ? (
              <AmountText
                amount={summary.avgProfitPerDay}
                className="text-[15px] font-semibold"
              />
            ) : (
              <span className="font-num text-[15px] text-pewter">—</span>
            )}
          </div>
          <div className="flex items-baseline justify-between bg-obsidian/70 px-4 py-2">
            <span className="text-[11px] text-pewter">台別勝率</span>
            <span className="font-num text-[13px] font-semibold text-chalk">
              {summary.count > 0
                ? `${summary.winRate}%（${summary.wins}勝${summary.losses}敗）`
                : '—'}
            </span>
          </div>
          <div className="flex items-baseline justify-between bg-obsidian/70 px-4 py-2">
            <span className="text-[11px] text-pewter">1台平均</span>
            {summary.count > 0 ? (
              <AmountText
                amount={summary.avgProfitPerSession}
                className="text-[14px] font-semibold"
              />
            ) : (
              <span className="font-num text-[14px] text-pewter">—</span>
            )}
          </div>
        </div>

        {/* 稼働数・ベスト／ワースト・ノリ精算参考 */}
        <div className="space-y-1 border-t border-hairline bg-panel px-4 py-2 text-[11px] text-pewter">
          <div className="flex items-center justify-between">
            <span className="font-num">
              稼働 {summary.activeDays}日 / {summary.count}台
            </span>
            {summary.bestSession && summary.worstSession && (
              <div className="flex items-center gap-3">
                <span>
                  最高{' '}
                  <AmountText
                    amount={summary.bestSession.profit}
                    className="text-[12px] font-semibold"
                  />
                </span>
                <span>
                  最低{' '}
                  <AmountText
                    amount={summary.worstSession.profit}
                    className="text-[12px] font-semibold"
                  />
                </span>
              </div>
            )}
          </div>

          {summary.hasGroupAdjustment && (
            <div className="flex items-center justify-between border-t border-hairline/60 pt-1">
              <span>
                {profitBasis === 'personal'
                  ? '参考：ノリ精算込みの手元収支'
                  : '参考：ノリ精算除外の個人実収支'}
              </span>
              <div className="flex items-baseline gap-2">
                <AmountText
                  amount={
                    profitBasis === 'personal'
                      ? summary.settledTotalProfit
                      : summary.personalTotalProfit
                  }
                  className="text-[12px] font-semibold"
                />
                <span className="font-num text-[10px] text-pewter">
                  （精算 {formatYen(summary.totalTransferAmount, { showSign: true })}）
                </span>
              </div>
            </div>
          )}

          {canSwipePeriod && (
            <div className="text-right text-[10px] text-pewter/60">
              ← サマリーを左右スワイプで{scope === 'month' ? '月' : '年'}切替 →
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
