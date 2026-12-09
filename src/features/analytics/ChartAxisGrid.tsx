import { formatAxisYen } from './analytics';
import {
  CHART_PAD_LEFT,
  CHART_PAD_RIGHT,
  CHART_PAD_TOP,
  CHART_PLOT_H,
  type ChartYScale,
} from './chartUtils';

interface ChartAxisGridProps {
  viewW: number;
  scale: ChartYScale;
}

export function ChartAxisGrid({ viewW, scale }: ChartAxisGridProps) {
  return (
    <>
      {/* 上限・下限のガイド線 */}
      <line
        x1={CHART_PAD_LEFT}
        y1={CHART_PAD_TOP}
        x2={viewW - CHART_PAD_RIGHT}
        y2={CHART_PAD_TOP}
        stroke="var(--color-hairline)"
        strokeWidth="1"
      />
      <line
        x1={CHART_PAD_LEFT}
        y1={CHART_PAD_TOP + CHART_PLOT_H}
        x2={viewW - CHART_PAD_RIGHT}
        y2={CHART_PAD_TOP + CHART_PLOT_H}
        stroke="var(--color-hairline)"
        strokeWidth="1"
      />

      {/* ゼロライン */}
      <line
        x1={CHART_PAD_LEFT}
        y1={scale.zeroY}
        x2={viewW - CHART_PAD_RIGHT}
        y2={scale.zeroY}
        stroke="var(--color-pewter)"
        strokeOpacity="0.55"
        strokeWidth="1"
        strokeDasharray="3 3"
      />

      {/* Y軸ラベル */}
      <text
        x={CHART_PAD_LEFT - 6}
        y={CHART_PAD_TOP + 4}
        textAnchor="end"
        className="fill-pewter font-num text-[10px]"
      >
        {formatAxisYen(scale.maxVal)}
      </text>
      <text
        x={CHART_PAD_LEFT - 6}
        y={scale.zeroY + 3.5}
        textAnchor="end"
        className="fill-chalk/70 font-num text-[10px]"
      >
        0
      </text>
      <text
        x={CHART_PAD_LEFT - 6}
        y={CHART_PAD_TOP + CHART_PLOT_H + 3}
        textAnchor="end"
        className="fill-pewter font-num text-[10px]"
      >
        {formatAxisYen(scale.minVal)}
      </text>
    </>
  );
}
