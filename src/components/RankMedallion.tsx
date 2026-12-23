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
  const sizeClass = compact ? 'h-8 w-8' : 'h-9 w-9';

  if (rank === 1 || rank === 2 || rank === 3) {
    const idPrefix = `medal-${idSuffix}-${rank}-${compact ? 'c' : 'n'}`;
    const stops =
      rank === 1
        ? ['#FFF4B8', '#F6C945', '#CE8E17', '#8D5B07']
        : rank === 2
          ? ['#FFFFFF', '#DCE3EC', '#9BA6B6', '#646F7E']
          : ['#FCD5B5', '#D98A54', '#A15524', '#683010'];
    const ribbon =
      rank === 1 ? ['#C93B3B', '#9E2222'] : rank === 2 ? ['#3A5B8C', '#243D63'] : ['#8F4F24', '#633213'];
    const textColor = rank === 1 ? '#5E3803' : rank === 2 ? '#1F2937' : '#431C06';

    return (
      <svg
        viewBox="0 0 40 44"
        className={`${sizeClass} shrink-0 drop-shadow-xs`}
        aria-label={`${rank}位メダル`}
      >
        <defs>
          <radialGradient id={idPrefix} cx="35%" cy="32%" r="68%">
            <stop offset="0%" stopColor={stops[0]} />
            <stop offset="38%" stopColor={stops[1]} />
            <stop offset="80%" stopColor={stops[2]} />
            <stop offset="100%" stopColor={stops[3]} />
          </radialGradient>
        </defs>
        <polygon points="10,1 18,1 21,14 13,14" fill={ribbon[0]} />
        <polygon points="22,1 30,1 27,14 19,14" fill={ribbon[1]} />
        <circle cx="20" cy="25" r="15" fill={`url(#${idPrefix})`} stroke={stops[0]} strokeWidth="1.2" />
        <circle cx="20" cy="25" r="11.6" fill="none" stroke={textColor} strokeOpacity="0.35" strokeWidth="1" />
        <text
          x="20"
          y="29.5"
          textAnchor="middle"
          fill={textColor}
          fontSize="14.5"
          fontWeight="800"
          className="font-num"
        >
          {rank}
        </text>
      </svg>
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full border font-num font-bold ${
        compact ? 'h-7 w-7 text-[11px]' : 'h-8 w-8 text-[12px]'
      } ${
        idSuffix === 'list'
          ? 'border-hairline bg-obsidian text-pewter font-semibold text-[12.5px]'
          : isLight
            ? 'border-[#DCE1E8] bg-[#F4F6F9] text-[#5A6372]'
            : 'border-[#2B3038] bg-[#141619] text-[#8D96A3]'
      }`}
    >
      {rank}
    </div>
  );
}
