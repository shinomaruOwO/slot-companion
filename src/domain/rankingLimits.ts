export const MACHINE_RANKING_MAX_ITEMS = 5;
export const MACHINE_RANKING_ALL_MAX_ITEMS = 10;

/**
 * ランキング種別（総合は10枠、年代別は5枠）の上限件数を返す
 */
export function getRankingMaxItems(era: string): number {
  return era === 'all' ? MACHINE_RANKING_ALL_MAX_ITEMS : MACHINE_RANKING_MAX_ITEMS;
}
