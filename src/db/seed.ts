import { db } from './database';
import { scheduleAutoRepoSync } from './cloudSync';
import {
  canonicalizeHallName,
  canonicalizeMachineName,
  normalizeBackupPayload,
} from './normalize';
import { loadLocalTombstones, saveLocalTombstones } from './syncMerge';
import type { BackupPayload } from './types';

export { canonicalizeHallName, canonicalizeMachineName };

/**
 * 複数端末や旧バージョンのランダムID生成で重複してしまった店舗・機種プリセットを1件へ統合し、
 * 交換率の構造化および過去実戦へのID紐付けを一括実行する。
 * 重複削除分はトゥームストーンに記録するため、GitHub双方向同期先にも綺麗に反映される。
 */
export async function dedupePresetsAndNormalize(): Promise<{
  changed: boolean;
  removedHalls: number;
  removedMachines: number;
  updatedSessions: number;
}> {
  const [
    halls,
    machines,
    members,
    sessions,
    counterRecords,
    dayGroupSettlements,
    machineRankings,
  ] = await Promise.all([
    db.halls.toArray(),
    db.machines.toArray(),
    db.members.toArray(),
    db.sessions.toArray(),
    db.counterRecords.toArray(),
    db.dayGroupSettlements.toArray(),
    db.machineRankings.toArray(),
  ]);

  const currentTombstones = loadLocalTombstones();
  const currentPayload: BackupPayload = {
    app: 'slot-companion',
    schemaVersion: 6,
    exportedAt: new Date().toISOString(),
    data: {
      halls,
      machines,
      members,
      sessions,
      counterRecords,
      dayGroupSettlements,
      machineRankings,
      tombstones: currentTombstones,
    },
  };

  const result = normalizeBackupPayload(currentPayload);
  if (!result.changed) {
    return {
      changed: false,
      removedHalls: 0,
      removedMachines: 0,
      updatedSessions: 0,
    };
  }

  const next = result.payload.data;
  await db.transaction(
    'rw',
    [
      db.halls,
      db.machines,
      db.members,
      db.sessions,
      db.counterRecords,
      db.dayGroupSettlements,
      db.machineRankings,
    ],
    async () => {
      await Promise.all([
        db.halls.clear(),
        db.machines.clear(),
        db.members.clear(),
        db.sessions.clear(),
        db.counterRecords.clear(),
        db.dayGroupSettlements.clear(),
        db.machineRankings.clear(),
      ]);

      if (next.halls.length > 0) await db.halls.bulkPut(next.halls);
      if ((next.machines ?? []).length > 0) await db.machines.bulkPut(next.machines!);
      if ((next.members ?? []).length > 0) await db.members.bulkPut(next.members!);
      if (next.sessions.length > 0) await db.sessions.bulkPut(next.sessions);
      if (next.counterRecords.length > 0) await db.counterRecords.bulkPut(next.counterRecords);
      if ((next.dayGroupSettlements ?? []).length > 0) {
        await db.dayGroupSettlements.bulkPut(next.dayGroupSettlements!);
      }
      if ((next.machineRankings ?? []).length > 0) {
        await db.machineRankings.bulkPut(next.machineRankings!);
      }
    }
  );

  saveLocalTombstones(next.tombstones ?? []);
  scheduleAutoRepoSync();

  return {
    changed: true,
    removedHalls: result.removedHalls,
    removedMachines: result.removedMachines,
    updatedSessions: result.updatedSessions,
  };
}

let normalizePromise: Promise<void> | null = null;

/**
 * 起動時に既存の重複・スキーマ差分をチェック＆正規化する（初期プリセットのハードコード投入は廃止）。
 */
export function ensureInitialPresets(): Promise<void> {
  if (normalizePromise) return normalizePromise;

  normalizePromise = (async () => {
    await dedupePresetsAndNormalize();
  })().finally(() => {
    normalizePromise = null;
  });

  return normalizePromise;
}
