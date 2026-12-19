import type {
  DayGroupSettlement,
  GroupMemberResult,
  MachinePreset,
  SessionRecord,
} from '../../db/types';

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

export function formatMedals(medals: number): string {
  return `${Math.max(0, Math.round(medals)).toLocaleString('ja-JP')}枚`;
}

export interface SameDayInvestmentSummary {
  otherInvestment: number;
  totalInvestment: number;
  otherMachineCount: number;
  currentMachineIndex: number;
}

/**
 * 指定日（dateKey）における他台（完了済み）と現在進行中の台を合算した総投資額・台数を算出する
 */
export function calcSameDayInvestmentSummary(
  dateKey: string,
  allSessions: SessionRecord[],
  activeSession?: SessionRecord | null
): SameDayInvestmentSummary {
  const otherCompleted = allSessions.filter(
    (s) =>
      s.status === 'completed' &&
      s.dateKey === dateKey &&
      s.id !== activeSession?.id &&
      !isLegacyGroupAdjustmentName(s)
  );
  const otherInvestment = otherCompleted.reduce((sum, s) => sum + s.myInvestment, 0);
  const currentInvestment = activeSession ? activeSession.myInvestment : 0;
  return {
    otherInvestment,
    totalInvestment: otherInvestment + currentInvestment,
    otherMachineCount: otherCompleted.length,
    currentMachineIndex: otherCompleted.length + (activeSession ? 1 : 0),
  };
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

export function parseMedalsPerThousandYen(exchangeRateLabel: string): number | null {
  const label = exchangeRateLabel.trim();
  if (!label) return null;
  if (label.includes('等価') && !label.includes('非等価')) {
    const eqLoan = label.match(/(\d+(?:\.\d+)?)\s*枚?\s*貸/);
    if (eqLoan?.[1] !== undefined) {
      const val = Number.parseFloat(eqLoan[1]);
      if (Number.isFinite(val) && val > 0) return val < 20 ? val * 10 : val;
    }
    return 50;
  }

  // 「46枚貸し52枚回収」「46枚貸し 5.2枚交換」「非等価（52枚回収）」など明示的な回収・交換指定を優先
  const explicitExchange =
    label.match(/(\d+(?:\.\d+)?)\s*枚?\s*(?:回収|交換|交)/) ??
    label.match(/(?:回収|交換)\s*[:：]?\s*(\d+(?:\.\d+)?)/);
  if (explicitExchange?.[1] !== undefined) {
    const val = Number.parseFloat(explicitExchange[1]);
    if (Number.isFinite(val) && val > 0) {
      return val < 20 ? val * 10 : val;
    }
  }

  // 100円・1000円などの金額表記を除き、複数数値があれば後側の値（貸し→回収の順を想定）を採用
  const matches = Array.from(label.matchAll(/(\d+(?:\.\d+)?)/g))
    .map((m) => Number.parseFloat(m[1] ?? ''))
    .filter((v) => Number.isFinite(v) && v > 0 && v < 100);
  const val = matches[matches.length - 1];
  if (val === undefined) return null;
  // 5.6枚（100円あたり）や 5.2枚 → 1000円あたり 56枚 / 52枚。46枚 / 50枚 / 52枚 ならそのまま
  return val < 20 ? val * 10 : val;
}

export function convertMedalsToYen(
  medals: number,
  medalsPerThousandYen: number,
  roundUnit: 100 | 500 = 500
): number {
  if (medals <= 0 || medalsPerThousandYen <= 0) return 0;
  const raw = (medals / medalsPerThousandYen) * 1000;
  return Math.floor(raw / roundUnit) * roundUnit;
}

export interface EffectiveDayResult {
  dateKey: string;
  playSessions: SessionRecord[];
  legacyAdjustmentSessions: SessionRecord[];
  daySettlement: DayGroupSettlement | null;
  isGroupDay: boolean;
  rawProfit: number;
  transferAmount: number;
  finalProfit: number;
  totalInvestment: number;
  finalRecovery: number;
  playCount: number;
}

export function isLegacyGroupAdjustmentName(s: SessionRecord): boolean {
  return s.playStyle === 'group' && s.machineName.trim() === 'ノリ打ち精算';
}

export function calcEffectiveDayResult(
  dateKey: string,
  completedDaySessions: SessionRecord[],
  daySettlement: DayGroupSettlement | null | undefined
): EffectiveDayResult {
  const settlement = daySettlement ?? null;

  if (settlement) {
    // 旧台単位ノリ精算が混在していても二重精算にならないよう手元台収支ベースで合算する
    const rawProfit = completedDaySessions.reduce(
      (sum, s) => sum + (s.groupSettlement ? s.myRecovery - s.myInvestment : s.netProfit),
      0
    );
    const totalInvestment = completedDaySessions.reduce((sum, s) => sum + s.myInvestment, 0);

    let finalProfit = settlement.perPersonProfit;
    if (settlement.mode === 'detailed') {
      const membersTotal = settlement.members.reduce((sum, m) => sum + m.netProfit, 0);
      const headcount = 1 + settlement.members.length;
      finalProfit = Math.round((rawProfit + membersTotal) / headcount);
    }
    const transferAmount = finalProfit - rawProfit;

    return {
      dateKey,
      playSessions: completedDaySessions,
      legacyAdjustmentSessions: [],
      daySettlement: settlement,
      isGroupDay: true,
      rawProfit,
      transferAmount,
      finalProfit,
      totalInvestment,
      finalRecovery: totalInvestment + finalProfit,
      playCount: completedDaySessions.length,
    };
  }

  const legacyAdjustments = completedDaySessions.filter(isLegacyGroupAdjustmentName);
  const regularPlays = completedDaySessions.filter((s) => !isLegacyGroupAdjustmentName(s));

  if (regularPlays.length > 0 && legacyAdjustments.length > 0) {
    const rawProfit = regularPlays.reduce((sum, s) => sum + s.netProfit, 0);
    const transferAmount = legacyAdjustments.reduce((sum, s) => sum + s.netProfit, 0);
    const finalProfit = rawProfit + transferAmount;
    const totalInvestment = regularPlays.reduce((sum, s) => sum + s.myInvestment, 0);

    return {
      dateKey,
      playSessions: regularPlays,
      legacyAdjustmentSessions: legacyAdjustments,
      daySettlement: null,
      isGroupDay: true,
      rawProfit,
      transferAmount,
      finalProfit,
      totalInvestment,
      finalRecovery: totalInvestment + finalProfit,
      playCount: regularPlays.length,
    };
  }

  const rawProfit = completedDaySessions.reduce((sum, s) => sum + s.netProfit, 0);
  const totalInvestment = completedDaySessions.reduce((sum, s) => sum + s.myInvestment, 0);
  const isGroupDay = completedDaySessions.some((s) => s.playStyle === 'group');

  return {
    dateKey,
    playSessions: completedDaySessions,
    legacyAdjustmentSessions: [],
    daySettlement: null,
    isGroupDay,
    rawProfit,
    transferAmount: 0,
    finalProfit: rawProfit,
    totalInvestment,
    finalRecovery: totalInvestment + rawProfit,
    playCount: completedDaySessions.length,
  };
}

export function groupSessionsByEffectiveDay(
  sessions: SessionRecord[],
  settlements: DayGroupSettlement[] = []
): EffectiveDayResult[] {
  const byDate = new Map<string, SessionRecord[]>();
  for (const s of sessions) {
    if (s.status !== 'completed') continue;
    const list = byDate.get(s.dateKey);
    if (list) list.push(s);
    else byDate.set(s.dateKey, [s]);
  }

  const settlementByDate = new Map<string, DayGroupSettlement>();
  for (const st of settlements) {
    settlementByDate.set(st.dateKey, st);
  }

  const allDates = new Set<string>([...byDate.keys(), ...settlementByDate.keys()]);
  const results: EffectiveDayResult[] = [];
  for (const dateKey of allDates) {
    const daySessions = byDate.get(dateKey) ?? [];
    const st = settlementByDate.get(dateKey) ?? null;
    if (daySessions.length === 0 && !st) continue;
    results.push(calcEffectiveDayResult(dateKey, daySessions, st));
  }
  return results.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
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
  dayWins: number;
  dayLosses: number;
  dayDraws: number;
  activeDays: number;
  dayWinRate: number;
  totalTransferAmount: number;
}

export function calcMonthSummary(
  sessions: SessionRecord[],
  settlements: DayGroupSettlement[] = []
): MonthSummary {
  const days = groupSessionsByEffectiveDay(sessions, settlements);
  let totalProfit = 0;
  let totalInvestment = 0;
  let totalRecovery = 0;
  let totalTransferAmount = 0;
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let count = 0;
  let dayWins = 0;
  let dayLosses = 0;
  let dayDraws = 0;

  for (const d of days) {
    totalProfit += d.finalProfit;
    totalInvestment += d.totalInvestment;
    totalRecovery += d.finalRecovery;
    totalTransferAmount += d.transferAmount;

    if (d.finalProfit > 0) dayWins += 1;
    else if (d.finalProfit < 0) dayLosses += 1;
    else dayDraws += 1;

    for (const s of d.playSessions) {
      count += 1;
      if (s.netProfit > 0) wins += 1;
      else if (s.netProfit < 0) losses += 1;
      else draws += 1;
    }
  }

  const activeDays = days.length;
  const winRate = count > 0 ? Math.round((wins / count) * 100) : 0;
  const dayWinRate = activeDays > 0 ? Math.round((dayWins / activeDays) * 100) : 0;

  return {
    totalProfit,
    totalInvestment,
    totalRecovery,
    wins,
    losses,
    draws,
    count,
    winRate,
    dayWins,
    dayLosses,
    dayDraws,
    activeDays,
    dayWinRate,
    totalTransferAmount,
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
