import type { DayGroupSettlement, SessionRecord } from '../../../db/types';
import { getMonthPrefix } from '../../session/calculations';
import type { AnalyticsScopeParams } from './types';

export function parseMonthKey(monthKey: string): { year: number; month: number } {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number.parseInt(yStr ?? '', 10);
  const m = Number.parseInt(mStr ?? '', 10);
  const now = new Date();
  return {
    year: Number.isFinite(y) && y > 1990 && y < 2200 ? y : now.getFullYear(),
    month: Number.isFinite(m) && m >= 1 && m <= 12 ? m : now.getMonth() + 1,
  };
}

export function formatMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const { year, month } = parseMonthKey(monthKey);
  const d = new Date(year, month - 1 + deltaMonths, 1);
  return getMonthPrefix(d.getFullYear(), d.getMonth());
}

export function normalizeMonthRange(startKey: string, endKey: string): [string, string] {
  return startKey <= endKey ? [startKey, endKey] : [endKey, startKey];
}

export function enumerateMonthKeys(startKey: string, endKey: string, maxMonths = 120): string[] {
  const [fromKey, toKey] = normalizeMonthRange(startKey, endKey);
  const from = parseMonthKey(fromKey);
  const to = parseMonthKey(toKey);
  const list: string[] = [];
  let y = from.year;
  let m = from.month;
  while ((y < to.year || (y === to.year && m <= to.month)) && list.length < maxMonths) {
    list.push(formatMonthKey(y, m));
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return list;
}

export function formatMonthLabelJa(monthKey: string): string {
  const { year, month } = parseMonthKey(monthKey);
  return `${year}年${month}月`;
}

export function formatScopeTitle(params: AnalyticsScopeParams): string {
  if (params.scope === 'month') {
    return formatMonthLabelJa(params.selectedMonthKey);
  }
  if (params.scope === 'range') {
    const [fromKey, toKey] = normalizeMonthRange(
      params.rangeStartMonthKey,
      params.rangeEndMonthKey
    );
    const from = parseMonthKey(fromKey);
    const to = parseMonthKey(toKey);
    if (fromKey === toKey) {
      return `${from.year}年${from.month}月`;
    }
    if (from.year === to.year) {
      return `${from.year}年${from.month}月〜${to.month}月`;
    }
    return `${from.year}年${from.month}月〜${to.year}年${to.month}月`;
  }
  if (params.scope === 'year') {
    return `${params.selectedYear}年`;
  }
  return '全期間';
}

export function getAvailableYears(
  sessions: SessionRecord[],
  settlements: DayGroupSettlement[],
  currentYear: number
): number[] {
  const years = new Set<number>([currentYear]);
  for (const s of sessions) {
    if (s.status !== 'completed') continue;
    const y = Number.parseInt(s.dateKey.slice(0, 4), 10);
    if (!Number.isNaN(y) && y > 1990 && y < 2200) years.add(y);
  }
  for (const st of settlements) {
    const y = Number.parseInt(st.dateKey.slice(0, 4), 10);
    if (!Number.isNaN(y) && y > 1990 && y < 2200) years.add(y);
  }
  return Array.from(years).sort((a, b) => b - a);
}

export function getScopeDatePredicate(params: AnalyticsScopeParams): (dateKey: string) => boolean {
  if (params.scope === 'all') return () => true;
  if (params.scope === 'year') {
    const prefix = `${params.selectedYear}-`;
    return (dateKey) => dateKey.startsWith(prefix);
  }
  if (params.scope === 'month') {
    const prefix = `${params.selectedMonthKey}-`;
    return (dateKey) => dateKey.startsWith(prefix);
  }
  const [fromKey, toKey] = normalizeMonthRange(
    params.rangeStartMonthKey,
    params.rangeEndMonthKey
  );
  const startDate = `${fromKey}-01`;
  const endDate = `${toKey}-31`;
  return (dateKey) => dateKey >= startDate && dateKey <= endDate;
}

export function formatAxisYen(amount: number): string {
  if (amount === 0) return '0';
  const sign = amount > 0 ? '+' : '-';
  const abs = Math.abs(amount);
  if (abs >= 10000) {
    const man = abs / 10000;
    const text = Number.isInteger(man) ? String(man) : man.toFixed(1).replace(/\.0$/, '');
    return `${sign}${text}万`;
  }
  if (abs >= 1000) {
    const k = abs / 1000;
    const text = Number.isInteger(k) ? String(k) : k.toFixed(1).replace(/\.0$/, '');
    return `${sign}${text}k`;
  }
  return `${sign}${Math.round(abs)}`;
}
