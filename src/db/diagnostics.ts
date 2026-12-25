import { readStorageItem, removeStorageItem, writeStorageItem } from './storage';
import { STORAGE_KEYS } from './storageKeys';

export type DiagnosticLevel = 'info' | 'warn' | 'error';
export type DiagnosticCategory = 'error' | 'sync' | 'storage' | 'pwa';

export interface DiagnosticEntry {
  at: string;
  level: DiagnosticLevel;
  category: DiagnosticCategory;
  message: string;
}

const MAX_DIAGNOSTIC_ENTRIES = 50;

export function loadDiagnostics(): DiagnosticEntry[] {
  try {
    const raw = readStorageItem(STORAGE_KEYS.DIAGNOSTIC_LOGS);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is DiagnosticEntry =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as DiagnosticEntry).at === 'string' &&
          typeof (item as DiagnosticEntry).level === 'string' &&
          typeof (item as DiagnosticEntry).category === 'string' &&
          typeof (item as DiagnosticEntry).message === 'string'
      )
      .slice(-MAX_DIAGNOSTIC_ENTRIES);
  } catch {
    return [];
  }
}

export function recordDiagnostic(
  level: DiagnosticLevel,
  category: DiagnosticCategory,
  message: string
): void {
  try {
    const current = loadDiagnostics();
    const safeMessage = message.replace(/\s+/g, ' ').trim().slice(0, 280);
    current.push({
      at: new Date().toISOString(),
      level,
      category,
      message: safeMessage,
    });
    writeStorageItem(
      STORAGE_KEYS.DIAGNOSTIC_LOGS,
      JSON.stringify(current.slice(-MAX_DIAGNOSTIC_ENTRIES))
    );
  } catch {
    // ストレージ満杯・プライベートモード時は無視
  }
}

export function clearDiagnostics(): void {
  removeStorageItem(STORAGE_KEYS.DIAGNOSTIC_LOGS);
}

export function formatDiagnosticsText(appVersion: string): string {
  const entries = loadDiagnostics();
  const header = [
    `Slot Companion Diagnostics (${appVersion})`,
    `Exported: ${new Date().toISOString()}`,
    `UserAgent: ${typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown'}`,
    `Entries: ${entries.length}`,
    '---',
  ];
  if (entries.length === 0) {
    return [...header, '(記録されたイベントはありません)'].join('\n');
  }
  const lines = entries
    .slice()
    .reverse()
    .map((e) => `[${e.at}] [${e.level.toUpperCase()}] [${e.category}] ${e.message}`);
  return [...header, ...lines].join('\n');
}
