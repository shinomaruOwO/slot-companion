import type { DayGroupSettlement, SessionRecord } from '../../db/types';
import { MonthPickerSheet } from '../../components/MonthPickerSheet';
import { SessionDetailModal } from '../session/SessionDetailModal';
import {
  formatMonthLabelJa,
  isMachineNameSet,
  type AnalyticsScope,
  type AnalyticsSummary,
  type BreakdownItem,
  type CumulativePoint,
  type PlayStyleFilter,
  type ProfitBasis,
} from './analytics';
import {
  BreakdownDrilldownSheet,
  type DrilldownTarget,
} from './BreakdownDrilldownSheet';
import { ProfitShareModal } from './ProfitShareModal';
import { SessionSearchSheet } from './SessionSearchSheet';

export type PickerTarget = null | 'single_month' | 'range_start' | 'range_end';

interface AnalyticsSheetsProps {
  pickerTarget: PickerTarget;
  onClosePicker: () => void;
  normalizedStartKey: string;
  normalizedEndKey: string;
  selectedMonthKey: string;
  selectedYear: number;
  scope: AnalyticsScope;
  scopeTitle: string;
  basisLabel: string;
  profitBasis: ProfitBasis;
  styleFilter: PlayStyleFilter;
  allSessions: SessionRecord[];
  allSettlements: DayGroupSettlement[];
  onSelectPickerMonth: (monthKey: string) => void;
  drilldown: DrilldownTarget | null;
  drilldownStat: BreakdownItem | null;
  drilldownSessions: SessionRecord[];
  onCloseDrilldown: () => void;
  onRenamedDrilldown: (nextLabel: string) => void;
  searchOpen: boolean;
  onCloseSearch: () => void;
  selectedSession: SessionRecord | null;
  onSelectSessionId: (sessionId: string | null) => void;
  shareOpen: boolean;
  onCloseShare: () => void;
  summary: AnalyticsSummary;
  cumulativePoints: CumulativePoint[];
  rawMachineBreakdown: BreakdownItem[];
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function AnalyticsSheets({
  pickerTarget,
  onClosePicker,
  normalizedStartKey,
  normalizedEndKey,
  selectedMonthKey,
  selectedYear,
  scope,
  scopeTitle,
  basisLabel,
  profitBasis,
  styleFilter,
  allSessions,
  allSettlements,
  onSelectPickerMonth,
  drilldown,
  drilldownStat,
  drilldownSessions,
  onCloseDrilldown,
  onRenamedDrilldown,
  searchOpen,
  onCloseSearch,
  selectedSession,
  onSelectSessionId,
  shareOpen,
  onCloseShare,
  summary,
  cumulativePoints,
  rawMachineBreakdown,
  onNotify,
}: AnalyticsSheetsProps) {
  return (
    <>
      <MonthPickerSheet
        open={pickerTarget !== null}
        onClose={onClosePicker}
        title={
          pickerTarget === 'range_start'
            ? '開始月を選択'
            : pickerTarget === 'range_end'
              ? '終了月を選択'
              : '表示する年月を選択'
        }
        subtitle={
          pickerTarget === 'range_start'
            ? `終了月：${formatMonthLabelJa(normalizedEndKey)}`
            : pickerTarget === 'range_end'
              ? `開始月：${formatMonthLabelJa(normalizedStartKey)}`
              : `${basisLabel}の月別収支を表示しています`
        }
        selectedMonthKey={
          pickerTarget === 'range_start'
            ? normalizedStartKey
            : pickerTarget === 'range_end'
              ? normalizedEndKey
              : selectedMonthKey
        }
        rangeHighlight={
          pickerTarget === 'range_start' || pickerTarget === 'range_end'
            ? { startKey: normalizedStartKey, endKey: normalizedEndKey }
            : null
        }
        sessions={allSessions}
        settlements={allSettlements}
        basis={profitBasis}
        onSelectMonth={onSelectPickerMonth}
      />

      <BreakdownDrilldownSheet
        drilldown={drilldown}
        scopeTitle={scopeTitle}
        profitBasis={profitBasis}
        stat={drilldownStat}
        sessions={drilldownSessions}
        onClose={onCloseDrilldown}
        onRenamed={onRenamedDrilldown}
        onSelectSession={(s) => onSelectSessionId(s.id)}
        onNotify={onNotify}
      />

      <SessionSearchSheet
        open={searchOpen}
        onClose={onCloseSearch}
        allSessions={allSessions}
        profitBasis={profitBasis}
        onSelectSession={(s) => onSelectSessionId(s.id)}
      />

      <SessionDetailModal
        session={selectedSession}
        onClose={() => onSelectSessionId(null)}
        onNotify={onNotify}
      />

      <ProfitShareModal
        open={shareOpen}
        onClose={onCloseShare}
        scopeTitle={scopeTitle}
        scopeKey={
          scope === 'month'
            ? selectedMonthKey
            : scope === 'range'
              ? `${normalizedStartKey}_${normalizedEndKey}`
              : scope === 'year'
                ? String(selectedYear)
                : 'all'
        }
        basisLabel={basisLabel}
        styleLabel={
          styleFilter === 'solo' ? 'ピン日' : styleFilter === 'group' ? 'ノリ日' : null
        }
        summary={summary}
        cumulativePoints={cumulativePoints.map((p) => ({
          label: p.label,
          cumulative: p.cumulativeProfit,
        }))}
        topMachines={rawMachineBreakdown
          .filter((item) => isMachineNameSet(item.label))
          .slice()
          .sort((a, b) => b.profit - a.profit || b.count - a.count)
          .slice(0, 3)
          .map((item) => ({
            label: item.label,
            profit: item.profit,
            count: item.count,
            winRate: item.winRate,
          }))}
        onNotify={onNotify}
      />
    </>
  );
}
