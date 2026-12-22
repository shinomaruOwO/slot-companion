import {
  ArrowDown,
  ArrowUp,
  MessageSquareText,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { AmountText } from '../../components/AmountText';
import { FavoriteStar } from '../../components/FavoriteStar';
import { normalizeCompareKey } from '../../db/normalize';
import { getCatalogCategoryLabel, normalizeMachineCategory } from '../../db/presetCatalog';
import type { MachineRankingItem } from '../../db/types';

export interface MachineStatSummary {
  count: number;
  wins: number;
  totalProfit: number;
}

export interface RankingFavoriteLookup {
  ids: Set<string>;
  catalogIds: Set<string>;
  names: Set<string>;
}

export function RankMedallion({ rank }: { rank: number }) {
  if (rank === 1 || rank === 2 || rank === 3) {
    const idPrefix = `list-medal-${rank}`;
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
        className="h-9 w-9 shrink-0 drop-shadow-xs"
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
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-hairline bg-obsidian font-num text-[12.5px] font-semibold text-pewter">
      {rank}
    </div>
  );
}

interface RankingSlotCardProps {
  rank: number;
  index: number;
  item: MachineRankingItem | undefined;
  totalItems: number;
  stat?: MachineStatSummary;
  favoriteLookup: RankingFavoriteLookup;
  confirmingRemove: boolean;
  onAddEmpty: () => void;
  onMove: (delta: -1 | 1) => void;
  onEditComment: () => void;
  onReplace: () => void;
  onRequestRemove: () => void;
  onCancelRemove: () => void;
  onConfirmRemove: () => void;
}

export function RankingSlotCard({
  rank,
  index,
  item,
  totalItems,
  stat,
  favoriteLookup,
  confirmingRemove,
  onAddEmpty,
  onMove,
  onEditComment,
  onReplace,
  onRequestRemove,
  onCancelRemove,
  onConfirmRemove,
}: RankingSlotCardProps) {
  if (!item) {
    const isNextSlot = index === totalItems;
    return (
      <button
        type="button"
        onClick={onAddEmpty}
        className={`flex w-full items-center justify-between gap-3 rounded-[12px] border border-dashed px-3.5 py-3 text-left transition-colors ${
          isNextSlot
            ? 'border-brass/50 bg-brass/5 hover:bg-brass/10 active:bg-brass/15'
            : 'border-hairline/80 bg-panel/40 hover:bg-panel/70 active:bg-panel'
        }`}
      >
        <div className="flex items-center gap-3">
          <RankMedallion rank={rank} />
          <div>
            <div
              className={`text-[13px] font-semibold ${
                isNextSlot ? 'text-brass' : 'text-pewter'
              }`}
            >
              {rank}位を選ぶ
            </div>
            <div className="text-[11px] text-pewter/80">
              {isNextSlot
                ? 'カタログ・マイ機種・自由入力から登録'
                : '空き枠（タップで追加）'}
            </div>
          </div>
        </div>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] ${
            isNextSlot
              ? 'bg-brass/15 text-brass'
              : 'border border-hairline bg-obsidian text-pewter'
          }`}
        >
          <Plus className="h-4 w-4" />
        </span>
      </button>
    );
  }

  const catLabel = item.category
    ? getCatalogCategoryLabel(normalizeMachineCategory(item.category))
    : null;
  const isFavorite =
    (item.machineId ? favoriteLookup.ids.has(item.machineId) : false) ||
    (item.catalogId ? favoriteLookup.catalogIds.has(item.catalogId) : false) ||
    favoriteLookup.names.has(normalizeCompareKey(item.machineName));

  return (
    <div
      className={`rounded-[12px] border p-3.5 transition-colors ${
        isFavorite
          ? 'favorite-machine-card'
          : rank === 1
            ? 'border-brass/50 bg-gradient-to-br from-brass/10 via-panel to-panel'
            : 'border-hairline bg-panel'
      }`}
    >
      <div className="flex items-start gap-3">
        <RankMedallion rank={rank} />

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                {isFavorite && <FavoriteStar aria-label="お気に入り台" size="md" />}
                <span className="truncate text-[14.5px] font-bold text-chalk">
                  {item.machineName}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-pewter">
                {catLabel && (
                  <span className="rounded-[4px] border border-hairline bg-obsidian px-1.5 py-0.5 text-[10px] font-medium text-chalk/80">
                    {catLabel}
                  </span>
                )}
                {item.maker && <span>{item.maker}</span>}
                {item.releaseMonth && (
                  <span className="font-num text-pewter/80">{item.releaseMonth}</span>
                )}
              </div>
            </div>

            {/* 順位入替ボタン */}
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={index === 0}
                onClick={() => onMove(-1)}
                aria-label="順位を上げる"
                className="flex h-8 w-8 items-center justify-center rounded-[7px] border border-hairline bg-obsidian text-chalk disabled:opacity-30 active:bg-panel-raised"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={index === totalItems - 1}
                onClick={() => onMove(1)}
                aria-label="順位を下げる"
                className="flex h-8 w-8 items-center justify-center rounded-[7px] border border-hairline bg-obsidian text-chalk disabled:opacity-30 active:bg-panel-raised"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* 実戦成績バッジ（自動連携） */}
          {stat && stat.count > 0 && (
            <div className="mt-2 inline-flex flex-wrap items-center gap-2 rounded-[7px] border border-hairline/80 bg-obsidian/70 px-2.5 py-1 text-[11px]">
              <span className="text-pewter">
                実戦 <span className="font-num font-semibold text-chalk">{stat.count}</span>回
              </span>
              <span className="text-hairline">|</span>
              <span className="text-pewter">
                勝率{' '}
                <span className="font-num font-semibold text-chalk">
                  {Math.round((stat.wins / stat.count) * 100)}%
                </span>
              </span>
              <span className="text-hairline">|</span>
              <AmountText
                amount={stat.totalProfit}
                className="font-num text-[11.5px] font-bold"
              />
            </div>
          )}

          {/* 推しポイント・ひとことコメント */}
          {item.comment ? (
            <button
              type="button"
              onClick={onEditComment}
              className="mt-2.5 block w-full rounded-[8px] border border-hairline/70 bg-obsidian/50 px-3 py-2 text-left text-[12px] leading-relaxed text-chalk/90 active:bg-obsidian"
            >
              {item.comment}
            </button>
          ) : null}

          {/* アクション行 */}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onEditComment}
              className="flex h-8 items-center gap-1 rounded-[7px] border border-hairline bg-obsidian px-2.5 text-[11.5px] font-medium text-pewter hover:text-chalk active:bg-panel-raised"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              <span>{item.comment ? 'コメント編集' : '推しポイントを書く'}</span>
            </button>
            <button
              type="button"
              onClick={onReplace}
              className="flex h-8 items-center gap-1 rounded-[7px] border border-hairline bg-obsidian px-2.5 text-[11.5px] font-medium text-pewter hover:text-chalk active:bg-panel-raised"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>差替</span>
            </button>
            {confirmingRemove ? (
              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={onCancelRemove}
                  className="h-8 rounded-[7px] border border-hairline bg-obsidian px-2 text-[11px] text-pewter"
                >
                  戻る
                </button>
                <button
                  type="button"
                  onClick={onConfirmRemove}
                  className="h-8 rounded-[7px] bg-crimson px-2.5 text-[11px] font-semibold text-white"
                >
                  外す
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onRequestRemove}
                aria-label="ランキングから外す"
                className="ml-auto flex h-8 w-8 items-center justify-center rounded-[7px] border border-hairline bg-obsidian text-pewter hover:text-crimson active:bg-panel-raised"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
