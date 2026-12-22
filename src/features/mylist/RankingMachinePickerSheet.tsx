import { Check, Loader2, Plus, Search } from 'lucide-react';
import { BottomSheet } from '../../components/BottomSheet';
import {
  getCatalogCategoryLabel,
  normalizeMachineCategory,
  type CatalogMachineEntry,
} from '../../db/presetCatalog';
import type { MachineCategory, RankingEraKey, RankingMediaKind } from '../../db/types';
import type { MachineStatSummary } from './RankingSlotCard';

export interface PickerCandidate {
  key: string;
  name: string;
  catalogId?: string;
  machineId?: string;
  category?: MachineCategory;
  maker?: string;
  releaseMonth?: string;
  aliases: string[];
  tags: string[];
  fromPreset: boolean;
  catalogEntry?: CatalogMachineEntry;
}

interface RankingMachinePickerSheetProps {
  open: boolean;
  mediaKind: RankingMediaKind;
  era: RankingEraKey;
  eraLabel: string;
  pickerTargetIndex: number | null;
  currentItemsCount: number;
  pickerQuery: string;
  onChangeQuery: (value: string) => void;
  pickerAllEras: boolean;
  onToggleAllEras: () => void;
  pickerPlayedOnly: boolean;
  onTogglePlayedOnly: () => void;
  pickerCandidates: PickerCandidate[];
  hasExactCandidate: boolean;
  catalogLoading: boolean;
  catalogItemsCount: number;
  catalogError: string | null;
  currentRankIndexByKey: Map<string, number>;
  statsByKey: Map<string, MachineStatSummary>;
  onClose: () => void;
  onSelectCandidate: (candidate: {
    name: string;
    catalogId?: string;
    machineId?: string;
    category?: MachineCategory;
    maker?: string;
    releaseMonth?: string;
  }) => void;
}

export function RankingMachinePickerSheet({
  open,
  mediaKind,
  era,
  eraLabel,
  pickerTargetIndex,
  currentItemsCount,
  pickerQuery,
  onChangeQuery,
  pickerAllEras,
  onToggleAllEras,
  pickerPlayedOnly,
  onTogglePlayedOnly,
  pickerCandidates,
  hasExactCandidate,
  catalogLoading,
  catalogItemsCount,
  catalogError,
  currentRankIndexByKey,
  statsByKey,
  onClose,
  onSelectCandidate,
}: RankingMachinePickerSheetProps) {
  const trimmedPickerQuery = pickerQuery.trim();

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={
        pickerTargetIndex !== null
          ? `${pickerTargetIndex + 1}位の機種を差し替え`
          : `${currentItemsCount + 1}位の機種を選ぶ`
      }
      subtitle={`${mediaKind === 'slot' ? 'スロット' : 'パチンコ'}・${eraLabel}`}
    >
      <div className="space-y-3">
        {/* 検索バー */}
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-pewter" />
          <input
            type="text"
            value={pickerQuery}
            onChange={(e) => onChangeQuery(e.target.value)}
            placeholder="機種名・略称・メーカーで検索…"
            className="h-10 w-full rounded-[9px] border border-hairline bg-obsidian pr-3 pl-9 text-[16px] text-chalk placeholder:text-pewter/70 focus:border-brass focus:outline-none sm:text-[13px]"
          />
        </div>

        {/* 絞り込みトグル */}
        <div className="flex flex-wrap items-center gap-1.5">
          {era !== 'all' && (
            <button
              type="button"
              onClick={onToggleAllEras}
              className={`rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                pickerAllEras
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-obsidian text-pewter'
              }`}
            >
              {pickerAllEras ? '全年代を表示中' : `${eraLabel}のみ`}
            </button>
          )}
          <button
            type="button"
            onClick={onTogglePlayedOnly}
            className={`rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
              pickerPlayedOnly
                ? 'border-brass bg-brass/15 text-brass'
                : 'border-hairline bg-obsidian text-pewter'
            }`}
          >
            実戦ありのみ
          </button>
          <span className="ml-auto font-num text-[11px] text-pewter">
            {pickerCandidates.length}件
          </span>
        </div>

        {/* 自由入力での追加ボタン（検索語があり完全一致しないとき） */}
        {trimmedPickerQuery.length > 0 && !hasExactCandidate && (
          <button
            type="button"
            onClick={() =>
              onSelectCandidate({
                name: trimmedPickerQuery,
                category: mediaKind === 'pachinko' ? 'pachinko-middle' : 'smart-at',
              })
            }
            className="flex w-full items-center justify-between gap-2 rounded-[10px] border border-brass/50 bg-brass/10 px-3 py-2.5 text-left active:bg-brass/20"
          >
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold text-chalk">
                「{trimmedPickerQuery}」をそのまま登録
              </div>
              <div className="text-[11px] text-pewter">カタログ外の機種も自由に追加できます</div>
            </div>
            <Plus className="h-4 w-4 shrink-0 text-brass" />
          </button>
        )}

        {/* 候補リスト */}
        {catalogLoading && catalogItemsCount === 0 ? (
          <div className="flex items-center justify-center gap-2 py-10 text-[12px] text-pewter">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>カタログを読み込み中…</span>
          </div>
        ) : catalogError && pickerCandidates.length === 0 ? (
          <div className="rounded-[10px] border border-crimson/40 bg-crimson/10 p-3 text-[12px] text-chalk">
            {catalogError}
          </div>
        ) : pickerCandidates.length === 0 ? (
          <div className="py-8 text-center text-[12.5px] text-pewter">
            該当する機種がありません。検索欄から自由入力でも登録できます。
          </div>
        ) : (
          <div className="max-h-[52vh] space-y-1.5 overflow-y-auto pr-0.5">
            {pickerCandidates.map((c) => {
              const alreadyIdx = currentRankIndexByKey.get(c.key);
              const isAlreadyRanked =
                alreadyIdx !== undefined && alreadyIdx !== pickerTargetIndex;
              const stat = statsByKey.get(c.key);

              return (
                <button
                  key={c.key}
                  type="button"
                  disabled={isAlreadyRanked}
                  onClick={() => onSelectCandidate(c)}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-[10px] border px-3 py-2.5 text-left transition-colors ${
                    isAlreadyRanked
                      ? 'border-hairline/60 bg-obsidian/40 opacity-55'
                      : 'border-hairline bg-obsidian hover:border-brass/50 active:bg-panel-raised'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13px] font-semibold text-chalk">
                        {c.name}
                      </span>
                      {c.fromPreset && (
                        <span className="shrink-0 rounded-[4px] bg-brass/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-brass">
                          マイ機種
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-pewter">
                      {c.category && (
                        <span>{getCatalogCategoryLabel(normalizeMachineCategory(c.category))}</span>
                      )}
                      {c.maker && <span>{c.maker}</span>}
                      {c.releaseMonth && <span className="font-num">{c.releaseMonth}</span>}
                      {stat && stat.count > 0 && (
                        <span className="font-num text-chalk/80">
                          実戦{stat.count}回
                        </span>
                      )}
                    </div>
                  </div>

                  {isAlreadyRanked ? (
                    <span className="flex shrink-0 items-center gap-1 rounded-full bg-panel-raised px-2 py-0.5 font-num text-[10.5px] font-semibold text-pewter">
                      <Check className="h-3 w-3" />
                      {alreadyIdx + 1}位
                    </span>
                  ) : (
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-brass/15 text-brass">
                      <Plus className="h-3.5 w-3.5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
