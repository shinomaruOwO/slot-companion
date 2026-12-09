import { db } from './database';
import { recordTombstone } from './syncMerge';
import { scheduleAutoRepoSync } from './cloudSync';
import type { HallPreset, MachineCounterDef, MachinePreset } from './types';

const SEED_STORAGE_KEY = 'slot-companion:seed-version';
const CURRENT_SEED_VERSION = 4;

export interface DefaultHallSeed {
  id: string;
  name: string;
}

export const DEFAULT_HALLS: readonly DefaultHallSeed[] = [
  { id: 'seed-hall-island-akihabara', name: 'アイランド秋葉原' },
  { id: 'seed-hall-sparkle-v', name: 'スパークルⅤ' },
] as const;

export const DEFAULT_HALL_NAMES = DEFAULT_HALLS.map((h) => h.name);

export interface DefaultMachineSeed {
  id: string;
  name: string;
  memo: string;
  counterDefs: MachineCounterDef[];
}

export const DEFAULT_MACHINES: readonly DefaultMachineSeed[] = [
  {
    id: 'seed-machine-monkey-turn-v',
    name: 'モンキーターンV',
    memo: '5枚役は通常・AT共通で設定差大（設定1: 1/38.15 〜 設定6: 1/22.53）。1000〜2000G目安で総合判断。',
    counterDefs: [
      {
        id: 'monkey-5mai',
        label: '5枚役',
        kind: 'count',
        icon: 'bell',
        rarity: 'normal',
        showPerGame: true,
        referenceText: '設定1: 1/38.15 / 2: 1/36.86 / 4: 1/30.27 / 5: 1/24.51 / 6: 1/22.53（通常・AT共通）',
      },
      {
        id: 'monkey-gekisou-ex',
        label: '激走チャージ中レア役 → EX獲得',
        kind: 'rate',
        icon: 'chance',
        rarity: 'normal',
        denomLabel: 'レア役',
        numerLabel: 'EX獲得',
        referenceText: 'ボート・弱チェ目安：設定1: 25.0% / 2: 26.2%〜 高設定ほど優遇',
      },
      {
        id: 'monkey-direct',
        label: 'AT直撃',
        kind: 'count',
        icon: 'star',
        rarity: 'strong',
        showPerGame: false,
        referenceText: 'レア役からのAT直撃回数メモ（設定4以上で優遇）',
      },
    ],
  },
  {
    id: 'seed-machine-otome5',
    name: '戦国乙女5',
    memo: '巫女ポイント0ptからの乙女アタック当選率はカンスケ滞在時を除外してカウント。リールロック2段階はAT直撃50% / 乙女アタック50%（設定差なし）。',
    counterDefs: [
      {
        id: 'otome5-pt-attack',
        label: '規定ポイント → 乙女アタック',
        kind: 'rate',
        icon: 'trophy',
        rarity: 'normal',
        denomLabel: '0pt到達',
        numerLabel: '当選',
        referenceText: '設定1: 20.3% / 2: 21.4% / 3: 23.2% / 4: 24.7% / 5: 25.2% / 6: 25.7%（※カンスケ除外）',
      },
      {
        id: 'otome5-lock2',
        label: '2段階ロック',
        kind: 'count',
        icon: 'chance',
        rarity: 'strong',
        showPerGame: false,
        referenceText: 'AT直撃50% / 非当選時50%で乙女アタック（設定差なし・回数メモ）',
      },
    ],
  },
  {
    id: 'seed-machine-kabaneri-kaimon',
    name: '甲鉄城のカバネリ 海門決戦',
    memo: '下段ベルはマイスロ非カウントのため手動カウント。単独チャンス目発光率は非高確・非前兆中を目安に集計。',
    counterDefs: [
      {
        id: 'kabaneri-mumei-flash',
        label: '無名チャンス目 発光率',
        kind: 'rate',
        icon: 'chance',
        rarity: 'normal',
        combineGroup: '3チャンス目合算',
        denomLabel: '無名チ目',
        numerLabel: '発光',
        referenceText: '単独チ目発光目安：設定1〜3 約12.6% / 設定4 約17.7% / 設定5・6 約20.0%',
      },
      {
        id: 'kabaneri-ikoma-flash',
        label: '生駒チャンス目 発光率',
        kind: 'rate',
        icon: 'watermelon',
        rarity: 'normal',
        combineGroup: '3チャンス目合算',
        denomLabel: '生駒チ目',
        numerLabel: '発光',
        referenceText: '単独チ目発光目安：設定1〜3 約12.6% / 設定4 約17.7% / 設定5・6 約20.0%',
      },
      {
        id: 'kabaneri-mima-flash',
        label: '美馬チャンス目 発光率',
        kind: 'rate',
        icon: 'cherry',
        rarity: 'normal',
        combineGroup: '3チャンス目合算',
        denomLabel: '美馬チ目',
        numerLabel: '発光',
        referenceText: '単独チ目発光目安：設定1〜3 約12.6% / 設定4 約17.7% / 設定5・6 約20.0%',
      },
      {
        id: 'kabaneri-gedan-bell',
        label: '下段ベル（共通13枚ベル）',
        kind: 'count',
        icon: 'bell',
        rarity: 'normal',
        showPerGame: true,
        referenceText: '設定1: 1/121.1 / 2: 1/114.4 / 3: 1/112.8 / 4: 1/106.2 / 5: 1/104.2 / 6: 1/99.1',
      },
    ],
  },
  {
    id: 'seed-machine-magireco',
    name: 'マギアレコード',
    memo: 'スイカからのCZ当選率は「さなモード」滞在時が全設定共通50%になるため、さなモード示唆中はサンプルから除外。',
    counterDefs: [
      {
        id: 'magireco-suika-cz',
        label: 'スイカ → マギアチャレンジ',
        kind: 'rate',
        icon: 'watermelon',
        rarity: 'normal',
        denomLabel: 'スイカ',
        numerLabel: '当選',
        referenceText: '設定1: 20.3% / 2: 22.7% / 3: 25.0% / 4: 28.1% / 5: 30.9% / 6: 33.6%（※黒江含む・さな除外）',
      },
      {
        id: 'magireco-weak-cherry',
        label: '弱チェリー',
        kind: 'count',
        icon: 'cherry',
        rarity: 'normal',
        showPerGame: true,
        referenceText: '小役カウント・確率確認用（総G数入力で確率表示）',
      },
    ],
  },
  {
    id: 'seed-machine-tokyo-ghoul',
    name: '東京喰種',
    memo: 'AT初当り（設定1: 1/394.4 〜 設定6: 1/261.3）と100G以内CZ当選率、上位CZ「大喰いの利世」出現率が軸。',
    counterDefs: [
      {
        id: 'ghoul-cz-100g',
        label: '100G以内 CZ当選率',
        kind: 'rate',
        icon: 'trophy',
        rarity: 'normal',
        denomLabel: 'CZ初当り',
        numerLabel: '100G以内',
        referenceText: '目安：設定1 約19.5% 〜 設定6 約36.0%（高設定ほど早期CZ優遇）',
      },
      {
        id: 'ghoul-rize-cz',
        label: '大喰いの利世（上位CZ）',
        kind: 'count',
        icon: 'trophy',
        rarity: 'strong',
        showPerGame: true,
        referenceText: '設定1: 1/2079.1 〜 設定6: 1/1074.9（約2倍の設定差）',
      },
      {
        id: 'ghoul-direct',
        label: 'AT直撃',
        kind: 'count',
        icon: 'star',
        rarity: 'strong',
        showPerGame: false,
        referenceText: '設定1: 約1/28460 〜 設定6: 約1/7036（リプレイ等からの直撃）',
      },
    ],
  },
  {
    id: 'seed-machine-sao2',
    name: 'ソードアート・オンラインⅡ',
    memo: 'CZ・AT初当り（設定6はCZ 1/191.7・AT 1/269.6と突出）、CZ前半失敗時の逆転当選率、強チェリーCZ当選率、AT終了画面（Yシャツ2以上/お風呂3以上/水着4以上/パジャマ6確）が軸。',
    counterDefs: [
      {
        id: 'sao2-cz-reverse',
        label: 'CZ前半失敗 → 逆転当選率',
        kind: 'rate',
        icon: 'trophy',
        rarity: 'strong',
        denomLabel: '前半失敗',
        numerLabel: '逆転当選',
        referenceText: '設定1: 約1.6% 〜 設定6: 約15.6%（偶数・高設定ほど逆転当選優遇）',
      },
      {
        id: 'sao2-strong-cherry-cz',
        label: '強チェリー → CZ当選',
        kind: 'rate',
        icon: 'cherry',
        rarity: 'strong',
        denomLabel: '強チェリー',
        numerLabel: 'CZ当選',
        referenceText: '低確・高確ともに高設定ほどスコードロンバトル（CZ）当選優遇',
      },
      {
        id: 'sao2-cz-hit',
        label: 'CZ初当り',
        kind: 'count',
        icon: 'star',
        rarity: 'normal',
        showPerGame: true,
        referenceText: '設定1: 1/238.4 / 2: 1/232.3 / 3: 1/232.7 / 4: 1/218.9 / 5: 1/225.2 / 6: 1/191.7',
      },
      {
        id: 'sao2-at-hit',
        label: 'AT初当り',
        kind: 'count',
        icon: 'seven',
        rarity: 'strong',
        showPerGame: true,
        referenceText: '設定1: 1/386.2 / 2: 1/364.3 / 3: 1/368.1 / 4: 1/326.8 / 5: 1/340.6 / 6: 1/269.6',
      },
      {
        id: 'sao2-strong-chance-b',
        label: '強チャンス目B',
        kind: 'count',
        icon: 'chance',
        rarity: 'strong',
        showPerGame: true,
        referenceText: '通常・AT中共通で設定差あり（確定CZ抽選にも注目）',
      },
    ],
  },
];

export const DEFAULT_MACHINE_NAMES = DEFAULT_MACHINES.map((m) => m.name);

const SPARKLE_HALL_PATTERN =
  /^(スパークルファイブ|スパークル\s*[5５vVⅤ]|sparkle\s*(five|5|v))$/i;

const MONKEY_TURN_PATTERN =
  /^(モンキーターン\s*[vVⅤ5５]|スマスロ\s*モンキーターン\s*[vVⅤ5５])$/i;

const SAO2_PATTERN =
  /^(ソードアート[・･\s]*オンライン\s*[2２Ⅱ]|スマスロ\s*ソードアート[・･\s]*オンライン\s*[2２Ⅱ]|sao\s*[2２Ⅱ]|スマスロ\s*sao\s*[2２Ⅱ])$/i;

export function canonicalizeHallName(name: string): string {
  const trimmed = name.trim();
  if (SPARKLE_HALL_PATTERN.test(trimmed)) return 'スパークルⅤ';
  return trimmed;
}

export function canonicalizeMachineName(name: string): string {
  const trimmed = name.trim();
  if (MONKEY_TURN_PATTERN.test(trimmed)) return 'モンキーターンV';
  if (SAO2_PATTERN.test(trimmed)) return 'ソードアート・オンラインⅡ';
  return trimmed;
}

function hallRichnessScore(h: HallPreset): number {
  let score = 0;
  if (h.exchangeRateType && h.exchangeRateType !== 'none') score += 10;
  if (h.exchangeRateLabel.trim()) score += 10;
  if (h.replayMemo.trim()) score += 10;
  if (h.name.trim() === 'スパークルⅤ') score += 2;
  if (h.id.startsWith('seed-hall-')) score += 1;
  return score;
}

function machineRichnessScore(m: MachinePreset): number {
  let score = (m.counterDefs?.length ?? 0) * 10;
  if (m.memo.trim()) score += 5;
  if (m.id.startsWith('seed-machine-')) score += 1;
  return score;
}

function mergeCounterDefLists(base: MachineCounterDef[], extra: MachineCounterDef[]): MachineCounterDef[] {
  const result = base.map((d) => ({ ...d }));
  const seenIds = new Set(result.map((d) => d.id));
  const seenLabels = new Set(result.map((d) => d.label.trim().toLowerCase()));
  for (const d of extra) {
    const labelKey = d.label.trim().toLowerCase();
    if (seenIds.has(d.id) || (labelKey && seenLabels.has(labelKey))) continue;
    seenIds.add(d.id);
    if (labelKey) seenLabels.add(labelKey);
    result.push({ ...d });
  }
  return result;
}

/**
 * 複数端末や旧バージョンのランダムID生成で重複してしまった店舗・機種プリセットを安全に1件へ統合し、
 * 「スパークルファイブ」等の表記ゆれを過去実戦も含めて「スパークルⅤ」へ統一する。
 * 重複削除分はトゥームストーンに記録するため、GitHub双方向同期先にも綺麗に反映される。
 */
export async function dedupePresetsAndNormalize(): Promise<{
  changed: boolean;
  removedHalls: number;
  removedMachines: number;
  updatedSessions: number;
}> {
  const now = Date.now();
  const hallTombstones: { id: string; updatedAt: number }[] = [];
  const machineTombstones: { id: string; updatedAt: number }[] = [];
  let changed = false;
  let updatedSessions = 0;

  await db.transaction('rw', [db.halls, db.machines, db.sessions], async () => {
    const [halls, machines, sessions] = await Promise.all([
      db.halls.toArray(),
      db.machines.toArray(),
      db.sessions.toArray(),
    ]);

    // 1. 店舗プリセットの表記統一＆重複統合
    const hallGroups = new Map<string, HallPreset[]>();
    for (const h of halls) {
      const canonical = canonicalizeHallName(h.name);
      const key = canonical.toLowerCase();
      const list = hallGroups.get(key);
      if (list) list.push(h);
      else hallGroups.set(key, [h]);
    }

    const hallRedirect = new Map<string, HallPreset>();
    const canonicalHallByLower = new Map<string, HallPreset>();

    for (const [key, group] of hallGroups.entries()) {
      const sorted = [...group].sort(
        (a, b) => hallRichnessScore(b) - hallRichnessScore(a) || b.updatedAt - a.updatedAt
      );
      const keeper = { ...sorted[0] };
      const canonicalName = canonicalizeHallName(keeper.name);
      let keeperDirty = false;

      if (keeper.name !== canonicalName) {
        keeper.name = canonicalName;
        keeperDirty = true;
      }

      for (let i = 1; i < sorted.length; i += 1) {
        const dup = sorted[i];
        if (keeper.exchangeRateType === 'none' && dup.exchangeRateType !== 'none') {
          keeper.exchangeRateType = dup.exchangeRateType;
          keeper.exchangeRateLabel = dup.exchangeRateLabel;
          keeperDirty = true;
        }
        if (!keeper.replayMemo.trim() && dup.replayMemo.trim()) {
          keeper.replayMemo = dup.replayMemo;
          keeperDirty = true;
        }
        hallRedirect.set(dup.id, keeper);
        await db.halls.delete(dup.id);
        hallTombstones.push({ id: dup.id, updatedAt: dup.updatedAt });
        changed = true;
      }

      if (keeperDirty) {
        keeper.updatedAt = now;
        await db.halls.put(keeper);
        changed = true;
      }
      canonicalHallByLower.set(key, keeper);
    }

    // 2. 機種プリセットの表記統一＆重複統合
    const machineGroups = new Map<string, MachinePreset[]>();
    for (const m of machines) {
      const canonical = canonicalizeMachineName(m.name);
      const key = canonical.toLowerCase();
      const list = machineGroups.get(key);
      if (list) list.push(m);
      else machineGroups.set(key, [m]);
    }

    for (const group of machineGroups.values()) {
      const sorted = [...group].sort(
        (a, b) => machineRichnessScore(b) - machineRichnessScore(a) || b.updatedAt - a.updatedAt
      );
      const keeper = { ...sorted[0] };
      const canonicalName = canonicalizeMachineName(keeper.name);
      let keeperDirty = false;

      if (keeper.name !== canonicalName) {
        keeper.name = canonicalName;
        keeperDirty = true;
      }

      let mergedDefs = [...(keeper.counterDefs ?? [])];
      for (let i = 1; i < sorted.length; i += 1) {
        const dup = sorted[i];
        if (!keeper.memo.trim() && dup.memo.trim()) {
          keeper.memo = dup.memo;
          keeperDirty = true;
        }
        const beforeLen = mergedDefs.length;
        mergedDefs = mergeCounterDefLists(mergedDefs, dup.counterDefs ?? []);
        if (mergedDefs.length !== beforeLen) {
          keeperDirty = true;
        }
        await db.machines.delete(dup.id);
        machineTombstones.push({ id: dup.id, updatedAt: dup.updatedAt });
        changed = true;
      }

      if (keeperDirty) {
        keeper.counterDefs = mergedDefs;
        keeper.updatedAt = now;
        await db.machines.put(keeper);
        changed = true;
      }
    }

    // 3. 過去実戦レコードの店舗ID・店舗名（スパークルファイブ→スパークルⅤ等）・機種名表記ゆれ統一
    for (const s of sessions) {
      let sessionDirty = false;
      let nextHallId = s.hallId;
      let nextSnapshot = s.hallSnapshot;
      let nextMachineName = s.machineName;

      const canonicalSnapHall = canonicalizeHallName(s.hallSnapshot.name);
      const redirectedHall = s.hallId ? hallRedirect.get(s.hallId) : undefined;
      const matchedCanonicalHall =
        redirectedHall ?? canonicalHallByLower.get(canonicalSnapHall.toLowerCase());

      if (redirectedHall && nextHallId !== redirectedHall.id) {
        nextHallId = redirectedHall.id;
        sessionDirty = true;
      }
      if (canonicalSnapHall !== s.hallSnapshot.name.trim() && canonicalSnapHall) {
        nextSnapshot = {
          ...s.hallSnapshot,
          name: canonicalSnapHall,
          exchangeRateLabel:
            s.hallSnapshot.exchangeRateLabel || matchedCanonicalHall?.exchangeRateLabel || '',
          replayMemo: s.hallSnapshot.replayMemo || matchedCanonicalHall?.replayMemo || '',
        };
        if (matchedCanonicalHall && !nextHallId) {
          nextHallId = matchedCanonicalHall.id;
        }
        sessionDirty = true;
      }

      const canonicalMachine = canonicalizeMachineName(s.machineName);
      if (canonicalMachine !== s.machineName.trim() && canonicalMachine) {
        nextMachineName = canonicalMachine;
        sessionDirty = true;
      }

      if (sessionDirty) {
        await db.sessions.update(s.id, {
          hallId: nextHallId,
          hallSnapshot: nextSnapshot,
          machineName: nextMachineName,
          updatedAt: now,
        });
        updatedSessions += 1;
        changed = true;
      }
    }
  });

  for (const t of hallTombstones) {
    recordTombstone('halls', t.id, t.updatedAt);
  }
  for (const t of machineTombstones) {
    recordTombstone('machines', t.id, t.updatedAt);
  }

  if (changed) {
    scheduleAutoRepoSync();
  }

  return {
    changed,
    removedHalls: hallTombstones.length,
    removedMachines: machineTombstones.length,
    updatedSessions,
  };
}

let seedPromise: Promise<void> | null = null;

/**
 * 初期の店舗・機種プリセット、未設定の初期判別カウンター項目、および重複整理を自動実行する。
 * 既存の実戦履歴・カスタム項目は一切消さない。
 */
export function ensureInitialPresets(): Promise<void> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    let doneVersion = 0;
    try {
      doneVersion = Number(window.localStorage.getItem(SEED_STORAGE_KEY) || '0');
      if (doneVersion >= CURRENT_SEED_VERSION) return;
    } catch {
      // localStorage 利用不可時はそのまま続行
    }

    // まず既存の重複や「スパークルファイブ」表記を整理してから新規シードを補完
    await dedupePresetsAndNormalize();

    const baseTime = Date.now();
    let addedAny = false;

    await db.transaction('rw', [db.halls, db.machines], async () => {
      const [existingHalls, existingMachines] = await Promise.all([
        db.halls.toArray(),
        db.machines.toArray(),
      ]);

      // v1: 初期店舗の登録（固定IDで複数端末重複を防止）
      if (doneVersion < 1) {
        const hallNames = new Set(existingHalls.map((h) => canonicalizeHallName(h.name)));
        const hallIds = new Set(existingHalls.map((h) => h.id));
        const newHalls: HallPreset[] = [];
        DEFAULT_HALLS.forEach((seed, index) => {
          if (!hallNames.has(seed.name) && !hallIds.has(seed.id)) {
            const ts = baseTime - index;
            newHalls.push({
              id: seed.id,
              name: seed.name,
              exchangeRateType: 'none',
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

      // v1〜v4: 初期機種・判別カウンター定義の登録および補完（SAOⅡはv4で新規補完）
      const existingMachineByName = new Map(
        existingMachines.map((m) => [canonicalizeMachineName(m.name), m])
      );
      const existingMachineIds = new Set(existingMachines.map((m) => m.id));
      const newMachines: MachinePreset[] = [];

      for (let index = 0; index < DEFAULT_MACHINES.length; index += 1) {
        const seed = DEFAULT_MACHINES[index];
        const existing = existingMachineByName.get(seed.name);

        if (!existing && !existingMachineIds.has(seed.id)) {
          // v1初回、またはv4で追加された「ソードアート・オンラインⅡ」を補完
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
