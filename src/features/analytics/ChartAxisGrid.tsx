import { formatAxisYen } from './analytics';
import {
  CHART_PAD_LEFT,
  CHART_PAD_RIGHT,
  CHART_PAD_TOP,
  CHART_PLOT_H,
  type ChartDimensions,
  type ChartYScale,
} from './chartUtils';

interface ChartAxisGridProps {
  viewW: number;
  scale: ChartYScale;
  dims?: ChartDimensions;
}

export function ChartAxisGrid({ viewW, scale, dims }: ChartAxisGridProps) {
  const padLeft = dims?.padLeft ?? CHART_PAD_LEFT;
  const padRight = dims?.padRight ?? CHART_PAD_RIGHT;
  const padTop = dims?.padTop ?? CHART_PAD_TOP;
  const plotH = dims?.plotH ?? CHART_PLOT_H;
  const isWide = dims?.isWide ?? false;
  const labelClass = isWide ? 'font-num text-[11.5px]' : 'font-num text-[10px]';
  const labelX = padLeft - (isWide ? 10 : 6);

  // PC広幅時は中間目盛り（上限の半分・下限の半分）を追加して読み取り精度を上げる
  const midTicks: { value: number; y: number }[] = [];
  if (isWide) {
    const minGapPx = 28;
    const topY = padTop;
    const bottomY = padTop + plotH;

    if (scale.maxVal > 0) {
      const midPos = Math.round(scale.maxVal / 2);
      const y = scale.toY(midPos);
      if (y - topY >= minGapPx && scale.zeroY - y >= minGapPx) {
        midTicks.push({ value: midPos, y });
      }
    }
    if (scale.minVal < 0) {
      const midNeg = Math.round(scale.minVal / 2);
      const y = scale.toY(midNeg);
      if (bottomY - y >= minGapPx && y - scale.zeroY >= minGapPx) {
        midTicks.push({ value: midNeg, y });
      }
    }
  }

  return (
    <>
      {/* 上限・下限のガイド線 */}
      <line
        x1={padLeft}
        y1={padTop}
        x2={viewW - padRight}
        y2={padTop}
        stroke="var(--color-hairline)"
        strokeWidth="1"
      />
      <line
        x1={padLeft}
        y1={padTop + plotH}
        x2={viewW - padRight}
        y2={padTop + plotH}
        stroke="var(--color-hairline)"
        strokeWidth="1"
      />

      {/* PC向け中間ガイド線 */}
      {midTicks.map((t) => (
        <g key={`mid-${t.value}`}>
          <line
            x1={padLeft}
            y1={t.y}
            x2={viewW - padRight}
            y2={t.y}
            stroke="var(--color-hairline)"
            strokeOpacity="0.55"
            strokeWidth="1"
            strokeDasharray="2 4"
          />
          <text
            x={labelX}
            y={t.y + 4}
            textAnchor="end"
            className={`fill-pewter/80 ${labelClass}`}
          >
            {formatAxisYen(t.value)}
          </text>
        </g>
      ))}

      {/* ゼロライン */}
      <line
        x1={padLeft}
        y1={scale.zeroY}
        x2={viewW - padRight}
        y2={scale.zeroY}
        stroke="var(--color-pewter)"
        strokeOpacity="0.6"
        strokeWidth="1"
        strokeDasharray="3 3"
      />

      {/* Y軸ラベル */}
      <text
        x={labelX}
        y={padTop + 4}
        textAnchor="end"
        className={`fill-pewter ${labelClass}`}
      >
        {formatAxisYen(scale.maxVal)}
      </text>
      <text
        x={labelX}
        y={scale.zeroY + 4}
        textAnchor="end"
        className={`fill-chalk/75 ${labelClass}`}
      >
        0
      </text>
      <text
        x={labelX}
        y={padTop + plotH + 4}
        textAnchor="end"
        className={`fill-pewter ${labelClass}`}
      >
        {formatAxisYen(scale.minVal)}
      </text>
    </>
  );
}
