import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { AmountText } from '../../components/AmountText';
import { useElementWidth } from '../../hooks/useElementSize';
import { formatYen } from '../session/calculations';
import type { MonthlyBucket } from './analytics';
import { ChartAxisGrid } from './ChartAxisGrid';
import { buildChartYScale, getChartDimensions } from './chartUtils';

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
  const [containerRef, containerWidth] = useElementWidth<HTMLDivElement>(360);

  const dims = useMemo(() => getChartDimensions(containerWidth), [containerWidth]);

  const defaultIdx = useMemo(() => {
    for (let i = buckets.length - 1; i >= 0; i -= 1) {
      if ((buckets[i]?.count ?? 0) > 0) return i;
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

  const maxFitBars = dims.isWide ? Math.max(12, Math.floor(dims.plotW / 44)) : 12;
  const isScrollable = buckets.length > maxFitBars;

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
    return buildChartYScale(allVals, {
      padRatio: 0.16,
      padTop: dims.padTop,
      plotH: dims.plotH,
    });
  }, [buckets, cumulativeValues, showCumulativeOverlay, dims.padTop, dims.plotH]);

  if (!hasAnyData || buckets.length === 0) {
    return (
      <div
        ref={containerRef}
        className="flex h-[210px] flex-col items-center justify-center border-y border-hairline bg-obsidian px-4 text-center lg:h-[360px]"
      >
        <p className="text-[13px] text-pewter lg:text-[14px]">この期間の実戦データはまだありません</p>
        <p className="mt-1 text-[11px] text-pewter/65 lg:text-[12px]">
          実戦を記録すると月別収支の棒グラフが表示されます
        </p>
      </div>
    );
  }

  const active = buckets[activeIndex] ?? buckets[0];
  if (!active) return null;
  const activeCum = cumulativeValues[activeIndex] ?? 0;

  const minSlotW = dims.isWide ? 48 : 32;
  const viewW = isScrollable
    ? Math.max(dims.viewW, dims.padLeft + dims.padRight + buckets.length * minSlotW)
    : dims.viewW;
  const plotW = viewW - dims.padLeft - dims.padRight;
  const slotW = plotW / buckets.length;
  const barW = dims.isWide
    ? Math.max(16, Math.min(54, slotW * 0.54))
    : Math.max(10, Math.min(28, slotW * 0.56));

  const cumLinePath =
    showCumulativeOverlay && buckets.length >= 2
      ? buckets
          .map((_, idx) => {
            const x = dims.padLeft + slotW * idx + slotW / 2;
            const y = scale.toY(cumulativeValues[idx] ?? 0);
            return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(' ')
      : null;

  const xLabelY = dims.viewH - (dims.isWide ? 10 : 6);
  const xLabelClass = dims.isWide ? 'font-num text-[11.5px]' : 'font-num text-[9.5px]';

  return (
    <div ref={containerRef} className="border-y border-hairline bg-obsidian">
      {/* 選択月の詳細バー */}
      <div className="flex items-center justify-between gap-2 border-b border-hairline/70 px-4 py-2 text-[12px] lg:px-5 lg:py-2.5">
        <div className="flex min-w-0 items-baseline gap-2 lg:gap-3">
          <span className="shrink-0 font-num text-[13px] font-semibold text-chalk lg:text-[15px]">
            {active.label}
          </span>
          <span className="truncate font-num text-[11px] text-pewter lg:text-[12px]">
            {active.count > 0
              ? `${active.wins}勝${active.losses}敗（${active.winRate}%）`
              : '稼働なし'}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2 lg:gap-3">
          <AmountText amount={active.profit} className="text-[15px] font-bold lg:text-[18px]" />
          {onJumpToMonth && (
            <button
              type="button"
              onClick={() => onJumpToMonth(active.monthKey)}
              className="inline-flex h-6 items-center gap-0.5 rounded-[5px] border border-brass/45 bg-brass/12 px-2 text-[10px] font-semibold text-brass transition-colors hover:bg-brass/20 active:bg-brass/25 lg:h-7 lg:px-2.5 lg:text-[11px]"
            >
              <span>月別へ</span>
              <ArrowUpRight className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* SVG 棒グラフ */}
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
          aria-label="月別収支グラフ"
        >
          <ChartAxisGrid viewW={viewW} scale={scale} dims={dims} />

          {/* 各月の棒 */}
          {buckets.map((b, idx) => {
            const centerX = dims.padLeft + slotW * idx + slotW / 2;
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
                onMouseEnter={() => setSelectedKey(b.monthKey)}
                className="cursor-pointer"
              >
                <rect
                  x={dims.padLeft + slotW * idx}
                  y={dims.padTop}
                  width={slotW}
                  height={dims.plotH + dims.padBottom}
                  fill={isSelected ? 'rgba(223, 169, 75, 0.08)' : 'transparent'}
                />
                {h > 0 && (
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
                )}
                <text
                  x={centerX}
                  y={xLabelY}
                  textAnchor="middle"
                  className={`${xLabelClass} ${
                    isSelected ? 'fill-brass font-semibold' : 'fill-pewter'
                  }`}
                >
                  {dims.isWide
                    ? buckets.length <= 14
                      ? b.label
                      : b.label.replace('月', '')
                    : buckets.length <= 6
                      ? b.label
                      : b.label.replace('月', '')}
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
                strokeWidth={dims.isWide ? '2.2' : '1.8'}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {buckets.map((b, idx) => {
                const cx = dims.padLeft + slotW * idx + slotW / 2;
                const cy = scale.toY(cumulativeValues[idx] ?? 0);
                const isSelected = idx === activeIndex;
                return (
                  <circle
                    key={`cum-${b.monthKey}`}
                    cx={cx}
                    cy={cy}
                    r={isSelected ? (dims.isWide ? 4.8 : 3.8) : dims.isWide ? 3 : 2.3}
                    fill="var(--color-brass)"
                    stroke="var(--color-obsidian)"
                    strokeWidth={isSelected ? 1.8 : 1}
                    className="pointer-events-none"
                  />
                );
              })}
            </>
          )}
        </svg>
      </div>

      {/* 選択月の投資・回収・累計フッター */}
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
        {showCumulativeOverlay && (
          <div className="flex items-baseline gap-1">
            <span>期間累計</span>
            <AmountText amount={activeCum} className="text-[12px] font-semibold lg:text-[13px]" />
          </div>
        )}
      </div>
    </div>
  );
}
