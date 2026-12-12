import { useId, useMemo, useState, type PointerEvent } from 'react';
import { AmountText } from '../../components/AmountText';
import type { CumulativePoint } from './analytics';
import { ChartAxisGrid } from './ChartAxisGrid';
import {
  buildChartYScale,
  CHART_BASE_VIEW_W,
  CHART_PAD_LEFT,
  CHART_PAD_RIGHT,
  CHART_PAD_TOP,
  CHART_PLOT_H,
  CHART_VIEW_H,
} from './chartUtils';

interface SlumpLineChartProps {
  points: CumulativePoint[];
  primaryLabel?: string;
  comparisonLabel?: string;
}

const PLOT_W = CHART_BASE_VIEW_W - CHART_PAD_LEFT - CHART_PAD_RIGHT;

export function SlumpLineChart({
  points,
  primaryLabel = '累計',
  comparisonLabel,
}: SlumpLineChartProps) {
  const uid = useId().replace(/:/g, '');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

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

    const scale = buildChartYScale(values, { padRatio: 0.14, useSpanForPad: true });

    const coords = points.map((p, idx) => {
      const x =
        points.length === 1
          ? CHART_PAD_LEFT + PLOT_W
          : CHART_PAD_LEFT + ((idx + 1) / points.length) * PLOT_W;
      const y = scale.toY(p.cumulativeProfit);
      const compY =
        typeof p.comparisonCumulativeProfit === 'number'
          ? scale.toY(p.comparisonCumulativeProfit)
          : null;
      return { x, y, compY, point: p };
    });

    const startX = CHART_PAD_LEFT;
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
    const areaPath = `${linePath} L ${last.x.toFixed(1)} ${scale.zeroY.toFixed(1)} L ${startX.toFixed(1)} ${scale.zeroY.toFixed(1)} Z`;

    const peakVal = Math.max(...points.map((p) => p.cumulativeProfit));
    const troughVal = Math.min(...points.map((p) => p.cumulativeProfit));

    return {
      scale,
      coords,
      linePath,
      compPath,
      areaPath,
      peakVal,
      troughVal,
    };
  }, [points, hasComparison]);

  if (!chart || points.length === 0) {
    return (
      <div className="flex h-[210px] flex-col items-center justify-center border-y border-hairline bg-obsidian px-4 text-center">
        <p className="text-[13px] text-pewter">この期間の実戦データはまだありません</p>
        <p className="mt-1 text-[11px] text-pewter/65">
          実戦を記録すると累計収支のスランプグラフが表示されます
        </p>
      </div>
    );
  }

  const activeIndex = clampedIndex ?? points.length - 1;
  const activeCoord = chart.coords[activeIndex];
  const activePoint = activeCoord.point;

  const handlePointer = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((e.clientX - rect.left) / rect.width) * CHART_BASE_VIEW_W;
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

  const firstCoord = chart.coords[0];
  const midIdx = points.length >= 3 ? Math.floor((points.length - 1) / 2) : -1;
  const midCoord = midIdx > 0 && midIdx < points.length - 1 ? chart.coords[midIdx] : null;
  const lastCoord = chart.coords[chart.coords.length - 1];

  return (
    <div className="border-y border-hairline bg-obsidian">
      {/* 選択中ポイントの計器ヘッダー */}
      <div className="space-y-1 border-b border-hairline/70 px-4 py-2 text-[12px]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="font-num text-[13px] font-semibold text-chalk">
              {activePoint.label}
            </span>
            <span className="text-[11px] text-pewter">当日</span>
            <AmountText amount={activePoint.dailyProfit} className="text-[13px] font-semibold" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-[11px] text-pewter">{primaryLabel}</span>
            <AmountText amount={activePoint.cumulativeProfit} className="text-[15px] font-bold" />
          </div>
        </div>

        {hasComparison && typeof activePoint.comparisonCumulativeProfit === 'number' && (
          <div className="flex items-center justify-between text-[11px] text-pewter">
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
                className="text-[12px] font-semibold"
              />
              <span className="font-num text-[10px] text-pewter">
                差{' '}
                <AmountText
                  amount={activePoint.cumulativeProfit - activePoint.comparisonCumulativeProfit}
                  className="text-[11px] font-semibold"
                />
              </span>
            </div>
          </div>
        )}
      </div>

      {/* SVG スランプグラフ */}
      <div className="px-2 pt-2 pb-1">
        <svg
          viewBox={`0 0 ${CHART_BASE_VIEW_W} ${CHART_VIEW_H}`}
          className="h-[198px] w-full touch-pan-y select-none lg:h-[260px]"
          role="img"
          aria-label="累計収支推移グラフ"
          onPointerDown={handlePointer}
          onPointerMove={(e) => {
            if (e.buttons === 1) handlePointer(e);
          }}
        >
          <defs>
            <linearGradient
              id={`line-${uid}`}
              x1="0"
              y1={CHART_PAD_TOP}
              x2="0"
              y2={CHART_PAD_TOP + CHART_PLOT_H}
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
              y1={CHART_PAD_TOP}
              x2="0"
              y2={CHART_PAD_TOP + CHART_PLOT_H}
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

          <ChartAxisGrid viewW={CHART_BASE_VIEW_W} scale={chart.scale} />

          {/* 塗りエリアとメイン推移線 */}
          <path d={chart.areaPath} fill={`url(#area-${uid})`} />

          {/* 比較ライン（破線） */}
          {chart.compPath && (
            <path
              d={chart.compPath}
              fill="none"
              stroke="var(--color-brass)"
              strokeWidth="1.6"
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
            strokeWidth="2.3"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* 選択ポイントのクロスヘア */}
          <line
            x1={activeCoord.x}
            y1={CHART_PAD_TOP}
            x2={activeCoord.x}
            y2={CHART_PAD_TOP + CHART_PLOT_H}
            stroke="var(--color-brass)"
            strokeWidth="1"
            strokeOpacity="0.65"
          />

          {activeCoord.compY !== null && (
            <circle
              cx={activeCoord.x}
              cy={activeCoord.compY}
              r="3.5"
              fill="var(--color-brass)"
              stroke="var(--color-obsidian)"
              strokeWidth="1.5"
            />
          )}

          <circle
            cx={activeCoord.x}
            cy={activeCoord.y}
            r="4.5"
            fill={activePoint.cumulativeProfit >= 0 ? 'var(--color-jade)' : 'var(--color-crimson)'}
            stroke="var(--color-obsidian)"
            strokeWidth="2"
          />

          {/* X軸ラベル */}
          <text
            x={CHART_PAD_LEFT}
            y={CHART_VIEW_H - 6}
            textAnchor="start"
            className="fill-pewter/70 font-num text-[10px]"
          >
            開始
          </text>
          {firstCoord && points.length >= 2 && firstCoord.x > CHART_PAD_LEFT + 34 && (
            <text
              x={firstCoord.x}
              y={CHART_VIEW_H - 6}
              textAnchor="middle"
              className="fill-pewter font-num text-[10px]"
            >
              {firstCoord.point.label}
            </text>
          )}
          {midCoord &&
            midCoord.x - (firstCoord?.x ?? CHART_PAD_LEFT) > 36 &&
            (lastCoord?.x ?? CHART_BASE_VIEW_W) - midCoord.x > 36 && (
              <text
                x={midCoord.x}
                y={CHART_VIEW_H - 6}
                textAnchor="middle"
                className="fill-pewter font-num text-[10px]"
              >
                {midCoord.point.label}
              </text>
            )}
          {lastCoord && (
            <text
              x={lastCoord.x}
              y={CHART_VIEW_H - 6}
              textAnchor="end"
              className="fill-pewter font-num text-[10px]"
            >
              {lastCoord.point.label}
            </text>
          )}
        </svg>
      </div>

      {/* 最高値・最低値フッター */}
      <div className="flex items-center justify-between border-t border-hairline/70 px-4 py-1.5 text-[11px] text-pewter">
        <div className="flex items-baseline gap-1.5">
          <span>最高到達</span>
          <AmountText amount={chart.peakVal} className="text-[12px] font-semibold" />
        </div>
        <div className="flex items-baseline gap-1.5">
          <span>最大凹み</span>
          <AmountText amount={chart.troughVal} className="text-[12px] font-semibold" />
        </div>
      </div>
    </div>
  );
}
