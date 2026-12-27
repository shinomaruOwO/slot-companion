import { db } from './database';
import { scheduleAutoRepoSync } from './cloudSyncScheduler';
import {
  isNonEmptyArrayBuffer,
  migrateLegacyMediaBlobsToBytes,
  normalizeToArrayBuffer,
  stripMediaBinary,
} from './mediaBinary';
import { readStorageItem, writeStorageItem } from './storage';
import {
  canonicalizeHallName,
  canonicalizeMachineName,
  normalizeBackupPayload,
} from './normalize';
import { loadLocalTombstones, saveLocalTombstones } from './syncMerge';
import { STORAGE_KEYS } from './storageKeys';
import type { BackupPayload, MediaAssetRecord } from './types';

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
  await migrateLegacyMediaBlobsToBytes();

  let resultSummary = {
    changed: false,
    removedHalls: 0,
    removedMachines: 0,
    updatedSessions: 0,
  };
  let nextTombstones: BackupPayload['data']['tombstones'] | null = null;

  // 読み取りから差分適用までを単一トランザクション内で完結させ、並行する写真追加やキャッシュ書込の消失を防止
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

      const mediaMetaList = mediaAssets.map(stripMediaBinary);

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
        return;
      }

      const next = result.payload.data;

      const applyDiff = async <T extends { id: string }>(
        table: {
          bulkPut: (items: T[]) => Promise<unknown>;
          bulkDelete: (keys: string[]) => Promise<unknown>;
        },
        prevItems: T[],
        nextItems: T[]
      ) => {
        const nextIds = new Set(nextItems.map((x) => x.id));
        const toDelete = prevItems.filter((x) => !nextIds.has(x.id)).map((x) => x.id);
        if (toDelete.length > 0) await table.bulkDelete(toDelete);
        if (nextItems.length > 0) await table.bulkPut(nextItems);
      };

      await applyDiff(db.halls, halls, next.halls);
      await applyDiff(db.machines, machines, next.machines ?? []);
      await applyDiff(db.members, members, next.members ?? []);
      await applyDiff(db.sessions, sessions, next.sessions);
      await applyDiff(db.counterRecords, counterRecords, next.counterRecords);
      await applyDiff(db.dayGroupSettlements, dayGroupSettlements, next.dayGroupSettlements ?? []);
      await applyDiff(db.machineRankings, machineRankings, next.machineRankings ?? []);

      const nextMediaList = next.mediaAssets ?? [];
      const prevById = new Map(mediaAssets.map((item) => [item.id, item] as const));
      const nextMediaIds = new Set(nextMediaList.map((m) => m.id));
      const mediaToDelete = mediaAssets.filter((x) => !nextMediaIds.has(x.id)).map((x) => x.id);
      if (mediaToDelete.length > 0) {
        await db.mediaAssets.bulkDelete(mediaToDelete);
      }
      const mediaToPut: MediaAssetRecord[] = [];
      for (const meta of nextMediaList) {
        const prev = prevById.get(meta.id);
        if (!prev) {
          mediaToPut.push({ ...meta, bytes: null, blob: null });
          continue;
        }
        const hasLegacyBlob = prev.blob !== undefined && prev.blob !== null;
        if (JSON.stringify(stripMediaBinary(prev)) === JSON.stringify(meta) && !hasLegacyBlob) {
          continue;
        }
        if (!hasLegacyBlob) {
          await db.mediaAssets.update(meta.id, meta);
        } else {
          mediaToPut.push({
            ...meta,
            bytes: isNonEmptyArrayBuffer(prev.bytes) ? normalizeToArrayBuffer(prev.bytes) : null,
            blob: null,
          });
        }
      }
      if (mediaToPut.length > 0) {
        await db.mediaAssets.bulkPut(mediaToPut);
      }

      nextTombstones = next.tombstones ?? [];
      resultSummary = {
        changed: true,
        removedHalls: result.removedHalls,
        removedMachines: result.removedMachines,
        updatedSessions: result.updatedSessions,
      };
    }
  );

  if (resultSummary.changed) {
    if (nextTombstones) saveLocalTombstones(nextTombstones);
    scheduleAutoRepoSync();
  }

  return resultSummary;
}

let normalizePromise: Promise<void> | null = null;

/**
 * 旧バージョンでマイリストに取り込み済みの機種を、1回限りすべてお気に入りへ昇格させる。
 * （新仕様ではマイリスト＝お気に入り機種一覧となるため、既存の取り込み機種をそのまま残す）
 */
async function migrateExistingMachinesToFavoritesOnce(): Promise<void> {
  if (readStorageItem(STORAGE_KEYS.MIGRATED_MYLIST_FAVORITES_V1) === '1') {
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

  writeStorageItem(STORAGE_KEYS.MIGRATED_MYLIST_FAVORITES_V1, '1');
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
