export type ExchangeRateType = 'none' | 'equal' | '5.6' | 'custom';

export interface HallPreset {
  id: string;
  name: string;
  exchangeRateType: ExchangeRateType;
  exchangeRateLabel: string;
  replayMemo: string;
  createdAt: number;
  updatedAt: number;
}

export interface HallSnapshot {
  name: string;
  exchangeRateLabel: string;
  replayMemo: string;
}

export type CounterItemKind = 'rate' | 'count';

export interface MachineCounterDef {
  id: string;
  label: string; // 例: スイカ → マギアチャレンジ / 5枚役
  kind: CounterItemKind; // 'rate': 当選率・発光率(分子/分母), 'count': 単純カウント
  denomLabel?: string; // rate時の分母ラベル（例: スイカ、0pt到達、無名チ目）
  numerLabel?: string; // rate時の分子ラベル（例: 当選、発光）
  showPerGame?: boolean; // count時に総G数から 1/xx を算出表示するか
  referenceText: string; // 参考解析値メモ（スマホから自由に書き換え可能）
}

export interface MachinePreset {
  id: string;
  name: string;
  memo: string;
  counterDefs?: MachineCounterDef[];
  createdAt: number;
  updatedAt: number;
}

export interface SessionCounterItem {
  defId: string;
  label: string;
  kind: CounterItemKind;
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
  items: SessionCounterItem[];
  hitLogs?: HitLogEntry[];
}

export type PlayStyle = 'solo' | 'group';

export type SessionStatus = 'active' | 'completed';

export interface InvestmentLog {
  id: string;
  amount: number; // +1000, +5000, +10000, -1000 など
  at: number;
}

export interface GroupMemberResult {
  id: string;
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
  machineName: string;
  playStyle: PlayStyle;
  myInvestment: number;
  investmentLogs: InvestmentLog[];
  myRecovery: number;
  groupSettlement: GroupSettlement | null;
  netProfit: number; // 自分の確定収支（円）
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

export interface BackupPayload {
  app: 'slot-companion';
  schemaVersion: 1 | 2;
  exportedAt: string;
  data: {
    halls: HallPreset[];
    machines?: MachinePreset[];
    sessions: SessionRecord[];
    counterRecords: CounterRecord[];
  };
}
