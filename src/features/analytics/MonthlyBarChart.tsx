import { useMemo, useState } from 'react';
import { AmountText } from '../../components/AmountText';
import { formatYen } from '../session/calculations';
import { formatAxisYen, type MonthlyBucket } from './analytics';

interface MonthlyBarChartProps {
  buckets: MonthlyBucket[];
}

const VIEW_W = 360;
const VIEW_H = 188;
const PAD_LEFT = 46;
const PAD_RIGHT = 10;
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

export function MonthlyBarChart({ buckets }: MonthlyBarChartProps) {
  // 全期間で12ヶ月を超える場合は直近12ヶ月を表示
  const displayBuckets = useMemo(
    () => (buckets.length > 12 ? buckets.slice(-12) : buckets),
    [buckets]
  );

  const defaultIdx = useMemo(() => {
    for (let i = displayBuckets.length - 1; i >= 0; i -= 1) {
      if (displayBuckets[i].count > 0) return i;
    }
    return displayBuckets.length - 1;
  }, [displayBuckets]);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const activeIndex = useMemo(() => {
    if (selectedKey) {
      const found = displayBuckets.findIndex((b) => b.monthKey === selectedKey);
      if (found >= 0) return found;
    }
    return defaultIdx;
  }, [displayBuckets, selectedKey, defaultIdx]);

  const hasAnyData = displayBuckets.some((b) => b.count > 0);

  const scale = useMemo(() => {
    const rawMax = Math.max(0, ...displayBuckets.map((b) => b.profit));
    const rawMin = Math.min(0, ...displayBuckets.map((b) => b.profit));
    const maxAbs = Math.max(Math.abs(rawMax), Math.abs(rawMin));
    const pad = maxAbs === 0 ? 10000 : Math.max(2000, Math.round(maxAbs * 0.16));
    const maxVal = rawMax === 0 && rawMin === 0 ? 10000 : niceCeil(rawMax + (rawMax > 0 ? pad : pad * 0.25));
    const minVal = rawMax === 0 && rawMin === 0 ? -10000 : niceFloor(rawMin - (rawMin < 0 ? pad : pad * 0.25));
    const range = maxVal - minVal || 1;
    const toY = (v: number) => PAD_TOP + ((maxVal - v) / range) * PLOT_H;
    return { maxVal, minVal, zeroY: toY(0), toY };
  }, [displayBuckets]);

  if (!hasAnyData || displayBuckets.length === 0) {
    return (
      <div className="flex h-[210px] flex-col items-center justify-center border-y border-hairline bg-obsidian px-4 text-center">
        <p className="text-[13px] text-pewter">この期間の実戦データはまだありません</p>
        <p className="mt-1 text-[11px] text-pewter/65">
          実戦を記録すると月別収支の棒グラフが表示されます
        </p>
      </div>
    );
  }

  const active = displayBuckets[activeIndex] ?? displayBuckets[0];
  const slotW = PLOT_W / displayBuckets.length;
  const barW = Math.max(10, Math.min(20, slotW * 0.62));

  return (
    <div className="border-y border-hairline bg-obsidian">
      {/* 選択月の詳細バー */}
      <div className="flex items-center justify-between gap-2 border-b border-hairline/70 px-4 py-2 text-[12px]">
        <div className="flex items-baseline gap-2">
          <span className="font-num text-[13px] font-semibold text-chalk">{active.label}</span>
          <span className="font-num text-[11px] text-pewter">
            {active.count > 0
              ? `${active.wins}勝${active.losses}敗（${active.winRate}%）`
              : '稼働なし'}
          </span>
        </div>
        <AmountText amount={active.profit} className="text-[15px] font-bold" />
      </div>

      {/* SVG 棒グラフ */}
      <div className="px-2 pt-2 pb-1">
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          className="h-[196px] w-full select-none"
          role="img"
          aria-label="月別収支グラフ"
        >
          {/* ガイド線 */}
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
          <line
            x1={PAD_LEFT}
            y1={scale.zeroY}
            x2={VIEW_W - PAD_RIGHT}
            y2={scale.zeroY}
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
            {formatAxisYen(scale.maxVal)}
          </text>
          <text
            x={PAD_LEFT - 6}
            y={scale.zeroY + 3.5}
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
            {formatAxisYen(scale.minVal)}
          </text>

          {/* 各月の棒 */}
          {displayBuckets.map((b, idx) => {
            const centerX = PAD_LEFT + slotW * idx + slotW / 2;
            const valY = scale.toY(b.profit);
            const y = Math.min(valY, scale.zeroY);
            const rawH = Math.abs(valY - scale.zeroY);
            const h = b.count > 0 ? Math.max(2, rawH) : 0;
            const isSelected = idx === activeIndex;
            const fill =
              b.profit > 0 ? '#3CC27E' : b.profit < 0 ? '#E05E5E' : '#8D96A3';

            return (
              <g
                key={b.monthKey}
                onClick={() => setSelectedKey(b.monthKey)}
                className="cursor-pointer"
              >
                {/* タップしやすい背景ヒット領域 */}
                <rect
                  x={PAD_LEFT + slotW * idx}
                  y={PAD_TOP}
                  width={slotW}
                  height={PLOT_H + PAD_BOTTOM}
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
                    stroke={isSelected ? '#DFA94B' : 'none'}
                    strokeWidth={isSelected ? '1.2' : '0'}
                  />
                )}
                <text
                  x={centerX}
                  y={VIEW_H - 6}
                  textAnchor="middle"
                  className={`font-num text-[9.5px] ${
                    isSelected ? 'fill-brass font-semibold' : 'fill-pewter'
                  }`}
                >
                  {b.label.replace('月', '')}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* 選択月の投資・回収フッター */}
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
