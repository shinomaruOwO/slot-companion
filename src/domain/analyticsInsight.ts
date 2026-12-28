export interface PeriodInsight {
  label: string;
  valueText: string;
  tone: 'positive' | 'negative' | 'neutral';
  targetKind?: 'machine' | 'hall';
  targetLabel?: string;
}

function formatSignedYenShort(amount: number): string {
  const abs = Math.abs(Math.round(amount)).toLocaleString('ja-JP');
  if (amount > 0) return `+¥${abs}`;
  if (amount < 0) return `-¥${abs}`;
  return `¥0`;
}

/**
 * 期間内データから「最初に目に入る結論1行インサイト」を純粋関数で算出する。
 */
export function buildAnalyticsHeadlineInsight(params: {
  machineBreakdown: readonly { label: string; profit: number; count: number }[];
  hallBreakdown: readonly { label: string; profit: number; count: number }[];
  activeDays: number;
  totalProfit: number;
}): PeriodInsight | null {
  const { machineBreakdown, hallBreakdown, activeDays } = params;
  if (activeDays <= 0 && machineBreakdown.length === 0 && hallBreakdown.length === 0) {
    return null;
  }

  const validMachines = machineBreakdown.filter((m) => m.label.trim().length > 0 && m.count > 0);
  if (validMachines.length > 0) {
    const best = validMachines.reduce((a, b) => (b.profit > a.profit ? b : a));
    if (best.profit > 0) {
      return {
        label: `好調機種：${best.label}`,
        valueText: formatSignedYenShort(best.profit),
        tone: 'positive',
        targetKind: 'machine',
        targetLabel: best.label,
      };
    }
    const worst = validMachines.reduce((a, b) => (b.profit < a.profit ? b : a));
    if (worst.profit < 0) {
      return {
        label: `要注意機種：${worst.label}`,
        valueText: formatSignedYenShort(worst.profit),
        tone: 'negative',
        targetKind: 'machine',
        targetLabel: worst.label,
      };
    }
  }

  const validHalls = hallBreakdown.filter((h) => h.label.trim().length > 0 && h.count > 0);
  if (validHalls.length > 0) {
    const bestHall = validHalls.reduce((a, b) => (b.profit > a.profit ? b : a));
    return {
      label: `${bestHall.profit >= 0 ? '好調店舗' : '要注意店舗'}：${bestHall.label}`,
      valueText: formatSignedYenShort(bestHall.profit),
      tone: bestHall.profit > 0 ? 'positive' : bestHall.profit < 0 ? 'negative' : 'neutral',
      targetKind: 'hall',
      targetLabel: bestHall.label,
    };
  }

  return null;
}
