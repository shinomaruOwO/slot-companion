import { db } from './database';
import { scheduleAutoRepoSync } from './cloudSyncScheduler';
import {
  canonicalizeHallName,
  canonicalizeMachineName,
  normalizeBackupPayload,
} from './normalize';
import { loadLocalTombstones, saveLocalTombstones } from './syncMerge';
import { STORAGE_KEYS } from './storageKeys';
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
    mediaAssets,
  ] = await Promise.all([
    db.halls.toArray(),
    db.machines.toArray(),
    db.members.toArray(),
    db.sessions.toArray(),
    db.counterRecords.toArray(),
    db.dayGroupSettlements.toArray(),
    db.machineRankings.toArray(),
    db.mediaAssets.toArray(),
  ]);

  const blobByMediaId = new Map(mediaAssets.map((m) => [m.id, m.blob] as const));
  const mediaMetaList = mediaAssets.map(({ blob: _blob, ...meta }) => meta);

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
      mediaAssets: mediaMetaList,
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
  const restoredMediaRecords = (next.mediaAssets ?? []).map((meta) => ({
    ...meta,
    blob: blobByMediaId.get(meta.id) ?? null,
  }));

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
      db.mediaAssets,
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
        db.mediaAssets.clear(),
      ]);

      if (next.halls.length > 0) await db.halls.bulkPut(next.halls);
      if (next.machines && next.machines.length > 0) await db.machines.bulkPut(next.machines);
      if (next.members && next.members.length > 0) await db.members.bulkPut(next.members);
      if (next.sessions.length > 0) await db.sessions.bulkPut(next.sessions);
      if (next.counterRecords.length > 0) await db.counterRecords.bulkPut(next.counterRecords);
      if (next.dayGroupSettlements && next.dayGroupSettlements.length > 0) {
        await db.dayGroupSettlements.bulkPut(next.dayGroupSettlements);
      }
      if (next.machineRankings && next.machineRankings.length > 0) {
        await db.machineRankings.bulkPut(next.machineRankings);
      }
      if (restoredMediaRecords.length > 0) {
        await db.mediaAssets.bulkPut(restoredMediaRecords);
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
 * 旧バージョンでマイリストに取り込み済みの機種を、1回限りすべてお気に入りへ昇格させる。
 * （新仕様ではマイリスト＝お気に入り機種一覧となるため、既存の取り込み機種をそのまま残す）
 */
async function migrateExistingMachinesToFavoritesOnce(): Promise<void> {
  try {
    if (window.localStorage.getItem(STORAGE_KEYS.MIGRATED_MYLIST_FAVORITES_V1) === '1') {
      return;
    }
  } catch {
    return;
  }

  const all = await db.machines.toArray();
  const targets = all.filter((m) => !m.isFavorite);
  if (targets.length > 0) {
    const now = Date.now();
    await db.machines.bulkPut(
      targets.map((m) => ({
        ...m,
        isFavorite: true,
        updatedAt: now,
      }))
    );
    scheduleAutoRepoSync();
  }

  try {
    window.localStorage.setItem(STORAGE_KEYS.MIGRATED_MYLIST_FAVORITES_V1, '1');
  } catch {
    // 無視
  }
}

/**
 * 起動時に既存の重複・スキーマ差分をチェック＆正規化する（初期プリセットのハードコード投入は廃止）。
 */
export function ensureInitialPresets(): Promise<void> {
  if (normalizePromise) return normalizePromise;

  normalizePromise = (async () => {
    await dedupePresetsAndNormalize();
    await migrateExistingMachinesToFavoritesOnce();
  })().finally(() => {
    normalizePromise = null;
  });

  return normalizePromise;
}
