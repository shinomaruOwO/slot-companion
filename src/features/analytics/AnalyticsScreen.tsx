import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { GitCompareArrows, TrendingUp } from 'lucide-react';
import { db } from '../../db/database';
import { normalizeCompareKey } from '../../db/normalize';
import { AmountText } from '../../components/AmountText';
import { FavoriteStar } from '../../components/FavoriteStar';
import { useDesignPref } from '../../hooks/useDesignPref';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { useTodayDate } from '../../hooks/useTodayDate';
import { getMonthPrefix } from '../session/calculations';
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
import type { DrilldownTarget } from './BreakdownDrilldownSheet';
import { AnalyticsChartBody, type ChartMode } from './AnalyticsChartBody';
import { AnalyticsSheets, type PickerTarget } from './AnalyticsSheets';

type BreakdownGroup = 'timeline' | 'entity' | 'insights' | 'group';
type TimelineSubTab = 'period' | 'weekday';
type EntitySubTab = 'machine' | 'hall';
type InsightsSubTab = 'ranking' | 'trends';
type SortKey = 'profit_desc' | 'profit_asc' | 'count';

type BreakdownViewStep =
  | { group: 'timeline'; subTab: TimelineSubTab }
  | { group: 'entity'; subTab: EntitySubTab }
  | { group: 'insights'; subTab: InsightsSubTab }
  | { group: 'group' };

const BREAKDOWN_VIEW_ORDER: readonly BreakdownViewStep[] = [
  { group: 'timeline', subTab: 'period' },
  { group: 'timeline', subTab: 'weekday' },
  { group: 'entity', subTab: 'machine' },
  { group: 'entity', subTab: 'hall' },
  { group: 'insights', subTab: 'ranking' },
  { group: 'insights', subTab: 'trends' },
  { group: 'group' },
];

interface AnalyticsScreenProps {
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
  jumpToMonthRequest?: { monthKey: string; nonce: number } | null;
  resetToYearNonce?: number;
  onJumpToDate?: (dateKey: string) => void;
}

export function AnalyticsScreen({
  onNotify,
  jumpToMonthRequest,
  resetToYearNonce = 0,
  onJumpToDate,
}: AnalyticsScreenProps) {
  const isRefined = useDesignPref() === 'refined';
  const { today: now } = useTodayDate();
  const currentYear = now.getFullYear();
  const currentMonthKey = getMonthPrefix(now.getFullYear(), now.getMonth());

  const rawSessions = useLiveQuery(() => db.sessions.toArray(), []);
  const sessionsLoading = rawSessions === undefined;
  const allSessions = rawSessions ?? [];
  const allSettlements = useLiveQuery(() => db.dayGroupSettlements.toArray(), []) ?? [];
  const allMembers = useLiveQuery(() => db.members.toArray(), []) ?? [];
  const allMachines = useLiveQuery(() => db.machines.toArray(), []) ?? [];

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
  const [breakdownGroup, setBreakdownGroup] = useState<BreakdownGroup>('timeline');
  const [timelineSubTab, setTimelineSubTab] = useState<TimelineSubTab>('period');
  const [entitySubTab, setEntitySubTab] = useState<EntitySubTab>('machine');
  const [insightsSubTab, setInsightsSubTab] = useState<InsightsSubTab>('ranking');
  const [sortKey, setSortKey] = useState<SortKey>('profit_desc');
  const [favoriteMachinesOnly, setFavoriteMachinesOnly] = useState(false);

  const activeBreakdownView =
    breakdownGroup === 'timeline'
      ? timelineSubTab
      : breakdownGroup === 'entity'
        ? entitySubTab
        : breakdownGroup === 'insights'
          ? insightsSubTab
          : 'group';

  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [slideAnim, setSlideAnim] = useState<{ dir: 'left' | 'right'; key: number } | null>(null);
  const [drilldown, setDrilldown] = useState<DrilldownTarget | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  const applyBreakdownStep = (step: BreakdownViewStep) => {
    setBreakdownGroup(step.group);
    if (step.group === 'timeline') setTimelineSubTab(step.subTab);
    else if (step.group === 'entity') setEntitySubTab(step.subTab);
    else if (step.group === 'insights') setInsightsSubTab(step.subTab);
  };

  const currentBreakdownStepIndex = BREAKDOWN_VIEW_ORDER.findIndex((step) => {
    if (step.group !== breakdownGroup) return false;
    if (step.group === 'group') return true;
    return step.subTab === activeBreakdownView;
  });

  const breakdownSwipe = useHorizontalSwipe({
    enabled: !pickerTarget && !drilldown && !searchOpen && !shareOpen && !selectedSessionId,
    onSwipeLeft: () => {
      if (
        currentBreakdownStepIndex >= 0 &&
        currentBreakdownStepIndex < BREAKDOWN_VIEW_ORDER.length - 1
      ) {
        const next = BREAKDOWN_VIEW_ORDER[currentBreakdownStepIndex + 1];
        if (next) applyBreakdownStep(next);
      }
    },
    onSwipeRight: () => {
      if (currentBreakdownStepIndex > 0) {
        const prev = BREAKDOWN_VIEW_ORDER[currentBreakdownStepIndex - 1];
        if (prev) applyBreakdownStep(prev);
      }
    },
  });
  const selectedSession =
    useLiveQuery(
      () => (selectedSessionId ? db.sessions.get(selectedSessionId) : undefined),
      [selectedSessionId]
    ) ?? null;

  const lastHandledResetRef = useRef(resetToYearNonce);

  useEffect(() => {
    if (!jumpToMonthRequest) return;
    setScope('month');
    setSelectedMonthKey(jumpToMonthRequest.monthKey);
  }, [jumpToMonthRequest]);

  useEffect(() => {
    if (resetToYearNonce === lastHandledResetRef.current) return;
    lastHandledResetRef.current = resetToYearNonce;
    setScope('year');
    setSelectedYear(currentYear);
  }, [resetToYearNonce, currentYear]);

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

  const favoriteMachineNameKeys = useMemo(() => {
    const set = new Set<string>();
    for (const m of allMachines) {
      if (!m.isFavorite) continue;
      const key = normalizeCompareKey(m.name);
      if (key) set.add(key);
    }
    return set;
  }, [allMachines]);

  const favoriteBreakdownKeys = useMemo(() => {
    const set = new Set<string>();
    for (const item of rawMachineBreakdown) {
      if (favoriteMachineNameKeys.has(normalizeCompareKey(item.label))) {
        set.add(item.key);
      }
    }
    return set;
  }, [rawMachineBreakdown, favoriteMachineNameKeys]);

  const machineBreakdown = useMemo(() => {
    const base = favoriteMachinesOnly
      ? rawMachineBreakdown.filter((item) => favoriteBreakdownKeys.has(item.key))
      : rawMachineBreakdown;
    return [...base].sort((a, b) =>
      sortKey === 'profit_desc'
        ? b.profit - a.profit || b.count - a.count
        : sortKey === 'profit_asc'
          ? a.profit - b.profit || b.count - a.count
          : b.count - a.count || b.profit - a.profit
    );
  }, [rawMachineBreakdown, sortKey, favoriteMachinesOnly, favoriteBreakdownKeys]);

  const favoriteMachineSummary = useMemo(() => {
    if (!favoriteMachinesOnly) return null;
    let count = 0;
    let wins = 0;
    let losses = 0;
    let profit = 0;
    for (const item of machineBreakdown) {
      count += item.count;
      wins += item.wins;
      losses += item.losses;
      profit += item.profit;
    }
    const winRate = count > 0 ? Math.round((wins / count) * 100) : 0;
    return { count, wins, losses, winRate, profit };
  }, [favoriteMachinesOnly, machineBreakdown]);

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
    () => buildBreakdownRankings(rawHallBreakdown),
    [rawHallBreakdown]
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
        onOpenShare={() => setShareOpen(true)}
      />

      <div className="lg:mx-auto lg:w-full lg:max-w-[1360px] lg:space-y-5 lg:px-6 lg:py-5">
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
          <div className="ui-segment-track grid shrink-0 grid-cols-2 rounded-[7px] border border-control-border bg-obsidian p-0.5">
            <button
              type="button"
              onClick={() => setChartMode('slump')}
              className={`hit-44 h-7 rounded-[5px] px-2.5 text-[11px] font-semibold transition-colors ${
                chartMode === 'slump'
                  ? isRefined
                    ? 'bg-panel text-chalk shadow-xs'
                    : 'bg-panel text-brass shadow-xs'
                  : 'text-pewter'
              }`}
            >
              累計推移
            </button>
            <button
              type="button"
              onClick={() => setChartMode('bar')}
              className={`hit-44 h-7 rounded-[5px] px-2.5 text-[11px] font-semibold transition-colors ${
                chartMode === 'bar'
                  ? isRefined
                    ? 'bg-panel text-chalk shadow-xs'
                    : 'bg-panel text-brass shadow-xs'
                  : 'text-pewter'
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
                className={`hit-44 inline-flex h-7 items-center gap-1 rounded-[5px] border px-2 text-[11px] font-semibold transition-colors ${
                  compareOverlay
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-control-border bg-obsidian text-pewter'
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
                className={`hit-44 inline-flex h-7 items-center gap-1 rounded-[5px] border px-2 text-[11px] font-semibold transition-colors ${
                  barCumOverlay
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-control-border bg-obsidian text-pewter'
                }`}
              >
                <TrendingUp className="h-3 w-3" />
                <span>累計線</span>
              </button>
            )}
          </>
        }
        chartContent={
          sessionsLoading ? (
            <div
              className="h-[210px] border-y border-hairline bg-obsidian lg:h-[360px]"
              aria-hidden="true"
            />
          ) : (
            <AnalyticsChartBody
              chartMode={chartMode}
              scope={scope}
              profitBasis={profitBasis}
              cumulativePoints={cumulativePoints}
              dailyBuckets={dailyBuckets}
              monthlyBuckets={monthlyBuckets}
              compareOverlay={compareOverlay}
              hasGroupAdjustment={summary.hasGroupAdjustment}
              compareLabel={compareLabel}
              barCumOverlay={barCumOverlay}
              onJumpToMonth={handleJumpToMonth}
            />
          )
        }
      />

      {/* 内訳分析セクション（左右スワイプでサブタブ含む全7画面を切替） */}
      <section
        {...breakdownSwipe.handlers}
        className={
          isRefined
            ? 'mx-3 mt-4 overflow-x-clip lg:mx-0 lg:mt-0'
            : 'mt-4 overflow-x-clip lg:mt-0 lg:overflow-hidden lg:rounded-[10px] lg:border lg:border-hairline lg:bg-obsidian'
        }
      >
        <div
          style={{
            transform: breakdownSwipe.dragOffset
              ? `translateX(${breakdownSwipe.dragOffset}px)`
              : undefined,
            transition: breakdownSwipe.isSwiping ? 'none' : 'transform 160ms ease-out',
          }}
        >
        <div
          className={`flex items-center justify-between pb-2 ${
            isRefined ? 'px-1' : 'px-4 lg:bg-panel/60 lg:py-2.5'
          }`}
        >
          <h2 className="text-[13px] font-semibold text-chalk">
            内訳データ
            {(activeBreakdownView === 'machine' ||
              activeBreakdownView === 'hall' ||
              activeBreakdownView === 'ranking') && (
              <span className="ml-1.5 text-[11px] font-normal text-pewter">（タップで詳細）</span>
            )}
            {activeBreakdownView === 'period' && scope === 'month' && onJumpToDate && (
              <span className="ml-1.5 text-[11px] font-normal text-pewter">（タップで当日へ）</span>
            )}
            {activeBreakdownView === 'period' && scope !== 'month' && (
              <span className="ml-1.5 text-[11px] font-normal text-pewter">（タップで月別へ）</span>
            )}
          </h2>
          {(activeBreakdownView === 'machine' || activeBreakdownView === 'hall') && (
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setSortKey('profit_desc')}
                className={`hit-44 h-7 rounded-[5px] border px-2 text-[11px] font-medium ${
                  sortKey === 'profit_desc'
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-control-border bg-panel text-pewter'
                }`}
              >
                勝ち額順
              </button>
              <button
                type="button"
                onClick={() => setSortKey('profit_asc')}
                className={`hit-44 h-7 rounded-[5px] border px-2 text-[11px] font-medium ${
                  sortKey === 'profit_asc'
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-control-border bg-panel text-pewter'
                }`}
              >
                負け額順
              </button>
              <button
                type="button"
                onClick={() => setSortKey('count')}
                className={`hit-44 h-7 rounded-[5px] border px-2 text-[11px] font-medium ${
                  sortKey === 'count'
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-control-border bg-panel text-pewter'
                }`}
              >
                稼働順
              </button>
            </div>
          )}
        </div>

        {/* 4大タブ（推移 / 機種・店舗 / ランキング・傾向 / ノリ打ち） */}
        {isRefined ? (
          <div className="ui-segment-track mb-2.5 grid grid-cols-4">
            {(
              [
                ['timeline', '推移'],
                ['entity', '機種・店舗'],
                ['insights', 'ランク・傾向'],
                ['group', 'ノリ打ち'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setBreakdownGroup(key)}
                className={`h-8 whitespace-nowrap px-1.5 text-[12px] font-semibold ${
                  breakdownGroup === key ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-4 border-y border-hairline bg-panel">
            {(
              [
                ['timeline', '推移'],
                ['entity', '機種・店舗'],
                ['insights', 'ランク・傾向'],
                ['group', 'ノリ打ち'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setBreakdownGroup(key)}
                className={`h-10 whitespace-nowrap px-1.5 text-[12px] font-semibold transition-colors ${
                  breakdownGroup === key
                    ? 'border-b-2 border-brass text-chalk'
                    : 'text-pewter active:text-chalk'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div
          className={
            isRefined
              ? 'overflow-hidden rounded-[20px] bg-panel shadow-[var(--ios-card-shadow)]'
              : ''
          }
        >

        {/* サブ切替バー（グループ内の切替） */}
        {breakdownGroup === 'timeline' && (
          <div className="flex items-center gap-1.5 border-b border-hairline bg-obsidian/70 px-4 py-2">
            {(
              [
                ['period', scope === 'month' ? '日別推移' : '月別推移'],
                ['weekday', '曜日別'],
              ] as const
            ).map(([subKey, subLabel]) => (
              <button
                key={subKey}
                type="button"
                onClick={() => setTimelineSubTab(subKey)}
                className={`h-7 rounded-[6px] border px-3 text-[11.5px] font-semibold transition-colors ${
                  timelineSubTab === subKey
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-panel text-pewter active:text-chalk'
                }`}
              >
                {subLabel}
              </button>
            ))}
          </div>
        )}

        {breakdownGroup === 'entity' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-obsidian/70 px-4 py-2">
            <div className="flex items-center gap-1.5">
              {(
                [
                  ['machine', '機種別'],
                  ['hall', '店舗別'],
                ] as const
              ).map(([subKey, subLabel]) => (
                <button
                  key={subKey}
                  type="button"
                  onClick={() => setEntitySubTab(subKey)}
                  className={`h-7 rounded-[6px] border px-3 text-[11.5px] font-semibold transition-colors ${
                    entitySubTab === subKey
                      ? 'border-brass bg-brass/15 text-brass'
                      : 'border-hairline bg-panel text-pewter active:text-chalk'
                  }`}
                >
                  {subLabel}
                </button>
              ))}
            </div>

            {entitySubTab === 'machine' && (
              <button
                type="button"
                onClick={() => setFavoriteMachinesOnly((v) => !v)}
                className={`inline-flex h-7 items-center gap-1 rounded-[6px] border px-2.5 text-[11px] font-semibold transition-colors ${
                  favoriteMachinesOnly
                    ? 'favorite-machine-chip text-brass'
                    : 'border-hairline bg-panel text-pewter active:text-chalk'
                }`}
              >
                <FavoriteStar
                  active={favoriteMachinesOnly}
                  size="sm"
                  tone="filter"
                />
                <span>お気に入りのみ</span>
              </button>
            )}
          </div>
        )}

        {breakdownGroup === 'insights' && (
          <div className="flex items-center gap-1.5 border-b border-hairline bg-obsidian/70 px-4 py-2">
            {(
              [
                ['ranking', '収支ランキング'],
                ['trends', '立ち回り傾向'],
              ] as const
            ).map(([subKey, subLabel]) => (
              <button
                key={subKey}
                type="button"
                onClick={() => setInsightsSubTab(subKey)}
                className={`h-7 rounded-[6px] border px-3 text-[11.5px] font-semibold transition-colors ${
                  insightsSubTab === subKey
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-panel text-pewter active:text-chalk'
                }`}
              >
                {subLabel}
              </button>
            ))}
          </div>
        )}

        {activeBreakdownView === 'period' &&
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
        {activeBreakdownView === 'ranking' && (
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
        {activeBreakdownView === 'machine' && (
          <>
            {favoriteMachineSummary && favoriteMachineSummary.count > 0 && (
              <div className="flex items-center justify-between gap-3 border-b border-brass/35 bg-brass/10 px-4 py-2.5 lg:px-5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[12px] font-bold text-brass">
                    <FavoriteStar size="md" />
                    <span>お気に入り台 合計</span>
                  </div>
                  <div className="mt-0.5 font-num text-[11.5px] text-pewter">
                    {favoriteMachineSummary.count}台（{favoriteMachineSummary.wins}勝
                    {favoriteMachineSummary.losses}敗 / 勝率{favoriteMachineSummary.winRate}%）
                  </div>
                </div>
                <AmountText
                  amount={favoriteMachineSummary.profit}
                  className="shrink-0 text-[18px] font-bold"
                />
              </div>
            )}
            <BreakdownList
              items={machineBreakdown}
              emptyLabel={
                favoriteMachinesOnly
                  ? 'この期間のお気に入り台の稼働データはありません'
                  : 'この期間の機種別データはありません'
              }
              unitLabel="台"
              favoriteKeys={favoriteBreakdownKeys}
              onSelectItem={(item) => handleOpenDrilldown('machine', item)}
            />
          </>
        )}
        {activeBreakdownView === 'hall' && (
          <BreakdownList
            items={hallBreakdown}
            emptyLabel="この期間の店舗別データはありません"
            unitLabel="台"
            onSelectItem={(item) => handleOpenDrilldown('hall', item)}
          />
        )}
        {activeBreakdownView === 'weekday' && (
          <BreakdownList
            items={weekdayBreakdown}
            emptyLabel="この期間の曜日別データはありません"
            unitLabel="日"
            showZeroRows
          />
        )}
        {activeBreakdownView === 'trends' && (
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
        {activeBreakdownView === 'group' && <GroupAffinityPanel affinity={groupAffinity} />}
        </div>
        </div>
      </section>
      </div>

      <AnalyticsSheets
        pickerTarget={pickerTarget}
        onClosePicker={() => setPickerTarget(null)}
        normalizedStartKey={normalizedStartKey}
        normalizedEndKey={normalizedEndKey}
        selectedMonthKey={selectedMonthKey}
        selectedYear={selectedYear}
        scope={scope}
        scopeTitle={scopeTitle}
        basisLabel={basisLabel}
        profitBasis={profitBasis}
        styleFilter={styleFilter}
        allSessions={allSessions}
        allSettlements={allSettlements}
        onSelectPickerMonth={handlePickerSelect}
        drilldown={drilldown}
        drilldownStat={drilldownStat}
        drilldownSessions={drilldownSessions}
        onCloseDrilldown={() => setDrilldown(null)}
        onRenamedDrilldown={(nextLabel) =>
          setDrilldown((prev) => (prev ? { ...prev, label: nextLabel } : null))
        }
        searchOpen={searchOpen}
        onCloseSearch={() => setSearchOpen(false)}
        selectedSession={selectedSession}
        onSelectSessionId={setSelectedSessionId}
        shareOpen={shareOpen}
        onCloseShare={() => setShareOpen(false)}
        summary={summary}
        cumulativePoints={cumulativePoints}
        rawMachineBreakdown={rawMachineBreakdown}
        onNotify={onNotify}
      />
    </div>
  );
}
