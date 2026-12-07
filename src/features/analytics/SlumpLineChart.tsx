import { useId, useMemo, useState, type PointerEvent } from 'react';
import { AmountText } from '../../components/AmountText';
import { formatAxisYen, type CumulativePoint } from './analytics';

interface SlumpLineChartProps {
  points: CumulativePoint[];
}

const VIEW_W = 360;
const VIEW_H = 188;
const PAD_LEFT = 46;
const PAD_RIGHT = 12;
const PAD_TOP = 16;
const PAD_BOTTOM = 26;
const PLOT_W = VIEW_W - PAD_LEFT - PAD_RIGHT;
const PLOT_H = VIEW_H - PAD_TOP - PAD_BOTTOM;

function niceCeil(val: number): number {
  if (val <= 0) return 0;
  const step = val >= 100000 ? 20000 : val >= 30000 ? 10000 : val >= 10000 ? 5000 : 2000;
  return Math.ceil(val / step) * step;
}

function niceFloor(val: number): number {
  if (val >= 0) return 0;
  return -niceCeil(Math.abs(val));
}

export function SlumpLineChart({ points }: SlumpLineChartProps) {
  const uid = useId().replace(/:/g, '');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const clampedIndex =
    selectedIndex !== null && selectedIndex < points.length ? selectedIndex : null;

  const chart = useMemo(() => {
    if (points.length === 0) return null;

    // 左端に 0 基準点を置くことでスランプグラフとして見やすくする
    const values = [0, ...points.map((p) => p.cumulativeProfit)];
    const rawMax = Math.max(0, ...values);
    const rawMin = Math.min(0, ...values);

    // すべて0のときは上下±10,000円の範囲にする
    const span = rawMax - rawMin;
    const pad = span === 0 ? 10000 : Math.max(2000, Math.round(span * 0.14));
    const maxVal = rawMax === 0 && rawMin === 0 ? 10000 : niceCeil(rawMax + (rawMax > 0 ? pad : pad * 0.25));
    const minVal = rawMax === 0 && rawMin === 0 ? -10000 : niceFloor(rawMin - (rawMin < 0 ? pad : pad * 0.25));
    const range = maxVal - minVal || 1;

    const toY = (v: number) => PAD_TOP + ((maxVal - v) / range) * PLOT_H;
    const zeroY = toY(0);
    const zeroRatio = Math.max(0, Math.min(1, (zeroY - PAD_TOP) / PLOT_H));

    const coords = points.map((p, idx) => {
      const x =
        points.length === 1
          ? PAD_LEFT + PLOT_W
          : PAD_LEFT + ((idx + 1) / points.length) * PLOT_W;
      const y = toY(p.cumulativeProfit);
      return { x, y, point: p };
    });

    const startX = PAD_LEFT;
    const startY = zeroY;

    const linePath = [
      `M ${startX.toFixed(1)} ${startY.toFixed(1)}`,
      ...coords.map((c) => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`),
    ].join(' ');

    const last = coords[coords.length - 1];
    const areaPath = `${linePath} L ${last.x.toFixed(1)} ${zeroY.toFixed(1)} L ${startX.toFixed(1)} ${zeroY.toFixed(1)} Z`;

    const peakVal = Math.max(...points.map((p) => p.cumulativeProfit));
    const troughVal = Math.min(...points.map((p) => p.cumulativeProfit));

    return {
      maxVal,
      minVal,
      zeroY,
      zeroRatio,
      coords,
      linePath,
      areaPath,
      peakVal,
      troughVal,
    };
  }, [points]);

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
    const relX = ((e.clientX - rect.left) / rect.width) * VIEW_W;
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
      <div className="flex items-center justify-between gap-2 border-b border-hairline/70 px-4 py-2 text-[12px]">
        <div className="flex items-baseline gap-2">
          <span className="font-num text-[13px] font-semibold text-chalk">
            {activePoint.label}
          </span>
          <span className="text-[11px] text-pewter">当日</span>
          <AmountText amount={activePoint.dailyProfit} className="text-[13px] font-semibold" />
        </div>
        <div className="flex items-baseline gap-1.5">
          <span className="text-[11px] text-pewter">累計</span>
          <AmountText amount={activePoint.cumulativeProfit} className="text-[15px] font-bold" />
        </div>
      </div>

      {/* SVG スランプグラフ */}
      <div className="px-2 pt-2 pb-1">
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          className="h-[196px] w-full touch-pan-y select-none"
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
              y1={PAD_TOP}
              x2="0"
              y2={PAD_TOP + PLOT_H}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#3CC27E" />
              <stop offset={`${(chart.zeroRatio * 100).toFixed(2)}%`} stopColor="#3CC27E" />
              <stop offset={`${(chart.zeroRatio * 100).toFixed(2)}%`} stopColor="#E05E5E" />
              <stop offset="100%" stopColor="#E05E5E" />
            </linearGradient>

            <linearGradient
              id={`area-${uid}`}
              x1="0"
              y1={PAD_TOP}
              x2="0"
              y2={PAD_TOP + PLOT_H}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#3CC27E" stopOpacity="0.22" />
              <stop offset={`${(chart.zeroRatio * 100).toFixed(2)}%`} stopColor="#3CC27E" stopOpacity="0.03" />
              <stop offset={`${(chart.zeroRatio * 100).toFixed(2)}%`} stopColor="#E05E5E" stopOpacity="0.03" />
              <stop offset="100%" stopColor="#E05E5E" stopOpacity="0.22" />
            </linearGradient>
          </defs>

          {/* 上限・下限のガイド線 */}
          <line
            x1={PAD_LEFT}
            y1={PAD_TOP}
            x2={VIEW_W - PAD_RIGHT}
            y2={PAD_TOP}
            stroke="#2B3038"
            strokeWidth="1"
          />
          <line
            x1={PAD_LEFT}
            y1={PAD_TOP + PLOT_H}
            x2={VIEW_W - PAD_RIGHT}
            y2={PAD_TOP + PLOT_H}
            stroke="#2B3038"
            strokeWidth="1"
          />

          {/* ゼロライン */}
          <line
            x1={PAD_LEFT}
            y1={chart.zeroY}
            x2={VIEW_W - PAD_RIGHT}
            y2={chart.zeroY}
            stroke="#5C6470"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {/* Y軸ラベル */}
          <text
            x={PAD_LEFT - 6}
            y={PAD_TOP + 4}
            textAnchor="end"
            className="fill-pewter font-num text-[10px]"
          >
            {formatAxisYen(chart.maxVal)}
          </text>
          <text
            x={PAD_LEFT - 6}
            y={chart.zeroY + 3.5}
            textAnchor="end"
            className="fill-chalk/70 font-num text-[10px]"
          >
            0
          </text>
          <text
            x={PAD_LEFT - 6}
            y={PAD_TOP + PLOT_H + 3}
            textAnchor="end"
            className="fill-pewter font-num text-[10px]"
          >
            {formatAxisYen(chart.minVal)}
          </text>

          {/* 塗りエリアと推移線 */}
          <path d={chart.areaPath} fill={`url(#area-${uid})`} />
          <path
            d={chart.linePath}
            fill="none"
            stroke={`url(#line-${uid})`}
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* 選択ポイントのクロスヘア */}
          <line
            x1={activeCoord.x}
            y1={PAD_TOP}
            x2={activeCoord.x}
            y2={PAD_TOP + PLOT_H}
            stroke="#DFA94B"
            strokeWidth="1"
            strokeOpacity="0.65"
          />
          <circle
            cx={activeCoord.x}
            cy={activeCoord.y}
            r="4.5"
            fill={activePoint.cumulativeProfit >= 0 ? '#3CC27E' : '#E05E5E'}
            stroke="#141619"
            strokeWidth="2"
          />

          {/* X軸ラベル */}
          <text
            x={PAD_LEFT}
            y={VIEW_H - 6}
            textAnchor="start"
            className="fill-pewter/70 font-num text-[10px]"
          >
            開始
          </text>
          {firstCoord && points.length >= 2 && firstCoord.x > PAD_LEFT + 34 && (
            <text
              x={firstCoord.x}
              y={VIEW_H - 6}
              textAnchor="middle"
              className="fill-pewter font-num text-[10px]"
            >
              {firstCoord.point.label}
            </text>
          )}
          {midCoord &&
            midCoord.x - (firstCoord?.x ?? PAD_LEFT) > 36 &&
            (lastCoord?.x ?? VIEW_W) - midCoord.x > 36 && (
              <text
                x={midCoord.x}
                y={VIEW_H - 6}
                textAnchor="middle"
                className="fill-pewter font-num text-[10px]"
              >
                {midCoord.point.label}
              </text>
            )}
          {lastCoord && (
            <text
              x={lastCoord.x}
              y={VIEW_H - 6}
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
