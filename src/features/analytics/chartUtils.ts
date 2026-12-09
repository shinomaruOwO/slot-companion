export const CHART_BASE_VIEW_W = 360;
export const CHART_VIEW_H = 192;
export const CHART_PAD_LEFT = 46;
export const CHART_PAD_RIGHT = 12;
export const CHART_PAD_TOP = 16;
export const CHART_PAD_BOTTOM = 26;
export const CHART_PLOT_H = CHART_VIEW_H - CHART_PAD_TOP - CHART_PAD_BOTTOM;

export interface ChartYScale {
  maxVal: number;
  minVal: number;
  zeroY: number;
  zeroRatio: number;
  toY: (value: number) => number;
}

export function niceCeil(val: number): number {
  if (val <= 0) return 0;
  const step = val >= 100000 ? 20000 : val >= 30000 ? 10000 : val >= 10000 ? 5000 : 2000;
  return Math.ceil(val / step) * step;
}

export function niceFloor(val: number): number {
  if (val >= 0) return 0;
  return -niceCeil(Math.abs(val));
}

export function buildChartYScale(
  values: number[],
  options?: { padRatio?: number; useSpanForPad?: boolean }
): ChartYScale {
  const padRatio = options?.padRatio ?? 0.16;
  const useSpanForPad = options?.useSpanForPad ?? false;

  const rawMax = Math.max(0, ...values);
  const rawMin = Math.min(0, ...values);

  const baseMagnitude = useSpanForPad
    ? rawMax - rawMin
    : Math.max(Math.abs(rawMax), Math.abs(rawMin));

  const pad = baseMagnitude === 0 ? 10000 : Math.max(2000, Math.round(baseMagnitude * padRatio));
  const maxVal =
    rawMax === 0 && rawMin === 0 ? 10000 : niceCeil(rawMax + (rawMax > 0 ? pad : pad * 0.25));
  const minVal =
    rawMax === 0 && rawMin === 0 ? -10000 : niceFloor(rawMin - (rawMin < 0 ? pad : pad * 0.25));
  const range = maxVal - minVal || 1;

  const toY = (v: number) => CHART_PAD_TOP + ((maxVal - v) / range) * CHART_PLOT_H;
  const zeroY = toY(0);
  const zeroRatio = Math.max(0, Math.min(1, (zeroY - CHART_PAD_TOP) / CHART_PLOT_H));

  return { maxVal, minVal, zeroY, zeroRatio, toY };
}
