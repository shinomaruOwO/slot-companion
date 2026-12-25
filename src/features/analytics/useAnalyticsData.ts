import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { normalizeCompareKey } from '../../db/normalize';
import {
  fetchMachineCatalog,
  getCachedMachineCatalog,
  isMachineNameUnlinked,
  type CatalogMachineEntry,
} from '../../db/presetCatalog';
import { useActiveLiveQuery } from '../../hooks/useActiveLiveQuery';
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
  formatScopeTitle,
  getAvailableYears,
  isMachineNameSet,
  normalizeMonthRange,
  type AnalyticsScope,
  type AnalyticsScopeParams,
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
  activeBreakdownView: string;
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
  activeBreakdownView,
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

  const [catalogEntries, setCatalogEntries] = useState<CatalogMachineEntry[] | null>(
    () => getCachedMachineCatalog()?.machines ?? null
  );

  const selectedSession =
    useLiveQuery(
      () => (selectedSessionId ? db.sessions.get(selectedSessionId) : undefined),
      [selectedSessionId]
    ) ?? null;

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

  return {
    sessionsLoading,
    allSessions,
    allSettlements,
    selectedSession,
    minYear,
    maxYear,
    normalizedStartKey,
    normalizedEndKey,
    scopeTitle,
    filteredPlaySessions,
    summary,
    cumulativePoints,
    monthlyBuckets,
    dailyBuckets,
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
  };
}
