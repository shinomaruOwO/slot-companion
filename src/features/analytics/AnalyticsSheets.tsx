import { lazy, Suspense, useState } from 'react';
import type { CatalogHallEntry } from '../../db/hallCatalog';
import { formatCatalogMigrationMessage } from '../../db/presetCatalog';
import { migrateUnlinkedMachineToCatalog } from '../../db/repositories';
import { migrateUnlinkedHallToCatalog } from '../../db/repositories/halls';
import type { DayGroupSettlement, SessionRecord } from '../../db/types';
import type { MachineSelectionResult } from '../session/MachinePickerSheet';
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
import type { DrilldownTarget } from './BreakdownDrilldownSheet';

const MonthPickerSheet = lazy(() =>
  import('../../components/MonthPickerSheet').then((m) => ({ default: m.MonthPickerSheet }))
);
const BreakdownDrilldownSheet = lazy(() =>
  import('./BreakdownDrilldownSheet').then((m) => ({ default: m.BreakdownDrilldownSheet }))
);
const SessionSearchSheet = lazy(() =>
  import('./SessionSearchSheet').then((m) => ({ default: m.SessionSearchSheet }))
);
const SessionDetailModal = lazy(() =>
  import('../session/SessionDetailModal').then((m) => ({ default: m.SessionDetailModal }))
);
const ProfitShareModal = lazy(() =>
  import('./ProfitShareModal').then((m) => ({ default: m.ProfitShareModal }))
);
const MachinePickerSheet = lazy(() =>
  import('../session/MachinePickerSheet').then((m) => ({ default: m.MachinePickerSheet }))
);
const HallCatalogPickerSheet = lazy(() =>
  import('../mylist/HallCatalogPickerSheet').then((m) => ({ default: m.HallCatalogPickerSheet }))
);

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
  drilldownIsUnlinked?: boolean;
  drilldownIsUnlinkedHall?: boolean;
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
  drilldownIsUnlinked = false,
  drilldownIsUnlinkedHall = false,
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
  const [migrateSourceName, setMigrateSourceName] = useState<string | null>(null);
  const [migrateSourceHallName, setMigrateSourceHallName] = useState<string | null>(null);

  const handleRequestCatalogMigrate = (sourceMachineName: string) => {
    // 二重 BottomSheet 防止のためドリルダウンを閉じてから機種一覧ピッカーを開く
    onCloseDrilldown();
    setMigrateSourceName(sourceMachineName);
  };

  const handleRequestHallCatalogMigrate = (sourceHallName: string) => {
    // 二重 BottomSheet 防止のためドリルダウンを閉じてから店舗一覧ピッカーを開く
    onCloseDrilldown();
    setMigrateSourceHallName(sourceHallName);
  };

  const handleConfirmMigrate = async (result: MachineSelectionResult) => {
    const sourceName = migrateSourceName;
    const entry = result.catalogEntry;
    if (!sourceName || !entry) return;
    try {
      const res = await migrateUnlinkedMachineToCatalog({
        sourceMachineNames: [sourceName],
        targetEntry: entry,
      });
      onNotify(formatCatalogMigrationMessage(sourceName, entry.name, res));
    } catch {
      onNotify('機種の変更処理に失敗しました', 'error');
    } finally {
      setMigrateSourceName(null);
    }
  };

  const handleConfirmHallMigrate = async (entry: CatalogHallEntry) => {
    const sourceName = migrateSourceHallName;
    if (!sourceName) return;
    try {
      const res = await migrateUnlinkedHallToCatalog({
        sourceHallNames: [sourceName],
        targetEntry: entry,
      });
      onNotify(
        `「${sourceName}」を「${entry.name}」に統一しました（実戦 ${res.updatedSessions}件更新）`
      );
    } catch {
      onNotify('店舗の変更処理に失敗しました', 'error');
    } finally {
      setMigrateSourceHallName(null);
    }
  };

  return (
    <>
      {pickerTarget !== null && (
        <Suspense fallback={null}>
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
        </Suspense>
      )}

      {drilldown !== null && (
        <Suspense fallback={null}>
          <BreakdownDrilldownSheet
            drilldown={drilldown}
            scopeTitle={scopeTitle}
            profitBasis={profitBasis}
            stat={drilldownStat}
            sessions={drilldownSessions}
            isUnlinkedMachine={drilldownIsUnlinked}
            isUnlinkedHall={drilldownIsUnlinkedHall}
            onRequestCatalogMigrate={handleRequestCatalogMigrate}
            onRequestHallCatalogMigrate={handleRequestHallCatalogMigrate}
            onClose={onCloseDrilldown}
            onRenamed={onRenamedDrilldown}
            onSelectSession={(s) => onSelectSessionId(s.id)}
            onNotify={onNotify}
          />
        </Suspense>
      )}

      {migrateSourceName !== null && (
        <Suspense fallback={null}>
          <MachinePickerSheet
            open={migrateSourceName !== null}
            title="変更先の機種を選択"
            currentMachineName={migrateSourceName}
            currentLabelPrefix="変更前"
            catalogOnly
            allowCustomName={false}
            confirmLabelPrefix="に変更する"
            onClose={() => setMigrateSourceName(null)}
            onSelect={(res) => void handleConfirmMigrate(res)}
            onNotify={onNotify}
          />
        </Suspense>
      )}

      {migrateSourceHallName !== null && (
        <Suspense fallback={null}>
          <HallCatalogPickerSheet
            open={migrateSourceHallName !== null}
            title="変更先の店舗を選択"
            currentHallName={migrateSourceHallName}
            currentLabelPrefix="変更前"
            confirmLabelPrefix="に変更する"
            onClose={() => setMigrateSourceHallName(null)}
            onSelect={(entry) => void handleConfirmHallMigrate(entry)}
            onNotify={onNotify}
          />
        </Suspense>
      )}

      {searchOpen && (
        <Suspense fallback={null}>
          <SessionSearchSheet
            open={searchOpen}
            onClose={onCloseSearch}
            allSessions={allSessions}
            profitBasis={profitBasis}
            onSelectSession={(s) => onSelectSessionId(s.id)}
          />
        </Suspense>
      )}

      {selectedSession !== null && (
        <Suspense fallback={null}>
          <SessionDetailModal
            session={selectedSession}
            onClose={() => onSelectSessionId(null)}
            onNotify={onNotify}
          />
        </Suspense>
      )}

      {shareOpen && (
        <Suspense fallback={null}>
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
        </Suspense>
      )}
    </>
  );
}
