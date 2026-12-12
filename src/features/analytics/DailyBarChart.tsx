import { useEffect, useMemo, useRef, useState } from 'react';
import { AmountText } from '../../components/AmountText';
import { formatYen } from '../session/calculations';
import type { DailyBucket } from './analytics';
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

interface DailyBarChartProps {
  buckets: DailyBucket[];
}

export function DailyBarChart({ buckets }: DailyBarChartProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  const activeIndex = useMemo(() => {
    if (selectedDateKey) {
      const idx = buckets.findIndex((b) => b.dateKey === selectedDateKey);
      if (idx >= 0) return idx;
    }
    return Math.max(0, buckets.length - 1);
  }, [buckets, selectedDateKey]);

  const isScrollable = buckets.length > 14;

  useEffect(() => {
    if (isScrollable && scrollRef.current) {
      scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
    }
  }, [isScrollable, buckets.length]);

  const scale = useMemo(
    () => buildChartYScale([0, ...buckets.map((b) => b.profit)], { padRatio: 0.16 }),
    [buckets]
  );

  if (buckets.length === 0) {
    return (
      <div className="flex h-[210px] flex-col items-center justify-center border-y border-hairline bg-obsidian px-4 text-center">
        <p className="text-[13px] text-pewter">この月の実戦データはまだありません</p>
        <p className="mt-1 text-[11px] text-pewter/65">
          実戦を記録すると日別収支の棒グラフが表示されます
        </p>
      </div>
    );
  }

  const active = buckets[activeIndex] ?? buckets[0];
  const viewW = isScrollable
    ? Math.max(CHART_BASE_VIEW_W, CHART_PAD_LEFT + CHART_PAD_RIGHT + buckets.length * 26)
    : CHART_BASE_VIEW_W;
  const plotW = viewW - CHART_PAD_LEFT - CHART_PAD_RIGHT;
  const slotW = plotW / buckets.length;
  const barW = Math.max(8, Math.min(26, slotW * 0.58));

  return (
    <div className="border-y border-hairline bg-obsidian">
      {/* 選択日の詳細バー */}
      <div className="flex items-center justify-between gap-2 border-b border-hairline/70 px-4 py-2 text-[12px]">
        <div className="flex items-center gap-2">
          <span className="font-num text-[13px] font-semibold text-chalk">{active.fullLabel}</span>
          <span className="font-num text-[11px] text-pewter">{active.playCount}台稼働</span>
          {active.isGroupDay && (
            <span className="rounded-[4px] bg-brass/18 px-1.5 py-0.5 text-[9px] font-bold text-brass">
              ノリ日
            </span>
          )}
        </div>
        <AmountText amount={active.profit} className="text-[15px] font-bold" />
      </div>

      {/* SVG 日別棒グラフ */}
      <div
        ref={scrollRef}
        className={`px-2 pt-2 pb-1 ${isScrollable ? 'overflow-x-auto' : ''}`}
      >
        <svg
          viewBox={`0 0 ${viewW} ${CHART_VIEW_H}`}
          style={isScrollable ? { width: `${viewW}px`, minWidth: '100%' } : undefined}
          className="h-[198px] w-full select-none lg:h-[260px]"
          role="img"
          aria-label="日別収支グラフ"
        >
          <ChartAxisGrid viewW={viewW} scale={scale} />

          {buckets.map((b, idx) => {
            const centerX = CHART_PAD_LEFT + slotW * idx + slotW / 2;
            const valY = scale.toY(b.profit);
            const y = Math.min(valY, scale.zeroY);
            const h = Math.max(2, Math.abs(valY - scale.zeroY));
            const isSelected = idx === activeIndex;
            const fill =
              b.profit > 0
                ? 'var(--color-jade)'
                : b.profit < 0
                  ? 'var(--color-crimson)'
                  : 'var(--color-pewter)';

            return (
              <g
                key={b.dateKey}
                onClick={() => setSelectedDateKey(b.dateKey)}
                className="cursor-pointer"
              >
                <rect
                  x={CHART_PAD_LEFT + slotW * idx}
                  y={CHART_PAD_TOP}
                  width={slotW}
                  height={CHART_PLOT_H + CHART_PAD_BOTTOM}
                  fill={isSelected ? 'rgba(223, 169, 75, 0.08)' : 'transparent'}
                />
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
                <text
                  x={centerX}
                  y={CHART_VIEW_H - 6}
                  textAnchor="middle"
                  className={`font-num text-[9.5px] ${
                    isSelected ? 'fill-brass font-semibold' : 'fill-pewter'
                  }`}
                >
                  {b.day}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* 選択日の投資・回収フッター */}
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
      </div>
    </div>
  );
}
