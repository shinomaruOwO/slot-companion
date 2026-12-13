import type { MemberPreset } from '../../../db/types';
import type { EffectiveDayResult } from '../../session/calculations';
import { getDayMetricsForBasis } from './summary';

export interface GroupAffinityMemberStat {
  key: string;
  memberId?: string;
  name: string;
  isPreset: boolean;
  days: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  totalFinalProfit: number; // このメンバーと組んだ日の自分の最終取り分合計
  avgFinalProfit: number;
  totalMemberOwnProfit: number; // 相手側の台収支合計
  avgMemberOwnProfit: number;
  totalTransfer: number; // このメンバーと組んだ日の自分の精算差額合計
}

export interface GroupAffinitySummary {
  groupDaysCount: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  totalFinalProfit: number;
  totalRawProfit: number;
  totalReceived: number; // 精算受取の累計（正）
  totalPaid: number; // 精算支払の累計（正の金額）
  netTransfer: number; // 差引（+受取超過 / -支払超過）
  members: GroupAffinityMemberStat[];
}

export function buildGroupAffinityAnalytics(
  days: EffectiveDayResult[],
  memberPresets: MemberPreset[] = []
): GroupAffinitySummary {
  const presetById = new Map(memberPresets.map((m) => [m.id, m]));
  const presetByLowerName = new Map(memberPresets.map((m) => [m.name.trim().toLowerCase(), m]));

  const groupDays = days.filter((d) => d.isGroupDay);
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let totalFinalProfit = 0;
  let totalRawProfit = 0;
  let totalReceived = 0;
  let totalPaid = 0;

  const memberMap = new Map<string, GroupAffinityMemberStat>();

  for (const d of groupDays) {
    const metrics = getDayMetricsForBasis(d, 'settled');
    const dayRawProfit = metrics.personalProfit;
    const dayTransfer = metrics.transferAmount;
    const dayFinalProfit = metrics.settledProfit;

    totalFinalProfit += dayFinalProfit;
    totalRawProfit += dayRawProfit;
    if (dayTransfer > 0) totalReceived += dayTransfer;
    else if (dayTransfer < 0) totalPaid += Math.abs(dayTransfer);

    if (dayFinalProfit > 0) wins += 1;
    else if (dayFinalProfit < 0) losses += 1;
    else draws += 1;

    const dayMembers = d.daySettlement?.mode === 'detailed'
      ? d.daySettlement.members
      : d.playSessions.flatMap((s) =>
          s.groupSettlement?.mode === 'detailed' ? s.groupSettlement.members : []
        );

    const seenInDay = new Set<string>();
    for (const m of dayMembers) {
      const trimmed = m.name.trim();
      if (!trimmed) continue;
      const preset =
        (m.memberId ? presetById.get(m.memberId) : undefined) ??
        presetByLowerName.get(trimmed.toLowerCase());
      const key = preset ? `id:${preset.id}` : `name:${trimmed.toLowerCase()}`;

      let agg = memberMap.get(key);
      if (!agg) {
        agg = {
          key,
          memberId: preset?.id,
          name: preset ? preset.name : trimmed,
          isPreset: Boolean(preset),
          days: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          winRate: 0,
          totalFinalProfit: 0,
          avgFinalProfit: 0,
          totalMemberOwnProfit: 0,
          avgMemberOwnProfit: 0,
          totalTransfer: 0,
        };
        memberMap.set(key, agg);
      }

      // 同日に複数台で登場した旧方式レコードでも相手収支は合算する
      agg.totalMemberOwnProfit += m.netProfit;

      if (seenInDay.has(key)) continue;
      seenInDay.add(key);

      agg.days += 1;
      agg.totalFinalProfit += dayFinalProfit;
      agg.totalTransfer += dayTransfer;
      if (dayFinalProfit > 0) agg.wins += 1;
      else if (dayFinalProfit < 0) agg.losses += 1;
      else agg.draws += 1;
    }
  }

  const members = Array.from(memberMap.values())
    .map((m) => ({
      ...m,
      winRate: m.days > 0 ? Math.round((m.wins / m.days) * 100) : 0,
      avgFinalProfit: m.days > 0 ? Math.round(m.totalFinalProfit / m.days) : 0,
      avgMemberOwnProfit: m.days > 0 ? Math.round(m.totalMemberOwnProfit / m.days) : 0,
    }))
    .sort((a, b) => b.totalFinalProfit - a.totalFinalProfit || b.days - a.days);

  return {
    groupDaysCount: groupDays.length,
    wins,
    losses,
    draws,
    winRate: groupDays.length > 0 ? Math.round((wins / groupDays.length) * 100) : 0,
    totalFinalProfit,
    totalRawProfit,
    totalReceived,
    totalPaid,
    netTransfer: totalReceived - totalPaid,
    members,
  };
}
