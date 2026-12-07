import { db } from './database';
import type { BackupPayload } from './types';

export async function exportBackupPayload(): Promise<BackupPayload> {
  const [halls, machines, sessions, counterRecords] = await Promise.all([
    db.halls.toArray(),
    db.machines.toArray(),
    db.sessions.toArray(),
    db.counterRecords.toArray(),
  ]);

  return {
    app: 'slot-companion',
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    data: {
      halls,
      machines,
      sessions,
      counterRecords,
    },
  };
}

export function downloadBackupJson(payload: BackupPayload): void {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const stamp = payload.exportedAt.slice(0, 10);
  const a = document.createElement('a');
  a.href = url;
  a.download = `slot-companion-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function validateBackupJson(rawText: string): {
  ok: true;
  payload: BackupPayload;
} | {
  ok: false;
  error: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'JSONファイルの形式が正しくありません。エクスポートしたファイルを選んでください。' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'バックアップデータの構造を読み取れませんでした。' };
  }

  const candidate = parsed as Partial<BackupPayload>;
  if (candidate.app !== 'slot-companion') {
    return { ok: false, error: 'Slot Companion のバックアップファイルではありません。' };
  }

  if (candidate.schemaVersion !== 1 && candidate.schemaVersion !== 2) {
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
    (candidate.data.machines !== undefined && !Array.isArray(candidate.data.machines))
  ) {
    return { ok: false, error: '店舗・機種・実戦履歴・判別データの配列が揃っていません。' };
  }

  return {
    ok: true,
    payload: candidate as BackupPayload,
  };
}

export async function importBackupPayload(payload: BackupPayload): Promise<void> {
  const machines = payload.data.machines ?? [];
  await db.transaction('rw', [db.halls, db.machines, db.sessions, db.counterRecords], async () => {
    await Promise.all([
      db.halls.clear(),
      db.machines.clear(),
      db.sessions.clear(),
      db.counterRecords.clear(),
    ]);

    if (payload.data.halls.length > 0) {
      await db.halls.bulkPut(payload.data.halls);
    }
    if (machines.length > 0) {
      await db.machines.bulkPut(machines);
    }
    if (payload.data.sessions.length > 0) {
      await db.sessions.bulkPut(payload.data.sessions);
    }
    if (payload.data.counterRecords.length > 0) {
      await db.counterRecords.bulkPut(payload.data.counterRecords);
    }
  });
}
