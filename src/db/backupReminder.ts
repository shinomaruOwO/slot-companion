import { readStorageItem, writeStorageItem } from './storage';
import { STORAGE_KEYS } from './storageKeys';

const LAST_BACKUP_AT_KEY = STORAGE_KEYS.LAST_BACKUP_AT;
const REMINDER_DAYS_KEY = STORAGE_KEYS.BACKUP_REMINDER_DAYS;

export function recordLastBackupNow(): string {
  const iso = new Date().toISOString();
  writeStorageItem(LAST_BACKUP_AT_KEY, iso);
  return iso;
}

export function getLastBackupAt(): string | null {
  return readStorageItem(LAST_BACKUP_AT_KEY);
}

export function getBackupReminderDays(): number {
  const raw = readStorageItem(REMINDER_DAYS_KEY);
  if (raw === null) return 14;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : 14;
}

export function setBackupReminderDays(days: number): void {
  writeStorageItem(REMINDER_DAYS_KEY, String(Math.max(0, days)));
}

export function getDaysSinceLastBackup(): number | null {
  const iso = getLastBackupAt();
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  return Math.max(0, Math.floor((Date.now() - ts) / (1000 * 60 * 60 * 24)));
}
