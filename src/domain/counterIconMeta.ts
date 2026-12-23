import type { CounterIconId, CounterRarity } from '../db/types';

export interface CounterIconMeta {
  id: CounterIconId;
  label: string;
  color: string;
  bg: string;
}

export const COUNTER_ICON_LIST: readonly CounterIconMeta[] = [
  { id: 'cherry', label: 'チェリー', color: '#E85D75', bg: 'rgba(232,93,117,0.16)' },
  { id: 'watermelon', label: 'スイカ', color: '#3CC27E', bg: 'rgba(60,194,126,0.16)' },
  { id: 'bell', label: 'ベル', color: '#DFA94B', bg: 'rgba(223,169,75,0.16)' },
  { id: 'grape', label: 'ブドウ', color: '#A78BFA', bg: 'rgba(167,139,250,0.16)' },
  { id: 'replay', label: 'リプレイ', color: '#38BDF8', bg: 'rgba(56,189,248,0.16)' },
  { id: 'chance', label: 'チャンス目', color: '#F59E0B', bg: 'rgba(245,158,11,0.16)' },
  { id: 'seven', label: '7・BIG', color: '#EF4444', bg: 'rgba(239,68,68,0.16)' },
  { id: 'bar', label: 'BAR・REG', color: '#FB7185', bg: 'rgba(251,113,133,0.16)' },
  { id: 'cz', label: 'CZ', color: '#22D3EE', bg: 'rgba(34,211,238,0.16)' },
  { id: 'screen', label: '画面・示唆', color: '#F472B6', bg: 'rgba(244,114,182,0.16)' },
  { id: 'star', label: 'AT・直撃', color: '#FACC15', bg: 'rgba(250,204,21,0.16)' },
  { id: 'trophy', label: 'トロフィー', color: '#34D399', bg: 'rgba(52,211,153,0.16)' },
  { id: 'miss', label: 'ハズレ・特殊', color: '#94A3B8', bg: 'rgba(148,163,184,0.16)' },
  { id: 'medal', label: 'メダル', color: '#CBD5E1', bg: 'rgba(203,213,225,0.15)' },
] as const;

const ICON_META_MAP = new Map<CounterIconId, CounterIconMeta>(
  COUNTER_ICON_LIST.map((m) => [m.id, m])
);

const DEFAULT_ICON_META: CounterIconMeta = COUNTER_ICON_LIST[COUNTER_ICON_LIST.length - 1] ?? {
  id: 'medal',
  label: 'メダル',
  color: '#CBD5E1',
  bg: 'rgba(203,213,225,0.15)',
};

export function getCounterIconMeta(id?: CounterIconId): CounterIconMeta {
  return ICON_META_MAP.get(id ?? 'medal') ?? DEFAULT_ICON_META;
}

export function inferCounterIcon(label: string): CounterIconId {
  const s = label.trim();
  if (/チェリー|弱チェ|強チェ|中段チェ/.test(s)) return 'cherry';
  if (/スイカ|西瓜|カバン/.test(s)) return 'watermelon';
  if (/ベル|5枚役|共通ベル|下段ベル|風鈴|プラム|オレンジ/.test(s)) return 'bell';
  if (/ブドウ|ぶどう/.test(s)) return 'grape';
  if (/リプレイ|リプ/.test(s)) return 'replay';
  if (/ハズレ|はずれ|リーチ目|特殊役/.test(s)) return 'miss';
  if (/チャンス目|チ目|レア役|ロック|巻物|強役|チャ目/.test(s)) return 'chance';
  if (/REG|バケ|BAR|バー揃い/i.test(s)) return 'bar';
  if (/BIG|ボーナス|ボナ|7揃い|赤7|青7|白7|異色/i.test(s)) return 'seven';
  if (/トロフィー|確定|サミートロフィー|ケロット|コングラ/.test(s)) return 'trophy';
  if (/画面|セリフ|ボイス|示唆|カード|アイキャッチ|ステチェン/.test(s)) return 'screen';
  if (/CZ|チャンスゾーン|チャレンジ|アタック/i.test(s)) return 'cz';
  if (/AT|直撃|ラッシュ|RUSH|ST|プレミアム|引き戻し|規定|ゾーン/i.test(s)) return 'star';
  return 'medal';
}

export function inferCounterRarity(label: string): CounterRarity {
  const s = label.trim();
  if (/強チェ|強スイカ|強チャンス|強チ目|強レア|強ベル|中段チェ|リーチ目|確定役|プレミア/.test(s)) {
    return 'strong';
  }
  return 'normal';
}
