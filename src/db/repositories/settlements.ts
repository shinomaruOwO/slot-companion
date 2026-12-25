import { db, createId } from '../database';
import { clearTombstone, recordTombstone } from '../syncMerge';
import { scheduleAutoRepoSync } from '../cloudSyncScheduler';
import type { DayGroupSettlement, GroupMemberResult } from '../types';

export async function upsertDayGroupSettlement(input: {
  dateKey: string;
  mode: 'detailed' | 'rough_total' | 'rough_mine';
  members: GroupMemberResult[];
  myRawProfit: number;
  groupTotalProfit: number;
  headcount: number;
  perPersonProfit: number;
  myTransferAmount: number;
  memo: string;
}): Promise<DayGroupSettlement> {
  const now = Date.now();
  const saved = await db.transaction('rw', db.dayGroupSettlements, async () => {
    const existing = await db.dayGroupSettlements.where('dateKey').equals(input.dateKey).first();
    if (existing) {
      const updated: DayGroupSettlement = {
        ...existing,
        mode: input.mode,
        members: input.members,
        myRawProfit: input.myRawProfit,
        groupTotalProfit: input.groupTotalProfit,
        headcount: input.headcount,
        perPersonProfit: input.perPersonProfit,
        myTransferAmount: input.myTransferAmount,
        memo: input.memo.trim(),
        updatedAt: now,
      };
      await db.dayGroupSettlements.put(updated);
      return updated;
    }
    const created: DayGroupSettlement = {
      id: createId(),
      dateKey: input.dateKey,
      mode: input.mode,
      members: input.members,
      myRawProfit: input.myRawProfit,
      groupTotalProfit: input.groupTotalProfit,
      headcount: input.headcount,
      perPersonProfit: input.perPersonProfit,
      myTransferAmount: input.myTransferAmount,
      memo: input.memo.trim(),
      createdAt: now,
      updatedAt: now,
    };
    await db.dayGroupSettlements.add(created);
    return created;
  });
  clearTombstone('dayGroupSettlements', input.dateKey);
  scheduleAutoRepoSync();
  return saved;
}

export async function deleteDayGroupSettlement(dateKey: string): Promise<void> {
  const existing = await db.dayGroupSettlements.where('dateKey').equals(dateKey).first();
  await db.dayGroupSettlements.where('dateKey').equals(dateKey).delete();
  recordTombstone('dayGroupSettlements', dateKey, existing?.updatedAt ?? 0);
  scheduleAutoRepoSync();
}
