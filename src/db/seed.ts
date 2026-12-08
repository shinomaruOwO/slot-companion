import { createId, db } from './database';
import type { HallPreset, MachineCounterDef, MachinePreset } from './types';

const SEED_STORAGE_KEY = 'slot-companion:seed-version';
const CURRENT_SEED_VERSION = 3;

export const DEFAULT_HALL_NAMES = ['アイランド秋葉原', 'スパークルファイブ'] as const;

export interface DefaultMachineSeed {
  name: string;
  memo: string;
  counterDefs: MachineCounterDef[];
}

export const DEFAULT_MACHINES: readonly DefaultMachineSeed[] = [
  {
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
];

export const DEFAULT_MACHINE_NAMES = DEFAULT_MACHINES.map((m) => m.name);

let seedPromise: Promise<void> | null = null;

/**
 * 初期の店舗・機種プリセット、および未設定の初期判別カウンター項目を自動登録する。
 * 既存データ（スマホで登録済みの実戦や店舗・カスタム項目）は一切消さない。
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

    const baseTime = Date.now();

    await db.transaction('rw', [db.halls, db.machines], async () => {
      const [existingHalls, existingMachines] = await Promise.all([
        db.halls.toArray(),
        db.machines.toArray(),
      ]);

      // v1: 初期店舗の登録
      if (doneVersion < 1) {
        const hallNames = new Set(existingHalls.map((h) => h.name.trim()));
        const newHalls: HallPreset[] = [];
        DEFAULT_HALL_NAMES.forEach((name, index) => {
          if (!hallNames.has(name)) {
            const ts = baseTime - index;
            newHalls.push({
              id: createId(),
              name,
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
        }
      }

      // v1/v2: 初期機種と初期判別カウンター定義の登録・補完
      const existingMachineByName = new Map(existingMachines.map((m) => [m.name.trim(), m]));
      const newMachines: MachinePreset[] = [];

      for (let index = 0; index < DEFAULT_MACHINES.length; index += 1) {
        const seed = DEFAULT_MACHINES[index];
        const existing = existingMachineByName.get(seed.name);

        if (!existing) {
          if (doneVersion < 1) {
            const ts = baseTime - index;
            newMachines.push({
              id: createId(),
              name: seed.name,
              memo: seed.memo,
              counterDefs: seed.counterDefs.map((d) => ({ ...d })),
              createdAt: ts,
              updatedAt: ts,
            });
          }
        } else if (!existing.counterDefs || existing.counterDefs.length === 0) {
          // v0.3/v0.4 からのアップデート時：既存の5機種に判別項目だけ安全に補完する
          await db.machines.update(existing.id, {
            memo: existing.memo || seed.memo,
            counterDefs: seed.counterDefs.map((d) => ({ ...d })),
          });
        } else if (doneVersion < 3) {
          // v3: 既存初期項目の未設定 icon / rarity / combineGroup を安全に補完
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
            await db.machines.update(existing.id, { counterDefs: patched });
          }
        }
      }

      if (newMachines.length > 0) {
        await db.machines.bulkAdd(newMachines);
      }
    });

    try {
      window.localStorage.setItem(SEED_STORAGE_KEY, String(CURRENT_SEED_VERSION));
    } catch {
      // 無視
    }
  })();

  return seedPromise;
}
