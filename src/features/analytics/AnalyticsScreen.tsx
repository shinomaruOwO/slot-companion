import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, GitCompareArrows, TrendingUp } from 'lucide-react';
import { db } from '../../db/database';
import { normalizeCompareKey } from '../../db/normalize';
import {
  fetchMachineCatalog,
  getCachedMachineCatalog,
  isMachineNameUnlinked,
  type CatalogMachineEntry,
} from '../../db/presetCatalog';
import { AmountText } from '../../components/AmountText';
import { CompactSelect } from '../../components/CompactSelect';
import { FavoriteStar } from '../../components/FavoriteStar';
import { useActiveLiveQuery } from '../../hooks/useActiveLiveQuery';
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
  isActive?: boolean;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
  jumpToMonthRequest?: { monthKey: string; nonce: number } | null;
  resetToYearNonce?: number;
  onJumpToDate?: (dateKey: string) => void;
}

export function AnalyticsScreen({
  isActive = true,
  onNotify,
  jumpToMonthRequest,
  resetToYearNonce = 0,
  onJumpToDate,
}: AnalyticsScreenProps) {
  const { today: now } = useTodayDate();
  const currentYear = now.getFullYear();
  const currentMonthKey = getMonthPrefix(now.getFullYear(), now.getMonth());

  const rawSessions = useActiveLiveQuery(() => db.sessions.toArray(), [], isActive);
  const sessionsLoading = rawSessions === undefined;
  const allSessions = rawSessions ?? [];
  const allSettlements =
    useActiveLiveQuery(() => db.dayGroupSettlements.toArray(), [], isActive) ?? [];
  const allMembers = useActiveLiveQuery(() => db.members.toArray(), [], isActive) ?? [];
  const allMachines = useActiveLiveQuery(() => db.machines.toArray(), [], isActive) ?? [];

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
  const [catalogEntries, setCatalogEntries] = useState<CatalogMachineEntry[] | null>(
    () => getCachedMachineCatalog()?.machines ?? null
  );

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
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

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
    setSelectedMonthKey(currentMonthKey);
    setChartMode('slump');
    setBreakdownGroup('timeline');
    setTimelineSubTab('period');
    setPickerTarget(null);
    setDrilldown(null);
    setSearchOpen(false);
    setShareOpen(false);
    setSelectedSessionId(null);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [resetToYearNonce, currentYear, currentMonthKey]);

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

  useEffect(() => {
    if (
      !isActive ||
      catalogEntries !== null ||
      (activeBreakdownView !== 'machine' && drilldown?.kind !== 'machine')
    ) {
      return;
    }
    let cancelled = false;
    void fetchMachineCatalog(false)
      .then((payload) => {
        if (!cancelled) setCatalogEntries(payload.machines);
      })
      .catch(() => {
        // カタログ未読込時は未連携判定を保留
      });
    return () => {
      cancelled = true;
    };
  }, [isActive, activeBreakdownView, drilldown?.kind, catalogEntries]);

  const unlinkedMachineKeys = useMemo(() => {
    const set = new Set<string>();
    if (!catalogEntries || catalogEntries.length === 0) return set;
    for (const item of rawMachineBreakdown) {
      if (isMachineNameUnlinked(item.label, catalogEntries)) {
        set.add(item.key);
      }
    }
    return set;
  }, [rawMachineBreakdown, catalogEntries]);

  const visibleUnlinkedCount = useMemo(
    () => machineBreakdown.filter((item) => unlinkedMachineKeys.has(item.key)).length,
    [machineBreakdown, unlinkedMachineKeys]
  );

  const drilldownIsUnlinked = useMemo(() => {
    if (drilldown?.kind !== 'machine' || !catalogEntries) return false;
    return isMachineNameUnlinked(drilldown.label, catalogEntries);
  }, [drilldown, catalogEntries]);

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
    <div
      ref={scrollContainerRef}
      className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-28 lg:pb-8"
    >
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
          <div className="ui-segment-track grid shrink-0 grid-cols-2 rounded-[8px] border border-control-border bg-obsidian p-0.5">
            <button
              type="button"
              onClick={() => setChartMode('slump')}
              className={`hit-44 h-9 rounded-[7px] px-3 text-[12px] font-semibold transition-colors ${
                chartMode === 'slump' ? 'bg-panel text-chalk shadow-xs' : 'text-pewter'
              }`}
            >
              累計推移
            </button>
            <button
              type="button"
              onClick={() => setChartMode('bar')}
              className={`hit-44 h-9 rounded-[7px] px-3 text-[12px] font-semibold transition-colors ${
                chartMode === 'bar' ? 'bg-panel text-chalk shadow-xs' : 'text-pewter'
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
                className={`hit-44 inline-flex h-9 items-center gap-1 rounded-[8px] border px-2.5 text-[12px] font-semibold transition-colors ${
                  compareOverlay
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-control-border bg-obsidian text-pewter'
                }`}
              >
                <GitCompareArrows className="h-3.5 w-3.5" />
                <span>{compareLabel}比較</span>
              </button>
            )}
            {chartMode === 'bar' && scope !== 'month' && monthlyBuckets.length >= 2 && (
              <button
                type="button"
                onClick={() => setBarCumOverlay((v) => !v)}
                className={`hit-44 inline-flex h-9 items-center gap-1 rounded-[8px] border px-2.5 text-[12px] font-semibold transition-colors ${
                  barCumOverlay
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-control-border bg-obsidian text-pewter'
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5" />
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
        className="mx-3 mt-4 overflow-x-clip lg:mx-0 lg:mt-0"
      >
        <div
          style={{
            transform: breakdownSwipe.dragOffset
              ? `translateX(${breakdownSwipe.dragOffset}px)`
              : undefined,
            transition: breakdownSwipe.isSwiping ? 'none' : 'transform 160ms ease-out',
          }}
        >
        <div className="flex items-center justify-between px-1 pb-2">
          <h2 className="text-[14px] font-bold text-chalk">
            内訳データ
            {(activeBreakdownView === 'machine' ||
              activeBreakdownView === 'hall' ||
              activeBreakdownView === 'ranking') && (
              <span className="ml-1.5 text-[11.5px] font-normal text-pewter">（タップで詳細）</span>
            )}
            {activeBreakdownView === 'period' && scope === 'month' && onJumpToDate && (
              <span className="ml-1.5 text-[11.5px] font-normal text-pewter">（タップで当日へ）</span>
            )}
            {activeBreakdownView === 'period' && scope !== 'month' && (
              <span className="ml-1.5 text-[11.5px] font-normal text-pewter">（タップで月別へ）</span>
            )}
          </h2>
        </div>

        {/* 4大タブ（推移 / 機種・店舗 / ランキング・傾向 / ノリ打ち） */}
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
              className={`h-10 whitespace-nowrap px-1.5 text-[12.5px] font-bold sm:text-[13px] ${
                breakdownGroup === key ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="overflow-hidden rounded-[20px] bg-panel shadow-[var(--ios-card-shadow)]">

        {/* サブ切替バー（グループ内の切替） */}
        {breakdownGroup === 'timeline' && (
          <div className="grid grid-cols-2 gap-2 border-b border-hairline bg-obsidian/70 p-2.5">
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
                className={`h-10 rounded-[9px] border px-3 text-[13px] font-semibold transition-colors ${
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
          <div className="space-y-2 border-b border-hairline bg-obsidian/70 p-2.5">
            <div className="grid grid-cols-2 gap-2">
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
                  className={`h-10 rounded-[9px] border px-3 text-[13px] font-semibold transition-colors ${
                    entitySubTab === subKey
                      ? 'border-brass bg-brass/15 text-brass'
                      : 'border-hairline bg-panel text-pewter active:text-chalk'
                  }`}
                >
                  {subLabel}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <CompactSelect
                ariaLabel="並び替え順"
                value={sortKey}
                onChange={(val) => setSortKey(val as SortKey)}
                options={[
                  { value: 'profit_desc', label: '勝ち額順' },
                  { value: 'profit_asc', label: '負け額順' },
                  { value: 'count', label: '稼働順' },
                ]}
                className="h-9 min-w-0 flex-1 rounded-[8px] border border-hairline bg-panel px-3 text-chalk"
                textClassName="text-[12.5px] font-semibold"
              />

              {entitySubTab === 'machine' && (
                <button
                  type="button"
                  aria-pressed={favoriteMachinesOnly}
                  onClick={() => setFavoriteMachinesOnly((v) => !v)}
                  className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[8px] border px-3 text-[12px] font-semibold transition-colors ${
                    favoriteMachinesOnly
                      ? 'favorite-machine-chip text-brass'
                      : 'border-hairline bg-panel text-pewter active:text-chalk'
                  }`}
                >
                  <FavoriteStar active={favoriteMachinesOnly} size="sm" tone="filter" />
                  <span>お気に入り</span>
                </button>
              )}
            </div>
          </div>
        )}

        {breakdownGroup === 'insights' && (
          <div className="grid grid-cols-2 gap-2 border-b border-hairline bg-obsidian/70 p-2.5">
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
                className={`h-10 rounded-[9px] border px-3 text-[13px] font-semibold transition-colors ${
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
            {visibleUnlinkedCount > 0 && (
              <div
                className="flex items-start gap-2 border-b px-4 py-2.5 text-[12px] lg:px-5"
                style={{
                  borderColor: 'var(--warn-border)',
                  backgroundColor: 'var(--warn-bg)',
                }}
              >
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  style={{ color: 'var(--warn-text)' }}
                />
                <span className="leading-snug text-chalk">
                  <strong style={{ color: 'var(--warn-text)' }}>
                    機種一覧に未連携の機種が {visibleUnlinkedCount}件 あります。
                  </strong>
                  <span className="ml-1 text-pewter">
                    機種をタップして「この台に変更する」から統一できます。
                  </span>
                </span>
              </div>
            )}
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
              unlinkedKeys={unlinkedMachineKeys}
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
        drilldownIsUnlinked={drilldownIsUnlinked}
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
