import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { normalizeCompareKey } from '../../db/normalize';
import {
  fetchHallCatalog,
  getCachedHallCatalog,
  isHallNameUnlinked,
  type CatalogHallEntry,
} from '../../db/hallCatalog';
import {
  fetchMachineCatalog,
  getCachedMachineCatalog,
  isMachineNameUnlinked,
  type CatalogMachineEntry,
} from '../../db/presetCatalog';
import type { MachineCategory } from '../../db/types';
import { useActiveLiveQuery } from '../../hooks/useActiveLiveQuery';
import { buildAnalyticsHeadlineInsight } from '../../domain/analyticsInsight';
import { buildMachineTierMapFromMachines } from '../mylist/tierMeta';
import { groupSessionsByEffectiveDay } from '../session/calculations';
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
  filterSessionsByMediaKind,
  flattenPlaySessions,
  formatScopeTitle,
  getAvailableYears,
  isMachineNameSet,
  normalizeMonthRange,
  type AnalyticsScope,
  type AnalyticsScopeParams,
  type BreakdownMediaFilter,
  type PlayStyleFilter,
  type ProfitBasis,
} from './analytics';
import type { DrilldownTarget } from './BreakdownDrilldownSheet';

export type SortKey = 'profit_desc' | 'profit_asc' | 'count';

interface UseAnalyticsDataParams {
  isActive: boolean;
  currentYear: number;
  scope: AnalyticsScope;
  selectedMonthKey: string;
  rangeStartMonthKey: string;
  rangeEndMonthKey: string;
  selectedYear: number;
  profitBasis: ProfitBasis;
  styleFilter: PlayStyleFilter;
  compareOverlay: boolean;
  sortKey: SortKey;
  favoriteMachinesOnly: boolean;
  breakdownMediaFilter: BreakdownMediaFilter;
  drilldown: DrilldownTarget | null;
  selectedSessionId: string | null;
}

export function useAnalyticsData({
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
}: UseAnalyticsDataParams) {
  const rawSessions = useActiveLiveQuery(() => db.sessions.toArray(), [], isActive);
  const sessionsLoading = rawSessions === undefined;
  const allSessions = rawSessions ?? [];
  const allSettlements =
    useActiveLiveQuery(() => db.dayGroupSettlements.toArray(), [], isActive) ?? [];
  const allMembers = useActiveLiveQuery(() => db.members.toArray(), [], isActive) ?? [];
  const allMachines = useActiveLiveQuery(() => db.machines.toArray(), [], isActive) ?? [];
  const machineTierByKey = useMemo(
    () => buildMachineTierMapFromMachines(allMachines, normalizeCompareKey),
    [allMachines]
  );

  const [catalogEntries, setCatalogEntries] = useState<CatalogMachineEntry[] | null>(
    () => getCachedMachineCatalog()?.machines ?? null
  );
  const [hallCatalogEntries, setHallCatalogEntries] = useState<CatalogHallEntry[] | null>(
    () => getCachedHallCatalog()?.halls ?? null
  );

  const selectedSession =
    useLiveQuery(
      () => (selectedSessionId ? db.sessions.get(selectedSessionId) : undefined),
      [selectedSessionId]
    ) ?? null;

  useEffect(() => {
    if (!isActive) return;
    let cancelled = false;
    if (catalogEntries === null) {
      void fetchMachineCatalog(false)
        .then((payload) => {
          if (!cancelled) setCatalogEntries(payload.machines);
        })
        .catch(() => {
          // カタログ未読込時は未連携判定を保留
        });
    }
    if (hallCatalogEntries === null) {
      void fetchHallCatalog(false)
        .then((payload) => {
          if (!cancelled) setHallCatalogEntries(payload.halls);
        })
        .catch(() => {
          // 店舗カタログ未読込時は未連携判定を保留
        });
    }
    return () => {
      cancelled = true;
    };
  }, [isActive, catalogEntries, hallCatalogEntries]);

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
    () => filterEffectiveDays(allSessions, allSettlements, scopeParams, styleFilter, profitBasis),
    [allSessions, allSettlements, scopeParams, styleFilter, profitBasis]
  );

  const filteredPlaySessions = useMemo(
    () => flattenPlaySessions(filteredDays),
    [filteredDays]
  );

  const machineCategoryByName = useMemo(() => {
    const map = new Map<string, MachineCategory>();
    for (const entry of catalogEntries ?? []) {
      const key = normalizeCompareKey(entry.name);
      if (key && !map.has(key)) map.set(key, entry.category);
    }
    for (const m of allMachines) {
      if (!m.category) continue;
      const key = normalizeCompareKey(m.name);
      if (key) map.set(key, m.category);
    }
    return map;
  }, [catalogEntries, allMachines]);

  const breakdownPlaySessions = useMemo(
    () =>
      filterSessionsByMediaKind(
        filteredPlaySessions,
        breakdownMediaFilter,
        machineCategoryByName
      ),
    [filteredPlaySessions, breakdownMediaFilter, machineCategoryByName]
  );

  const breakdownDays = useMemo(() => {
    if (breakdownMediaFilter === 'all') return filteredDays;
    return groupSessionsByEffectiveDay(breakdownPlaySessions, []);
  }, [breakdownMediaFilter, filteredDays, breakdownPlaySessions]);

  const breakdownBasis: ProfitBasis =
    breakdownMediaFilter === 'all' ? profitBasis : 'personal';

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

  const breakdownMonthlyBuckets = useMemo(
    () =>
      breakdownMediaFilter === 'all'
        ? monthlyBuckets
        : buildMonthlyBucketsFromDays(breakdownDays, scopeParams, breakdownBasis),
    [breakdownMediaFilter, monthlyBuckets, breakdownDays, scopeParams, breakdownBasis]
  );

  const breakdownDailyBuckets = useMemo(
    () =>
      breakdownMediaFilter === 'all'
        ? dailyBuckets
        : buildDailyBucketsFromDays(breakdownDays, breakdownBasis),
    [breakdownMediaFilter, dailyBuckets, breakdownDays, breakdownBasis]
  );

  const rawMachineBreakdown = useMemo(
    () => buildMachineBreakdown(breakdownPlaySessions, breakdownBasis),
    [breakdownPlaySessions, breakdownBasis]
  );

  const rawHallBreakdown = useMemo(
    () => buildHallBreakdown(breakdownPlaySessions, breakdownBasis),
    [breakdownPlaySessions, breakdownBasis]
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
    () => breakdownPlaySessions.filter((s) => isMachineNameSet(s.machineName)),
    [breakdownPlaySessions]
  );

  const sessionRankings = useMemo(
    () => buildSessionProfitRankings(rankingPlaySessions, breakdownBasis),
    [rankingPlaySessions, breakdownBasis]
  );

  const dayRankings = useMemo(
    () => buildDayProfitRankings(breakdownDays, breakdownBasis),
    [breakdownDays, breakdownBasis]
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
    () => buildWeekdayBreakdownFromDays(breakdownDays, breakdownBasis),
    [breakdownDays, breakdownBasis]
  );

  const bestWorst = useMemo(
    () => calcBestWorstRecords(breakdownDays, breakdownPlaySessions, breakdownBasis),
    [breakdownDays, breakdownPlaySessions, breakdownBasis]
  );

  const streaks = useMemo(
    () => calcStreakAndDrawdown(breakdownDays, breakdownPlaySessions, breakdownBasis),
    [breakdownDays, breakdownPlaySessions, breakdownBasis]
  );

  const profitDist = useMemo(
    () => buildProfitDistribution(breakdownPlaySessions, breakdownBasis),
    [breakdownPlaySessions, breakdownBasis]
  );

  const investmentBands = useMemo(
    () => buildInvestmentBandStats(breakdownPlaySessions, breakdownBasis),
    [breakdownPlaySessions, breakdownBasis]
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
    return breakdownPlaySessions
      .filter((s) =>
        drilldown.kind === 'machine'
          ? (s.machineName.trim() || '未設定') === drilldown.label
          : (s.hallSnapshot.name.trim() || '店舗未設定') === drilldown.label
      )
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey) || b.startedAt - a.startedAt);
  }, [drilldown, breakdownPlaySessions]);

  const drilldownStat = useMemo(() => {
    if (!drilldown) return null;
    const list = drilldown.kind === 'machine' ? machineBreakdown : hallBreakdown;
    return list.find((i) => i.label === drilldown.label) ?? null;
  }, [drilldown, machineBreakdown, hallBreakdown]);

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

  const unlinkedHallKeys = useMemo(() => {
    const set = new Set<string>();
    if (!hallCatalogEntries || hallCatalogEntries.length === 0) return set;
    for (const item of rawHallBreakdown) {
      if (isHallNameUnlinked(item.label, hallCatalogEntries)) {
        set.add(item.key);
      }
    }
    return set;
  }, [rawHallBreakdown, hallCatalogEntries]);

  const visibleUnlinkedHallCount = useMemo(
    () => hallBreakdown.filter((item) => unlinkedHallKeys.has(item.key)).length,
    [hallBreakdown, unlinkedHallKeys]
  );

  const drilldownIsUnlinkedHall = useMemo(() => {
    if (drilldown?.kind !== 'hall' || !hallCatalogEntries) return false;
    return isHallNameUnlinked(drilldown.label, hallCatalogEntries);
  }, [drilldown, hallCatalogEntries]);

  const hasPachinkoSessions = useMemo(() => {
    const completed = allSessions.filter((s) => s.status === 'completed');
    return filterSessionsByMediaKind(completed, 'pachinko', machineCategoryByName).length > 0;
  }, [allSessions, machineCategoryByName]);

  const hasGroupData = useMemo(
    () =>
      allSessions.some((s) => s.playStyle === 'group') ||
      allSettlements.length > 0 ||
      allMembers.length > 0,
    [allSessions, allSettlements, allMembers]
  );

  const headlineInsight = useMemo(
    () =>
      buildAnalyticsHeadlineInsight({
        machineBreakdown: rawMachineBreakdown,
        hallBreakdown,
        activeDays: summary.activeDays,
        totalProfit: summary.totalProfit,
      }),
    [rawMachineBreakdown, hallBreakdown, summary.activeDays, summary.totalProfit]
  );

  return {
    sessionsLoading,
    allSessions,
    allSettlements,
    memberCount: allMembers.length,
    hasPachinkoSessions,
    hasGroupData,
    headlineInsight,
    selectedSession,
    minYear,
    maxYear,
    normalizedStartKey,
    normalizedEndKey,
    scopeTitle,
    filteredPlaySessions,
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
  };
}
