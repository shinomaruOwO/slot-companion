import { db } from './database';
import { normalizeBackupPayload } from './normalize';
import type { BackupPayload, DayGroupSettlement, SessionRecord } from './types';
import { loadLocalTombstones, saveLocalTombstones } from './syncMerge';
import { groupSessionsByEffectiveDay, toDateKey } from '../features/session/calculations';
import {
  formatConfirmedSettingLabel,
  formatEstimatedSettingLabel,
} from '../features/session/settingTags';

const LAST_BACKUP_AT_KEY = 'slot-companion:last-backup-at';
const REMINDER_DAYS_KEY = 'slot-companion:backup-reminder-days';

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
  const stamp = toDateKey(new Date());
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
  const stamp = toDateKey(new Date());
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

function escapeCsvCell(value: string | number): string {
  if (typeof value === 'number') {
    return String(value);
  }
  let s = String(value ?? '');
  // Excel/スプレッドシートでの数式誤解釈（CSVインジェクション）を防止
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildSessionsCsvString(
  sessions: SessionRecord[],
  settlements: DayGroupSettlement[]
): string {
  const effectiveDays = groupSessionsByEffectiveDay(sessions, settlements);

  const header = [
    '日付',
    '店舗',
    '機種名',
    '投資(円)',
    '回収(円)',
    '台収支(円)',
    '日単位ノリ打ち精算差額(円)',
    '確定設定',
    '推定設定',
    'メモ',
  ];
  const rows = [header.join(',')];

  for (const day of effectiveDays) {
    const plays = [...day.playSessions].sort((a, b) => a.startedAt - b.startedAt);
    if (plays.length === 0 && day.daySettlement) {
      rows.push(
        [
          escapeCsvCell(day.dateKey),
          escapeCsvCell(''),
          escapeCsvCell('ノリ打ち精算のみ'),
          escapeCsvCell(0),
          escapeCsvCell(0),
          escapeCsvCell(0),
          escapeCsvCell(day.transferAmount),
          escapeCsvCell(''),
          escapeCsvCell(''),
          escapeCsvCell(day.daySettlement.memo),
        ].join(',')
      );
      continue;
    }

    plays.forEach((s, idx) => {
      const transferCell: string | number =
        idx === 0 && day.daySettlement ? day.transferAmount : '';
      const personalProfit = s.groupSettlement ? s.myRecovery - s.myInvestment : s.netProfit;
      rows.push(
        [
          escapeCsvCell(s.dateKey),
          escapeCsvCell(s.hallSnapshot.name),
          escapeCsvCell(s.machineName),
          escapeCsvCell(s.myInvestment),
          escapeCsvCell(s.myRecovery),
          escapeCsvCell(personalProfit),
          escapeCsvCell(transferCell),
          escapeCsvCell(formatConfirmedSettingLabel(s.confirmedSetting)),
          escapeCsvCell(formatEstimatedSettingLabel(s.estimatedSetting)),
          escapeCsvCell(s.memo),
        ].join(',')
      );
    });
  }

  return `\uFEFF${rows.join('\r\n')}`;
}

export async function downloadSessionsCsv(): Promise<void> {
  const [sessions, settlements] = await Promise.all([
    db.sessions.toArray(),
    db.dayGroupSettlements.toArray(),
  ]);

  const csvContent = buildSessionsCsvString(sessions, settlements);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const stamp = toDateKey(new Date());
  const a = document.createElement('a');
  a.href = url;
  a.download = `slot-companion-sessions-${stamp}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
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
      !Array.isArray(candidate.data.machineRankings))
  ) {
    return { ok: false, error: '店舗・機種・実戦履歴・判別データの配列が揃っていません。' };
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
 * 既存データを消さずに追記マージする（同IDは updatedAt が新しい方を採用し、重複店舗・機種も自動統合）
 */
export async function mergeBackupPayload(rawPayload: BackupPayload): Promise<{
  addedSessions: number;
  updatedSessions: number;
}> {
  const { payload } = normalizeBackupPayload(rawPayload);
  const machines = payload.data.machines ?? [];
  const members = payload.data.members ?? [];
  const dayGroupSettlements = payload.data.dayGroupSettlements ?? [];
  const machineRankings = payload.data.machineRankings ?? [];
  let addedSessions = 0;
  let updatedSessions = 0;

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

      const hallMap = new Map(existingHalls.map((x) => [x.id, x]));
      for (const item of payload.data.halls) {
        const prev = hallMap.get(item.id);
        if (!prev || item.updatedAt > prev.updatedAt) {
          await db.halls.put(item);
        }
      }

      const machineMap = new Map(existingMachines.map((x) => [x.id, x]));
      for (const item of machines) {
        const prev = machineMap.get(item.id);
        if (!prev || item.updatedAt > prev.updatedAt) {
          await db.machines.put(item);
        }
      }

      const memberMap = new Map(existingMembers.map((x) => [x.id, x]));
      for (const item of members) {
        const prev = memberMap.get(item.id);
        if (!prev || item.updatedAt > prev.updatedAt) {
          await db.members.put(item);
        }
      }

      const sessionMap = new Map(existingSessions.map((x) => [x.id, x]));
      for (const item of payload.data.sessions) {
        const prev = sessionMap.get(item.id);
        if (!prev) {
          await db.sessions.put(item);
          addedSessions += 1;
        } else if (item.updatedAt > prev.updatedAt) {
          await db.sessions.put(item);
          updatedSessions += 1;
        }
      }

      const counterMap = new Map(existingCounters.map((x) => [x.id, x]));
      for (const item of payload.data.counterRecords) {
        const prev = counterMap.get(item.id);
        if (!prev || item.updatedAt > prev.updatedAt) {
          await db.counterRecords.put(item);
        }
      }

      const settlementByDate = new Map(existingSettlements.map((x) => [x.dateKey, x]));
      for (const item of dayGroupSettlements) {
        const prev = settlementByDate.get(item.dateKey);
        if (!prev) {
          await db.dayGroupSettlements.put(item);
        } else if (item.updatedAt > prev.updatedAt) {
          await db.dayGroupSettlements.put({ ...item, id: prev.id });
        }
      }

      const rankingMap = new Map(existingRankings.map((x) => [x.id, x]));
      for (const item of machineRankings) {
        const prev = rankingMap.get(item.id);
        if (!prev || item.updatedAt > prev.updatedAt) {
          await db.machineRankings.put(item);
        }
      }
    }
  );

  return { addedSessions, updatedSessions };
}
