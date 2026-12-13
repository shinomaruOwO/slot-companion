export const CHART_BASE_VIEW_W = 360;
export const CHART_VIEW_H = 192;
export const CHART_PAD_LEFT = 46;
export const CHART_PAD_RIGHT = 12;
export const CHART_PAD_TOP = 16;
export const CHART_PAD_BOTTOM = 26;
export const CHART_PLOT_H = CHART_VIEW_H - CHART_PAD_TOP - CHART_PAD_BOTTOM;

export interface ChartDimensions {
  isWide: boolean;
  viewW: number;
  viewH: number;
  padLeft: number;
  padRight: number;
  padTop: number;
  padBottom: number;
  plotW: number;
  plotH: number;
}

/**
 * コンテナ幅に応じて SVG の座標系を算出する。
 * - モバイル（< 640px）: 従来の 360×192 座標系を維持
 * - PC / タブレット横（>= 640px）: 実幅と 1:1 の座標系＋十分な高さ（300〜360px）で描画し、
 *   横幅いっぱいにシャープなグラフを表示する
 */
export function getChartDimensions(containerWidth: number): ChartDimensions {
  if (containerWidth >= 640) {
    const viewW = Math.round(containerWidth);
    const viewH = containerWidth >= 880 ? 360 : 300;
    const padLeft = 62;
    const padRight = 22;
    const padTop = 22;
    const padBottom = 34;
    return {
      isWide: true,
      viewW,
      viewH,
      padLeft,
      padRight,
      padTop,
      padBottom,
      plotW: viewW - padLeft - padRight,
      plotH: viewH - padTop - padBottom,
    };
  }

  return {
    isWide: false,
    viewW: CHART_BASE_VIEW_W,
    viewH: CHART_VIEW_H,
    padLeft: CHART_PAD_LEFT,
    padRight: CHART_PAD_RIGHT,
    padTop: CHART_PAD_TOP,
    padBottom: CHART_PAD_BOTTOM,
    plotW: CHART_BASE_VIEW_W - CHART_PAD_LEFT - CHART_PAD_RIGHT,
    plotH: CHART_PLOT_H,
  };
}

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
  options?: {
    padRatio?: number;
    useSpanForPad?: boolean;
    padTop?: number;
    plotH?: number;
  }
): ChartYScale {
  const padRatio = options?.padRatio ?? 0.16;
  const useSpanForPad = options?.useSpanForPad ?? false;
  const padTop = options?.padTop ?? CHART_PAD_TOP;
  const plotH = options?.plotH ?? CHART_PLOT_H;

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

  const toY = (v: number) => padTop + ((maxVal - v) / range) * plotH;
  const zeroY = toY(0);
  const zeroRatio = Math.max(0, Math.min(1, (zeroY - padTop) / plotH));

  return { maxVal, minVal, zeroY, zeroRatio, toY };
}
