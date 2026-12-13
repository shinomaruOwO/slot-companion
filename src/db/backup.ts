import { db } from './database';
import { normalizeBackupPayload } from './normalize';
import { STORAGE_KEYS } from './storageKeys';
import type { BackupPayload } from './types';
import {
  loadLocalTombstones,
  reconcilePayloads,
  saveLocalTombstones,
  type ReconcileResult,
} from './syncMerge';

const LAST_BACKUP_AT_KEY = STORAGE_KEYS.LAST_BACKUP_AT;
const REMINDER_DAYS_KEY = STORAGE_KEYS.BACKUP_REMINDER_DAYS;

function formatLocalDateStamp(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function recordLastBackupNow(): string {
  const iso = new Date().toISOString();
  try {
    window.localStorage.setItem(LAST_BACKUP_AT_KEY, iso);
  } catch {
    // 無視
  }
  return iso;
}

export function getLastBackupAt(): string | null {
  try {
    return window.localStorage.getItem(LAST_BACKUP_AT_KEY);
  } catch {
    return null;
  }
}

export function getBackupReminderDays(): number {
  try {
    const raw = window.localStorage.getItem(REMINDER_DAYS_KEY);
    if (raw === null) return 14;
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) && n >= 0 ? n : 14;
  } catch {
    return 14;
  }
}

export function setBackupReminderDays(days: number): void {
  try {
    window.localStorage.setItem(REMINDER_DAYS_KEY, String(Math.max(0, days)));
  } catch {
    // 無視
  }
}

export function getDaysSinceLastBackup(): number | null {
  const iso = getLastBackupAt();
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  return Math.max(0, Math.floor((Date.now() - ts) / (1000 * 60 * 60 * 24)));
}

export async function exportBackupPayload(): Promise<BackupPayload> {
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
    candidate.data.dayGroupSettlements &&
    candidate.data.dayGroupSettlements.some(
      (d) => !isRecord(d) || typeof d.dateKey !== 'string' || d.dateKey.length === 0
    )
  ) {
    return { ok: false, error: 'ノリ打ち精算データの日付キーが破損しています。' };
  }

  if (
    candidate.data.tombstones &&
    candidate.data.tombstones.some(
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
    }
  );
  saveLocalTombstones(payload.data.tombstones ?? []);
}

/**
 * Dexie トランザクション内で最新ローカルDBを再読込してリモート/バックアップと双方向マージし、
 * 差分レコードのみを原子的に適用する（通信中のローカル更新の消失を防止）。
 */
export async function reconcileAndApplyRemotePayload(
  remotePayload: BackupPayload
): Promise<ReconcileResult> {
  let result!: ReconcileResult;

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
      const [
        existingHalls,
        existingMachines,
        existingMembers,
        existingSessions,
        existingCounters,
        existingSettlements,
        existingRankings,
      ] = await Promise.all([
        db.halls.toArray(),
        db.machines.toArray(),
        db.members.toArray(),
        db.sessions.toArray(),
        db.counterRecords.toArray(),
        db.dayGroupSettlements.toArray(),
        db.machineRankings.toArray(),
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
          tombstones: loadLocalTombstones(),
        },
      };

      result = reconcilePayloads(latestLocal, remotePayload);
      if (!result.localChanged) return;

      const next = result.mergedPayload.data;

      const applyDiff = async <T extends { id: string }>(
        table: { bulkPut: (items: T[]) => Promise<unknown>; bulkDelete: (keys: string[]) => Promise<unknown> },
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
    }
  );

  if (result.localChanged) {
    saveLocalTombstones(result.mergedPayload.data.tombstones ?? []);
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
