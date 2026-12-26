import {
  getRankingMaxItems,
  isMachineTierRank,
  MACHINE_RANKING_ALL_MAX_ITEMS,
  MACHINE_RANKING_MAX_ITEMS,
} from '../../domain/rankingLimits';
import { db, createId } from '../database';
import { clearTombstone } from '../syncMerge';
import { scheduleAutoRepoSync } from '../cloudSyncScheduler';
import type {
  MachineRankingItem,
  MachineRankingList,
  RankingEraKey,
  RankingMediaKind,
} from '../types';

export { getRankingMaxItems, MACHINE_RANKING_ALL_MAX_ITEMS, MACHINE_RANKING_MAX_ITEMS };

export function makeMachineRankingListId(
  mediaKind: RankingMediaKind,
  era: RankingEraKey
): string {
  return `${mediaKind}:${era}`;
}

export async function saveMachineRankingList(
  mediaKind: RankingMediaKind,
  era: RankingEraKey,
  items: MachineRankingItem[]
): Promise<MachineRankingList> {
  const id = makeMachineRankingListId(mediaKind, era);
  const now = Date.now();
  const sanitizedItems: MachineRankingItem[] = items
    .slice(0, getRankingMaxItems(era))
    .map((item) => ({
      id: item.id || createId(),
      ...(item.catalogId ? { catalogId: item.catalogId } : {}),
      ...(item.machineId ? { machineId: item.machineId } : {}),
      machineName: item.machineName.trim(),
      ...(item.category ? { category: item.category } : {}),
      ...(item.maker ? { maker: item.maker.trim() } : {}),
      ...(item.releaseMonth ? { releaseMonth: item.releaseMonth } : {}),
      comment: item.comment.trim(),
      ...(isMachineTierRank(item.tier) ? { tier: item.tier } : {}),
    }))
    .filter((item) => item.machineName.length > 0);

  const record: MachineRankingList = {
    id,
    mediaKind,
    era,
    items: sanitizedItems,
    updatedAt: now,
  };

  await db.machineRankings.put(record);
  clearTombstone('machineRankings', id);
  scheduleAutoRepoSync();
  return record;
}
