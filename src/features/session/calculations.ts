import type { GroupMemberResult, MachinePreset, SessionRecord } from '../../db/types';

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthPrefix(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

export function formatYen(amount: number, options?: { showSign?: boolean }): string {
  const rounded = Math.round(amount);
  const absFormatted = Math.abs(rounded).toLocaleString('ja-JP');
  if (rounded > 0) {
    return options?.showSign ? `+¥${absFormatted}` : `¥${absFormatted}`;
  }
  if (rounded < 0) {
    return `-¥${absFormatted}`;
  }
  return '¥0';
}

export function formatCompactCalendarYen(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded === 0) return '±0';
  const sign = rounded > 0 ? '+' : '-';
  const abs = Math.abs(rounded);
  if (abs >= 1000) {
    const k = abs / 1000;
    const label = Number.isInteger(k) ? String(k) : k.toFixed(1).replace(/\.0$/, '');
    return `${sign}${label}k`;
  }
  return `${sign}${abs}`;
}

export function formatTimeHM(timestamp: number): string {
  const d = new Date(timestamp);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatElapsed(startedAt: number, nowMs: number): string {
  const diffMin = Math.max(0, Math.floor((nowMs - startedAt) / 60000));
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  if (h === 0) return `${m}分`;
  return `${h}時間${String(m).padStart(2, '0')}分`;
}

export function calcDetailedGroupSettlement(
  myInvestment: number,
  myRecovery: number,
  members: GroupMemberResult[]
) {
  const myRawProfit = myRecovery - myInvestment;
  const membersTotal = members.reduce((sum, m) => sum + m.netProfit, 0);
  const groupTotalProfit = myRawProfit + membersTotal;
  const headcount = 1 + members.length;
  const perPersonProfit = Math.round(groupTotalProfit / headcount);
  const myTransferAmount = perPersonProfit - myRawProfit;

  return {
    myRawProfit,
    groupTotalProfit,
    headcount,
    perPersonProfit,
    myTransferAmount,
  };
}

export function calcRoughTotalSettlement(groupTotalProfit: number, headcount: number) {
  const safeCount = Math.max(2, Math.floor(headcount || 2));
  const perPersonProfit = Math.round(groupTotalProfit / safeCount);
  return {
    headcount: safeCount,
    groupTotalProfit,
    perPersonProfit,
  };
}

export interface MonthSummary {
  totalProfit: number;
  totalInvestment: number;
  totalRecovery: number;
  wins: number;
  losses: number;
  draws: number;
  count: number;
  winRate: number;
}

export function calcMonthSummary(sessions: SessionRecord[]): MonthSummary {
  const completed = sessions.filter((s) => s.status === 'completed');
  let totalProfit = 0;
  let totalInvestment = 0;
  let totalRecovery = 0;
  let wins = 0;
  let losses = 0;
  let draws = 0;

  for (const s of completed) {
    totalProfit += s.netProfit;
    totalInvestment += s.myInvestment;
    totalRecovery += s.myInvestment + s.netProfit;
    if (s.netProfit > 0) wins += 1;
    else if (s.netProfit < 0) losses += 1;
    else draws += 1;
  }

  const count = completed.length;
  const winRate = count > 0 ? Math.round((wins / count) * 100) : 0;

  return {
    totalProfit,
    totalInvestment,
    totalRecovery,
    wins,
    losses,
    draws,
    count,
    winRate,
  };
}

export function buildMachineSuggestions(
  sessions: SessionRecord[],
  presets: MachinePreset[] = []
): string[] {
  const orderedPresets: string[] = [];
  const seen = new Set<string>();

  for (const m of presets) {
    const name = m.name.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    orderedPresets.push(name);
  }

  const counts = new Map<string, { count: number; lastAt: number }>();
  for (const s of sessions) {
    const name = s.machineName.trim();
    if (!name || seen.has(name)) continue;
    const prev = counts.get(name);
    if (prev) {
      prev.count += 1;
      prev.lastAt = Math.max(prev.lastAt, s.startedAt);
    } else {
      counts.set(name, { count: 1, lastAt: s.startedAt });
    }
  }

  const fromHistory = Array.from(counts.entries())
    .sort((a, b) => b[1].lastAt - a[1].lastAt || b[1].count - a[1].count)
    .map(([name]) => name);

  return [...orderedPresets, ...fromHistory];
}
