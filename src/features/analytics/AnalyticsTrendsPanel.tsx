import type { SessionRecord } from '../../db/types';
import { AmountText } from '../../components/AmountText';
import { useDesignPref } from '../../hooks/useDesignPref';
import { formatYen } from '../session/calculations';
import type {
  BestWorstRecords,
  InvestmentBandStat,
  ProfitRangeBucket,
  StreakAndDrawdownStats,
} from './analytics';

interface AnalyticsTrendsPanelProps {
  bestWorst: BestWorstRecords;
  streaks: StreakAndDrawdownStats;
  profitDist: ProfitRangeBucket[];
  investmentBands: InvestmentBandStat[];
  sessionCount: number;
  onSelectDate?: (dateKey: string) => void;
  onSelectSession?: (session: SessionRecord) => void;
}

export function AnalyticsTrendsPanel({
  bestWorst,
  streaks,
  profitDist,
  investmentBands,
  sessionCount,
  onSelectDate,
  onSelectSession,
}: AnalyticsTrendsPanelProps) {
  const isRefined = useDesignPref() === 'refined';
  if (sessionCount === 0) {
    return (
      <div className="border-b border-hairline bg-obsidian px-4 py-10 text-center text-[13px] text-pewter">
        この期間の立ち回り傾向データはまだありません
      </div>
    );
  }

  const maxBucketCount = Math.max(1, ...profitDist.map((b) => b.count));
  const maxBandAbs = Math.max(1, ...investmentBands.map((b) => Math.abs(b.totalProfit)));

  return (
    <div
      className={`space-y-4 px-4 py-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0 lg:p-5 ${
        isRefined ? 'bg-transparent' : 'border-b border-hairline bg-obsidian lg:border-b-0'
      }`}
    >
      {/* 最高勝ち・最大負け（1日 / 1台） */}
      <div className="overflow-hidden rounded-[8px] border border-hairline bg-panel">
        <div className="border-b border-hairline px-3 py-2">
          <h3 className="text-[12px] font-semibold text-chalk">最高勝ち額・最大負け額</h3>
          <p className="mt-0.5 text-[10px] text-pewter">
            1日単位・1台単位の自己ベスト＆ワースト（タップで詳細確認）
          </p>
        </div>
        <div className="grid grid-cols-2 gap-px bg-hairline">
          {/* 1日最高勝ち */}
          <button
            type="button"
            disabled={!bestWorst.bestDayWin || !onSelectDate}
            onClick={() => bestWorst.bestDayWin && onSelectDate?.(bestWorst.bestDayWin.dateKey)}
            className="bg-obsidian/80 px-3 py-2.5 text-left active:bg-panel disabled:cursor-default"
          >
            <div className="text-[10px] text-pewter">1日 最高勝ち</div>
            {bestWorst.bestDayWin ? (
              <>
                <AmountText
                  amount={bestWorst.bestDayWin.profit}
                  className="mt-0.5 block text-[18px] font-bold"
                />
                <div className="mt-0.5 truncate font-num text-[10px] text-pewter">
                  {bestWorst.bestDayWin.dateKey}（{bestWorst.bestDayWin.playCount}台）
                </div>
              </>
            ) : (
              <div className="mt-1 font-num text-[15px] text-pewter">—</div>
            )}
          </button>

          {/* 1日最大負け */}
          <button
            type="button"
            disabled={!bestWorst.worstDayLoss || !onSelectDate}
            onClick={() => bestWorst.worstDayLoss && onSelectDate?.(bestWorst.worstDayLoss.dateKey)}
            className="bg-obsidian/80 px-3 py-2.5 text-left active:bg-panel disabled:cursor-default"
          >
            <div className="text-[10px] text-pewter">1日 最大負け</div>
            {bestWorst.worstDayLoss ? (
              <>
                <AmountText
                  amount={bestWorst.worstDayLoss.profit}
                  className="mt-0.5 block text-[18px] font-bold"
                />
                <div className="mt-0.5 truncate font-num text-[10px] text-pewter">
                  {bestWorst.worstDayLoss.dateKey}（{bestWorst.worstDayLoss.playCount}台）
                </div>
              </>
            ) : (
              <div className="mt-1 font-num text-[15px] text-pewter">—</div>
            )}
          </button>

          {/* 1台最高勝ち */}
          <button
            type="button"
            disabled={!bestWorst.bestSessionWin || !onSelectSession}
            onClick={() =>
              bestWorst.bestSessionWin && onSelectSession?.(bestWorst.bestSessionWin.session)
            }
            className="bg-obsidian/80 px-3 py-2.5 text-left active:bg-panel disabled:cursor-default"
          >
            <div className="text-[10px] text-pewter">1台 最高勝ち</div>
            {bestWorst.bestSessionWin ? (
              <>
                <AmountText
                  amount={bestWorst.bestSessionWin.profit}
                  className="mt-0.5 block text-[17px] font-bold"
                />
                <div className="mt-0.5 truncate text-[10px] text-chalk/85">
                  {bestWorst.bestSessionWin.machineName}
                </div>
                <div className="font-num text-[10px] text-pewter">
                  {bestWorst.bestSessionWin.dateKey}
                </div>
              </>
            ) : (
              <div className="mt-1 font-num text-[15px] text-pewter">—</div>
            )}
          </button>

          {/* 1台最大負け */}
          <button
            type="button"
            disabled={!bestWorst.worstSessionLoss || !onSelectSession}
            onClick={() =>
              bestWorst.worstSessionLoss && onSelectSession?.(bestWorst.worstSessionLoss.session)
            }
            className="bg-obsidian/80 px-3 py-2.5 text-left active:bg-panel disabled:cursor-default"
          >
            <div className="text-[10px] text-pewter">1台 最大負け</div>
            {bestWorst.worstSessionLoss ? (
              <>
                <AmountText
                  amount={bestWorst.worstSessionLoss.profit}
                  className="mt-0.5 block text-[17px] font-bold"
                />
                <div className="mt-0.5 truncate text-[10px] text-chalk/85">
                  {bestWorst.worstSessionLoss.machineName}
                </div>
                <div className="font-num text-[10px] text-pewter">
                  {bestWorst.worstSessionLoss.dateKey}
                </div>
              </>
            ) : (
              <div className="mt-1 font-num text-[15px] text-pewter">—</div>
            )}
          </button>
        </div>
      </div>

      {/* 連勝・連敗・最大ドローダウン */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[8px] border border-hairline bg-hairline">
        <div className="bg-panel px-3 py-2.5">
          <div className="text-[10px] text-pewter">日別 最大連勝 / 連敗</div>
          <div className="mt-1 flex items-baseline gap-2 font-num">
            <span className="text-[18px] font-bold text-jade">
              {streaks.maxDayWinStreak}連勝
            </span>
            <span className="text-[12px] text-pewter">/</span>
            <span className="text-[16px] font-bold text-crimson">
              {streaks.maxDayLossStreak}連敗
            </span>
          </div>
          {streaks.currentDayStreak.type !== 'none' && (
            <div className="mt-0.5 text-[10px] text-pewter">
              現在{' '}
              <span
                className={`font-num font-semibold ${
                  streaks.currentDayStreak.type === 'win' ? 'text-jade' : 'text-crimson'
                }`}
              >
                {streaks.currentDayStreak.count}
                {streaks.currentDayStreak.type === 'win' ? '連勝中' : '連敗中'}
              </span>
            </div>
          )}
        </div>

        <div className="bg-panel px-3 py-2.5">
          <div className="text-[10px] text-pewter">最大ドローダウン</div>
          <div className="mt-1">
            {streaks.maxDrawdown < 0 ? (
              <AmountText amount={streaks.maxDrawdown} className="text-[18px] font-bold" />
            ) : (
              <span className="font-num text-[18px] font-bold text-jade">¥0</span>
            )}
          </div>
          <div className="mt-0.5 text-[10px] text-pewter">
            最高到達点からの最大下落幅
          </div>
        </div>

        <div className="col-span-2 flex items-center justify-between bg-panel px-3 py-2 text-[11px] text-pewter">
          <span>台別 最大連勝 / 最大連敗</span>
          <span className="font-num font-semibold">
            <span className="text-jade">{streaks.maxSessionWinStreak}連勝</span>
            <span className="mx-1.5 text-pewter">/</span>
            <span className="text-crimson">{streaks.maxSessionLossStreak}連敗</span>
          </span>
        </div>
      </div>

      {/* 収支レンジ分布（ヒストグラム） */}
      <div className="rounded-[8px] border border-hairline bg-panel p-3">
        <div className="mb-2.5 flex items-center justify-between">
          <h3 className="text-[12px] font-semibold text-chalk">台別 収支レンジ分布</h3>
          <span className="font-num text-[11px] text-pewter">計 {sessionCount}台</span>
        </div>
        <div className="space-y-2">
          {profitDist.map((b) => {
            const widthPct = b.count > 0 ? Math.max(5, Math.round((b.count / maxBucketCount) * 100)) : 0;
            const barClass =
              b.tone === 'jade'
                ? 'bg-jade'
                : b.tone === 'crimson'
                  ? 'bg-crimson'
                  : 'bg-pewter';
            return (
              <div key={b.key} className="flex items-center gap-2 text-[11px]">
                <span className="w-[78px] shrink-0 font-num text-pewter">{b.label}</span>
                <div className="h-3.5 flex-1 overflow-hidden rounded-[4px] bg-obsidian">
                  {b.count > 0 && (
                    <div
                      className={`h-full rounded-[4px] ${barClass}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  )}
                </div>
                <span className="w-[62px] shrink-0 text-right font-num text-chalk">
                  {b.count}台{' '}
                  <span className="text-[10px] text-pewter">({b.ratio}%)</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 投資額帯別パフォーマンス */}
      <div className="overflow-hidden rounded-[8px] border border-hairline bg-panel">
        <div className="border-b border-hairline px-3 py-2">
          <h3 className="text-[12px] font-semibold text-chalk">投資額帯別の捲り率・収支</h3>
          <p className="mt-0.5 text-[10px] text-pewter">
            深追い時の勝率・平均収支の振り返り
          </p>
        </div>
        <div className="divide-y divide-hairline">
          {investmentBands.map((band) => {
            const bandBarPct =
              band.count > 0
                ? Math.min(100, Math.max(4, (Math.abs(band.totalProfit) / maxBandAbs) * 100))
                : 0;
            const bandBarBg =
              band.totalProfit > 0
                ? 'bg-jade/12'
                : band.totalProfit < 0
                  ? 'bg-crimson/12'
                  : 'bg-pewter/8';
            return (
              <div
                key={band.key}
                className={`relative flex items-center justify-between gap-2 overflow-hidden px-3 py-2.5 ${
                  band.count === 0 ? 'opacity-45' : ''
                }`}
              >
                {isRefined && band.count > 0 && band.totalProfit !== 0 && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-y-1 left-0 rounded-r-[3px] ${bandBarBg}`}
                    style={{ width: `${bandBarPct}%` }}
                  />
                )}
                <div className="relative min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-num text-[13px] font-semibold text-chalk">
                      {band.label}
                    </span>
                    <span className="font-num text-[11px] text-pewter">
                      {band.count > 0
                        ? `${band.count}台（勝率${band.winRate}%）`
                        : '稼働なし'}
                    </span>
                  </div>
                  {band.count > 0 && (
                    <div className="mt-0.5 font-num text-[11px] text-pewter">
                      {band.wins}勝{band.losses}敗
                      {band.draws > 0 ? `${band.draws}分` : ''} / 平均{' '}
                      {formatYen(band.avgProfit, { showSign: true })}
                    </div>
                  )}
                </div>
                <div className="relative shrink-0 text-right">
                  {band.count > 0 ? (
                    <AmountText amount={band.totalProfit} className="text-[15px] font-bold" />
                  ) : (
                    <span className="font-num text-[13px] text-pewter">—</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
