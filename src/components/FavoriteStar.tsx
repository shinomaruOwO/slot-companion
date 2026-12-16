import { Star } from 'lucide-react';

interface FavoriteStarProps {
  /** 塗りつぶし（お気に入り状態・選択状態）かどうか */
  active?: boolean;
  /** 用途に応じた統一サイズ: sm=12px(フィルター/チップ), md=14px(一覧バッジ), lg=18px(トグルボタン) */
  size?: 'sm' | 'md' | 'lg';
  /** 配色バリエーション: default=金色, filter=フィルター未選択時の金色枠, on-brass=金色背景上の反転 */
  tone?: 'default' | 'filter' | 'on-brass';
  /** 金色の光彩を付与するか（active 時のみ有効） */
  glow?: boolean;
  className?: string;
  'aria-label'?: string;
}

const SIZE_CLASS: Record<NonNullable<FavoriteStarProps['size']>, string> = {
  sm: 'h-3 w-3',
  md: 'h-3.5 w-3.5',
  lg: 'h-[18px] w-[18px]',
};

/**
 * アプリ全体で統一されたお気に入り星アイコン。
 * 場所ごとのサイズ・色・光彩・文字★のばらつきを防ぐ。
 */
export function FavoriteStar({
  active = true,
  size = 'md',
  tone = 'default',
  glow = false,
  className = '',
  'aria-label': ariaLabel,
}: FavoriteStarProps) {
  let colorClass: string;
  if (tone === 'on-brass') {
    colorClass = active ? 'fill-on-brass text-on-brass' : 'text-on-brass/80';
  } else if (active) {
    colorClass = glow
      ? 'fill-brass text-brass drop-shadow-[0_0_6px_rgba(223,169,75,0.55)]'
      : 'fill-brass text-brass';
  } else if (tone === 'filter') {
    colorClass = 'text-brass/80';
  } else {
    colorClass = 'text-pewter/45 hover:text-brass/80';
  }

  return (
    <Star
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
      className={`shrink-0 transition-colors ${SIZE_CLASS[size]} ${colorClass} ${className}`.trim()}
    />
  );
}
