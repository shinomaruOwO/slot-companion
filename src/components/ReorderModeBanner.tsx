import { ArrowUpDown } from 'lucide-react';

interface ReorderModeBannerProps {
  label?: string;
  onDone: () => void;
  className?: string;
}

/**
 * 長押しドラッグ並び替えモード中に表示する共通バナー
 */
export function ReorderModeBanner({
  label = '並び替え中（カードを上下にドラッグ）',
  onDone,
  className = '',
}: ReorderModeBannerProps) {
  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-[10px] border border-brass/45 bg-brass/12 px-3 py-2 ${className}`.trim()}
    >
      <div className="flex items-center gap-1.5 text-[12px] font-semibold text-brass">
        <ArrowUpDown className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </div>
      <button
        type="button"
        onClick={onDone}
        className="h-9 shrink-0 rounded-[8px] bg-brass px-3.5 text-[12.5px] font-bold text-on-brass active:bg-brass-pressed"
      >
        完了
      </button>
    </div>
  );
}
