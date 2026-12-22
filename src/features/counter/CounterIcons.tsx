import type { CounterIconId, CounterRarity } from '../../db/types';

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

export function CounterIconSvg({
  icon,
  className = 'h-5 w-5',
}: {
  icon: CounterIconId;
  className?: string;
}) {
  switch (icon) {
    case 'cherry':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path
            d="M12 4c2.5 0 4.5 1.2 5.5 3.2-2.2.3-4.1-.5-5.5-2.1"
            stroke="#3CC27E"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M12 5c-1.8 3-3.2 6-3.8 8.8M12 5c1.5 3.2 2.8 6.2 3.8 9"
            stroke="#3CC27E"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="7.8" cy="16.2" r="3.6" fill="#E85D75" />
          <circle cx="16.2" cy="16.8" r="3.6" fill="#E85D75" />
          <circle cx="6.7" cy="15" r="1" fill="#FFD1DA" />
          <circle cx="15.1" cy="15.6" r="1" fill="#FFD1DA" />
        </svg>
      );
    case 'watermelon':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M3.5 14.5a8.5 8.5 0 0 0 17 0Z" fill="#3CC27E" />
          <path d="M5.5 14.5a6.5 6.5 0 0 0 13 0Z" fill="#E05E5E" />
          <circle cx="9.5" cy="16.4" r="0.8" fill="#141619" />
          <circle cx="12" cy="17.6" r="0.8" fill="#141619" />
          <circle cx="14.5" cy="16.4" r="0.8" fill="#141619" />
          <path
            d="M12 6.5c2.2 0 4.2.9 5.6 2.3"
            stroke="#3CC27E"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.55"
          />
        </svg>
      );
    case 'bell':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path
            d="M12 3.5a5.5 5.5 0 0 0-5.5 5.5v3.2L4.8 15a1 1 0 0 0 .85 1.5h12.7a1 1 0 0 0 .85-1.5l-1.7-2.8V9A5.5 5.5 0 0 0 12 3.5Z"
            fill="#DFA94B"
          />
          <path
            d="M9.6 18.2a2.5 2.5 0 0 0 4.8 0"
            stroke="#DFA94B"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M9 8.5a3 3 0 0 1 2.2-2.7"
            stroke="#FFF4D6"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'grape':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path
            d="M12 3.5v3.2M12 5.2c1.8-.8 3.2-.6 4.2.4"
            stroke="#3CC27E"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="9.2" cy="10" r="2.5" fill="#A78BFA" />
          <circle cx="14.8" cy="10" r="2.5" fill="#A78BFA" />
          <circle cx="7.4" cy="14" r="2.5" fill="#9370F5" />
          <circle cx="12" cy="14" r="2.5" fill="#A78BFA" />
          <circle cx="16.6" cy="14" r="2.5" fill="#9370F5" />
          <circle cx="9.8" cy="18" r="2.4" fill="#7C5CE6" />
          <circle cx="14.2" cy="18" r="2.4" fill="#7C5CE6" />
        </svg>
      );
    case 'replay':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path
            d="M19 12a7 7 0 1 1-2.05-4.95"
            stroke="#38BDF8"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M19 4.5v3.8h-3.8"
            stroke="#38BDF8"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'chance':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path
            d="M13.2 2.8 5.5 13h5.3l-1 8.2L18.5 11h-5.3V2.8Z"
            fill="#F59E0B"
            stroke="#FDE68A"
            strokeWidth="1"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'seven':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path
            d="M5.5 5h13v3.2L11.8 19.5H7.7l6.4-11.2H5.5V5Z"
            fill="#EF4444"
            stroke="#DFA94B"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'bar':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect
            x="2.5"
            y="6.5"
            width="19"
            height="11"
            rx="2.5"
            fill="#1F2430"
            stroke="#FB7185"
            strokeWidth="1.7"
          />
          <text
            x="12"
            y="14.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="7.4"
            fontWeight="900"
            letterSpacing="0.4"
            fontFamily="system-ui, sans-serif"
          >
            BAR
          </text>
        </svg>
      );
    case 'cz':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <circle cx="12" cy="12" r="8" stroke="#22D3EE" strokeWidth="1.9" />
          <circle cx="12" cy="12" r="4" stroke="#22D3EE" strokeWidth="1.6" opacity="0.85" />
          <circle cx="12" cy="12" r="1.6" fill="#22D3EE" />
          <path
            d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5"
            stroke="#22D3EE"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'screen':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect
            x="3"
            y="5"
            width="18"
            height="13"
            rx="2.2"
            stroke="#F472B6"
            strokeWidth="1.8"
            fill="rgba(244,114,182,0.14)"
          />
          <path
            d="M7 14.5l3-3.2 2.4 2.2 2.6-3 2 2.2"
            stroke="#F472B6"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="8.2" cy="9" r="1.2" fill="#FBCFE8" />
          <path d="M9 20.5h6" stroke="#F472B6" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'miss':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path
            d="M12 3.5 20.5 12 12 20.5 3.5 12 12 3.5Z"
            stroke="#94A3B8"
            strokeWidth="1.9"
            fill="rgba(148,163,184,0.16)"
          />
          <path
            d="M9.2 9.2 14.8 14.8M14.8 9.2 9.2 14.8"
            stroke="#CBD5E1"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path
            d="m12 3 2.7 5.6 6.2.9-4.5 4.3 1.1 6.2L12 17l-5.5 3 1.1-6.2-4.5-4.3 6.2-.9L12 3Z"
            fill="#FACC15"
          />
        </svg>
      );
    case 'trophy':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" fill="#34D399" />
          <path
            d="M7 6H4.5a2 2 0 0 0 0 4H7M17 6h2.5a2 2 0 0 1 0 4H17"
            stroke="#34D399"
            strokeWidth="1.8"
          />
          <path
            d="M12 14v4M8.5 20h7"
            stroke="#DFA94B"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <circle
            cx="12"
            cy="12"
            r="8.5"
            stroke="#CBD5E1"
            strokeWidth="2"
            fill="rgba(148,163,184,0.18)"
          />
          <circle
            cx="12"
            cy="12"
            r="5"
            stroke="#CBD5E1"
            strokeWidth="1.2"
            strokeDasharray="2 2"
          />
          <circle cx="12" cy="12" r="2" fill="#CBD5E1" />
        </svg>
      );
  }
}

/**
 * 小役アイコンバッジ
 * - rarity === 'strong' の場合はゴールドの二重縁・光彩＋「強」ミニバッジを表示
 */
export function CounterIconBadge({
  icon,
  rarity = 'normal',
  size = 'md',
}: {
  icon: CounterIconId;
  rarity?: CounterRarity;
  size?: 'sm' | 'md';
}) {
  const meta = getCounterIconMeta(icon);
  const isStrong = rarity === 'strong';
  const boxClass = size === 'sm' ? 'h-7 w-7 rounded-[7px]' : 'h-8 w-8 rounded-[8px]';
  const svgClass = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center ${boxClass} ${
        isStrong ? 'ring-2 ring-brass shadow-[0_0_10px_rgba(223,169,75,0.45)]' : ''
      }`}
      style={{
        backgroundColor: meta.bg,
        border: isStrong ? '1.5px solid #F7D78C' : `1px solid ${meta.color}55`,
      }}
    >
      <CounterIconSvg icon={icon} className={svgClass} />
      {isStrong && (
        <span
          className="absolute -top-1.5 -right-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-brass px-0.5 text-[8px] font-black leading-none text-on-brass shadow"
          title="強レア役"
        >
          強
        </span>
      )}
    </div>
  );
}
