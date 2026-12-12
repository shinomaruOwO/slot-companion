import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { AmountText } from '../../components/AmountText';
import { formatYen } from '../session/calculations';
import type { MonthlyBucket } from './analytics';
import { ChartAxisGrid } from './ChartAxisGrid';
import {
  buildChartYScale,
  CHART_BASE_VIEW_W,
  CHART_PAD_BOTTOM,
  CHART_PAD_LEFT,
  CHART_PAD_RIGHT,
  CHART_PAD_TOP,
  CHART_PLOT_H,
  CHART_VIEW_H,
} from './chartUtils';

interface MonthlyBarChartProps {
  buckets: MonthlyBucket[];
  showCumulativeOverlay?: boolean;
  onJumpToMonth?: (monthKey: string) => void;
}

export function MonthlyBarChart({
  buckets,
  showCumulativeOverlay = false,
  onJumpToMonth,
}: MonthlyBarChartProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const defaultIdx = useMemo(() => {
    for (let i = buckets.length - 1; i >= 0; i -= 1) {
      if (buckets[i].count > 0) return i;
    }
    return Math.max(0, buckets.length - 1);
  }, [buckets]);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const activeIndex = useMemo(() => {
    if (selectedKey) {
      const found = buckets.findIndex((b) => b.monthKey === selectedKey);
      if (found >= 0) return found;
    }
    return defaultIdx;
  }, [buckets, selectedKey, defaultIdx]);

  const isScrollable = buckets.length > 12;

  useEffect(() => {
    if (isScrollable && scrollRef.current) {
      scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
    }
  }, [isScrollable, buckets.length]);

  const hasAnyData = buckets.some((b) => b.count > 0);

  const cumulativeValues = useMemo(() => {
    let acc = 0;
    return buckets.map((b) => {
      acc += b.profit;
      return acc;
    });
  }, [buckets]);

  const scale = useMemo(() => {
    const allVals = [0, ...buckets.map((b) => b.profit)];
    if (showCumulativeOverlay) {
      allVals.push(...cumulativeValues);
    }
    return buildChartYScale(allVals, { padRatio: 0.16 });
  }, [buckets, cumulativeValues, showCumulativeOverlay]);

  if (!hasAnyData || buckets.length === 0) {
    return (
      <div className="flex h-[210px] flex-col items-center justify-center border-y border-hairline bg-obsidian px-4 text-center">
        <p className="text-[13px] text-pewter">この期間の実戦データはまだありません</p>
        <p className="mt-1 text-[11px] text-pewter/65">
          実戦を記録すると月別収支の棒グラフが表示されます
        </p>
      </div>
    );
  }

  const active = buckets[activeIndex] ?? buckets[0];
  const activeCum = cumulativeValues[activeIndex] ?? 0;

  const viewW = isScrollable
    ? Math.max(CHART_BASE_VIEW_W, CHART_PAD_LEFT + CHART_PAD_RIGHT + buckets.length * 32)
    : CHART_BASE_VIEW_W;
  const plotW = viewW - CHART_PAD_LEFT - CHART_PAD_RIGHT;
  const slotW = plotW / buckets.length;
  const barW = Math.max(10, Math.min(28, slotW * 0.56));

  const cumLinePath =
    showCumulativeOverlay && buckets.length >= 2
      ? buckets
          .map((_, idx) => {
            const x = CHART_PAD_LEFT + slotW * idx + slotW / 2;
            const y = scale.toY(cumulativeValues[idx]);
            return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(' ')
      : null;

  return (
    <div className="border-y border-hairline bg-obsidian">
      {/* 選択月の詳細バー */}
      <div className="flex items-center justify-between gap-2 border-b border-hairline/70 px-4 py-2 text-[12px]">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="shrink-0 font-num text-[13px] font-semibold text-chalk">
            {active.label}
          </span>
          <span className="truncate font-num text-[11px] text-pewter">
            {active.count > 0
              ? `${active.wins}勝${active.losses}敗（${active.winRate}%）`
              : '稼働なし'}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <AmountText amount={active.profit} className="text-[15px] font-bold" />
          {onJumpToMonth && (
            <button
              type="button"
              onClick={() => onJumpToMonth(active.monthKey)}
              className="inline-flex h-6 items-center gap-0.5 rounded-[5px] border border-brass/45 bg-brass/12 px-2 text-[10px] font-semibold text-brass active:bg-brass/20"
            >
              <span>月別へ</span>
              <ArrowUpRight className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* SVG 棒グラフ（13ヶ月以上は横スクロール対応） */}
      <div
        ref={scrollRef}
        className={`px-2 pt-2 pb-1 ${isScrollable ? 'overflow-x-auto' : ''}`}
      >
        <svg
          viewBox={`0 0 ${viewW} ${CHART_VIEW_H}`}
          style={isScrollable ? { width: `${viewW}px`, minWidth: '100%' } : undefined}
          className="h-[198px] w-full select-none lg:h-[260px]"
          role="img"
          aria-label="月別収支グラフ"
        >
          <ChartAxisGrid viewW={viewW} scale={scale} />

          {/* 各月の棒 */}
          {buckets.map((b, idx) => {
            const centerX = CHART_PAD_LEFT + slotW * idx + slotW / 2;
            const valY = scale.toY(b.profit);
            const y = Math.min(valY, scale.zeroY);
            const rawH = Math.abs(valY - scale.zeroY);
            const h = b.count > 0 ? Math.max(2, rawH) : 0;
            const isSelected = idx === activeIndex;
            const fill =
              b.profit > 0
                ? 'var(--color-jade)'
                : b.profit < 0
                  ? 'var(--color-crimson)'
                  : 'var(--color-pewter)';

            return (
              <g
                key={b.monthKey}
                onClick={() => setSelectedKey(b.monthKey)}
                className="cursor-pointer"
              >
                <rect
                  x={CHART_PAD_LEFT + slotW * idx}
                  y={CHART_PAD_TOP}
                  width={slotW}
                  height={CHART_PLOT_H + CHART_PAD_BOTTOM}
                  fill={isSelected ? 'rgba(223, 169, 75, 0.08)' : 'transparent'}
                />
                {h > 0 && (
                  <rect
                    x={centerX - barW / 2}
                    y={y}
                    width={barW}
                    height={h}
                    rx="2"
                    fill={fill}
                    fillOpacity={isSelected ? 1 : 0.72}
                    stroke={isSelected ? 'var(--color-brass)' : 'none'}
                    strokeWidth={isSelected ? '1.2' : '0'}
                  />
                )}
                <text
                  x={centerX}
                  y={CHART_VIEW_H - 6}
                  textAnchor="middle"
                  className={`font-num text-[9.5px] ${
                    isSelected ? 'fill-brass font-semibold' : 'fill-pewter'
                  }`}
                >
                  {buckets.length <= 6 ? b.label : b.label.replace('月', '')}
                </text>
              </g>
            );
          })}

          {/* 累計折れ線オーバーレイ（任意） */}
          {cumLinePath && (
            <>
              <path
                d={cumLinePath}
                fill="none"
                stroke="var(--color-brass)"
                strokeWidth="1.8"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {buckets.map((b, idx) => {
                const cx = CHART_PAD_LEFT + slotW * idx + slotW / 2;
                const cy = scale.toY(cumulativeValues[idx]);
                const isSelected = idx === activeIndex;
                return (
                  <circle
                    key={`cum-${b.monthKey}`}
                    cx={cx}
                    cy={cy}
                    r={isSelected ? 3.8 : 2.3}
                    fill="var(--color-brass)"
                    stroke="var(--color-obsidian)"
                    strokeWidth={isSelected ? 1.5 : 1}
                    className="pointer-events-none"
                  />
                );
              })}
            </>
          )}
        </svg>
      </div>

      {/* 選択月の投資・回収・累計フッター */}
      <div className="flex items-center justify-between border-t border-hairline/70 px-4 py-1.5 text-[11px] text-pewter">
        <div className="flex items-baseline gap-1.5">
          <span>投資</span>
          <span className="font-num text-[12px] font-semibold text-chalk">
            {formatYen(active.investment)}
          </span>
        </div>
        <div className="flex items-baseline gap-1.5">
          <span>回収</span>
          <span className="font-num text-[12px] font-semibold text-chalk">
            {formatYen(active.recovery)}
          </span>
        </div>
        {showCumulativeOverlay && (
          <div className="flex items-baseline gap-1">
            <span>期間累計</span>
            <AmountText amount={activeCum} className="text-[12px] font-semibold" />
          </div>
        )}
      </div>
    </div>
  );
}
