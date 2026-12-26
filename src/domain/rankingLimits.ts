export const MACHINE_RANKING_MAX_ITEMS = 5;
export const MACHINE_RANKING_ALL_MAX_ITEMS = 10;
export const MACHINE_TIER_MAX_ITEMS = 200;

export const MACHINE_TIER_RANKS = ['S', 'A', 'B', 'C'] as const;

export function isMachineTierRank(v: unknown): v is 'S' | 'A' | 'B' | 'C' {
  return v === 'S' || v === 'A' || v === 'B' || v === 'C';
}

/**
 * ランキング種別（総合は10枠、年代別は5枠、ティア表は200枠）の上限件数を返す
 */
export function getRankingMaxItems(era: string): number {
  if (era === 'tier') return MACHINE_TIER_MAX_ITEMS;
  return era === 'all' ? MACHINE_RANKING_ALL_MAX_ITEMS : MACHINE_RANKING_MAX_ITEMS;
}
