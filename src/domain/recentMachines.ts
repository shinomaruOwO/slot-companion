import type { SessionRecord } from '../db/types';

export interface RecentMachinePick {
  key: string;
  machineId: string | null;
  machineName: string;
  hallId: string | null;
  hallName: string;
  lastPlayedAt: number;
}

function normalizeMachineKey(name: string): string {
  return name.trim().toLowerCase().replace(/[\s\u3000]+/g, '');
}

/**
 * 完了済みの実戦履歴から、直近で打った機種を重複除外して新しい順に抽出する。
 * ノリ打ち調整用の旧疑似行は除外する。
 */
export function extractRecentMachinePicks(
  sessions: readonly SessionRecord[],
  limit = 3
): RecentMachinePick[] {
  if (limit <= 0) return [];

  const completed = sessions
    .filter((s) => {
      if (s.status !== 'completed') return false;
      const trimmed = s.machineName.trim();
      if (!trimmed) return false;
      if (trimmed.startsWith('ノリ打ち精算')) return false;
      return true;
    })
    .sort((a, b) => b.startedAt - a.startedAt);

  const seen = new Set<string>();
  const picks: RecentMachinePick[] = [];

  for (const s of completed) {
    const key = normalizeMachineKey(s.machineName);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    picks.push({
      key,
      machineId: s.machineId ?? null,
      machineName: s.machineName.trim(),
      hallId: s.hallId ?? null,
      hallName: s.hallSnapshot?.name?.trim() ?? '',
      lastPlayedAt: s.startedAt,
    });
    if (picks.length >= limit) break;
  }

  return picks;
}
