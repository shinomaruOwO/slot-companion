import { getCatalogCategoryGroup } from '../../../db/catalogCategories';
import { normalizeCompareKey } from '../../../db/normalize';
import type { MachineCategory, SessionRecord } from '../../../db/types';
import {
  calcSessionEffectiveMetrics,
  type EffectiveDayResult,
} from '../../session/calculations';
import { getDayMetricsForBasis, getSessionPersonalProfit } from './summary';
import type { BreakdownItem, BreakdownMediaFilter, ProfitBasis } from './types';

const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'] as const;

function buildBreakdown(
  sessions: SessionRecord[],
  keyFn: (s: SessionRecord) => string,
  basis: ProfitBasis = 'personal',
  useEffectiveSessionInvestment = false
): BreakdownItem[] {
  const map = new Map<string, BreakdownItem>();

  for (const s of sessions) {
    const label = keyFn(s).trim() || '未設定';
    let item = map.get(label);
    if (!item) {
      item = {
        key: label,
        label,
        profit: 0,
        investment: 0,
        recovery: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        count: 0,
        winRate: 0,
        avgProfit: 0,
        returnRate: null,
      };
      map.set(label, item);
    }
    const sp = basis === 'personal' ? getSessionPersonalProfit(s) : s.netProfit;
    item.profit += sp;
    if (useEffectiveSessionInvestment) {
      const m = calcSessionEffectiveMetrics(s, sp);
      item.investment += m.effectiveInvestment;
      item.recovery += m.effectiveRecovery;
    } else {
      item.investment += s.myInvestment;
      item.recovery += s.myInvestment + sp;
    }
    item.count += 1;
    if (sp > 0) item.wins += 1;
    else if (sp < 0) item.losses += 1;
    else item.draws += 1;
  }

  const list = Array.from(map.values());
  for (const item of list) {
    item.winRate = item.count > 0 ? Math.round((item.wins / item.count) * 100) : 0;
    item.avgProfit = item.count > 0 ? Math.round(item.profit / item.count) : 0;
    item.returnRate =
      item.investment > 0 ? Math.round((item.recovery / item.investment) * 1000) / 10 : null;
  }
  return list;
}

export function buildMachineBreakdown(
  sessions: SessionRecord[],
  basis: ProfitBasis = 'personal'
): BreakdownItem[] {
  return buildBreakdown(sessions, (s) => s.machineName, basis, true);
}

export function buildHallBreakdown(
  sessions: SessionRecord[],
  basis: ProfitBasis = 'personal'
): BreakdownItem[] {
  return buildBreakdown(sessions, (s) => s.hallSnapshot.name || '店舗未設定', basis, false);
}

export function buildWeekdayBreakdownFromDays(
  days: EffectiveDayResult[],
  basis: ProfitBasis = 'personal'
): BreakdownItem[] {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const buckets = new Map<number, BreakdownItem>();
  for (const dow of order) {
    buckets.set(dow, {
      key: String(dow),
      label: `${WEEKDAY_LABELS[dow]}曜`,
      profit: 0,
      investment: 0,
      recovery: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      count: 0,
      winRate: 0,
      avgProfit: 0,
      returnRate: null,
    });
  }

  for (const d of days) {
    const [y, m, day] = d.dateKey.split('-').map(Number);
    if (!y || !m || !day) continue;
    const dow = new Date(y, m - 1, day).getDay();
    const item = buckets.get(dow);
    if (!item) continue;
    const metrics = getDayMetricsForBasis(d, basis);
    item.profit += metrics.profit;
    item.investment += metrics.investment;
    item.recovery += metrics.recovery;
    item.count += 1;
    if (metrics.profit > 0) item.wins += 1;
    else if (metrics.profit < 0) item.losses += 1;
    else item.draws += 1;
  }

  return order.flatMap((dow) => {
    const item = buckets.get(dow);
    if (!item) return [];
    item.winRate = item.count > 0 ? Math.round((item.wins / item.count) * 100) : 0;
    item.avgProfit = item.count > 0 ? Math.round(item.profit / item.count) : 0;
    item.returnRate =
      item.investment > 0 ? Math.round((item.recovery / item.investment) * 1000) / 10 : null;
    return [item];
  });
}

export function resolveSessionMediaKind(
  session: Pick<SessionRecord, 'machineCategory' | 'machineName'>,
  machineCategoryByName?: ReadonlyMap<string, MachineCategory>
): 'slot' | 'pachinko' {
  const category =
    session.machineCategory ??
    machineCategoryByName?.get(normalizeCompareKey(session.machineName));
  if (!category) return 'slot';
  return getCatalogCategoryGroup(category) === 'pachinko' ? 'pachinko' : 'slot';
}

export function filterSessionsByMediaKind(
  sessions: readonly SessionRecord[],
  mediaFilter: BreakdownMediaFilter,
  machineCategoryByName?: ReadonlyMap<string, MachineCategory>
): SessionRecord[] {
  if (mediaFilter === 'all') return [...sessions];
  return sessions.filter(
    (s) => resolveSessionMediaKind(s, machineCategoryByName) === mediaFilter
  );
}
