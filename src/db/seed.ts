import { db } from './database';
import { scheduleAutoRepoSync } from './cloudSync';
import {
  canonicalizeHallName,
  canonicalizeMachineName,
  DEFAULT_HALL_NAMES,
  DEFAULT_HALLS,
  DEFAULT_MACHINE_NAMES,
  DEFAULT_MACHINES,
  normalizeBackupPayload,
  normalizeCompareKey,
  type DefaultHallSeed,
  type DefaultMachineSeed,
} from './normalize';
import { loadLocalTombstones, saveLocalTombstones } from './syncMerge';
import type { BackupPayload, HallPreset, MachinePreset } from './types';

export {
  canonicalizeHallName,
  canonicalizeMachineName,
  DEFAULT_HALL_NAMES,
  DEFAULT_HALLS,
  DEFAULT_MACHINE_NAMES,
  DEFAULT_MACHINES,
  type DefaultHallSeed,
  type DefaultMachineSeed,
};

const SEED_STORAGE_KEY = 'slot-companion:seed-version';
const CURRENT_SEED_VERSION = 5;

/**
 * 複数端末や旧バージョンのランダムID生成で重複してしまった店舗・機種プリセットを1件へ統合し、
 * 店舗名・機種名の正式名称化、交換率の構造化、および過去実戦へのID紐付けを一括実行する。
 * 重複削除分はトゥームストーンに記録するため、GitHub双方向同期先にも綺麗に反映される。
 */
export async function dedupePresetsAndNormalize(): Promise<{
  changed: boolean;
  removedHalls: number;
  removedMachines: number;
  updatedSessions: number;
}> {
  const [halls, machines, members, sessions, counterRecords, dayGroupSettlements] =
    await Promise.all([
      db.halls.toArray(),
      db.machines.toArray(),
      db.members.toArray(),
      db.sessions.toArray(),
      db.counterRecords.toArray(),
      db.dayGroupSettlements.toArray(),
    ]);

  const currentTombstones = loadLocalTombstones();
  const currentPayload: BackupPayload = {
    app: 'slot-companion',
    schemaVersion: 5,
    exportedAt: new Date().toISOString(),
    data: {
      halls,
      machines,
      members,
      sessions,
      counterRecords,
      dayGroupSettlements,
      tombstones: currentTombstones,
    },
  };

  const result = normalizeBackupPayload(currentPayload);
  if (!result.changed) {
    return {
      changed: false,
      removedHalls: 0,
      removedMachines: 0,
      updatedSessions: 0,
    };
  }

  const next = result.payload.data;
  await db.transaction(
    'rw',
    [db.halls, db.machines, db.members, db.sessions, db.counterRecords, db.dayGroupSettlements],
    async () => {
      await Promise.all([
        db.halls.clear(),
        db.machines.clear(),
        db.members.clear(),
        db.sessions.clear(),
        db.counterRecords.clear(),
        db.dayGroupSettlements.clear(),
      ]);

      if (next.halls.length > 0) await db.halls.bulkPut(next.halls);
      if ((next.machines ?? []).length > 0) await db.machines.bulkPut(next.machines!);
      if ((next.members ?? []).length > 0) await db.members.bulkPut(next.members!);
      if (next.sessions.length > 0) await db.sessions.bulkPut(next.sessions);
      if (next.counterRecords.length > 0) await db.counterRecords.bulkPut(next.counterRecords);
      if ((next.dayGroupSettlements ?? []).length > 0) {
        await db.dayGroupSettlements.bulkPut(next.dayGroupSettlements!);
      }
    }
  );

  saveLocalTombstones(next.tombstones ?? []);
  scheduleAutoRepoSync();

  return {
    changed: true,
    removedHalls: result.removedHalls,
    removedMachines: result.removedMachines,
    updatedSessions: result.updatedSessions,
  };
}

let seedPromise: Promise<void> | null = null;

/**
 * 初期の店舗・機種プリセット、未設定の初期判別カウンター項目、および重複・正式名称整理を自動実行する。
 * 既存の実戦履歴・カスタム項目は一切消さない。
 */
export function ensureInitialPresets(): Promise<void> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    // 起動のたびに既存の重複や旧表記・スキーマ差分をチェック＆正規化する（差分が無ければ書き込みゼロ）
    await dedupePresetsAndNormalize();

    let doneVersion = 0;
    try {
      doneVersion = Number(window.localStorage.getItem(SEED_STORAGE_KEY) || '0');
      if (doneVersion >= CURRENT_SEED_VERSION) return;
    } catch {
      // localStorage 利用不可時はそのまま続行
    }

    const baseTime = Date.now();
    let addedAny = false;

    await db.transaction('rw', [db.halls, db.machines], async () => {
      const [existingHalls, existingMachines] = await Promise.all([
        db.halls.toArray(),
        db.machines.toArray(),
      ]);

      // v1: 初期店舗の登録（固定IDで複数端末重複を防止）
      if (doneVersion < 1) {
        const hallKeys = new Set(
          existingHalls.map((h) => normalizeCompareKey(canonicalizeHallName(h.name)))
        );
        const hallIds = new Set(existingHalls.map((h) => h.id));
        const newHalls: HallPreset[] = [];
        DEFAULT_HALLS.forEach((seed, index) => {
          const seedKey = normalizeCompareKey(seed.name);
          if (!hallKeys.has(seedKey) && !hallIds.has(seed.id)) {
            const ts = baseTime - index;
            newHalls.push({
              id: seed.id,
              name: seed.name,
              exchangeRateType: 'none',
              loanMedals: null,
              exchangeMedals: null,
              exchangeRateLabel: '',
              replayMemo: '',
              createdAt: ts,
              updatedAt: ts,
            });
          }
        });
        if (newHalls.length > 0) {
          await db.halls.bulkAdd(newHalls);
          addedAny = true;
        }
      }

      // 初期機種・判別カウンター定義の登録および補完
      const existingMachineByKey = new Map(
        existingMachines.map((m) => [normalizeCompareKey(canonicalizeMachineName(m.name)), m])
      );
      const existingMachineIds = new Set(existingMachines.map((m) => m.id));
      const newMachines: MachinePreset[] = [];

      for (let index = 0; index < DEFAULT_MACHINES.length; index += 1) {
        const seed = DEFAULT_MACHINES[index];
        const seedKey = normalizeCompareKey(seed.name);
        const existing = existingMachineByKey.get(seedKey);

        if (!existing && !existingMachineIds.has(seed.id)) {
          const isNewInV4 = seed.id === 'seed-machine-sao2';
          if (doneVersion < 1 || (doneVersion < 4 && isNewInV4)) {
            const ts = baseTime - index;
            newMachines.push({
              id: seed.id,
              name: seed.name,
              memo: seed.memo,
              counterDefs: seed.counterDefs.map((d) => ({ ...d })),
              createdAt: ts,
              updatedAt: ts,
            });
          }
        } else if (existing && (!existing.counterDefs || existing.counterDefs.length === 0)) {
          await db.machines.update(existing.id, {
            memo: existing.memo || seed.memo,
            counterDefs: seed.counterDefs.map((d) => ({ ...d })),
            updatedAt: baseTime,
          });
          addedAny = true;
        } else if (existing && existing.counterDefs && doneVersion < 3) {
          const seedDefById = new Map(seed.counterDefs.map((d) => [d.id, d]));
          let changed = false;
          const patched = existing.counterDefs.map((d) => {
            const sd = seedDefById.get(d.id);
            if (!sd) return d;
            const next = {
              ...d,
              icon: d.icon ?? sd.icon,
              rarity: d.rarity ?? sd.rarity,
              combineGroup: d.combineGroup ?? sd.combineGroup,
            };
            if (
              next.icon !== d.icon ||
              next.rarity !== d.rarity ||
              next.combineGroup !== d.combineGroup
            ) {
              changed = true;
            }
            return next;
          });
          if (changed) {
            await db.machines.update(existing.id, {
              counterDefs: patched,
              updatedAt: baseTime,
            });
            addedAny = true;
          }
        }
      }

      if (newMachines.length > 0) {
        await db.machines.bulkAdd(newMachines);
        addedAny = true;
      }
    });

    if (addedAny) {
      await dedupePresetsAndNormalize();
      scheduleAutoRepoSync();
    }

    try {
      window.localStorage.setItem(SEED_STORAGE_KEY, String(CURRENT_SEED_VERSION));
    } catch {
      // 無視
    }
  })();

  return seedPromise;
}
