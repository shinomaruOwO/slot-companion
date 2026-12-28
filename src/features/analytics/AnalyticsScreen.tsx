import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, GitCompareArrows, TrendingUp } from 'lucide-react';
import { AmountText } from '../../components/AmountText';
import { FavoriteStar } from '../../components/FavoriteStar';
import { normalizeCompareKey } from '../../db/normalize';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { useTodayDate } from '../../hooks/useTodayDate';
import { ANALYTICS_INITIAL_POLICY } from '../../domain/policies';
import {
  shouldShowAnalyticsGroupControls,
  shouldShowAnalyticsMediaFilter,
} from '../../domain/uxVisibility';
import { getMonthPrefix } from '../session/calculations';
import {
  formatMonthKey,
  shiftMonthKey,
  type AnalyticsScope,
  type BreakdownItem,
  type BreakdownMediaFilter,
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
import {
  AnalyticsBreakdownSubBar,
  AnalyticsBreakdownToolbar,
  type BreakdownGroup,
  type EntitySubTab,
  type InsightsSubTab,
  type TimelineSubTab,
} from './AnalyticsBreakdownToolbar';
import { AnalyticsSheets, type PickerTarget } from './AnalyticsSheets';
import { useAnalyticsData, type SortKey } from './useAnalyticsData';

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

export interface AnalyticsMachineHistoryRequest {
  machineName: string;
  nonce: number;
}

export interface AnalyticsHallHistoryRequest {
  hallName: string;
  nonce: number;
}

interface AnalyticsScreenProps {
  isActive?: boolean;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
  resetToYearNonce?: number;
  machineHistoryRequest?: AnalyticsMachineHistoryRequest | null;
  hallHistoryRequest?: AnalyticsHallHistoryRequest | null;
  onJumpToDate?: (dateKey: string) => void;
}

export function AnalyticsScreen({
  isActive = true,
  onNotify,
  resetToYearNonce = 0,
  machineHistoryRequest = null,
  hallHistoryRequest = null,
  onJumpToDate,
}: AnalyticsScreenProps) {
  const { today: now } = useTodayDate();
  const currentYear = now.getFullYear();
  const currentMonthKey = getMonthPrefix(now.getFullYear(), now.getMonth());

  const [scope, setScope] = useState<AnalyticsScope>(ANALYTICS_INITIAL_POLICY.scope);
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(currentMonthKey);
  const [rangeStartMonthKey, setRangeStartMonthKey] = useState<string>(() =>
    shiftMonthKey(currentMonthKey, -2)
  );
  const [rangeEndMonthKey, setRangeEndMonthKey] = useState<string>(currentMonthKey);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);

  // デフォルトは「精算後（手元収支）」・年別
  const [profitBasis, setProfitBasis] = useState<ProfitBasis>(ANALYTICS_INITIAL_POLICY.profitMode);
  const [styleFilter, setStyleFilter] = useState<PlayStyleFilter>('all');
  const [chartMode, setChartMode] = useState<ChartMode>(ANALYTICS_INITIAL_POLICY.chartMode);
  const [compareOverlay, setCompareOverlay] = useState<boolean>(false);
  const [barCumOverlay, setBarCumOverlay] = useState<boolean>(false);
  const [breakdownGroup, setBreakdownGroup] = useState<BreakdownGroup>('timeline');
  const [timelineSubTab, setTimelineSubTab] = useState<TimelineSubTab>('period');
  const [entitySubTab, setEntitySubTab] = useState<EntitySubTab>('machine');
  const [insightsSubTab, setInsightsSubTab] = useState<InsightsSubTab>('ranking');
  const [sortKey, setSortKey] = useState<SortKey>('profit_desc');
  const [favoriteMachinesOnly, setFavoriteMachinesOnly] = useState(false);
  const [breakdownMediaFilter, setBreakdownMediaFilter] = useState<BreakdownMediaFilter>('all');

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

  const {
    sessionsLoading,
    allSessions,
    allSettlements,
    memberCount,
    hasPachinkoSessions,
    hasGroupData,
    headlineInsight,
    selectedSession,
    minYear,
    maxYear,
    normalizedStartKey,
    normalizedEndKey,
    scopeTitle,
    breakdownPlaySessions,
    summary,
    cumulativePoints,
    monthlyBuckets,
    dailyBuckets,
    breakdownMonthlyBuckets,
    breakdownDailyBuckets,
    rawMachineBreakdown,
    favoriteBreakdownKeys,
    machineBreakdown,
    favoriteMachineSummary,
    hallBreakdown,
    sessionRankings,
    dayRankings,
    machineRankings,
    hallRankings,
    weekdayBreakdown,
    bestWorst,
    streaks,
    profitDist,
    investmentBands,
    groupAffinity,
    drilldownSessions,
    drilldownStat,
    unlinkedMachineKeys,
    visibleUnlinkedCount,
    drilldownIsUnlinked,
    unlinkedHallKeys,
    visibleUnlinkedHallCount,
    drilldownIsUnlinkedHall,
    machineTierByKey,
  } = useAnalyticsData({
    isActive,
    currentYear,
    scope,
    selectedMonthKey,
    rangeStartMonthKey,
    rangeEndMonthKey,
    selectedYear,
    profitBasis,
    styleFilter,
    compareOverlay,
    sortKey,
    favoriteMachinesOnly,
    breakdownMediaFilter,
    drilldown,
    selectedSessionId,
  });

  const applyBreakdownStep = (step: BreakdownViewStep) => {
    setBreakdownGroup(step.group);
    if (step.group === 'timeline') setTimelineSubTab(step.subTab);
    else if (step.group === 'entity') setEntitySubTab(step.subTab);
    else if (step.group === 'insights') setInsightsSubTab(step.subTab);
  };

  const showMediaFilter = shouldShowAnalyticsMediaFilter(hasPachinkoSessions, breakdownMediaFilter);
  const showGroupControls = shouldShowAnalyticsGroupControls({
    hasGroupData,
    memberCount,
    profitBasis,
    styleFilter,
  });
  const showGroupTab = showGroupControls || breakdownGroup === 'group';
  const visibleSteps = showGroupTab
    ? BREAKDOWN_VIEW_ORDER
    : BREAKDOWN_VIEW_ORDER.filter((s) => s.group !== 'group');

  const currentBreakdownStepIndex = visibleSteps.findIndex((step) => {
    if (step.group !== breakdownGroup) return false;
    if (step.group === 'group') return true;
    return step.subTab === activeBreakdownView;
  });

  const breakdownSwipe = useHorizontalSwipe({
    enabled: !pickerTarget && !drilldown && !searchOpen && !shareOpen && !selectedSessionId,
    canSwipeLeft:
      currentBreakdownStepIndex >= 0 && currentBreakdownStepIndex < visibleSteps.length - 1,
    canSwipeRight: currentBreakdownStepIndex > 0,
    onSwipeLeft: () => {
      if (
        currentBreakdownStepIndex >= 0 &&
        currentBreakdownStepIndex < visibleSteps.length - 1
      ) {
        const next = visibleSteps[currentBreakdownStepIndex + 1];
        if (next) applyBreakdownStep(next);
      }
    },
    onSwipeRight: () => {
      if (currentBreakdownStepIndex > 0) {
        const prev = visibleSteps[currentBreakdownStepIndex - 1];
        if (prev) applyBreakdownStep(prev);
      }
    },
  });

  const lastHandledResetRef = useRef(resetToYearNonce);
  const lastHandledMachineReqRef = useRef(0);
  const lastHandledHallReqRef = useRef(0);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!machineHistoryRequest) return;
    if (machineHistoryRequest.nonce === lastHandledMachineReqRef.current) return;
    lastHandledMachineReqRef.current = machineHistoryRequest.nonce;

    const targetName = machineHistoryRequest.machineName.trim();
    if (!targetName) return;

    const targetKey = normalizeCompareKey(targetName);
    const matchedSession = allSessions.find(
      (s) => s.status === 'completed' && normalizeCompareKey(s.machineName) === targetKey
    );
    const resolvedLabel = matchedSession?.machineName.trim() || targetName;

    setScope('all');
    setStyleFilter('all');
    setBreakdownMediaFilter('all');
    setFavoriteMachinesOnly(false);
    setBreakdownGroup('entity');
    setEntitySubTab('machine');
    setPickerTarget(null);
    setSearchOpen(false);
    setShareOpen(false);
    setSelectedSessionId(null);
    setDrilldown({ kind: 'machine', label: resolvedLabel });
    scrollContainerRef.current?.scrollTo({ top: 0 });
  }, [machineHistoryRequest, allSessions]);

  useEffect(() => {
    if (!hallHistoryRequest) return;
    if (hallHistoryRequest.nonce === lastHandledHallReqRef.current) return;
    lastHandledHallReqRef.current = hallHistoryRequest.nonce;

    const targetName = hallHistoryRequest.hallName.trim();
    if (!targetName) return;

    const targetKey = normalizeCompareKey(targetName);
    const matchedSession = allSessions.find(
      (s) => s.status === 'completed' && normalizeCompareKey(s.hallSnapshot?.name) === targetKey
    );
    const resolvedLabel = matchedSession?.hallSnapshot?.name.trim() || targetName;

    setScope('all');
    setStyleFilter('all');
    setBreakdownMediaFilter('all');
    setFavoriteMachinesOnly(false);
    setBreakdownGroup('entity');
    setEntitySubTab('hall');
    setPickerTarget(null);
    setSearchOpen(false);
    setShareOpen(false);
    setSelectedSessionId(null);
    setDrilldown({ kind: 'hall', label: resolvedLabel });
    scrollContainerRef.current?.scrollTo({ top: 0 });
  }, [hallHistoryRequest, allSessions]);

  const hasOverlayOpen = Boolean(
    pickerTarget || drilldown || searchOpen || shareOpen || selectedSessionId
  );
  const resetContextRef = useRef({
    hasOverlayOpen,
    currentYear,
    currentMonthKey,
  });
  resetContextRef.current = {
    hasOverlayOpen,
    currentYear,
    currentMonthKey,
  };

  useEffect(() => {
    if (resetToYearNonce === lastHandledResetRef.current) return;
    lastHandledResetRef.current = resetToYearNonce;
    const ctx = resetContextRef.current;
    if (ctx.hasOverlayOpen) {
      setPickerTarget(null);
      setDrilldown(null);
      setSearchOpen(false);
      setShareOpen(false);
      setSelectedSessionId(null);
      return;
    }
    const el = scrollContainerRef.current;
    if (el && el.scrollTop > 12) {
      const reduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
      return;
    }
    setScope('year');
    setSelectedYear(ctx.currentYear);
    setSelectedMonthKey(ctx.currentMonthKey);
    setChartMode('slump');
    setBreakdownGroup('timeline');
    setTimelineSubTab('period');
    setBreakdownMediaFilter('all');
  }, [resetToYearNonce]);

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
        showGroupFilter={showGroupControls}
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
        headlineInsight={headlineInsight}
        onSelectInsight={(insight) => {
          if (insight.targetKind && insight.targetLabel) {
            setDrilldown({ kind: insight.targetKind, label: insight.targetLabel });
          }
        }}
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
        <AnalyticsBreakdownToolbar
          activeBreakdownView={activeBreakdownView}
          scope={scope}
          hasOnJumpToDate={Boolean(onJumpToDate)}
          breakdownGroup={breakdownGroup}
          onChangeBreakdownGroup={setBreakdownGroup}
          breakdownMediaFilter={breakdownMediaFilter}
          onChangeBreakdownMediaFilter={setBreakdownMediaFilter}
          showMediaFilter={showMediaFilter}
          showGroupTab={showGroupTab}
        />

        <div className="overflow-hidden rounded-[20px] bg-panel shadow-[var(--ios-card-shadow)]">

        <AnalyticsBreakdownSubBar
          breakdownGroup={breakdownGroup}
          scope={scope}
          timelineSubTab={timelineSubTab}
          onChangeTimelineSubTab={setTimelineSubTab}
          entitySubTab={entitySubTab}
          onChangeEntitySubTab={setEntitySubTab}
          insightsSubTab={insightsSubTab}
          onChangeInsightsSubTab={setInsightsSubTab}
          sortKey={sortKey}
          onChangeSortKey={setSortKey}
          favoriteMachinesOnly={favoriteMachinesOnly}
          onToggleFavoriteMachinesOnly={() => setFavoriteMachinesOnly((v) => !v)}
        />

        {activeBreakdownView === 'period' &&
          (scope === 'month' ? (
            <DailyTable
              buckets={[...breakdownDailyBuckets].reverse()}
              onSelectDate={onJumpToDate}
            />
          ) : (
            <MonthlyTable
              buckets={
                scope === 'year' || scope === 'range'
                  ? breakdownMonthlyBuckets
                  : [...breakdownMonthlyBuckets].reverse()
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
            tierByKey={machineTierByKey}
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
              tierByKey={machineTierByKey}
              onSelectItem={(item) => handleOpenDrilldown('machine', item)}
            />
          </>
        )}
        {activeBreakdownView === 'hall' && (
          <>
            {visibleUnlinkedHallCount > 0 && (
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
                    店舗一覧に未連携の店舗が {visibleUnlinkedHallCount}件 あります。
                  </strong>
                  <span className="ml-1 text-pewter">
                    店舗をタップして「この店舗に変更する」から統一できます。
                  </span>
                </span>
              </div>
            )}
            <BreakdownList
              items={hallBreakdown}
              emptyLabel="この期間の店舗別データはありません"
              unitLabel="台"
              unlinkedKeys={unlinkedHallKeys}
              onSelectItem={(item) => handleOpenDrilldown('hall', item)}
            />
          </>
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
            sessionCount={breakdownPlaySessions.length}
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
        drilldownIsUnlinkedHall={drilldownIsUnlinkedHall}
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
