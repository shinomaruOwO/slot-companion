import type { ExchangeRateType, HallSpecialDayRule } from '../db/types';

export interface HallCatalogEntry {
  id: string;
  name: string;
  area: string;
  exchangeRateType: ExchangeRateType;
  loanMedals?: number | null;
  exchangeMedals?: number | null;
  replayMemo: string;
  specialDayRules: HallSpecialDayRule[];
  tendencyMemo: string;
}

/**
 * マイリスト「店舗」からワンタップ追加できる主要ホール一覧（テンプレート）
 * ※換金率・特定日は変更される場合があるため、登録後に店舗編集から自由に変更できます。
 */
export const HALL_CATALOG: readonly HallCatalogEntry[] = [
  {
    id: 'catalog-island-akihabara',
    name: 'アイランド秋葉原店',
    area: '東京都千代田区',
    exchangeRateType: 'non_equal',
    loanMedals: 47,
    exchangeMedals: 52.6,
    replayMemo: '47枚貸し／非等価（約5.26枚交換）※要店頭確認',
    specialDayRules: [
      { type: 'digit', digit: 6 },
      { type: 'zorome' },
      { type: 'month_day', day: 20 },
    ],
    tendencyMemo: '6の付く日・ゾロ目・毎月20日・キャラ誕生日が特定日目安',
  },
  {
    id: 'catalog-sparkle-5',
    name: 'スパークルⅤ',
    area: '東京都府中市',
    exchangeRateType: 'non_equal',
    loanMedals: 46,
    exchangeMedals: 52,
    replayMemo: '46枚貸し／約5.2枚交換 ※要店頭確認',
    specialDayRules: [
      { type: 'digit', digit: 5 },
      { type: 'digit', digit: 9 },
    ],
    tendencyMemo: '5の付く日（旧イベ・ジャグラー等）／9の付く日（まどマギ系強化傾向）',
  },
  {
    id: 'catalog-asahi3-musashinakahara',
    name: 'アサヒ3武蔵中原店',
    area: '神奈川県川崎市中原区',
    exchangeRateType: 'equal',
    loanMedals: 46,
    exchangeMedals: 46,
    replayMemo: '入場抽選 8:30開始（会員カード不要）／21.73円スロ等価目安 ※要店頭確認',
    specialDayRules: [
      { type: 'digit', digit: 3 },
      { type: 'month_day', day: 28 },
    ],
    tendencyMemo: '3の付く日・毎月28日が特定日目安',
  },
];
