import type { HTMLAttributes } from 'react';
import {
  GripVertical,
  MessageSquareText,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { AmountText } from '../../components/AmountText';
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
  stat?: MachineStatSummary;
  favoriteLookup: RankingFavoriteLookup;
  confirmingRemove: boolean;
  isDragging?: boolean;
  dragHandleProps?: HTMLAttributes<HTMLButtonElement>;
  onAddEmpty: () => void;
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
  isDragging = false,
  dragHandleProps,
  onAddEmpty,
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
      data-reorder-item-id={item.id}
      className={`rounded-[12px] border p-3.5 transition-colors ${
        isDragging
          ? 'relative z-10 border-brass bg-panel-raised shadow-lg'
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

            {/* 順位ドラッグハンドル */}
            {totalItems > 1 && dragHandleProps && (
              <button
                type="button"
                {...dragHandleProps}
                aria-label={`${item.machineName}をドラッグして順位を入替`}
                className="flex h-9 w-9 shrink-0 touch-none cursor-grab items-center justify-center rounded-[8px] text-brass active:cursor-grabbing"
              >
                <GripVertical className="h-4.5 w-4.5" />
              </button>
            )}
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
              className="flex h-9 items-center gap-1.5 rounded-[8px] border border-hairline bg-obsidian px-3 text-[12px] font-medium text-pewter hover:text-chalk active:bg-panel-raised"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              <span>{item.comment ? 'コメント編集' : '推しポイントを書く'}</span>
            </button>
            <button
              type="button"
              onClick={onReplace}
              className="flex h-9 items-center gap-1.5 rounded-[8px] border border-hairline bg-obsidian px-3 text-[12px] font-medium text-pewter hover:text-chalk active:bg-panel-raised"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>差替</span>
            </button>
            {confirmingRemove ? (
              <div className="ml-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onCancelRemove}
                  className="h-9 rounded-[8px] border border-hairline bg-obsidian px-3 text-[12px] text-pewter"
                >
                  戻る
                </button>
                <button
                  type="button"
                  onClick={onConfirmRemove}
                  className="h-9 rounded-[8px] bg-crimson px-3 text-[12px] font-semibold text-white"
                >
                  外す
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onRequestRemove}
                aria-label="ランキングから外す"
                className="hit-44 ml-auto flex h-9 w-9 items-center justify-center rounded-[8px] border border-hairline bg-obsidian text-pewter hover:text-crimson active:bg-panel-raised"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
