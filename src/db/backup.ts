import { db } from './database';
import {
  isNonEmptyArrayBuffer,
  migrateLegacyMediaBlobsToBytes,
  normalizeToArrayBuffer,
  stripMediaBinary,
} from './mediaBinary';
import { normalizeBackupPayload } from './normalize';
import type { BackupPayload, MediaAssetMeta, MediaAssetRecord } from './types';
import {
  loadLocalTombstones,
  reconcilePayloads,
  saveLocalTombstones,
  type ReconcileOptions,
  type ReconcileResult,
} from './syncMerge';
import {
  getBackupReminderDays,
  getDaysSinceLastBackup,
  getLastBackupAt,
  recordLastBackupNow,
  setBackupReminderDays,
} from './backupReminder';

export {
  getBackupReminderDays,
  getDaysSinceLastBackup,
  getLastBackupAt,
  recordLastBackupNow,
  setBackupReminderDays,
};

function formatLocalDateStamp(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function toMediaAssetMeta(record: MediaAssetRecord): MediaAssetMeta {
  return {
    id: record.id,
    ownerKey: record.ownerKey,
    kind: record.kind,
    label: record.label,
    mimeType: record.mimeType,
    width: record.width,
    height: record.height,
    sizeBytes: record.sizeBytes,
    sortOrder: record.sortOrder,
    ...(record.remotePath ? { remotePath: record.remotePath } : {}),
    ...(record.remoteSha ? { remoteSha: record.remoteSha } : {}),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export async function exportBackupPayload(options?: {
  includeMediaAssets?: boolean;
}): Promise<BackupPayload> {
  const includeMediaAssets = options?.includeMediaAssets !== false;
  const [
    halls,
    machines,
    members,
    sessions,
    counterRecords,
    dayGroupSettlements,
    machineRankings,
    mediaRecords,
  ] = await Promise.all([
    db.halls.toArray(),
    db.machines.toArray(),
    db.members.toArray(),
    db.sessions.toArray(),
    db.counterRecords.toArray(),
    db.dayGroupSettlements.toArray(),
    db.machineRankings.toArray(),
    includeMediaAssets ? db.mediaAssets.toArray() : Promise.resolve(undefined),
  ]);

  return {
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
      ...(mediaRecords !== undefined ? { mediaAssets: mediaRecords.map(toMediaAssetMeta) } : {}),
      tombstones: loadLocalTombstones(),
    },
  };
}

export function downloadBackupJson(payload: BackupPayload): void {
  const normalized = normalizeBackupPayload(payload).payload;
  const json = JSON.stringify(normalized, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const stamp = formatLocalDateStamp(new Date());
  const a = document.createElement('a');
  a.href = url;
  a.download = `slot-companion-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  recordLastBackupNow();
}

export async function shareBackupJson(payload: BackupPayload): Promise<boolean> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  const stamp = formatLocalDateStamp(new Date());
  const normalized = normalizeBackupPayload(payload).payload;
  const file = new File(
    [JSON.stringify(normalized, null, 2)],
    `slot-companion-backup-${stamp}.json`,
    { type: 'application/json' }
  );
  if (typeof navigator.canShare === 'function' && !navigator.canShare({ files: [file] })) {
    return false;
  }
  await navigator.share({
    title: `スロログ バックアップ (${stamp})`,
    files: [file],
  });
  recordLastBackupNow();
  return true;
}

export function validateBackupJson(rawText: string):
  | { ok: true; payload: BackupPayload }
  | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'JSONファイルの形式が正しくありません。エクスポートしたファイルを選んでください。',
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'バックアップデータの構造を読み取れませんでした。' };
  }

  const candidate = parsed as Partial<BackupPayload>;
  if (candidate.app !== 'slot-companion') {
    return { ok: false, error: 'スロログのバックアップファイルではありません。' };
  }

  if (
    candidate.schemaVersion !== 1 &&
    candidate.schemaVersion !== 2 &&
    candidate.schemaVersion !== 3 &&
    candidate.schemaVersion !== 4 &&
    candidate.schemaVersion !== 5 &&
    candidate.schemaVersion !== 6
  ) {
    return {
      ok: false,
      error: `未対応のスキーマバージョン（${String(candidate.schemaVersion)}）です。`,
    };
  }

  if (
    !candidate.data ||
    !Array.isArray(candidate.data.halls) ||
    !Array.isArray(candidate.data.sessions) ||
    !Array.isArray(candidate.data.counterRecords) ||
    (candidate.data.machines !== undefined && !Array.isArray(candidate.data.machines)) ||
    (candidate.data.members !== undefined && !Array.isArray(candidate.data.members)) ||
    (candidate.data.dayGroupSettlements !== undefined &&
      !Array.isArray(candidate.data.dayGroupSettlements)) ||
    (candidate.data.machineRankings !== undefined &&
      !Array.isArray(candidate.data.machineRankings)) ||
    (candidate.data.mediaAssets !== undefined &&
      !Array.isArray(candidate.data.mediaAssets)) ||
    (candidate.data.tombstones !== undefined && !Array.isArray(candidate.data.tombstones))
  ) {
    return { ok: false, error: '店舗・機種・実戦履歴・判別データの配列が揃っていません。' };
  }

  const isRecord = (v: unknown): v is Record<string, unknown> =>
    Boolean(v) && typeof v === 'object' && !Array.isArray(v);

  const hasValidId = (list: unknown[] | undefined): boolean =>
    !list || list.every((item) => isRecord(item) && typeof item.id === 'string' && item.id.length > 0);

  if (
    !hasValidId(candidate.data.halls) ||
    !hasValidId(candidate.data.machines) ||
    !hasValidId(candidate.data.members) ||
    !hasValidId(candidate.data.sessions) ||
    !hasValidId(candidate.data.counterRecords) ||
    !hasValidId(candidate.data.dayGroupSettlements) ||
    !hasValidId(candidate.data.machineRankings)
  ) {
    return { ok: false, error: '一部のレコードに必須のIDが欠損しているため読み込めません。' };
  }

  if (
    candidate.data.sessions.some(
      (s) => !isRecord(s) || !isRecord((s as Record<string, unknown>).hallSnapshot)
    )
  ) {
    return { ok: false, error: '実戦履歴データの構造が破損しています。' };
  }

  if (
    candidate.data.dayGroupSettlements?.some(
      (d) => !isRecord(d) || typeof d.dateKey !== 'string' || d.dateKey.length === 0
    )
  ) {
    return { ok: false, error: 'ノリ打ち精算データの日付キーが破損しています。' };
  }

  if (
    candidate.data.mediaAssets?.some(
      (m) =>
        !isRecord(m) ||
        typeof m.id !== 'string' ||
        m.id.length === 0 ||
        typeof m.ownerKey !== 'string' ||
        m.ownerKey.length === 0 ||
        m.kind !== 'session_photo' ||
        typeof m.mimeType !== 'string' ||
        m.mimeType.length === 0
    )
  ) {
    return { ok: false, error: '実戦写真メタデータの形式が正しくありません。' };
  }

  if (
    candidate.data.tombstones?.some(
      (t) =>
        !isRecord(t) ||
        typeof t.entity !== 'string' ||
        typeof t.key !== 'string' ||
        typeof t.deletedAt !== 'number'
    )
  ) {
    return { ok: false, error: '削除履歴（tombstones）の形式が正しくありません。' };
  }

  return {
    ok: true,
    payload: candidate as BackupPayload,
  };
}

export async function importBackupPayload(rawPayload: BackupPayload): Promise<void> {
  const { payload } = normalizeBackupPayload(rawPayload);
  const machines = payload.data.machines ?? [];
  const members = payload.data.members ?? [];
  const dayGroupSettlements = payload.data.dayGroupSettlements ?? [];
  const machineRankings = payload.data.machineRankings ?? [];
  const hasMediaAssets = Array.isArray(payload.data.mediaAssets);
  const mediaAssets = payload.data.mediaAssets ?? [];

  if (hasMediaAssets) {
    await migrateLegacyMediaBlobsToBytes();
  }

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
      const existingMedia = hasMediaAssets ? await db.mediaAssets.toArray() : [];
      const existingBytesById = new Map<string, ArrayBuffer | null>();
      for (const item of existingMedia) {
        existingBytesById.set(
          item.id,
          isNonEmptyArrayBuffer(item.bytes) ? normalizeToArrayBuffer(item.bytes) : null
        );
      }

      await Promise.all([
        db.halls.clear(),
        db.machines.clear(),
        db.members.clear(),
        db.sessions.clear(),
        db.counterRecords.clear(),
        db.dayGroupSettlements.clear(),
        db.machineRankings.clear(),
        ...(hasMediaAssets ? [db.mediaAssets.clear()] : []),
      ]);

      if (payload.data.halls.length > 0) {
        await db.halls.bulkPut(payload.data.halls);
      }
      if (machines.length > 0) {
        await db.machines.bulkPut(machines);
      }
      if (members.length > 0) {
        await db.members.bulkPut(members);
      }
      if (payload.data.sessions.length > 0) {
        await db.sessions.bulkPut(payload.data.sessions);
      }
      if (payload.data.counterRecords.length > 0) {
        await db.counterRecords.bulkPut(payload.data.counterRecords);
      }
      if (dayGroupSettlements.length > 0) {
        await db.dayGroupSettlements.bulkPut(dayGroupSettlements);
      }
      if (machineRankings.length > 0) {
        await db.machineRankings.bulkPut(machineRankings);
      }
      if (hasMediaAssets && mediaAssets.length > 0) {
        await db.mediaAssets.bulkPut(
          mediaAssets.map((meta) => ({
            ...meta,
            bytes: existingBytesById.get(meta.id) ?? null,
            blob: null,
          }))
        );
      }
    }
  );
  saveLocalTombstones(payload.data.tombstones ?? []);
}

/**
 * Dexie トランザクション内で最新ローカルDBを再読込してリモート/バックアップと双方向マージし、
 * 差分レコードのみを原子的に適用する（通信中のローカル更新の消失・WebKit Blob 再保存エラーを防止）。
 */
export async function reconcileAndApplyRemotePayload(
  remotePayload: BackupPayload,
  options?: ReconcileOptions
): Promise<ReconcileResult> {
  const includeMediaAssets = options?.includeMediaAssets !== false;
  if (includeMediaAssets) {
    // トランザクション開始前に旧形式 Blob を安全な ArrayBuffer（bytes）へ移行・破損浄化
    await migrateLegacyMediaBlobsToBytes();
  }

  let result!: ReconcileResult;

  const tables = includeMediaAssets
    ? [
        db.halls,
        db.machines,
        db.members,
        db.sessions,
        db.counterRecords,
        db.dayGroupSettlements,
        db.machineRankings,
        db.mediaAssets,
      ]
    : [
        db.halls,
        db.machines,
        db.members,
        db.sessions,
        db.counterRecords,
        db.dayGroupSettlements,
        db.machineRankings,
      ];

  await db.transaction('rw', tables, async () => {
    const [
      existingHalls,
      existingMachines,
      existingMembers,
      existingSessions,
      existingCounters,
      existingSettlements,
      existingRankings,
      existingMediaAssets,
    ] = await Promise.all([
      db.halls.toArray(),
      db.machines.toArray(),
      db.members.toArray(),
      db.sessions.toArray(),
      db.counterRecords.toArray(),
      db.dayGroupSettlements.toArray(),
      db.machineRankings.toArray(),
      includeMediaAssets ? db.mediaAssets.toArray() : Promise.resolve([] as MediaAssetRecord[]),
    ]);

    const latestLocal: BackupPayload = {
      app: 'slot-companion',
      schemaVersion: 6,
      exportedAt: new Date().toISOString(),
      data: {
        halls: existingHalls,
        machines: existingMachines,
        members: existingMembers,
        sessions: existingSessions,
        counterRecords: existingCounters,
        dayGroupSettlements: existingSettlements,
        machineRankings: existingRankings,
        ...(includeMediaAssets ? { mediaAssets: existingMediaAssets.map(toMediaAssetMeta) } : {}),
        tombstones: loadLocalTombstones(),
      },
    };

    result = reconcilePayloads(latestLocal, remotePayload, { includeMediaAssets });
    if (!result.localChanged) return;

    const next = result.mergedPayload.data;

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

    await applyDiff(db.halls, existingHalls, next.halls);
    await applyDiff(db.machines, existingMachines, next.machines ?? []);
    await applyDiff(db.members, existingMembers, next.members ?? []);
    await applyDiff(db.sessions, existingSessions, next.sessions);
    await applyDiff(db.counterRecords, existingCounters, next.counterRecords);
    await applyDiff(db.dayGroupSettlements, existingSettlements, next.dayGroupSettlements ?? []);
    await applyDiff(db.machineRankings, existingRankings, next.machineRankings ?? []);

    if (includeMediaAssets) {
      const nextMediaList = next.mediaAssets ?? [];
      const prevById = new Map(existingMediaAssets.map((item) => [item.id, item] as const));
      const nextIds = new Set(nextMediaList.map((m) => m.id));
      const toDelete = existingMediaAssets.filter((x) => !nextIds.has(x.id)).map((x) => x.id);
      if (toDelete.length > 0) {
        await db.mediaAssets.bulkDelete(toDelete);
      }

      const toPut: MediaAssetRecord[] = [];
      for (const meta of nextMediaList) {
        const prev = prevById.get(meta.id);
        if (!prev) {
          toPut.push({ ...meta, bytes: null, blob: null });
          continue;
        }
        const prevMetaJson = JSON.stringify(stripMediaBinary(prev));
        const nextMetaJson = JSON.stringify(meta);
        const hasLegacyBlob = prev.blob !== undefined && prev.blob !== null;
        if (prevMetaJson === nextMetaJson && !hasLegacyBlob) {
          continue;
        }
        if (!hasLegacyBlob) {
          await db.mediaAssets.update(meta.id, meta);
        } else {
          toPut.push({
            ...meta,
            bytes: isNonEmptyArrayBuffer(prev.bytes) ? normalizeToArrayBuffer(prev.bytes) : null,
            blob: null,
          });
        }
      }
      if (toPut.length > 0) {
        await db.mediaAssets.bulkPut(toPut);
      }
    }
  });

  if (result.localChanged) {
    if (includeMediaAssets) {
      saveLocalTombstones(result.mergedPayload.data.tombstones ?? []);
    } else {
      // 写真同期OFF端末ではローカルの mediaAssets トゥームストーンを保持したまま統合する
      const localMediaTombstones = loadLocalTombstones().filter((t) => t.entity === 'mediaAssets');
      const mergedWithoutMedia = (result.mergedPayload.data.tombstones ?? []).filter(
        (t) => t.entity !== 'mediaAssets'
      );
      saveLocalTombstones([...mergedWithoutMedia, ...localMediaTombstones]);
    }
  }

  return result;
}

/**
 * 既存データを消さずに追記マージする（トゥームストーン尊重・updatedAt優先・重複店舗/機種自動統合）
 */
export async function mergeBackupPayload(rawPayload: BackupPayload): Promise<{
  addedSessions: number;
  updatedSessions: number;
}> {
  const beforeSessions = await db.sessions.toArray();
  const beforeMap = new Map(beforeSessions.map((s) => [s.id, s]));

  const reconciled = await reconcileAndApplyRemotePayload(rawPayload);
  const afterSessions = reconciled.mergedPayload.data.sessions;

  let addedSessions = 0;
  let updatedSessions = 0;
  for (const s of afterSessions) {
    const prev = beforeMap.get(s.id);
    if (!prev) {
      addedSessions += 1;
    } else if (s.updatedAt > prev.updatedAt) {
      updatedSessions += 1;
    }
  }

  return { addedSessions, updatedSessions };
}
