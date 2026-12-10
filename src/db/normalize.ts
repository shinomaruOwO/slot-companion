import type {
  BackupPayload,
  DayGroupSettlement,
  ExchangeRateType,
  HallPreset,
  HallSnapshot,
  LegacyExchangeRateType,
  MachineCounterDef,
  MachinePreset,
  SessionRecord,
  SyncEntityType,
  SyncTombstone,
} from './types';

export interface DefaultHallSeed {
  id: string;
  name: string;
}

export const DEFAULT_HALLS: readonly DefaultHallSeed[] = [
  { id: 'seed-hall-island-akihabara', name: 'アイランド秋葉原店' },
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
    name: 'スマスロモンキーターンV',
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
    name: 'L戦国乙女5 業火を穿つ宿焔の双刃',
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
    name: 'スマスロ 甲鉄城のカバネリ 海門決戦',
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
    name: 'スマスロ マギアレコード 魔法少女まどか☆マギカ外伝',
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
    name: 'L 東京喰種',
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
    name: 'スロット ソードアート・オンラインⅡ',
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

/**
 * 全角半角・ローマ数字・スペース・記号の差異を吸収した比較用キーを生成
 */
export function normalizeCompareKey(name: string): string {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s　・･:：.．\-－〜~()（）【】『』「」☆★!！?？/／]/g, '');
}

const HALL_SEED_BY_COMPARE_KEY = new Map<string, DefaultHallSeed>(
  DEFAULT_HALLS.map((h) => [normalizeCompareKey(h.name), h])
);

const MACHINE_SEED_BY_COMPARE_KEY = new Map<string, DefaultMachineSeed>(
  DEFAULT_MACHINES.map((m) => [normalizeCompareKey(m.name), m])
);

/**
 * 店舗名を正式名称へ正規化する
 */
export function canonicalizeHallName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '';
  const key = normalizeCompareKey(trimmed);

  // アイランド秋葉原店
  if (
    key === 'アイランド秋葉原' ||
    key === 'アイランド秋葉原店' ||
    key === '秋葉原アイランド' ||
    key === '秋葉原アイランド店' ||
    key === 'island秋葉原' ||
    key === 'island秋葉原店' ||
    key === 'islandakihabara' ||
    key === 'アイランドアキハバラ' ||
    key === 'アイランドアキハバラ店'
  ) {
    return 'アイランド秋葉原店';
  }

  // スパークルⅤ
  if (
    key === 'スパークルv' ||
    key === 'スパークル5' ||
    key === 'スパークルファイブ' ||
    key === 'sparklev' ||
    key === 'sparkle5' ||
    key === 'sparklefive'
  ) {
    return 'スパークルⅤ';
  }

  // エスパス日拓秋葉原駅前店
  if (
    key === 'エスパス秋葉原' ||
    key === 'エスパス秋葉原店' ||
    key === 'エスパス秋葉原駅前' ||
    key === 'エスパス秋葉原駅前店' ||
    key === 'エスパス日拓秋葉原' ||
    key === 'エスパス日拓秋葉原店' ||
    key === 'エスパス日拓秋葉原駅前' ||
    key === 'エスパス日拓秋葉原駅前店'
  ) {
    return 'エスパス日拓秋葉原駅前店';
  }

  // ビッグアップル．秋葉原店
  if (
    key === 'ビッグアップル秋葉原' ||
    key === 'ビッグアップル秋葉原店'
  ) {
    return 'ビッグアップル．秋葉原店';
  }

  return trimmed;
}

/**
 * 機種名を正式名称へ正規化する
 */
export function canonicalizeMachineName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '';
  const key = normalizeCompareKey(trimmed);

  // スマスロモンキーターンV
  if (
    key === 'モンキーターンv' ||
    key === 'モンキーターン5' ||
    key === 'スマスロモンキーターンv' ||
    key === 'スマスロモンキーターン5' ||
    key === 'lモンキーターンv' ||
    key === 'lモンキーターン5' ||
    key === 'パチスロモンキーターンv'
  ) {
    return 'スマスロモンキーターンV';
  }

  // L戦国乙女5 業火を穿つ宿焔の双刃
  if (
    key === '戦国乙女5' ||
    key === 'l戦国乙女5' ||
    key === 'スマスロ戦国乙女5' ||
    key === 'l戦国乙女5業火を穿つ宿焔の双刃' ||
    key === '戦国乙女5業火を穿つ宿焔の双刃'
  ) {
    return 'L戦国乙女5 業火を穿つ宿焔の双刃';
  }

  // L戦国乙女4 戦乱に閃く炯眼の軍師
  if (
    key === '戦国乙女4' ||
    key === 'l戦国乙女4' ||
    key === 'スマスロ戦国乙女4' ||
    key === 'l戦国乙女4戦乱に閃く炯眼の軍師' ||
    key === '戦国乙女4戦乱に閃く炯眼の軍師'
  ) {
    return 'L戦国乙女4 戦乱に閃く炯眼の軍師';
  }

  // スマスロ 甲鉄城のカバネリ 海門決戦
  if (
    key === '甲鉄城のカバネリ海門決戦' ||
    key === 'カバネリ海門決戦' ||
    key === 'l甲鉄城のカバネリ海門決戦' ||
    key === 'スマスロ甲鉄城のカバネリ海門決戦' ||
    key === 'スマスロカバネリ海門決戦' ||
    key === '甲鉄城のカバネリ海門うなと決戦' ||
    key === 'スマスロ甲鉄城のカバネリ海門うなと決戦' ||
    key === 'l甲鉄城のカバネリ海門うなと決戦'
  ) {
    return 'スマスロ 甲鉄城のカバネリ 海門決戦';
  }

  // 初代カバネリ（海門を含まない完全一致のみ）
  if (
    key === '甲鉄城のカバネリ' ||
    key === 'パチスロ甲鉄城のカバネリ' ||
    key === 's甲鉄城のカバネリ'
  ) {
    return 'パチスロ甲鉄城のカバネリ';
  }

  // スマスロ マギアレコード 魔法少女まどか☆マギカ外伝
  if (
    key === 'マギアレコード' ||
    key === 'マギレコ' ||
    key === 'スマスロマギアレコード' ||
    key === 'スマスロマギレコ' ||
    key === 'lマギアレコード' ||
    key === 'マギアレコード魔法少女まどかマギカ外伝' ||
    key === 'スマスロマギアレコード魔法少女まどかマギカ外伝' ||
    key === 'lスマスロマギアレコード'
  ) {
    return 'スマスロ マギアレコード 魔法少女まどか☆マギカ外伝';
  }

  // L 東京喰種
  if (
    key === '東京喰種' ||
    key === '東京グール' ||
    key === 'トーキョーグール' ||
    key === 'l東京喰種' ||
    key === 'l東京グール' ||
    key === 'スマスロ東京喰種' ||
    key === 'スマスロ東京グール'
  ) {
    return 'L 東京喰種';
  }

  // スロット ソードアート・オンラインⅡ
  if (
    key === 'ソードアートオンラインii' ||
    key === 'ソードアートオンライン2' ||
    key === 'スロットソードアートオンラインii' ||
    key === 'スロットソードアートオンライン2' ||
    key === 'スマスロソードアートオンラインii' ||
    key === 'スマスロソードアートオンライン2' ||
    key === 'lソードアートオンラインii' ||
    key === 'lソードアートオンライン2' ||
    key === 'sao2' ||
    key === 'saoii' ||
    key === 'スマスロsao2' ||
    key === 'スマスロsaoii'
  ) {
    return 'スロット ソードアート・オンラインⅡ';
  }

  // 初代 スロット ソードアート・オンライン
  if (
    key === 'ソードアートオンライン' ||
    key === 'スロットソードアートオンライン' ||
    key === 'スマスロソードアートオンライン' ||
    key === 'lソードアートオンライン' ||
    key === 'スマスロsao'
  ) {
    return 'スロット ソードアート・オンライン';
  }

  // その他定番スマスロの略称→正式名称（完全一致のみ）
  if (key === '北斗の拳' || key === 'l北斗の拳' || key === 'スマスロ北斗の拳') {
    return 'スマスロ北斗の拳';
  }
  if (
    key === 'からくりサーカス' ||
    key === 'lからくりサーカス' ||
    key === 'スマスロからくりサーカス' ||
    key === 'パチスロからくりサーカス'
  ) {
    return 'パチスロ からくりサーカス';
  }
  if (
    key === 'からくりサーカス2' ||
    key === 'lからくりサーカス2' ||
    key === 'スマスロからくりサーカス2' ||
    key === 'lパチスロからくりサーカス2'
  ) {
    return 'Lパチスロ からくりサーカス2';
  }
  if (
    key === 'ヴァルヴレイヴ' ||
    key === '革命機ヴァルヴレイヴ' ||
    key === 'ヴヴヴ' ||
    key === 'lヴァルヴレイヴ' ||
    key === 'l革命機ヴァルヴレイヴ' ||
    key === 'スマスロヴァルヴレイヴ' ||
    key === 'スマスロ革命機ヴァルヴレイヴ' ||
    key === 'パチスロ革命機ヴァルヴレイヴ'
  ) {
    return 'パチスロ 革命機ヴァルヴレイヴ';
  }
  if (
    key === 'かぐや様は告らせたい' ||
    key === 'かぐや様' ||
    key === 'lかぐや様は告らせたい' ||
    key === 'スマスロかぐや様は告らせたい' ||
    key === 'パチスロかぐや様は告らせたい'
  ) {
    return 'パチスロ かぐや様は告らせたい';
  }
  if (
    key === 'ゴッドイーター' ||
    key === 'ゴッドイーターリザレクション' ||
    key === 'lゴッドイーター' ||
    key === 'lゴッドイーターリザレクション' ||
    key === 'スマスロゴッドイーター' ||
    key === 'スマスロゴッドイーターリザレクション'
  ) {
    return 'スマスロ ゴッドイーター リザレクション';
  }
  if (
    key === 'モンハンライズ' ||
    key === 'モンスターハンターライズ' ||
    key === 'lモンスターハンターライズ' ||
    key === 'スマスロモンハンライズ' ||
    key === 'スマスロモンスターハンターライズ'
  ) {
    return 'スマスロ モンスターハンターライズ';
  }
  if (
    key === 'リゼロ2' ||
    key === 'スマスロリゼロ2' ||
    key === 'reゼロから始める異世界生活season2' ||
    key === 'スロットreゼロから始める異世界生活season2'
  ) {
    return 'スロット Re:ゼロから始める異世界生活 season2';
  }

  return trimmed;
}

function sanitizeMedalCount(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  // 5.2 や 5.6 のような旧100円単位表記が入っていた場合は1,000円あたり枚数（52, 56）へ正規化
  const normalized = value < 20 ? value * 10 : value;
  const rounded = Math.round(normalized * 10) / 10;
  return rounded > 0 && rounded <= 500 ? rounded : null;
}

function formatMedalNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '');
}

/**
 * 構造化された交換率フィールドから人間にとって分かりやすい表示ラベルを一貫生成する
 */
export function formatStructuredExchangeRateLabel(
  type: ExchangeRateType,
  loanMedals?: number | null,
  exchangeMedals?: number | null
): string {
  const loan = sanitizeMedalCount(loanMedals);
  const exch = sanitizeMedalCount(exchangeMedals);

  if (type === 'none') return '';
  if (type === 'equal') {
    if (loan !== null) {
      return `等価（${formatMedalNumber(loan)}枚貸し）`;
    }
    return '等価';
  }

  // non_equal（非等価）
  if (loan !== null && exch !== null) {
    return `${formatMedalNumber(loan)}枚貸し${formatMedalNumber(exch)}枚回収`;
  }
  if (exch !== null) {
    return `非等価（${formatMedalNumber(exch)}枚回収）`;
  }
  if (loan !== null) {
    return `非等価（${formatMedalNumber(loan)}枚貸し）`;
  }
  return '非等価';
}

/**
 * 旧ラベル文字列から貸し枚数・回収枚数を抽出する（マイグレーション用）
 */
export function extractMedalsFromLegacyLabel(label: string): {
  loanMedals: number | null;
  exchangeMedals: number | null;
} {
  const trimmed = label.trim();
  if (!trimmed) return { loanMedals: null, exchangeMedals: null };

  const loanMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*枚?\s*貸/);
  const exchMatch =
    trimmed.match(/(\d+(?:\.\d+)?)\s*枚?\s*(?:回収|交換|交|替え)/) ??
    trimmed.match(/(?:回収|交換)\s*[:：]?\s*(\d+(?:\.\d+)?)/);

  let loanMedals = loanMatch ? sanitizeMedalCount(Number.parseFloat(loanMatch[1])) : null;
  let exchangeMedals = exchMatch ? sanitizeMedalCount(Number.parseFloat(exchMatch[1])) : null;

  if (loanMedals !== null || exchangeMedals !== null) {
    // 「46枚貸し 52回収」のように片方のみキーワードが付いて2つの数値がある場合も補完
    if (loanMedals !== null && exchangeMedals === null) {
      const nums = Array.from(trimmed.matchAll(/(\d+(?:\.\d+)?)/g))
        .map((m) => Number.parseFloat(m[1]))
        .filter((v) => Number.isFinite(v) && v > 0 && v < 100);
      if (nums.length >= 2) {
        exchangeMedals = sanitizeMedalCount(nums[nums.length - 1]);
      }
    }
    return { loanMedals, exchangeMedals };
  }

  // 「46-52」「46/52」のような2数値表記
  const pairMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*[-/／→〜~]\s*(\d+(?:\.\d+)?)/);
  if (pairMatch) {
    const first = sanitizeMedalCount(Number.parseFloat(pairMatch[1]));
    const second = sanitizeMedalCount(Number.parseFloat(pairMatch[2]));
    if (first !== null && second !== null) {
      return { loanMedals: first, exchangeMedals: second };
    }
  }

  return { loanMedals: null, exchangeMedals: null };
}

export interface NormalizedExchangeRateFields {
  exchangeRateType: ExchangeRateType;
  loanMedals: number | null;
  exchangeMedals: number | null;
  exchangeRateLabel: string;
}

/**
 * 旧・新あらゆる交換率入力を v5 の正規構造へ変換する
 */
export function normalizeExchangeRateFields(input: {
  exchangeRateType?: LegacyExchangeRateType | string | null;
  loanMedals?: number | null;
  exchangeMedals?: number | null;
  exchangeRateLabel?: string | null;
}): NormalizedExchangeRateFields {
  const rawType = input.exchangeRateType ?? 'none';
  const rawLabel = (input.exchangeRateLabel ?? '').trim();
  let loan = sanitizeMedalCount(input.loanMedals);
  let exch = sanitizeMedalCount(input.exchangeMedals);

  if (rawType === 'equal') {
    if (loan === null && rawLabel) {
      const parsed = extractMedalsFromLegacyLabel(rawLabel);
      loan = parsed.loanMedals;
    }
    return {
      exchangeRateType: 'equal',
      loanMedals: loan,
      exchangeMedals: loan,
      exchangeRateLabel: formatStructuredExchangeRateLabel('equal', loan, loan),
    };
  }

  if (rawType === 'non_equal') {
    if (loan === null && exch === null && rawLabel) {
      const parsed = extractMedalsFromLegacyLabel(rawLabel);
      loan = parsed.loanMedals;
      exch = parsed.exchangeMedals;
    }
    return {
      exchangeRateType: 'non_equal',
      loanMedals: loan,
      exchangeMedals: exch,
      exchangeRateLabel: formatStructuredExchangeRateLabel('non_equal', loan, exch),
    };
  }

  // 旧 '5.6' ボタンで保存されていたデータは「何枚貸し何枚回収か不明」のためクリーンな 'non_equal' へ変換
  if (rawType === '5.6') {
    return {
      exchangeRateType: 'non_equal',
      loanMedals: null,
      exchangeMedals: null,
      exchangeRateLabel: '非等価',
    };
  }

  // 旧 'custom' または型不明だがラベルがある場合
  if (rawType === 'custom' || (rawType !== 'none' && rawLabel) || (rawType === 'none' && rawLabel)) {
    if (rawLabel.includes('等価') && !rawLabel.includes('非等価')) {
      const parsed = extractMedalsFromLegacyLabel(rawLabel);
      const eqLoan = loan ?? parsed.loanMedals;
      return {
        exchangeRateType: 'equal',
        loanMedals: eqLoan,
        exchangeMedals: eqLoan,
        exchangeRateLabel: formatStructuredExchangeRateLabel('equal', eqLoan, eqLoan),
      };
    }

    if (rawLabel === '5.6枚' || rawLabel === '5.6') {
      return {
        exchangeRateType: 'non_equal',
        loanMedals: null,
        exchangeMedals: null,
        exchangeRateLabel: '非等価',
      };
    }

    const parsed = extractMedalsFromLegacyLabel(rawLabel);
    const nextLoan = loan ?? parsed.loanMedals;
    const nextExch = exch ?? parsed.exchangeMedals;
    return {
      exchangeRateType: 'non_equal',
      loanMedals: nextLoan,
      exchangeMedals: nextExch,
      exchangeRateLabel: formatStructuredExchangeRateLabel('non_equal', nextLoan, nextExch),
    };
  }

  return {
    exchangeRateType: 'none',
    loanMedals: null,
    exchangeMedals: null,
    exchangeRateLabel: '',
  };
}

export function buildHallSnapshotFromPreset(hall: HallPreset): HallSnapshot {
  const rate = normalizeExchangeRateFields(hall);
  return {
    name: hall.name,
    exchangeRateType: rate.exchangeRateType,
    loanMedals: rate.loanMedals,
    exchangeMedals: rate.exchangeMedals,
    exchangeRateLabel: rate.exchangeRateLabel,
    replayMemo: hall.replayMemo,
  };
}

/**
 * 店舗プリセットまたはスナップショットから、枚数換算で使う「1,000円あたり回収枚数」を取得する
 */
export function resolveExchangeMedalsPerThousand(
  target: Pick<
    HallSnapshot,
    'exchangeRateType' | 'loanMedals' | 'exchangeMedals' | 'exchangeRateLabel'
  > | null | undefined
): number | null {
  if (!target) return null;
  const exch = sanitizeMedalCount(target.exchangeMedals);
  if (exch !== null) return exch;
  const loan = sanitizeMedalCount(target.loanMedals);
  if (target.exchangeRateType === 'equal') {
    return loan ?? 50;
  }
  const parsed = extractMedalsFromLegacyLabel(target.exchangeRateLabel ?? '');
  if (parsed.exchangeMedals !== null) return parsed.exchangeMedals;
  if ((target.exchangeRateLabel ?? '').includes('等価') && !(target.exchangeRateLabel ?? '').includes('非等価')) {
    return parsed.loanMedals ?? 50;
  }
  return null;
}

function hallRichnessScore(h: HallPreset): number {
  let score = 0;
  if (h.exchangeRateType && h.exchangeRateType !== 'none') score += 10;
  if (h.loanMedals || h.exchangeMedals) score += 15;
  if (h.exchangeRateLabel.trim()) score += 5;
  if (h.replayMemo.trim()) score += 10;
  if (h.id.startsWith('seed-hall-')) score += 3;
  return score;
}

function machineRichnessScore(m: MachinePreset): number {
  let score = (m.counterDefs?.length ?? 0) * 10;
  if (m.memo.trim()) score += 5;
  if (m.id.startsWith('seed-machine-')) score += 3;
  return score;
}

export function mergeCounterDefLists(
  base: MachineCounterDef[],
  extra: MachineCounterDef[]
): MachineCounterDef[] {
  const result = base.map((d) => ({ ...d }));
  const seenIds = new Set(result.map((d) => d.id));
  const seenLabels = new Set(result.map((d) => normalizeCompareKey(d.label)));
  for (const d of extra) {
    const labelKey = normalizeCompareKey(d.label);
    if (seenIds.has(d.id) || (labelKey && seenLabels.has(labelKey))) continue;
    seenIds.add(d.id);
    if (labelKey) seenLabels.add(labelKey);
    result.push({ ...d });
  }
  return result;
}

function shallowStableEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export interface NormalizePayloadResult {
  payload: BackupPayload;
  changed: boolean;
  removedHalls: number;
  removedMachines: number;
  updatedSessions: number;
}

/**
 * BackupPayload（JSONデータ全体）を v5 正規スキーマへマイグレーション・重複統合する純粋関数。
 * - 店舗・機種の正式名称統一と重複ID統合（固定シードIDがある場合は固定シードIDへ決定的に集約）
 * - 交換率の構造化（equal / non_equal + loanMedals / exchangeMedals）
 * - 全実戦レコードへの hallId / machineId 紐付けと hallSnapshot / machineName のマスタ同期
 * - 旧「ノリ打ち精算」ダミー実戦レコードの DayGroupSettlement への正式変換
 * 冪等（2回実行すると2回目は changed: false）であるため同期ループを起こさない。
 */
export function normalizeBackupPayload(
  input: BackupPayload,
  nowMs = Date.now()
): NormalizePayloadResult {
  let changed = input.schemaVersion !== 5;
  let removedHalls = 0;
  let removedMachines = 0;
  let updatedSessions = 0;

  const tombstoneMap = new Map<string, number>();
  for (const t of input.data.tombstones ?? []) {
    const k = `${t.entity}:${t.key}`;
    const prev = tombstoneMap.get(k);
    if (prev === undefined || t.deletedAt > prev) {
      tombstoneMap.set(k, t.deletedAt);
    }
  }

  const recordDeleteTombstone = (entity: SyncEntityType, key: string, minTs: number) => {
    const k = `${entity}:${key}`;
    const nextTs = Math.max(nowMs, minTs + 1);
    const prev = tombstoneMap.get(k);
    if (prev === undefined || nextTs > prev) {
      tombstoneMap.set(k, nextTs);
    }
  };

  // 1. 店舗プリセットの正規化＆重複統合
  const hallGroups = new Map<string, HallPreset[]>();
  for (const h of input.data.halls) {
    const canonicalName = canonicalizeHallName(h.name);
    const compareKey = normalizeCompareKey(canonicalName || h.name);
    const list = hallGroups.get(compareKey);
    if (list) list.push(h);
    else hallGroups.set(compareKey, [h]);
  }

  const normalizedHalls: HallPreset[] = [];
  const hallRedirectById = new Map<string, HallPreset>();
  const hallByCompareKey = new Map<string, HallPreset>();

  for (const [compareKey, group] of hallGroups.entries()) {
    const sorted = [...group].sort(
      (a, b) => hallRichnessScore(b) - hallRichnessScore(a) || b.updatedAt - a.updatedAt
    );
    const richest = sorted[0];
    const canonicalName = canonicalizeHallName(richest.name) || richest.name.trim();
    const matchedSeed = HALL_SEED_BY_COMPARE_KEY.get(compareKey);
    // 固定シード対象店舗なら全端末で分裂しないよう固定シードIDへ決定的に集約する
    const targetId = matchedSeed ? matchedSeed.id : richest.id;

    let mergedRate = normalizeExchangeRateFields(richest);
    let mergedMemo = richest.replayMemo?.trim() ?? '';
    let earliestCreatedAt = richest.createdAt;
    let maxUpdatedAt = richest.updatedAt;

    for (let i = 1; i < sorted.length; i += 1) {
      const dup = sorted[i];
      const dupRate = normalizeExchangeRateFields(dup);
      if (mergedRate.exchangeRateType === 'none' && dupRate.exchangeRateType !== 'none') {
        mergedRate = dupRate;
      } else if (
        mergedRate.exchangeRateType === dupRate.exchangeRateType &&
        !mergedRate.loanMedals &&
        !mergedRate.exchangeMedals &&
        (dupRate.loanMedals || dupRate.exchangeMedals)
      ) {
        mergedRate = dupRate;
      }
      if (!mergedMemo && dup.replayMemo?.trim()) {
        mergedMemo = dup.replayMemo.trim();
      }
      if (dup.createdAt < earliestCreatedAt) earliestCreatedAt = dup.createdAt;
      if (dup.updatedAt > maxUpdatedAt) maxUpdatedAt = dup.updatedAt;
    }

    const existingTargetRecord = group.find((g) => g.id === targetId);
    const candidateHall: HallPreset = {
      id: targetId,
      name: canonicalName,
      exchangeRateType: mergedRate.exchangeRateType,
      loanMedals: mergedRate.loanMedals,
      exchangeMedals: mergedRate.exchangeMedals,
      exchangeRateLabel: mergedRate.exchangeRateLabel,
      replayMemo: mergedMemo,
      createdAt: earliestCreatedAt,
      updatedAt: maxUpdatedAt,
    };

    const isSameAsExisting =
      group.length === 1 &&
      existingTargetRecord !== undefined &&
      existingTargetRecord.name === candidateHall.name &&
      existingTargetRecord.exchangeRateType === candidateHall.exchangeRateType &&
      existingTargetRecord.loanMedals === candidateHall.loanMedals &&
      existingTargetRecord.exchangeMedals === candidateHall.exchangeMedals &&
      existingTargetRecord.exchangeRateLabel === candidateHall.exchangeRateLabel &&
      existingTargetRecord.replayMemo === candidateHall.replayMemo;

    if (!isSameAsExisting) {
      candidateHall.updatedAt = Math.max(nowMs, maxUpdatedAt + 1);
      changed = true;
    }

    // 集約先IDが過去にトゥームストーン入りしていた場合は生存させるため解除
    if (tombstoneMap.has(`halls:${targetId}`)) {
      tombstoneMap.delete(`halls:${targetId}`);
      changed = true;
    }

    for (const item of group) {
      hallRedirectById.set(item.id, candidateHall);
      if (item.id !== targetId) {
        recordDeleteTombstone('halls', item.id, item.updatedAt);
        removedHalls += 1;
        changed = true;
      }
    }

    normalizedHalls.push(candidateHall);
    hallByCompareKey.set(compareKey, candidateHall);
  }

  // 2. 機種プリセットの正規化＆重複統合
  const machineGroups = new Map<string, MachinePreset[]>();
  for (const m of input.data.machines ?? []) {
    const canonicalName = canonicalizeMachineName(m.name);
    const compareKey = normalizeCompareKey(canonicalName || m.name);
    const list = machineGroups.get(compareKey);
    if (list) list.push(m);
    else machineGroups.set(compareKey, [m]);
  }

  const normalizedMachines: MachinePreset[] = [];
  const machineRedirectById = new Map<string, MachinePreset>();
  const machineByCompareKey = new Map<string, MachinePreset>();

  for (const [compareKey, group] of machineGroups.entries()) {
    const sorted = [...group].sort(
      (a, b) => machineRichnessScore(b) - machineRichnessScore(a) || b.updatedAt - a.updatedAt
    );
    const richest = sorted[0];
    const canonicalName = canonicalizeMachineName(richest.name) || richest.name.trim();
    const matchedSeed = MACHINE_SEED_BY_COMPARE_KEY.get(compareKey);
    const targetId = matchedSeed ? matchedSeed.id : richest.id;

    let mergedDefs = [...(richest.counterDefs ?? [])];
    let mergedMemo = richest.memo?.trim() ?? '';
    let earliestCreatedAt = richest.createdAt;
    let maxUpdatedAt = richest.updatedAt;

    for (let i = 1; i < sorted.length; i += 1) {
      const dup = sorted[i];
      mergedDefs = mergeCounterDefLists(mergedDefs, dup.counterDefs ?? []);
      if (!mergedMemo && dup.memo?.trim()) {
        mergedMemo = dup.memo.trim();
      }
      if (dup.createdAt < earliestCreatedAt) earliestCreatedAt = dup.createdAt;
      if (dup.updatedAt > maxUpdatedAt) maxUpdatedAt = dup.updatedAt;
    }

    if (mergedDefs.length === 0 && matchedSeed) {
      mergedDefs = matchedSeed.counterDefs.map((d) => ({ ...d }));
    }
    if (!mergedMemo && matchedSeed) {
      mergedMemo = matchedSeed.memo;
    }

    const existingTargetRecord = group.find((g) => g.id === targetId);
    const candidateMachine: MachinePreset = {
      id: targetId,
      name: canonicalName,
      memo: mergedMemo,
      counterDefs: mergedDefs,
      createdAt: earliestCreatedAt,
      updatedAt: maxUpdatedAt,
    };

    const isSameAsExisting =
      group.length === 1 &&
      existingTargetRecord !== undefined &&
      existingTargetRecord.name === candidateMachine.name &&
      existingTargetRecord.memo === candidateMachine.memo &&
      shallowStableEqual(existingTargetRecord.counterDefs ?? [], candidateMachine.counterDefs ?? []);

    if (!isSameAsExisting) {
      candidateMachine.updatedAt = Math.max(nowMs, maxUpdatedAt + 1);
      changed = true;
    }

    if (tombstoneMap.has(`machines:${targetId}`)) {
      tombstoneMap.delete(`machines:${targetId}`);
      changed = true;
    }

    for (const item of group) {
      machineRedirectById.set(item.id, candidateMachine);
      if (item.id !== targetId) {
        recordDeleteTombstone('machines', item.id, item.updatedAt);
        removedMachines += 1;
        changed = true;
      }
    }

    normalizedMachines.push(candidateMachine);
    machineByCompareKey.set(compareKey, candidateMachine);
  }

  // 3. 旧レガシー「ノリ打ち精算」ダミー実戦レコードがあれば DayGroupSettlement へ正式昇格
  const settlementsByDate = new Map<string, DayGroupSettlement>();
  for (const st of input.data.dayGroupSettlements ?? []) {
    settlementsByDate.set(st.dateKey, st);
  }

  const legacyDummySessions = input.data.sessions.filter(
    (s) => s.status === 'completed' && s.playStyle === 'group' && s.machineName.trim() === 'ノリ打ち精算'
  );
  const regularSessions = input.data.sessions.filter(
    (s) => !(s.status === 'completed' && s.playStyle === 'group' && s.machineName.trim() === 'ノリ打ち精算')
  );

  if (legacyDummySessions.length > 0) {
    const dummiesByDate = new Map<string, SessionRecord[]>();
    for (const d of legacyDummySessions) {
      const list = dummiesByDate.get(d.dateKey);
      if (list) list.push(d);
      else dummiesByDate.set(d.dateKey, [d]);
      recordDeleteTombstone('sessions', d.id, d.updatedAt);
    }

    for (const [dateKey, dummies] of dummiesByDate.entries()) {
      if (!settlementsByDate.has(dateKey)) {
        const dayRegulars = regularSessions.filter(
          (s) => s.status === 'completed' && s.dateKey === dateKey
        );
        const rawProfit = dayRegulars.reduce((sum, s) => sum + s.netProfit, 0);
        const transferSum = dummies.reduce((sum, d) => sum + d.netProfit, 0);
        const finalProfit = rawProfit + transferSum;
        const latestDummy = [...dummies].sort((a, b) => b.updatedAt - a.updatedAt)[0];
        const ts = Math.max(nowMs, latestDummy.updatedAt + 1);

        settlementsByDate.set(dateKey, {
          id: `migrated-settlement-${dateKey}`,
          dateKey,
          mode: 'rough_mine',
          members: [],
          myRawProfit: rawProfit,
          groupTotalProfit: finalProfit,
          headcount: 2,
          perPersonProfit: finalProfit,
          myTransferAmount: transferSum,
          memo: dummies.map((d) => d.memo.trim()).filter(Boolean).join(' / '),
          createdAt: latestDummy.createdAt,
          updatedAt: ts,
        });
      }
    }
    changed = true;
  }

  // 4. 全実戦レコード（sessions）の店舗・機種マスタ紐付け＆正式名称・交換率構造の同期
  const normalizedSessions: SessionRecord[] = regularSessions.map((s) => {
    const rawSnapName = s.hallSnapshot?.name?.trim() ?? '';
    const isUnsetHall = !rawSnapName || rawSnapName === '店舗未設定';
    const canonicalSnapHall = isUnsetHall ? rawSnapName : canonicalizeHallName(rawSnapName);

    const matchedHall =
      (s.hallId ? hallRedirectById.get(s.hallId) : undefined) ??
      (!isUnsetHall
        ? hallByCompareKey.get(normalizeCompareKey(canonicalSnapHall))
        : undefined);

    let nextHallId: string | null = s.hallId;
    let nextSnapshot: HallSnapshot;

    if (matchedHall) {
      nextHallId = matchedHall.id;
      nextSnapshot = buildHallSnapshotFromPreset(matchedHall);
    } else if (isUnsetHall) {
      nextHallId = null;
      nextSnapshot = {
        name: rawSnapName || '店舗未設定',
        exchangeRateType: 'none',
        loanMedals: null,
        exchangeMedals: null,
        exchangeRateLabel: '',
        replayMemo: '',
      };
    } else {
      nextHallId = null;
      const snapRate = normalizeExchangeRateFields(s.hallSnapshot);
      nextSnapshot = {
        name: canonicalSnapHall,
        exchangeRateType: snapRate.exchangeRateType,
        loanMedals: snapRate.loanMedals,
        exchangeMedals: snapRate.exchangeMedals,
        exchangeRateLabel: snapRate.exchangeRateLabel,
        replayMemo: s.hallSnapshot.replayMemo?.trim() ?? '',
      };
    }

    const canonicalMachine = canonicalizeMachineName(s.machineName) || s.machineName.trim();
    const matchedMachine =
      (s.machineId ? machineRedirectById.get(s.machineId) : undefined) ??
      (canonicalMachine
        ? machineByCompareKey.get(normalizeCompareKey(canonicalMachine))
        : undefined);

    const nextMachineId: string | null = matchedMachine ? matchedMachine.id : null;
    const nextMachineName = matchedMachine ? matchedMachine.name : canonicalMachine;

    const prevSnap = s.hallSnapshot;
    const snapChanged =
      prevSnap.name !== nextSnapshot.name ||
      prevSnap.exchangeRateType !== nextSnapshot.exchangeRateType ||
      prevSnap.loanMedals !== nextSnapshot.loanMedals ||
      prevSnap.exchangeMedals !== nextSnapshot.exchangeMedals ||
      prevSnap.exchangeRateLabel !== nextSnapshot.exchangeRateLabel ||
      prevSnap.replayMemo !== nextSnapshot.replayMemo;

    const sessionDirty =
      s.hallId !== nextHallId ||
      snapChanged ||
      s.machineId !== nextMachineId ||
      s.machineName !== nextMachineName;

    if (!sessionDirty) {
      return s;
    }

    updatedSessions += 1;
    changed = true;
    return {
      ...s,
      hallId: nextHallId,
      hallSnapshot: nextSnapshot,
      machineId: nextMachineId,
      machineName: nextMachineName,
      updatedAt: s.status === 'active' ? s.updatedAt : Math.max(nowMs, s.updatedAt + 1),
    };
  });

  normalizedHalls.sort((a, b) => a.id.localeCompare(b.id));
  normalizedMachines.sort((a, b) => a.id.localeCompare(b.id));
  normalizedSessions.sort((a, b) => a.id.localeCompare(b.id));
  const normalizedSettlements = Array.from(settlementsByDate.values()).sort((a, b) =>
    a.dateKey.localeCompare(b.dateKey)
  );
  const normalizedMembers = [...(input.data.members ?? [])].sort((a, b) =>
    a.id.localeCompare(b.id)
  );
  const activeOrValidSessionIds = new Set(normalizedSessions.map((s) => s.id));
  const normalizedCounters = input.data.counterRecords
    .filter((c) => activeOrValidSessionIds.has(c.sessionId))
    .sort((a, b) => a.id.localeCompare(b.id));
  if (normalizedCounters.length !== input.data.counterRecords.length) {
    changed = true;
  }

  const normalizedTombstones: SyncTombstone[] = Array.from(tombstoneMap.entries())
    .map(([composite, deletedAt]) => {
      const idx = composite.indexOf(':');
      return {
        entity: composite.slice(0, idx) as SyncEntityType,
        key: composite.slice(idx + 1),
        deletedAt,
      };
    })
    .sort((a, b) => a.entity.localeCompare(b.entity) || a.key.localeCompare(b.key))
    .slice(-1000);

  return {
    payload: {
      app: 'slot-companion',
      schemaVersion: 5,
      exportedAt: input.exportedAt,
      data: {
        halls: normalizedHalls,
        machines: normalizedMachines,
        members: normalizedMembers,
        sessions: normalizedSessions,
        counterRecords: normalizedCounters,
        dayGroupSettlements: normalizedSettlements,
        tombstones: normalizedTombstones,
      },
    },
    changed,
    removedHalls,
    removedMachines,
    updatedSessions,
  };
}
