import { STORAGE_KEYS } from './storageKeys';

const LAST_BACKUP_AT_KEY = STORAGE_KEYS.LAST_BACKUP_AT;
const REMINDER_DAYS_KEY = STORAGE_KEYS.BACKUP_REMINDER_DAYS;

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
