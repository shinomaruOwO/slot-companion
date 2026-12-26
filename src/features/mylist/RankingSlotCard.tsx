import type { CSSProperties, HTMLAttributes } from 'react';
import { Plus } from 'lucide-react';
import { FavoriteStar } from '../../components/FavoriteStar';
import { RankMedallion } from '../../components/RankMedallion';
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

interface RankingSlotCardProps {
  rank: number;
  index: number;
  item: MachineRankingItem | undefined;
  totalItems: number;
  favoriteLookup: RankingFavoriteLookup;
  reorderMode: boolean;
  isDragging?: boolean;
  dragStyle?: CSSProperties;
  cardInteractionProps?: HTMLAttributes<HTMLButtonElement>;
  onAddEmpty: () => void;
  onEditComment: () => void;
}

export function RankingSlotCard({
  rank,
  index,
  item,
  totalItems,
  favoriteLookup,
  reorderMode,
  isDragging = false,
  dragStyle,
  cardInteractionProps,
  onAddEmpty,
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
    <button
      type="button"
      data-reorder-item-id={item.id}
      style={dragStyle}
      aria-label={
        reorderMode
          ? `${rank}位 ${item.machineName}（ドラッグで並び替え）`
          : `${rank}位 ${item.machineName}の詳細を開く`
      }
      {...cardInteractionProps}
      className={`block w-full select-none rounded-[12px] border p-3.5 text-left transition-colors ${
        reorderMode ? 'touch-none cursor-grab active:cursor-grabbing' : 'cursor-pointer'
      } ${
        reorderMode && !isDragging ? 'reorder-jiggle' : ''
      } ${
        isDragging
          ? 'border-brass bg-panel-raised shadow-[0_14px_34px_rgba(0,0,0,0.45)] ring-1 ring-brass/40'
          : isFavorite
            ? 'favorite-machine-card'
            : rank === 1
              ? 'border-brass/50 bg-gradient-to-br from-brass/10 via-panel to-panel'
              : 'border-hairline bg-panel'
      }`}
    >
      <div className="flex items-start gap-3">
        <RankMedallion rank={rank} />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {isFavorite && <FavoriteStar aria-label="マイ機種" size="md" />}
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

          {item.comment ? (
            <div className="mt-2.5 rounded-[8px] border border-hairline/70 bg-obsidian/50 px-3 py-2 text-[12px] leading-relaxed text-chalk/90">
              {item.comment}
            </div>
          ) : null}
        </div>
      </div>
    </button>
  );
}
