export type ExchangeRateType = 'equal' | '5.6' | 'custom';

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
  schemaVersion: 1;
  exportedAt: string;
  data: {
    halls: HallPreset[];
    sessions: SessionRecord[];
    counterRecords: CounterRecord[];
  };
}
