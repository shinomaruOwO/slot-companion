import type {
  AnalyticsScope,
  CumulativePoint,
  DailyBucket,
  MonthlyBucket,
  ProfitBasis,
} from './analytics';
import { DailyBarChart } from './DailyBarChart';
import { MonthlyBarChart } from './MonthlyBarChart';
import { SlumpLineChart } from './SlumpLineChart';

export type ChartMode = 'slump' | 'bar';

interface AnalyticsChartBodyProps {
  chartMode: ChartMode;
  scope: AnalyticsScope;
  profitBasis: ProfitBasis;
  cumulativePoints: CumulativePoint[];
  dailyBuckets: DailyBucket[];
  monthlyBuckets: MonthlyBucket[];
  compareOverlay: boolean;
  hasGroupAdjustment: boolean;
  compareLabel: string;
  barCumOverlay: boolean;
  onJumpToMonth: (monthKey: string) => void;
}

export function AnalyticsChartBody({
  chartMode,
  scope,
  profitBasis,
  cumulativePoints,
  dailyBuckets,
  monthlyBuckets,
  compareOverlay,
  hasGroupAdjustment,
  compareLabel,
  barCumOverlay,
  onJumpToMonth,
}: AnalyticsChartBodyProps) {
  if (chartMode === 'slump') {
    return (
      <SlumpLineChart
        points={cumulativePoints}
        primaryLabel={profitBasis === 'personal' ? '個人累計' : '手元累計'}
        comparisonLabel={compareOverlay && hasGroupAdjustment ? compareLabel : undefined}
      />
    );
  }
  if (scope === 'month') {
    return <DailyBarChart buckets={dailyBuckets} />;
  }
  return (
    <MonthlyBarChart
      buckets={monthlyBuckets}
      showCumulativeOverlay={barCumOverlay}
      onJumpToMonth={onJumpToMonth}
    />
  );
}
