export type ExchangeRateType = 'none' | 'equal' | 'non_equal';

/** 旧スキーマ互換読み込み用 */
export type LegacyExchangeRateType = ExchangeRateType | '5.6' | 'custom';

export type HallSpecialDayRule =
  | { type: 'digit'; digit: number } // 0〜9の付く日（例: 5 -> 5日・15日・25日）
  | { type: 'zorome' } // ゾロ目（11日・22日、および月日ゾロ目 1/1〜12/12）
  | { type: 'weekday'; weekday: number } // 毎週◯曜（0=日〜6=土）
  | { type: 'month_day'; day: number }; // 毎月◯日（1〜31）

export interface HallScheduledEvent {
  id: string;
  dateKey: string; // YYYY-MM-DD
  title: string; // 例: DMMぱちタウン取材
  memo?: string;
}

export interface HallPreset {
  id: string;
  catalogId?: string;
  prefecture?: string;
  area?: string;
  name: string;
  exchangeRateType: ExchangeRateType;
  loanMedals?: number | null; // 1,000円あたりの貸し枚数（例: 46, 50）
  exchangeMedals?: number | null; // 1,000円あたりの回収・交換枚数（例: 52, 46）
  exchangeRateLabel: string;
  replayMemo: string;
  storedMedals?: number; // 現在の貯メダル残高（枚）
  specialDayRules?: HallSpecialDayRule[]; // 特定日ルール
  scheduledEvents?: HallScheduledEvent[]; // 単発イベント・取材予定
  sortOrder?: number;
  createdAt: number;
  updatedAt: number;
}

export interface HallSnapshot {
  name: string;
  exchangeRateType?: ExchangeRateType;
  loanMedals?: number | null;
  exchangeMedals?: number | null;
  exchangeRateLabel: string;
  replayMemo: string;
}

export type CounterItemKind = 'rate' | 'count';

export type CounterIconId =
  | 'cherry'
  | 'watermelon'
  | 'bell'
  | 'grape'
  | 'replay'
  | 'chance'
  | 'seven'
  | 'bar'
  | 'cz'
  | 'screen'
  | 'star'
  | 'trophy'
  | 'miss'
  | 'medal';

export type CounterRarity = 'normal' | 'strong';

export interface MachineCounterDef {
  id: string;
  label: string; // 例: スイカ → マギアチャレンジ / 5枚役
  kind: CounterItemKind; // 'rate': 当選率・発光率(分子/分母), 'count': 単純カウント
  icon?: CounterIconId;
  rarity?: CounterRarity; // 'strong': 強レア役（ゴールド二重縁・光彩＋強バッジ）
  combineGroup?: string; // 任意：同グループ名の項目を合算表示
  denomLabel?: string; // rate時の分母ラベル（例: スイカ、0pt到達、無名チ目）
  numerLabel?: string; // rate時の分子ラベル（例: 当選、発光）
  showPerGame?: boolean; // count時に総G数から 1/xx を算出表示するか
  referenceText: string; // 参考解析値メモ（スマホから自由に書き換え可能）
}

export type MachineCategory =
  | 'smart-at'
  | 'smart-bt'
  | 'smart-a-art'
  | 'juggler'
  | 'medal-normal'
  | 'medal-at'
  | 'pachinko-middle'
  | 'pachinko-light'
  | 'pachinko-ama'
  // 旧スキーマ互換用（既存DB・バックアップ読込用）
  | 'smart-slot'
  | 'normal';

export interface MachineInfoUrls {
  chonborista?: string;
  dmm?: string;
}

export interface MachineSettingSpecRow {
  setting: 1 | 2 | 3 | 4 | 5 | 6;
  firstHit?: string;
  subProb?: string;
  payout?: string;
}

export interface MachineQuickSpecAimPoint {
  label: string;
  value: string;
  note?: string;
}

export type MachineQuickSpecHintTier = 'confirm' | 'high' | 'mode' | 'default';

export interface MachineQuickSpecHintItem {
  trigger: string;
  meaning: string;
  tier?: MachineQuickSpecHintTier;
}

export interface MachineQuickSpecHintGroup {
  category: string;
  items: MachineQuickSpecHintItem[];
}

export interface MachineQuickSpecSection {
  title: string;
  items: { label?: string; text: string }[];
}

export interface MachineQuickSpec {
  /** 基本スペック（例: AT / 純増約4.0枚 / 50枚あたり約32G） */
  specType?: string;
  /** コイン単価（スロット向け・例: 約3.3円） */
  coinPrice?: string;
  /** 初当り確率・ボーナス合算（設定1〜6の目安） */
  firstHit?: string;
  /** 機械割・出玉率（設定1〜6）またはボーダー目安（パチンコ） */
  payoutOrBorder?: string;
  /** 天井・リセット恩恵・やめどき目安 */
  ceilingAndQuit?: string;
  /** 主要な小役確率・設定差ポイント */
  keyMetrics?: string[];
  /** 設定1〜6一覧表の列見出し */
  settingTableLabels?: {
    firstHit?: string;
    subProb?: string;
    payout?: string;
  };
  /** 設定1〜6ごとの確率・機械割表 */
  settingTable?: MachineSettingSpecRow[];
  /** 特徴バッジ（例: スマスロAT, リセ天井短縮） */
  tags?: string[];
  /** 天井・リセット・狙い目・やめどきの構造化ハイライト */
  aimPoints?: MachineQuickSpecAimPoint[];
  /** 確定系・設定示唆・終了画面・トロフィー等 */
  settingHints?: MachineQuickSpecHintGroup[];
  /** モード・周期・上位AT・判別の軸などの深掘り解析 */
  detailSections?: MachineQuickSpecSection[];
  /** 解析更新日（YYYY-MM-DD） */
  updatedAt?: string;
}

export type MachineTierRank = 'S' | 'A' | 'B';

export interface MachinePreset {
  id: string;
  catalogId?: string;
  name: string;
  category?: MachineCategory;
  memo: string;
  counterDefs?: MachineCounterDef[];
  sortOrder?: number;
  isFavorite?: boolean;
  tier?: MachineTierRank;
  /**
   * 共有カタログから取り込んだ後にユーザーが手動編集したか
   * - false: 未編集（ワンボタン同期でそのまま自動反映）
   * - true: 独自編集済み（同期時に上書き確認を表示）
   * - undefined: 旧データ（初回同期時に確認を表示し、同期後は false へ）
   */
  catalogCustomized?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface MemberPreset {
  id: string;
  name: string;
  memo: string;
  sortOrder?: number;
  createdAt: number;
  updatedAt: number;
}

export type ConfirmedSettingTag = 'over2' | 'over3' | 'over4' | 'over5' | 'over6';

export type EstimatedSetting = 1 | 2 | 3 | 4 | 5 | 6;

export interface SessionCounterItem {
  defId: string;
  label: string;
  kind: CounterItemKind;
  icon?: CounterIconId;
  rarity?: CounterRarity;
  combineGroup?: string;
  denomLabel?: string;
  numerLabel?: string;
  showPerGame?: boolean;
  referenceText: string;
  count: number; // count時は出現回数 / rate時は分母（試行回数）
  hits: number; // rate時の分子（当選・発光回数）
}

export interface HitLogEntry {
  id: string;
  games: number | null; // 当選ゲーム数（例: 128）
  hitType: string; // 当選種別（例: AT, ボーナス, CZ など）
  trigger: string; // 当選契機（例: 規定G数, 規定pt, スイカ, CZ成功 など）
  medals: number | null; // 獲得枚数（任意）
  memo: string; // ひとことメモ（任意）
  at: number; // 記録時刻
}

export interface SessionCounterPayload {
  totalGames: number | null;
  startGames?: number | null;
  currentGames?: number | null;
  items: SessionCounterItem[];
  hitLogs?: HitLogEntry[];
}

export type PlayStyle = 'solo' | 'group';

export type SessionStatus = 'active' | 'completed';

export type InvestmentSource = 'cash' | 'stored' | 'carry';

export interface InvestmentLog {
  id: string;
  amount: number; // +1000, +5000, +10000, -1000 など（円換算額）
  source?: InvestmentSource; // 'cash' | 'stored'（未設定時は 'cash' 扱い）
  medals?: number; // 投入メダル枚数（任意）
  at: number;
}

export interface GroupMemberResult {
  id: string;
  memberId?: string;
  name: string;
  netProfit: number; // 友達の最終収支（±円）
}

export type GroupSettlement =
  | {
      mode: 'detailed';
      members: GroupMemberResult[];
      groupTotalProfit: number;
      perPersonProfit: number;
      myTransferAmount: number; // プラス: 受け取る額 / マイナス: 渡す額
    }
  | {
      mode: 'rough_total';
      groupTotalProfit: number;
      headcount: number;
      perPersonProfit: number;
    }
  | {
      mode: 'rough_mine';
      myFinalProfit: number;
    };

export interface SessionRecord {
  id: string;
  status: SessionStatus;
  dateKey: string; // YYYY-MM-DD (ローカルタイムゾーン)
  startedAt: number;
  endedAt: number | null;
  hallId: string | null;
  hallSnapshot: HallSnapshot;
  machineId?: string | null;
  machineName: string;
  machineCategory?: MachineCategory;
  playStyle: PlayStyle;
  myInvestment: number; // その台で新規に投入した総額（現金投資 + 貯メダル投資の円換算、引き継ぎメダルは含まない）
  cashInvestment?: number; // この台での現金投資（円）
  storedMedalInvestment?: number; // この台での貯メダル投資（枚）
  investmentLogs: InvestmentLog[];
  myRecovery: number; // 換金した金額（円）
  /** 前の台から持ち込んだ持ちメダル（枚） */
  carryInMedals?: number | null;
  /** 持込メダルのうち、この台へ移して実際に投資した枚数（枚・未記録時は null） */
  carryInUsedMedals?: number | null;
  /** 実戦中・終了時の持ちメダル／回収枚数（枚） */
  recoveryMedals?: number | null;
  /** 終了時に貯メダルへ預入した枚数（枚） */
  storedOutMedals?: number | null;
  /** 換金せず次の台へ持ちメダル移動して終了したか */
  carriedOutToNext?: boolean;
  groupSettlement: GroupSettlement | null;
  netProfit: number; // 自分の確定収支（円）
  confirmedSetting?: ConfirmedSettingTag | null; // 確定演出などによる設定タグ
  estimatedSetting?: EstimatedSetting | null; // 挙動などからの推定設定（1〜6）
  memo: string;
  createdAt: number;
  updatedAt: number;
}

/**
 * 将来拡張用: 機種別の設定判別・小役カウンターデータ
 */
export interface CounterRecord {
  id: string;
  sessionId: string;
  pluginId: string; // 例: 'monkey-turn-v'
  schemaVersion: number;
  payload: Record<string, unknown>;
  updatedAt: number;
}

/**
 * 日単位のノリ打ちまとめ精算レコード（案A）
 * 同日の全実戦（台別）の手元収支合計と友達収支から最終取り分・精算額を確定する
 */
export interface DayGroupSettlement {
  id: string;
  dateKey: string; // YYYY-MM-DD（1日1件）
  mode: 'detailed' | 'rough_total' | 'rough_mine';
  members: GroupMemberResult[];
  myRawProfit: number; // 精算時の自分の手元収支合計
  groupTotalProfit: number;
  headcount: number;
  perPersonProfit: number;
  myTransferAmount: number; // プラス: 受け取る額 / マイナス: 渡す額
  memo: string;
  createdAt: number;
  updatedAt: number;
}

export type RankingMediaKind = 'slot' | 'pachinko';

export type RankingEraKey = 'all' | '2027' | '2026' | '2025' | '2024' | '2023-old';

export interface MachineRankingItem {
  id: string;
  catalogId?: string;
  machineId?: string;
  machineName: string;
  category?: MachineCategory;
  maker?: string;
  releaseMonth?: string;
  comment: string;
}

export interface MachineRankingList {
  id: string; // `${mediaKind}:${era}` (例: "slot:2026", "pachinko:all")
  mediaKind: RankingMediaKind;
  era: RankingEraKey;
  items: MachineRankingItem[]; // 最大5件（配列順が1位〜5位）
  updatedAt: number;
}

export type SyncEntityType =
  | 'halls'
  | 'machines'
  | 'members'
  | 'sessions'
  | 'counterRecords'
  | 'dayGroupSettlements'
  | 'machineRankings'
  | 'mediaAssets';

export interface SyncTombstone {
  entity: SyncEntityType;
  key: string; // halls/machines/members/sessions/counterRecords/machineRankings/mediaAssets は id、dayGroupSettlements は dateKey
  deletedAt: number;
}

export type MediaAssetKind = 'session_photo';

/**
 * 同期JSON（slot-companion-data.json）に保存する軽量な画像メタデータ（バイナリblobは含まない）
 */
export interface MediaAssetMeta {
  id: string;
  ownerKey: string;
  kind: MediaAssetKind;
  label: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  sortOrder: number;
  /** リポジトリ内の相対パス（例: media/2026-12/<id>.webp） */
  remotePath?: string;
  /** リポジトリ上の Git Blob SHA */
  remoteSha?: string;
  createdAt: number;
  updatedAt: number;
}

export interface BackupPayload {
  app: 'slot-companion';
  schemaVersion: 1 | 2 | 3 | 4 | 5 | 6;
  exportedAt: string;
  data: {
    halls: HallPreset[];
    machines?: MachinePreset[];
    members?: MemberPreset[];
    sessions: SessionRecord[];
    counterRecords: CounterRecord[];
    dayGroupSettlements?: DayGroupSettlement[];
    machineRankings?: MachineRankingList[];
    mediaAssets?: MediaAssetMeta[];
    tombstones?: SyncTombstone[];
  };
}

/**
 * 端末 IndexedDB に保存する画像アセットレコード
 * - クラウド同期ON時はメタデータのみ同期JSONに載せ、画像本体は media/YYYY-MM/<id>.<ext> へ個別保存する
 * - WebKit / iOS Safari の IndexedDB Blob 再保存バグ回避のため、端末キャッシュ本体は ArrayBuffer（bytes）で保存する
 * - 他端末で未取得（またはキャッシュ解放済み）の場合は bytes / blob が null / undefined となる
 */
export interface MediaAssetRecord extends MediaAssetMeta {
  bytes?: ArrayBuffer | Uint8Array | null;
  /** 旧バージョンで保存されたレコード互換用（読み込み・自動移行のみ） */
  blob?: Blob | null;
}

/**
 * IndexedDB v8 で追加された統合メタストア用レコード
 * localStorage に散在していた設定・状態・Tombstone を段階的に集約する
 */
export interface AppMetaRecord {
  key: string;
  value: unknown;
  updatedAt: number;
}
