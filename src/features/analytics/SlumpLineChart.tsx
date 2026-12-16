import { useId, useMemo, useState, type PointerEvent } from 'react';
import { AmountText } from '../../components/AmountText';
import { useElementWidth } from '../../hooks/useElementSize';
import type { CumulativePoint } from './analytics';
import { ChartAxisGrid } from './ChartAxisGrid';
import { buildChartYScale, getChartDimensions } from './chartUtils';

interface SlumpLineChartProps {
  points: CumulativePoint[];
  primaryLabel?: string;
  comparisonLabel?: string;
}

export function SlumpLineChart({
  points,
  primaryLabel = '累計',
  comparisonLabel,
}: SlumpLineChartProps) {
  const uid = useId().replace(/:/g, '');
  const [containerRef, containerWidth] = useElementWidth<HTMLDivElement>(360);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const dims = useMemo(() => getChartDimensions(containerWidth), [containerWidth]);

  const clampedIndex =
    selectedIndex !== null && selectedIndex < points.length ? selectedIndex : null;

  const hasComparison = useMemo(
    () =>
      Boolean(comparisonLabel) &&
      points.some((p) => typeof p.comparisonCumulativeProfit === 'number'),
    [points, comparisonLabel]
  );

  const chart = useMemo(() => {
    if (points.length === 0) return null;

    const values = [0, ...points.map((p) => p.cumulativeProfit)];
    if (hasComparison) {
      for (const p of points) {
        if (typeof p.comparisonCumulativeProfit === 'number') {
          values.push(p.comparisonCumulativeProfit);
        }
      }
    }

    const scale = buildChartYScale(values, {
      padRatio: 0.14,
      useSpanForPad: true,
      padTop: dims.padTop,
      plotH: dims.plotH,
    });

    const coords = points.map((p, idx) => {
      const x =
        points.length === 1
          ? dims.padLeft + dims.plotW
          : dims.padLeft + ((idx + 1) / points.length) * dims.plotW;
      const y = scale.toY(p.cumulativeProfit);
      const compY =
        typeof p.comparisonCumulativeProfit === 'number'
          ? scale.toY(p.comparisonCumulativeProfit)
          : null;
      return { x, y, compY, point: p };
    });

    const startX = dims.padLeft;
    const startY = scale.zeroY;

    const linePath = [
      `M ${startX.toFixed(1)} ${startY.toFixed(1)}`,
      ...coords.map((c) => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`),
    ].join(' ');

    const compPath = hasComparison
      ? [
          `M ${startX.toFixed(1)} ${startY.toFixed(1)}`,
          ...coords
            .filter((c) => c.compY !== null)
            .map((c) => `L ${c.x.toFixed(1)} ${(c.compY as number).toFixed(1)}`),
        ].join(' ')
      : null;

    const last = coords[coords.length - 1];
    if (!last) return null;
    const areaPath = `${linePath} L ${last.x.toFixed(1)} ${scale.zeroY.toFixed(1)} L ${startX.toFixed(1)} ${scale.zeroY.toFixed(1)} Z`;

    const peakVal = Math.max(0, ...points.map((p) => p.cumulativeProfit));
    const troughVal = Math.min(0, ...points.map((p) => p.cumulativeProfit));

    return {
      scale,
      coords,
      linePath,
      compPath,
      areaPath,
      peakVal,
      troughVal,
    };
  }, [points, hasComparison, dims]);

  if (!chart || points.length === 0) {
    return (
      <div
        ref={containerRef}
        className="flex h-[210px] flex-col items-center justify-center border-y border-hairline bg-obsidian px-4 text-center lg:h-[360px]"
      >
        <p className="text-[13px] text-pewter lg:text-[14px]">この期間の実戦データはまだありません</p>
        <p className="mt-1 text-[11px] text-pewter/65 lg:text-[12px]">
          実戦を記録すると累計収支のスランプグラフが表示されます
        </p>
      </div>
    );
  }

  const activeIndex = clampedIndex ?? points.length - 1;
  const activeCoord = chart.coords[activeIndex] ?? chart.coords[0];
  if (!activeCoord) return null;
  const activePoint = activeCoord.point;

  const handlePointer = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((e.clientX - rect.left) / rect.width) * dims.viewW;
    let nearestIdx = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    chart.coords.forEach((c, idx) => {
      const dist = Math.abs(c.x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        nearestIdx = idx;
      }
    });
    setSelectedIndex(nearestIdx);
  };

  // X軸ラベル（PC広幅時は最大5点、モバイル時は最大3点を重ならない間隔で表示）
  const xLabels: { x: number; label: string; anchor: 'start' | 'middle' | 'end' }[] = [];
  const lastCoord = chart.coords[chart.coords.length - 1];
  const minLabelGap = dims.isWide ? 72 : 42;
  const targetSteps = dims.isWide ? 5 : 2;

  if (points.length >= 2 && lastCoord) {
    const candidateIndices = new Set<number>();
    for (let s = 0; s < targetSteps; s += 1) {
      const idx = Math.round((s / targetSteps) * (points.length - 1));
      candidateIndices.add(idx);
    }
    const sorted = [...candidateIndices].sort((a, b) => a - b);
    let prevX = dims.padLeft + (dims.isWide ? 42 : 34);
    for (const idx of sorted) {
      const c = chart.coords[idx];
      if (!c || idx === points.length - 1) continue;
      if (c.x >= prevX && lastCoord.x - c.x >= minLabelGap) {
        xLabels.push({ x: c.x, label: c.point.label, anchor: 'middle' });
        prevX = c.x + minLabelGap;
      }
    }
  }

  const xLabelY = dims.viewH - (dims.isWide ? 10 : 6);
  const xLabelClass = dims.isWide ? 'font-num text-[11.5px]' : 'font-num text-[10px]';

  return (
    <div className="border-y border-hairline bg-obsidian">
      {/* 選択中ポイントの計器ヘッダー */}
      <div className="space-y-1 border-b border-hairline/70 px-4 py-2 text-[12px] lg:px-5 lg:py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 lg:gap-3">
            <span className="font-num text-[13px] font-semibold text-chalk lg:text-[15px]">
              {activePoint.label}
            </span>
            <span className="text-[11px] text-pewter lg:text-[12px]">当日</span>
            <AmountText
              amount={activePoint.dailyProfit}
              className="text-[13px] font-semibold lg:text-[15px]"
            />
          </div>
          <div className="flex items-baseline gap-1.5 lg:gap-2">
            <span className="text-[11px] text-pewter lg:text-[12px]">{primaryLabel}</span>
            <AmountText
              amount={activePoint.cumulativeProfit}
              className="text-[15px] font-bold lg:text-[18px]"
            />
          </div>
        </div>

        {hasComparison && typeof activePoint.comparisonCumulativeProfit === 'number' && (
          <div className="flex items-center justify-between text-[11px] text-pewter lg:text-[12px]">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block w-4 border-t-2 border-dashed border-brass"
              />
              <span>{comparisonLabel}（破線比較）</span>
            </span>
            <div className="flex items-baseline gap-2">
              <AmountText
                amount={activePoint.comparisonCumulativeProfit}
                className="text-[12px] font-semibold lg:text-[13px]"
              />
              <span className="font-num text-[10px] text-pewter lg:text-[11px]">
                差{' '}
                <AmountText
                  amount={activePoint.cumulativeProfit - activePoint.comparisonCumulativeProfit}
                  className="text-[11px] font-semibold lg:text-[12px]"
                />
              </span>
            </div>
          </div>
        )}
      </div>

      {/* SVG スランプグラフ */}
      <div ref={containerRef} className="px-2 pt-2 pb-1 lg:px-4 lg:pt-3 lg:pb-2">
        <svg
          viewBox={`0 0 ${dims.viewW} ${dims.viewH}`}
          style={dims.isWide ? { height: `${dims.viewH}px` } : undefined}
          className={
            dims.isWide
              ? 'w-full cursor-crosshair touch-pan-y select-none'
              : 'h-[198px] w-full touch-pan-y select-none'
          }
          role="img"
          aria-label="累計収支推移グラフ"
          onPointerDown={handlePointer}
          onPointerMove={(e) => {
            if (e.pointerType === 'mouse' || e.buttons === 1) {
              handlePointer(e);
            }
          }}
        >
          <defs>
            <linearGradient
              id={`line-${uid}`}
              x1="0"
              y1={dims.padTop}
              x2="0"
              y2={dims.padTop + dims.plotH}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="var(--color-jade)" />
              <stop offset={`${(chart.scale.zeroRatio * 100).toFixed(2)}%`} stopColor="var(--color-jade)" />
              <stop offset={`${(chart.scale.zeroRatio * 100).toFixed(2)}%`} stopColor="var(--color-crimson)" />
              <stop offset="100%" stopColor="var(--color-crimson)" />
            </linearGradient>

            <linearGradient
              id={`area-${uid}`}
              x1="0"
              y1={dims.padTop}
              x2="0"
              y2={dims.padTop + dims.plotH}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="var(--color-jade)" stopOpacity="0.22" />
              <stop
                offset={`${(chart.scale.zeroRatio * 100).toFixed(2)}%`}
                stopColor="var(--color-jade)"
                stopOpacity="0.03"
              />
              <stop
                offset={`${(chart.scale.zeroRatio * 100).toFixed(2)}%`}
                stopColor="var(--color-crimson)"
                stopOpacity="0.03"
              />
              <stop offset="100%" stopColor="var(--color-crimson)" stopOpacity="0.22" />
            </linearGradient>
          </defs>

          <ChartAxisGrid viewW={dims.viewW} scale={chart.scale} dims={dims} />

          {/* 塗りエリアとメイン推移線 */}
          <path d={chart.areaPath} fill={`url(#area-${uid})`} />

          {/* 比較ライン（破線） */}
          {chart.compPath && (
            <path
              d={chart.compPath}
              fill="none"
              stroke="var(--color-brass)"
              strokeWidth={dims.isWide ? '1.8' : '1.6'}
              strokeDasharray="4 3"
              strokeOpacity="0.85"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          <path
            d={chart.linePath}
            fill="none"
            stroke={`url(#line-${uid})`}
            strokeWidth={dims.isWide ? '2.6' : '2.3'}
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* 選択ポイントのクロスヘア */}
          <line
            x1={activeCoord.x}
            y1={dims.padTop}
            x2={activeCoord.x}
            y2={dims.padTop + dims.plotH}
            stroke="var(--color-brass)"
            strokeWidth="1"
            strokeOpacity="0.7"
          />

          {activeCoord.compY !== null && (
            <circle
              cx={activeCoord.x}
              cy={activeCoord.compY}
              r={dims.isWide ? '4' : '3.5'}
              fill="var(--color-brass)"
              stroke="var(--color-obsidian)"
              strokeWidth="1.5"
            />
          )}

          <circle
            cx={activeCoord.x}
            cy={activeCoord.y}
            r={dims.isWide ? '5.5' : '4.5'}
            fill={activePoint.cumulativeProfit >= 0 ? 'var(--color-jade)' : 'var(--color-crimson)'}
            stroke="var(--color-obsidian)"
            strokeWidth="2"
          />

          {/* X軸ラベル */}
          <text
            x={dims.padLeft}
            y={xLabelY}
            textAnchor="start"
            className={`fill-pewter/70 ${xLabelClass}`}
          >
            開始
          </text>
          {xLabels.map((lbl) => (
            <text
              key={`${lbl.x}-${lbl.label}`}
              x={lbl.x}
              y={xLabelY}
              textAnchor={lbl.anchor}
              className={`fill-pewter ${xLabelClass}`}
            >
              {lbl.label}
            </text>
          ))}
          {lastCoord && (
            <text
              x={lastCoord.x}
              y={xLabelY}
              textAnchor="end"
              className={`fill-pewter ${xLabelClass}`}
            >
              {lastCoord.point.label}
            </text>
          )}
        </svg>
      </div>

      {/* 最高値・最低値フッター */}
      <div className="flex items-center justify-between border-t border-hairline/70 px-4 py-1.5 text-[11px] text-pewter lg:px-5 lg:py-2 lg:text-[12px]">
        <div className="flex items-baseline gap-1.5">
          <span>最高到達</span>
          <AmountText amount={chart.peakVal} className="text-[12px] font-semibold lg:text-[13px]" />
        </div>
        <div className="flex items-baseline gap-1.5">
          <span>最大凹み</span>
          <AmountText amount={chart.troughVal} className="text-[12px] font-semibold lg:text-[13px]" />
        </div>
      </div>
    </div>
  );
}
