import { Camera } from 'lucide-react';

interface SessionPhotoBadgeProps {
  count: number;
}

/**
 * 実戦カード・ボードタイルに表示する写真枚数バッジ（カメラ印）
 */
export function SessionPhotoBadge({ count }: SessionPhotoBadgeProps) {
  if (count <= 0) return null;

  return (
    <span
      title={`写真 ${count}枚`}
      className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full bg-brass/14 px-1.5 py-[2px] font-num text-[10px] font-bold leading-none text-brass"
    >
      <Camera className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
      <span aria-hidden="true">{count}</span>
      <span className="sr-only">写真 {count}枚</span>
    </span>
  );
}
