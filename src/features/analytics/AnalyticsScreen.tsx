import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { GitCompareArrows, TrendingUp } from 'lucide-react';
import { db } from '../../db/database';
import { MonthPickerSheet } from '../../components/MonthPickerSheet';
import { useTodayDate } from '../../hooks/useTodayDate';
import { getMonthPrefix } from '../session/calculations';
import { SessionDetailModal } from '../session/SessionDetailModal';
import {
  buildBreakdownRankings,
  buildCumulativeSeriesFromDays,
  buildDailyBucketsFromDays,
  buildDayProfitRankings,
  buildGroupAffinityAnalytics,
  buildHallBreakdown,
  buildInvestmentBandStats,
  buildMachineBreakdown,
  buildMonthlyBucketsFromDays,
  buildProfitDistribution,
  buildSessionProfitRankings,
  buildWeekdayBreakdownFromDays,
  calcAnalyticsSummaryFromDays,
  calcBestWorstRecords,
  calcStreakAndDrawdown,
  filterEffectiveDays,
  flattenPlaySessions,
  formatMonthKey,
  formatMonthLabelJa,
  formatScopeTitle,
  getAvailableYears,
  isMachineNameSet,
  normalizeMonthRange,
  shiftMonthKey,
  type AnalyticsScope,
  type AnalyticsScopeParams,
  type BreakdownItem,
  type PlayStyleFilter,
  type ProfitBasis,
} from './analytics';
import { AnalyticsHeader } from './AnalyticsHeader';
import { AnalyticsSummaryCard } from './AnalyticsSummaryCard';
import { BreakdownList, DailyTable, MonthlyTable } from './AnalyticsBreakdowns';
import { AnalyticsTrendsPanel } from './AnalyticsTrendsPanel';
import { AnalyticsRankingPanel } from './AnalyticsRankingPanel';
import { GroupAffinityPanel } from './GroupAffinityPanel';
import {
  BreakdownDrilldownSheet,
  type DrilldownTarget,
} from './BreakdownDrilldownSheet';
import { SessionSearchSheet } from './SessionSearchSheet';
import { SlumpLineChart } from './SlumpLineChart';
import { MonthlyBarChart } from './MonthlyBarChart';
import { DailyBarChart } from './DailyBarChart';

type ChartMode = 'slump' | 'bar';
type BreakdownTab = 'period' | 'ranking' | 'machine' | 'hall' | 'weekday' | 'trends' | 'group';
type SortKey = 'profit_desc' | 'profit_asc' | 'count';
type PickerTarget = null | 'single_month' | 'range_start' | 'range_end';

interface AnalyticsScreenProps {
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
  jumpToMonthRequest?: { monthKey: string; nonce: number } | null;
  onJumpToDate?: (dateKey: string) => void;
}

export function AnalyticsScreen({
  onNotify,
  jumpToMonthRequest,
  onJumpToDate,
}: AnalyticsScreenProps) {
  const { today: now } = useTodayDate();
  const currentYear = now.getFullYear();
  const currentMonthKey = getMonthPrefix(now.getFullYear(), now.getMonth());

  const allSessions = useLiveQuery(() => db.sessions.toArray(), []) ?? [];
  const allSettlements = useLiveQuery(() => db.dayGroupSettlements.toArray(), []) ?? [];
  const allMembers = useLiveQuery(() => db.members.toArray(), []) ?? [];

  const [scope, setScope] = useState<AnalyticsScope>('year');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(currentMonthKey);
  const [rangeStartMonthKey, setRangeStartMonthKey] = useState<string>(() =>
    shiftMonthKey(currentMonthKey, -2)
  );
  const [rangeEndMonthKey, setRangeEndMonthKey] = useState<string>(currentMonthKey);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);

  // デフォルトは「精算後（手元収支）」・年別
  const [profitBasis, setProfitBasis] = useState<ProfitBasis>('settled');
  const [styleFilter, setStyleFilter] = useState<PlayStyleFilter>('all');
  const [chartMode, setChartMode] = useState<ChartMode>('slump');
  const [compareOverlay, setCompareOverlay] = useState<boolean>(false);
  const [barCumOverlay, setBarCumOverlay] = useState<boolean>(false);
  const [breakdownTab, setBreakdownTab] = useState<BreakdownTab>('period');
  const [sortKey, setSortKey] = useState<SortKey>('profit_desc');

  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [slideAnim, setSlideAnim] = useState<{ dir: 'left' | 'right'; key: number } | null>(null);
  const [drilldown, setDrilldown] = useState<DrilldownTarget | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const selectedSession =
    useLiveQuery(
      () => (selectedSessionId ? db.sessions.get(selectedSessionId) : undefined),
      [selectedSessionId]
    ) ?? null;

  useEffect(() => {
    if (!jumpToMonthRequest) return;
    setScope('month');
    setSelectedMonthKey(jumpToMonthRequest.monthKey);
  }, [jumpToMonthRequest]);

  const availableYears = useMemo(
    () => getAvailableYears(allSessions, allSettlements, currentYear),
    [allSessions, allSettlements, currentYear]
  );

  const minYear = Math.min(...availableYears, currentYear - 5);
  const maxYear = Math.max(...availableYears, currentYear + 1);

  const [normalizedStartKey, normalizedEndKey] = useMemo(
    () => normalizeMonthRange(rangeStartMonthKey, rangeEndMonthKey),
    [rangeStartMonthKey, rangeEndMonthKey]
  );

  const scopeParams: AnalyticsScopeParams = useMemo(
    () => ({
      scope,
      selectedMonthKey,
      rangeStartMonthKey: normalizedStartKey,
      rangeEndMonthKey: normalizedEndKey,
      selectedYear,
    }),
    [scope, selectedMonthKey, normalizedStartKey, normalizedEndKey, selectedYear]
  );

  const scopeTitle = useMemo(() => formatScopeTitle(scopeParams), [scopeParams]);

  const filteredDays = useMemo(
    () =>
      filterEffectiveDays(allSessions, allSettlements, scopeParams, styleFilter, profitBasis),
    [allSessions, allSettlements, scopeParams, styleFilter, profitBasis]
  );

  const filteredPlaySessions = useMemo(
    () => flattenPlaySessions(filteredDays),
    [filteredDays]
  );

  const summary = useMemo(
    () => calcAnalyticsSummaryFromDays(filteredDays, profitBasis),
    [filteredDays, profitBasis]
  );

  const cumulativePoints = useMemo(
    () =>
      buildCumulativeSeriesFromDays(
        filteredDays,
        scope,
        profitBasis,
        compareOverlay && summary.hasGroupAdjustment
      ),
    [filteredDays, scope, profitBasis, compareOverlay, summary.hasGroupAdjustment]
  );

  const monthlyBuckets = useMemo(
    () => buildMonthlyBucketsFromDays(filteredDays, scopeParams, profitBasis),
    [filteredDays, scopeParams, profitBasis]
  );

  const dailyBuckets = useMemo(
    () => buildDailyBucketsFromDays(filteredDays, profitBasis),
    [filteredDays, profitBasis]
  );

  const rawMachineBreakdown = useMemo(
    () => buildMachineBreakdown(filteredPlaySessions, profitBasis),
    [filteredPlaySessions, profitBasis]
  );

  const rawHallBreakdown = useMemo(
    () => buildHallBreakdown(filteredPlaySessions, profitBasis),
    [filteredPlaySessions, profitBasis]
  );

  const machineBreakdown = useMemo(() => {
    return [...rawMachineBreakdown].sort((a, b) =>
      sortKey === 'profit_desc'
        ? b.profit - a.profit || b.count - a.count
        : sortKey === 'profit_asc'
          ? a.profit - b.profit || b.count - a.count
          : b.count - a.count || b.profit - a.profit
    );
  }, [rawMachineBreakdown, sortKey]);

  const hallBreakdown = useMemo(() => {
    return [...rawHallBreakdown].sort((a, b) =>
      sortKey === 'profit_desc'
        ? b.profit - a.profit || b.count - a.count
        : sortKey === 'profit_asc'
          ? a.profit - b.profit || b.count - a.count
          : b.count - a.count || b.profit - a.profit
    );
  }, [rawHallBreakdown, sortKey]);

  const rankingPlaySessions = useMemo(
    () => filteredPlaySessions.filter((s) => isMachineNameSet(s.machineName)),
    [filteredPlaySessions]
  );

  const sessionRankings = useMemo(
    () => buildSessionProfitRankings(rankingPlaySessions, profitBasis),
    [rankingPlaySessions, profitBasis]
  );

  const dayRankings = useMemo(
    () => buildDayProfitRankings(filteredDays, profitBasis),
    [filteredDays, profitBasis]
  );

  const machineRankings = useMemo(
    () => buildBreakdownRankings(rawMachineBreakdown, { excludeUnsetMachine: true }),
    [rawMachineBreakdown]
  );

  const hallRankings = useMemo(
    () => buildBreakdownRankings(buildHallBreakdown(rankingPlaySessions, profitBasis)),
    [rankingPlaySessions, profitBasis]
  );

  const weekdayBreakdown = useMemo(
    () => buildWeekdayBreakdownFromDays(filteredDays, profitBasis),
    [filteredDays, profitBasis]
  );

  const bestWorst = useMemo(
    () => calcBestWorstRecords(filteredDays, filteredPlaySessions, profitBasis),
    [filteredDays, filteredPlaySessions, profitBasis]
  );

  const streaks = useMemo(
    () => calcStreakAndDrawdown(filteredDays, filteredPlaySessions, profitBasis),
    [filteredDays, filteredPlaySessions, profitBasis]
  );

  const profitDist = useMemo(
    () => buildProfitDistribution(filteredPlaySessions, profitBasis),
    [filteredPlaySessions, profitBasis]
  );

  const investmentBands = useMemo(
    () => buildInvestmentBandStats(filteredPlaySessions, profitBasis),
    [filteredPlaySessions, profitBasis]
  );

  // ノリ相性は精算のみ日も含めて集計するため、期間スコープ内の全ノリ日を対象にする
  const groupAffinity = useMemo(() => {
    const scopedAllDays = filterEffectiveDays(
      allSessions,
      allSettlements,
      scopeParams,
      'all',
      'settled'
    );
    return buildGroupAffinityAnalytics(scopedAllDays, allMembers);
  }, [allSessions, allSettlements, scopeParams, allMembers]);

  const drilldownSessions = useMemo(() => {
    if (!drilldown) return [];
    return filteredPlaySessions
      .filter((s) =>
        drilldown.kind === 'machine'
          ? (s.machineName.trim() || '未設定') === drilldown.label
          : (s.hallSnapshot.name.trim() || '店舗未設定') === drilldown.label
      )
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey) || b.startedAt - a.startedAt);
  }, [drilldown, filteredPlaySessions]);

  const drilldownStat = useMemo(() => {
    if (!drilldown) return null;
    const list = drilldown.kind === 'machine' ? machineBreakdown : hallBreakdown;
    return list.find((i) => i.label === drilldown.label) ?? null;
  }, [drilldown, machineBreakdown, hallBreakdown]);

  const shiftSelectedMonth = (delta: number) => {
    setSelectedMonthKey((prev) => shiftMonthKey(prev, delta));
    setSlideAnim({ dir: delta > 0 ? 'right' : 'left', key: Date.now() });
  };

  const shiftSelectedYear = (delta: number) => {
    setSelectedYear((prev) => {
      const next = prev + delta;
      if (next < minYear || next > maxYear) return prev;
      setSlideAnim({ dir: delta > 0 ? 'right' : 'left', key: Date.now() });
      return next;
    });
  };

  const handleJumpToMonth = (monthKey: string) => {
    setScope('month');
    setSelectedMonthKey(monthKey);
    setSlideAnim({ dir: 'right', key: Date.now() });
  };

  const handlePickerSelect = (monthKey: string) => {
    if (pickerTarget === 'single_month') {
      setSelectedMonthKey(monthKey);
    } else if (pickerTarget === 'range_start') {
      if (monthKey > normalizedEndKey) {
        setRangeStartMonthKey(monthKey);
        setRangeEndMonthKey(monthKey);
      } else {
        setRangeStartMonthKey(monthKey);
      }
    } else if (pickerTarget === 'range_end') {
      if (monthKey < normalizedStartKey) {
        setRangeStartMonthKey(monthKey);
        setRangeEndMonthKey(monthKey);
      } else {
        setRangeEndMonthKey(monthKey);
      }
    }
  };

  const handleOpenDrilldown = (kind: 'machine' | 'hall', item: BreakdownItem) => {
    setDrilldown({ kind, label: item.label });
  };

  const basisLabel =
    profitBasis === 'personal' ? '個人実収支（ノリ精算除外）' : '精算後（手元収支）';
  const compareLabel = profitBasis === 'personal' ? '精算後' : '個人実収支';

  const rangePresets = useMemo(
    () => [
      {
        label: '直近3ヶ月',
        start: shiftMonthKey(currentMonthKey, -2),
        end: currentMonthKey,
      },
      {
        label: '直近6ヶ月',
        start: shiftMonthKey(currentMonthKey, -5),
        end: currentMonthKey,
      },
      {
        label: '今年上半期',
        start: formatMonthKey(currentYear, 1),
        end: formatMonthKey(currentYear, 6),
      },
      {
        label: '今年下半期',
        start: formatMonthKey(currentYear, 7),
        end: formatMonthKey(currentYear, 12),
      },
    ],
    [currentMonthKey, currentYear]
  );

  return (
    <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-28 lg:pb-8">
      <AnalyticsHeader
        scope={scope}
        scopeTitle={scopeTitle}
        selectedMonthKey={selectedMonthKey}
        currentMonthKey={currentMonthKey}
        selectedYear={selectedYear}
        minYear={minYear}
        maxYear={maxYear}
        normalizedStartKey={normalizedStartKey}
        normalizedEndKey={normalizedEndKey}
        rangePresets={rangePresets}
        profitBasis={profitBasis}
        styleFilter={styleFilter}
        onChangeScope={setScope}
        onShiftMonth={shiftSelectedMonth}
        onShiftYear={shiftSelectedYear}
        onJumpCurrentMonth={() => setSelectedMonthKey(currentMonthKey)}
        onOpenSingleMonthPicker={() => setPickerTarget('single_month')}
        onOpenRangeStartPicker={() => setPickerTarget('range_start')}
        onOpenRangeEndPicker={() => setPickerTarget('range_end')}
        onApplyRangePreset={(start, end) => {
          setRangeStartMonthKey(start);
          setRangeEndMonthKey(end);
        }}
        onChangeProfitBasis={setProfitBasis}
        onChangeStyleFilter={setStyleFilter}
        onOpenSearch={() => setSearchOpen(true)}
      />

      <div className="lg:mx-auto lg:w-full lg:max-w-[1160px] lg:space-y-5 lg:px-6 lg:py-5">
      <AnalyticsSummaryCard
        scope={scope}
        scopeTitle={scopeTitle}
        profitBasis={profitBasis}
        basisLabel={basisLabel}
        summary={summary}
        slideAnim={slideAnim}
        onSwipePrev={() => {
          if (scope === 'month') shiftSelectedMonth(-1);
          else if (scope === 'year') shiftSelectedYear(-1);
        }}
        onSwipeNext={() => {
          if (scope === 'month') shiftSelectedMonth(1);
          else if (scope === 'year') shiftSelectedYear(1);
        }}
        chartModeControls={
          <div className="grid shrink-0 grid-cols-2 rounded-[7px] border border-hairline bg-obsidian p-0.5">
            <button
              type="button"
              onClick={() => setChartMode('slump')}
              className={`h-7 rounded-[5px] px-2.5 text-[11px] font-semibold transition-colors ${
                chartMode === 'slump' ? 'bg-panel text-brass shadow-xs' : 'text-pewter'
              }`}
            >
              累計推移
            </button>
            <button
              type="button"
              onClick={() => setChartMode('bar')}
              className={`h-7 rounded-[5px] px-2.5 text-[11px] font-semibold transition-colors ${
                chartMode === 'bar' ? 'bg-panel text-brass shadow-xs' : 'text-pewter'
              }`}
            >
              {scope === 'month' ? '日別棒' : '月別棒'}
            </button>
          </div>
        }
        chartExtraControls={
          <>
            {chartMode === 'slump' && summary.hasGroupAdjustment && (
              <button
                type="button"
                onClick={() => setCompareOverlay((v) => !v)}
                className={`inline-flex h-6 items-center gap-1 rounded-[5px] border px-2 text-[10px] font-semibold transition-colors ${
                  compareOverlay
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-obsidian text-pewter'
                }`}
              >
                <GitCompareArrows className="h-3 w-3" />
                <span>{compareLabel}比較</span>
              </button>
            )}
            {chartMode === 'bar' && scope !== 'month' && monthlyBuckets.length >= 2 && (
              <button
                type="button"
                onClick={() => setBarCumOverlay((v) => !v)}
                className={`inline-flex h-6 items-center gap-1 rounded-[5px] border px-2 text-[10px] font-semibold transition-colors ${
                  barCumOverlay
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-obsidian text-pewter'
                }`}
              >
                <TrendingUp className="h-3 w-3" />
                <span>累計線</span>
              </button>
            )}
          </>
        }
        chartContent={
          chartMode === 'slump' ? (
            <SlumpLineChart
              points={cumulativePoints}
              primaryLabel={profitBasis === 'personal' ? '個人累計' : '手元累計'}
              comparisonLabel={compareOverlay && summary.hasGroupAdjustment ? compareLabel : undefined}
            />
          ) : scope === 'month' ? (
            <DailyBarChart buckets={dailyBuckets} />
          ) : (
            <MonthlyBarChart
              buckets={monthlyBuckets}
              showCumulativeOverlay={barCumOverlay}
              onJumpToMonth={handleJumpToMonth}
            />
          )
        }
      />

      {/* 内訳分析セクション */}
      <section className="mt-4 lg:mt-0 lg:overflow-hidden lg:rounded-[10px] lg:border lg:border-hairline lg:bg-obsidian">
        <div className="flex items-center justify-between px-4 pb-2 lg:bg-panel/60 lg:py-2.5">
          <h2 className="text-[13px] font-semibold text-chalk">
            内訳データ
            {(breakdownTab === 'machine' ||
              breakdownTab === 'hall' ||
              breakdownTab === 'ranking') && (
              <span className="ml-1.5 text-[11px] font-normal text-pewter">（タップで詳細）</span>
            )}
            {breakdownTab === 'period' && scope === 'month' && onJumpToDate && (
              <span className="ml-1.5 text-[11px] font-normal text-pewter">（タップで当日へ）</span>
            )}
            {breakdownTab === 'period' && scope !== 'month' && (
              <span className="ml-1.5 text-[11px] font-normal text-pewter">（タップで月別へ）</span>
            )}
          </h2>
          {(breakdownTab === 'machine' || breakdownTab === 'hall') && (
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setSortKey('profit_desc')}
                className={`h-6 rounded-[5px] border px-2 text-[10.5px] font-medium ${
                  sortKey === 'profit_desc'
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-panel text-pewter'
                }`}
              >
                勝ち額順
              </button>
              <button
                type="button"
                onClick={() => setSortKey('profit_asc')}
                className={`h-6 rounded-[5px] border px-2 text-[10.5px] font-medium ${
                  sortKey === 'profit_asc'
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-panel text-pewter'
                }`}
              >
                負け額順
              </button>
              <button
                type="button"
                onClick={() => setSortKey('count')}
                className={`h-6 rounded-[5px] border px-2 text-[10.5px] font-medium ${
                  sortKey === 'count'
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-panel text-pewter'
                }`}
              >
                稼働順
              </button>
            </div>
          )}
        </div>

        {/* 7タブ（flex均等＋極小幅でも崩れない横スクロール保護） */}
        <div className="flex overflow-x-auto border-y border-hairline bg-panel">
          {(
            [
              ['period', scope === 'month' ? '日別' : '月別'],
              ['ranking', 'ランキング'],
              ['machine', '機種'],
              ['hall', '店舗'],
              ['weekday', '曜日'],
              ['trends', '傾向'],
              ['group', 'ノリ'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setBreakdownTab(key)}
              className={`h-10 flex-1 shrink-0 whitespace-nowrap px-2 text-[11.5px] font-semibold transition-colors ${
                breakdownTab === key
                  ? 'border-b-2 border-brass text-chalk'
                  : 'text-pewter active:text-chalk'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {breakdownTab === 'period' &&
          (scope === 'month' ? (
            <DailyTable buckets={[...dailyBuckets].reverse()} onSelectDate={onJumpToDate} />
          ) : (
            <MonthlyTable
              buckets={
                scope === 'year' || scope === 'range'
                  ? monthlyBuckets
                  : [...monthlyBuckets].reverse()
              }
              onSelectMonth={handleJumpToMonth}
            />
          ))}
        {breakdownTab === 'ranking' && (
          <AnalyticsRankingPanel
            sessionRankings={sessionRankings}
            dayRankings={dayRankings}
            machineRankings={machineRankings}
            hallRankings={hallRankings}
            onSelectSession={(s) => setSelectedSessionId(s.id)}
            onSelectDate={onJumpToDate}
            onSelectBreakdown={handleOpenDrilldown}
          />
        )}
        {breakdownTab === 'machine' && (
          <BreakdownList
            items={machineBreakdown}
            emptyLabel="この期間の機種別データはありません"
            unitLabel="台"
            onSelectItem={(item) => handleOpenDrilldown('machine', item)}
          />
        )}
        {breakdownTab === 'hall' && (
          <BreakdownList
            items={hallBreakdown}
            emptyLabel="この期間の店舗別データはありません"
            unitLabel="台"
            onSelectItem={(item) => handleOpenDrilldown('hall', item)}
          />
        )}
        {breakdownTab === 'weekday' && (
          <BreakdownList
            items={weekdayBreakdown}
            emptyLabel="この期間の曜日別データはありません"
            unitLabel="日"
            showZeroRows
          />
        )}
        {breakdownTab === 'trends' && (
          <AnalyticsTrendsPanel
            bestWorst={bestWorst}
            streaks={streaks}
            profitDist={profitDist}
            investmentBands={investmentBands}
            sessionCount={filteredPlaySessions.length}
            onSelectDate={onJumpToDate}
            onSelectSession={(s) => setSelectedSessionId(s.id)}
          />
        )}
        {breakdownTab === 'group' && <GroupAffinityPanel affinity={groupAffinity} />}
      </section>
      </div>

      <MonthPickerSheet
        open={pickerTarget !== null}
        onClose={() => setPickerTarget(null)}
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
        onSelectMonth={handlePickerSelect}
      />

      <BreakdownDrilldownSheet
        drilldown={drilldown}
        scopeTitle={scopeTitle}
        profitBasis={profitBasis}
        stat={drilldownStat}
        sessions={drilldownSessions}
        onClose={() => setDrilldown(null)}
        onRenamed={(nextLabel) =>
          setDrilldown((prev) => (prev ? { ...prev, label: nextLabel } : null))
        }
        onSelectSession={(s) => setSelectedSessionId(s.id)}
        onNotify={onNotify}
      />

      <SessionSearchSheet
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        allSessions={allSessions}
        profitBasis={profitBasis}
        onSelectSession={(s) => setSelectedSessionId(s.id)}
      />

      <SessionDetailModal
        session={selectedSession}
        onClose={() => setSelectedSessionId(null)}
        onNotify={onNotify}
      />
    </div>
  );
}
