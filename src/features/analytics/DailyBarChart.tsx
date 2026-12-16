import { useEffect, useMemo, useRef, useState } from 'react';
import { AmountText } from '../../components/AmountText';
import { useElementWidth } from '../../hooks/useElementSize';
import { formatYen } from '../session/calculations';
import type { DailyBucket } from './analytics';
import { ChartAxisGrid } from './ChartAxisGrid';
import { buildChartYScale, getChartDimensions } from './chartUtils';

interface DailyBarChartProps {
  buckets: DailyBucket[];
}

export function DailyBarChart({ buckets }: DailyBarChartProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [containerRef, containerWidth] = useElementWidth<HTMLDivElement>(360);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  const dims = useMemo(() => getChartDimensions(containerWidth), [containerWidth]);

  const activeIndex = useMemo(() => {
    if (selectedDateKey) {
      const idx = buckets.findIndex((b) => b.dateKey === selectedDateKey);
      if (idx >= 0) return idx;
    }
    return Math.max(0, buckets.length - 1);
  }, [buckets, selectedDateKey]);

  const maxFitBars = dims.isWide ? Math.max(14, Math.floor(dims.plotW / 28)) : 14;
  const isScrollable = buckets.length > maxFitBars;

  useEffect(() => {
    if (isScrollable && scrollRef.current) {
      scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
    }
  }, [isScrollable, buckets.length]);

  const scale = useMemo(
    () =>
      buildChartYScale([0, ...buckets.map((b) => b.profit)], {
        padRatio: 0.16,
        padTop: dims.padTop,
        plotH: dims.plotH,
      }),
    [buckets, dims.padTop, dims.plotH]
  );

  if (buckets.length === 0) {
    return (
      <div
        ref={containerRef}
        className="flex h-[210px] flex-col items-center justify-center border-y border-hairline bg-obsidian px-4 text-center lg:h-[360px]"
      >
        <p className="text-[13px] text-pewter lg:text-[14px]">この月の実戦データはまだありません</p>
        <p className="mt-1 text-[11px] text-pewter/65 lg:text-[12px]">
          実戦を記録すると日別収支の棒グラフが表示されます
        </p>
      </div>
    );
  }

  const active = buckets[activeIndex] ?? buckets[0];
  if (!active) return null;
  const minSlotW = dims.isWide ? 32 : 26;
  const viewW = isScrollable
    ? Math.max(dims.viewW, dims.padLeft + dims.padRight + buckets.length * minSlotW)
    : dims.viewW;
  const plotW = viewW - dims.padLeft - dims.padRight;
  const slotW = plotW / buckets.length;
  const barW = dims.isWide
    ? Math.max(12, Math.min(44, slotW * 0.56))
    : Math.max(8, Math.min(26, slotW * 0.58));

  const xLabelY = dims.viewH - (dims.isWide ? 10 : 6);
  const xLabelClass = dims.isWide ? 'font-num text-[11.5px]' : 'font-num text-[9.5px]';

  return (
    <div ref={containerRef} className="border-y border-hairline bg-obsidian">
      {/* 選択日の詳細バー */}
      <div className="flex items-center justify-between gap-2 border-b border-hairline/70 px-4 py-2 text-[12px] lg:px-5 lg:py-2.5">
        <div className="flex items-center gap-2 lg:gap-2.5">
          <span className="font-num text-[13px] font-semibold text-chalk lg:text-[15px]">
            {active.fullLabel}
          </span>
          <span className="font-num text-[11px] text-pewter lg:text-[12px]">
            {active.playCount}台稼働
          </span>
          {active.isGroupDay && (
            <span className="rounded-[4px] bg-brass/18 px-1.5 py-0.5 text-[9px] font-bold text-brass lg:text-[10px]">
              ノリ日
            </span>
          )}
        </div>
        <AmountText amount={active.profit} className="text-[15px] font-bold lg:text-[18px]" />
      </div>

      {/* SVG 日別棒グラフ */}
      <div
        ref={scrollRef}
        className={`px-2 pt-2 pb-1 lg:px-4 lg:pt-3 lg:pb-2 ${isScrollable ? 'overflow-x-auto' : ''}`}
      >
        <svg
          viewBox={`0 0 ${viewW} ${dims.viewH}`}
          style={
            isScrollable
              ? { width: `${viewW}px`, minWidth: '100%', ...(dims.isWide ? { height: `${dims.viewH}px` } : {}) }
              : dims.isWide
                ? { height: `${dims.viewH}px` }
                : undefined
          }
          className={dims.isWide ? 'w-full select-none' : 'h-[198px] w-full select-none'}
          role="img"
          aria-label="日別収支グラフ"
        >
          <ChartAxisGrid viewW={viewW} scale={scale} dims={dims} />

          {buckets.map((b, idx) => {
            const centerX = dims.padLeft + slotW * idx + slotW / 2;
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
                onMouseEnter={() => setSelectedDateKey(b.dateKey)}
                className="cursor-pointer"
              >
                <rect
                  x={dims.padLeft + slotW * idx}
                  y={dims.padTop}
                  width={slotW}
                  height={dims.plotH + dims.padBottom}
                  fill={isSelected ? 'rgba(223, 169, 75, 0.08)' : 'transparent'}
                />
                <rect
                  x={centerX - barW / 2}
                  y={y}
                  width={barW}
                  height={h}
                  rx={dims.isWide ? '3' : '2'}
                  fill={fill}
                  fillOpacity={isSelected ? 1 : 0.74}
                  stroke={isSelected ? 'var(--color-brass)' : 'none'}
                  strokeWidth={isSelected ? '1.3' : '0'}
                />
                <text
                  x={centerX}
                  y={xLabelY}
                  textAnchor="middle"
                  className={`${xLabelClass} ${
                    isSelected ? 'fill-brass font-semibold' : 'fill-pewter'
                  }`}
                >
                  {dims.isWide && buckets.length <= 16 ? `${b.day}日` : b.day}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* 選択日の投資・回収フッター */}
      <div className="flex items-center justify-between border-t border-hairline/70 px-4 py-1.5 text-[11px] text-pewter lg:px-5 lg:py-2 lg:text-[12px]">
        <div className="flex items-baseline gap-1.5">
          <span>投資</span>
          <span className="font-num text-[12px] font-semibold text-chalk lg:text-[13px]">
            {formatYen(active.investment)}
          </span>
        </div>
        <div className="flex items-baseline gap-1.5">
          <span>回収</span>
          <span className="font-num text-[12px] font-semibold text-chalk lg:text-[13px]">
            {formatYen(active.recovery)}
          </span>
        </div>
      </div>
    </div>
  );
}
