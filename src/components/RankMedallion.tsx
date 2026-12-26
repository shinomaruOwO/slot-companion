import { Crown } from 'lucide-react';

export function RankMedallion({
  rank,
  compact = false,
  isLight = false,
  idSuffix = 'list',
}: {
  rank: number;
  compact?: boolean;
  isLight?: boolean;
  idSuffix?: string;
}) {
  if (rank === 1 || rank === 2 || rank === 3) {
    const sizeClass = compact ? 'h-8 w-8 rounded-[9px]' : 'h-10 w-10 rounded-[11px]';
    const crownClass = compact ? 'h-3 w-3' : 'h-3.5 w-3.5';
    const numClass = compact ? 'text-[12px]' : 'text-[13.5px]';

    const badgeTone =
      rank === 1
        ? isLight
          ? 'border-[#D49B1A]/75 bg-gradient-to-b from-[#FFF6D1] via-[#F7CC4A] to-[#D99B16] text-[#5C3602] shadow-[0_2px_8px_rgba(212,155,26,0.28)]'
          : 'border-[#F5C856]/70 bg-gradient-to-b from-[#FFEFA8] via-[#E8B635] to-[#A6700D] text-[#452702] shadow-[0_2px_10px_rgba(245,200,86,0.25)]'
        : rank === 2
          ? isLight
            ? 'border-[#94A3B8]/70 bg-gradient-to-b from-[#FFFFFF] via-[#E2E8F0] to-[#B0BCCB] text-[#1E293B] shadow-[0_2px_6px_rgba(100,116,139,0.2)]'
            : 'border-[#CBD5E1]/65 bg-gradient-to-b from-[#F8FAFC] via-[#CBD5E1] to-[#7D8B9D] text-[#1E293B] shadow-[0_2px_8px_rgba(203,213,225,0.2)]'
          : isLight
            ? 'border-[#B86A35]/70 bg-gradient-to-b from-[#FDE7D4] via-[#DF945D] to-[#AC5C28] text-[#431C06] shadow-[0_2px_6px_rgba(184,106,53,0.2)]'
            : 'border-[#D98A54]/65 bg-gradient-to-b from-[#FAD6B8] via-[#CE7F4A] to-[#874319] text-[#3B1704] shadow-[0_2px_8px_rgba(217,138,84,0.2)]';

    return (
      <div
        role="img"
        aria-label={`${rank}位`}
        className={`flex shrink-0 flex-col items-center justify-center border leading-none ${sizeClass} ${badgeTone}`}
      >
        <Crown className={`${crownClass} shrink-0 fill-current/20 stroke-[2.3]`} aria-hidden="true" />
        <span className={`mt-0.5 font-num font-extrabold tracking-tight ${numClass}`}>
          {rank}
        </span>
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={`${rank}位`}
      className={`flex shrink-0 items-center justify-center rounded-[10px] border font-num font-bold ${
        compact ? 'h-8 w-8 text-[12px]' : 'h-9 w-9 text-[13px]'
      } ${
        idSuffix === 'list'
          ? 'border-hairline bg-obsidian text-pewter'
          : isLight
            ? 'border-[#DCE1E8] bg-[#F4F6F9] text-[#5A6372]'
            : 'border-[#2B3038] bg-[#141619] text-[#8D96A3]'
      }`}
    >
      {rank}
    </div>
  );
}
