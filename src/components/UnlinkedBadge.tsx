import { Link2 } from 'lucide-react';

interface UnlinkedBadgeProps {
  compact?: boolean;
}

/**
 * 共通カタログに未連携の自由記載機種であることを示す表示専用ラベル（中立・案内トーン）
 */
export function UnlinkedBadge({ compact = false }: UnlinkedBadgeProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border border-brass/30 bg-brass/12 px-2 py-0.5 font-semibold text-brass ${
        compact ? 'gap-0.5 text-[10px]' : 'gap-1 text-[10.5px]'
      }`}
    >
      <Link2 className={compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} />
      未連携
    </span>
  );
}
