import { AlertTriangle } from 'lucide-react';

interface UnlinkedBadgeProps {
  compact?: boolean;
}

/**
 * 共通カタログに未連携の自由記載機種であることを示す表示専用ラベル
 */
export function UnlinkedBadge({ compact = false }: UnlinkedBadgeProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-[4px] border px-1.5 py-0.5 font-semibold ${
        compact ? 'gap-0.5 text-[9.5px]' : 'gap-1 text-[10px]'
      }`}
      style={{
        color: 'var(--warn-text)',
        borderColor: 'var(--warn-border)',
        backgroundColor: 'var(--warn-bg)',
      }}
    >
      <AlertTriangle className={compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} />
      未連携
    </span>
  );
}
