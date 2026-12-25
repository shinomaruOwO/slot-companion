import { normalizeBackupPayload } from './normalize';
import { readStorageItem, writeStorageItem } from './storage';
import { STORAGE_KEYS } from './storageKeys';
import type {
  BackupPayload,
  CounterRecord,
  DayGroupSettlement,
  HallPreset,
  MachinePreset,
  MachineRankingList,
  MediaAssetMeta,
  MemberPreset,
  SessionRecord,
  SyncEntityType,
  SyncTombstone,
} from './types';

export function extractSessionIdFromMediaOwnerKey(ownerKey: string): string | null {
  if (!ownerKey.startsWith('session:')) return null;
  const sid = ownerKey.slice('session:'.length).trim();
  return sid && sid !== 'unknown' ? sid : null;
}

const TOMBSTONES_KEY = STORAGE_KEYS.SYNC_TOMBSTONES;
const MAX_TOMBSTONES = 1000;
const TOMBSTONE_TTL_MS = 180 * 24 * 60 * 60 * 1000;

export function loadLocalTombstones(): SyncTombstone[] {
  try {
    const raw = readStorageItem(TOMBSTONES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - TOMBSTONE_TTL_MS;
    return parsed
      .filter(
        (t): t is SyncTombstone =>
          Boolean(t) &&
          typeof t.entity === 'string' &&
          typeof t.key === 'string' &&
          typeof t.deletedAt === 'number' &&
          t.deletedAt >= cutoff
      )
      .slice(-MAX_TOMBSTONES);
  } catch {
    return [];
  }
}

export function saveLocalTombstones(tombstones: SyncTombstone[]): void {
  try {
    const cutoff = Date.now() - TOMBSTONE_TTL_MS;
    const map = new Map<string, SyncTombstone>();
    for (const t of tombstones) {
      if (t.deletedAt < cutoff) continue;
      const k = `${t.entity}:${t.key}`;
      const prev = map.get(k);
      if (!prev || t.deletedAt > prev.deletedAt) {
        map.set(k, t);
      }
    }
    const list = Array.from(map.values())
      .sort((a, b) => a.deletedAt - b.deletedAt)
      .slice(-MAX_TOMBSTONES);
    writeStorageItem(TOMBSTONES_KEY, JSON.stringify(list));
  } catch {
    // 無視
  }
}

export function recordTombstone(
  entity: SyncEntityType,
  key: string,
  minTimestamp = 0
): void {
  const current = loadLocalTombstones();
  const deletedAt = Math.max(Date.now(), minTimestamp + 1);
  current.push({ entity, key, deletedAt });
  saveLocalTombstones(current);
}

export function clearTombstone(entity: SyncEntityType, key: string): void {
  const current = loadLocalTombstones().filter(
    (t) => !(t.entity === entity && t.key === key)
  );
  saveLocalTombstones(current);
}

function stableStringify(val: unknown): string {
  if (val === null || typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) return `[${val.map(stableStringify).join(',')}]`;
  const obj = val as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .filter((k) => obj[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
    .join(',')}}`;
}

function mergeCollection<T extends { updatedAt: number }>(
  entity: SyncEntityType,
  localItems: T[],
  remoteItems: T[],
  getKey: (item: T) => string,
  tombstoneMap: Map<string, number>,
  localOnlyPredicate?: (item: T) => boolean,
  resolveWinner?: (winner: T, other: T) => T
): {
  mergedLocal: T[];
  mergedRemote: T[];
  localChanged: boolean;
  remoteChanged: boolean;
  pulledCount: number;
  pushedCount: number;
} {
  const localMap = new Map<string, T>();
  for (const item of localItems) localMap.set(getKey(item), item);

  const remoteMap = new Map<string, T>();
  for (const item of remoteItems) remoteMap.set(getKey(item), item);

  const allKeys = new Set<string>([...localMap.keys(), ...remoteMap.keys()]);
  const mergedLocal: T[] = [];
  const mergedRemote: T[] = [];
  let localChanged = false;
  let remoteChanged = false;
  let pulledCount = 0;
  let pushedCount = 0;

  for (const key of allKeys) {
    const l = localMap.get(key);
    const r = remoteMap.get(key);
    const deletedAt = tombstoneMap.get(`${entity}:${key}`);

    // 進行中の実戦セッションはローカル専用で保護し、リモートへは送信しない（他端末での競合・巻き戻り防止）
    if (l && localOnlyPredicate?.(l)) {
      mergedLocal.push(l);
      if (r && !localOnlyPredicate(r)) {
        mergedRemote.push(r);
      } else if (r && localOnlyPredicate(r)) {
        // 旧バージョンでリモートに残っていた active レコードがあれば整理する
        remoteChanged = true;
      }
      continue;
    }

    // リモート側にのみ残っている active レコードは取り込まず無視する
    if (!l && r && localOnlyPredicate?.(r)) {
      remoteChanged = true;
      continue;
    }

    let winner: T | null = null;
    if (l && r) {
      if (l.updatedAt > r.updatedAt) {
        winner = resolveWinner ? resolveWinner(l, r) : l;
      } else if (r.updatedAt > l.updatedAt) {
        winner = resolveWinner ? resolveWinner(r, l) : r;
      } else {
        // 同時刻なら内容が同じか確認、違えばリモート側で収束
        const picked = stableStringify(l) === stableStringify(r) ? l : r;
        const other = picked === l ? r : l;
        winner = resolveWinner ? resolveWinner(picked, other) : picked;
      }
    } else {
      winner = l ?? r ?? null;
    }

    if (winner && deletedAt !== undefined && deletedAt >= winner.updatedAt) {
      // 削除トゥームストーンが最新なので削除を採用
      if (l) localChanged = true;
      if (r) remoteChanged = true;
      continue;
    }

    if (winner) {
      mergedLocal.push(winner);
      mergedRemote.push(winner);
      if (!l || stableStringify(l) !== stableStringify(winner)) {
        localChanged = true;
        pulledCount += 1;
      }
      if (!r || stableStringify(r) !== stableStringify(winner)) {
        remoteChanged = true;
        pushedCount += 1;
      }
    }
  }

  mergedLocal.sort((a, b) => getKey(a).localeCompare(getKey(b)));
  mergedRemote.sort((a, b) => getKey(a).localeCompare(getKey(b)));

  return { mergedLocal, mergedRemote, localChanged, remoteChanged, pulledCount, pushedCount };
}

export interface ReconcileResult {
  mergedPayload: BackupPayload;
  remotePayload: BackupPayload;
  localChanged: boolean;
  remoteChanged: boolean;
  pulledCount: number;
  pushedCount: number;
}

export interface ReconcileOptions {
  includeMediaAssets?: boolean;
}

/**
 * ローカルデータとリモートデータをレコード単位（updatedAt ＋ 削除トゥームストーン）で双方向マージする
 */
export function reconcilePayloads(
  local: BackupPayload,
  remote: BackupPayload,
  options?: ReconcileOptions
): ReconcileResult {
  const includeMediaAssets = options?.includeMediaAssets !== false;

  // トゥームストーンを統合（実時刻タイムスタンプかつ期限切れは除外）
  // 写真同期OFF端末ではローカルの mediaAssets トゥームストーンを混ぜず、リモートの写真を誤削除しない
  const cutoff = Date.now() - TOMBSTONE_TTL_MS;
  const tombstoneMap = new Map<string, number>();
  const localTombstones = includeMediaAssets
    ? (local.data.tombstones ?? [])
    : (local.data.tombstones ?? []).filter((t) => t.entity !== 'mediaAssets');
  const allTombstones = [...localTombstones, ...(remote.data.tombstones ?? [])];
  for (const t of allTombstones) {
    if (t.deletedAt > 1_000_000_000_000 && t.deletedAt < cutoff) continue;
    const k = `${t.entity}:${t.key}`;
    const prev = tombstoneMap.get(k);
    if (prev === undefined || t.deletedAt > prev) {
      tombstoneMap.set(k, t.deletedAt);
    }
  }

  const hallsRes = mergeCollection<HallPreset>(
    'halls',
    local.data.halls,
    remote.data.halls,
    (x) => x.id,
    tombstoneMap
  );
  const machinesRes = mergeCollection<MachinePreset>(
    'machines',
    local.data.machines ?? [],
    remote.data.machines ?? [],
    (x) => x.id,
    tombstoneMap
  );
  const membersRes = mergeCollection<MemberPreset>(
    'members',
    local.data.members ?? [],
    remote.data.members ?? [],
    (x) => x.id,
    tombstoneMap
  );
  const sessionsRes = mergeCollection<SessionRecord>(
    'sessions',
    local.data.sessions,
    remote.data.sessions,
    (x) => x.id,
    tombstoneMap,
    (s) => s.status === 'active'
  );
  const activeSessionIds = new Set(
    sessionsRes.mergedLocal.filter((s) => s.status === 'active').map((s) => s.id)
  );
  const countersRes = mergeCollection<CounterRecord>(
    'counterRecords',
    local.data.counterRecords,
    remote.data.counterRecords,
    (x) => x.id,
    tombstoneMap,
    (c) => activeSessionIds.has(c.sessionId)
  );
  const settlementsRes = mergeCollection<DayGroupSettlement>(
    'dayGroupSettlements',
    local.data.dayGroupSettlements ?? [],
    remote.data.dayGroupSettlements ?? [],
    (x) => x.dateKey,
    tombstoneMap
  );
  const rankingsRes = mergeCollection<MachineRankingList>(
    'machineRankings',
    local.data.machineRankings ?? [],
    remote.data.machineRankings ?? [],
    (x) => x.id,
    tombstoneMap
  );

  const preserveRemoteLink = (winner: MediaAssetMeta, other: MediaAssetMeta): MediaAssetMeta => {
    const remotePath = winner.remotePath || other.remotePath;
    const remoteSha = winner.remoteSha || other.remoteSha;
    if (remotePath === winner.remotePath && remoteSha === winner.remoteSha) {
      return winner;
    }
    return {
      ...winner,
      ...(remotePath ? { remotePath } : {}),
      ...(remoteSha ? { remoteSha } : {}),
    };
  };

  const mediaRes = includeMediaAssets
    ? mergeCollection<MediaAssetMeta>(
        'mediaAssets',
        local.data.mediaAssets ?? [],
        remote.data.mediaAssets ?? [],
        (x) => x.id,
        tombstoneMap,
        (m) => {
          const sid = extractSessionIdFromMediaOwnerKey(m.ownerKey);
          return sid !== null && activeSessionIds.has(sid);
        },
        preserveRemoteLink
      )
    : null;

  // 統合済みトゥームストーン配列（新しい順に上限件数へ絞った上で決定論的ソート）
  const mergedTombstones: SyncTombstone[] = Array.from(tombstoneMap.entries())
    .map(([composite, deletedAt]) => {
      const idx = composite.indexOf(':');
      return {
        entity: composite.slice(0, idx) as SyncEntityType,
        key: composite.slice(idx + 1),
        deletedAt,
      };
    })
    .sort((a, b) => b.deletedAt - a.deletedAt)
    .slice(0, MAX_TOMBSTONES)
    .sort((a, b) => a.entity.localeCompare(b.entity) || a.key.localeCompare(b.key));

  const exportedAt = new Date().toISOString();

  // マージ後のペイロードに対して正式名称統一・重複統合・v6スキーマ正規化を適用する
  const rawMergedLocal: BackupPayload = {
    app: 'slot-companion',
    schemaVersion: 6,
    exportedAt,
    data: {
      halls: hallsRes.mergedLocal,
      machines: machinesRes.mergedLocal,
      members: membersRes.mergedLocal,
      sessions: sessionsRes.mergedLocal,
      counterRecords: countersRes.mergedLocal,
      dayGroupSettlements: settlementsRes.mergedLocal,
      machineRankings: rankingsRes.mergedLocal,
      ...(includeMediaAssets && mediaRes
        ? { mediaAssets: mediaRes.mergedLocal }
        : {}),
      tombstones: mergedTombstones,
    },
  };

  const normalized = normalizeBackupPayload(rawMergedLocal);
  const finalLocalPayload = normalized.payload;

  // リモート送信ペイロードからは進行中（active）セッションと紐づくカウンター・写真を除外。
  // ローカルactiveと同IDのリモートcompletedセッションが存在する場合は mergedRemote 側から復元保持する。
  const finalActiveIds = new Set(
    finalLocalPayload.data.sessions.filter((s) => s.status === 'active').map((s) => s.id)
  );
  const remoteCompletedOverlappingLocalActive = sessionsRes.mergedRemote.filter(
    (s) => s.status !== 'active' && finalActiveIds.has(s.id)
  );
  const remoteCountersOverlappingLocalActive = countersRes.mergedRemote.filter((c) =>
    remoteCompletedOverlappingLocalActive.some((s) => s.id === c.sessionId)
  );

  let finalRemoteMediaAssets: MediaAssetMeta[] | undefined;
  if (includeMediaAssets && mediaRes) {
    const overlappingCompletedIds = new Set(
      remoteCompletedOverlappingLocalActive.map((s) => s.id)
    );
    const remoteMediaOverlappingLocalActive = mediaRes.mergedRemote.filter((m) => {
      const sid = extractSessionIdFromMediaOwnerKey(m.ownerKey);
      return sid !== null && overlappingCompletedIds.has(sid);
    });
    finalRemoteMediaAssets = [
      ...(finalLocalPayload.data.mediaAssets ?? []).filter((m) => {
        const sid = extractSessionIdFromMediaOwnerKey(m.ownerKey);
        return sid === null || !finalActiveIds.has(sid);
      }),
      ...remoteMediaOverlappingLocalActive,
    ].sort((a, b) => a.id.localeCompare(b.id));
  } else if (remote.data.mediaAssets !== undefined) {
    // 写真同期OFF時はリモート側の mediaAssets メタデータをそのまま温存する
    finalRemoteMediaAssets = remote.data.mediaAssets;
  }

  const finalRemotePayload: BackupPayload = {
    ...finalLocalPayload,
    data: {
      ...finalLocalPayload.data,
      sessions: [
        ...finalLocalPayload.data.sessions.filter((s) => s.status !== 'active'),
        ...remoteCompletedOverlappingLocalActive,
      ],
      counterRecords: [
        ...finalLocalPayload.data.counterRecords.filter((c) => !finalActiveIds.has(c.sessionId)),
        ...remoteCountersOverlappingLocalActive,
      ],
      ...(finalRemoteMediaAssets !== undefined ? { mediaAssets: finalRemoteMediaAssets } : {}),
    },
  };

  const canonicalizeDataForDiff = (d: BackupPayload['data'], compareTombstonesMedia: boolean) => ({
    halls: [...d.halls].sort((a, b) => a.id.localeCompare(b.id)),
    machines: [...(d.machines ?? [])].sort((a, b) => a.id.localeCompare(b.id)),
    members: [...(d.members ?? [])].sort((a, b) => a.id.localeCompare(b.id)),
    sessions: [...d.sessions].sort((a, b) => a.id.localeCompare(b.id)),
    counterRecords: [...d.counterRecords].sort((a, b) => a.id.localeCompare(b.id)),
    dayGroupSettlements: [...(d.dayGroupSettlements ?? [])].sort((a, b) =>
      a.dateKey.localeCompare(b.dateKey)
    ),
    machineRankings: [...(d.machineRankings ?? [])].sort((a, b) => a.id.localeCompare(b.id)),
    ...(includeMediaAssets
      ? { mediaAssets: [...(d.mediaAssets ?? [])].sort((a, b) => a.id.localeCompare(b.id)) }
      : {}),
    tombstones: [...(d.tombstones ?? [])]
      .filter((t) => compareTombstonesMedia || t.entity !== 'mediaAssets')
      .sort((a, b) => a.entity.localeCompare(b.entity) || a.key.localeCompare(b.key)),
  });

  const localChanged =
    hallsRes.localChanged ||
    machinesRes.localChanged ||
    membersRes.localChanged ||
    sessionsRes.localChanged ||
    countersRes.localChanged ||
    settlementsRes.localChanged ||
    rankingsRes.localChanged ||
    (mediaRes?.localChanged ?? false) ||
    stableStringify(canonicalizeDataForDiff(local.data, includeMediaAssets)) !==
      stableStringify(canonicalizeDataForDiff(finalLocalPayload.data, includeMediaAssets));

  const remoteChanged =
    hallsRes.remoteChanged ||
    machinesRes.remoteChanged ||
    membersRes.remoteChanged ||
    sessionsRes.remoteChanged ||
    countersRes.remoteChanged ||
    settlementsRes.remoteChanged ||
    rankingsRes.remoteChanged ||
    (mediaRes?.remoteChanged ?? false) ||
    stableStringify(canonicalizeDataForDiff(remote.data, true)) !==
      stableStringify(canonicalizeDataForDiff(finalRemotePayload.data, true));

  const pulledCount =
    hallsRes.pulledCount +
    machinesRes.pulledCount +
    membersRes.pulledCount +
    sessionsRes.pulledCount +
    countersRes.pulledCount +
    settlementsRes.pulledCount +
    rankingsRes.pulledCount +
    (mediaRes?.pulledCount ?? 0);

  const pushedCount =
    hallsRes.pushedCount +
    machinesRes.pushedCount +
    membersRes.pushedCount +
    sessionsRes.pushedCount +
    countersRes.pushedCount +
    settlementsRes.pushedCount +
    rankingsRes.pushedCount +
    (mediaRes?.pushedCount ?? 0);

  return {
    mergedPayload: finalLocalPayload,
    remotePayload: finalRemotePayload,
    localChanged,
    remoteChanged,
    pulledCount,
    pushedCount,
  };
}
