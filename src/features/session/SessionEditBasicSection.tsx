import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import { CompactSelect } from '../../components/CompactSelect';
import {
  ExchangeRateSelector,
  type ExchangeRateDraft,
} from '../../components/ExchangeRateSelector';
export type { ExchangeRateDraft } from '../../components/ExchangeRateSelector';
import { FavoriteStar } from '../../components/FavoriteStar';
import { extractCatalogSpecMetrics } from '../../db/catalogSearch';
import { normalizeCompareKey } from '../../db/normalize';
import {
  fetchMachineCatalog,
  getCachedMachineCatalog,
  getCatalogCategoryLabel,
  type CatalogMachineEntry,
} from '../../db/presetCatalog';
import type { HallPreset, MachineCategory, MachinePreset, PlayStyle } from '../../db/types';

interface SessionEditBasicSectionProps {
  dateKey: string;
  onChangeDateKey: (value: string) => void;
  isEditGroupAdjustment: boolean;
  playStyle: PlayStyle;
  hallId: string;
  onChangeHallId: (value: string) => void;
  hallOptions: { value: string; label: string }[];
  creatingHall: boolean;
  onToggleCreatingHall: () => void;
  newHallName: string;
  onChangeNewHallName: (value: string) => void;
  newHallRateDraft: ExchangeRateDraft;
  onChangeNewHallRateDraft: (value: ExchangeRateDraft) => void;
  newHallReplayMemo: string;
  onChangeNewHallReplayMemo: (value: string) => void;
  onQuickCreateHall: () => void;
  selectedHall?: HallPreset | null;
  machineId: string | null;
  machineName: string;
  machineCategory?: MachineCategory;
  machines: readonly MachinePreset[];
  onOpenMachinePicker: () => void;
}

export function SessionEditBasicSection({
  dateKey,
  onChangeDateKey,
  isEditGroupAdjustment,
  playStyle,
  hallId,
  onChangeHallId,
  hallOptions,
  creatingHall,
  onToggleCreatingHall,
  newHallName,
  onChangeNewHallName,
  newHallRateDraft,
  onChangeNewHallRateDraft,
  newHallReplayMemo,
  onChangeNewHallReplayMemo,
  onQuickCreateHall,
  selectedHall,
  machineId,
  machineName,
  machineCategory,
  machines,
  onOpenMachinePicker,
}: SessionEditBasicSectionProps) {
  const [catalogItems, setCatalogItems] = useState<CatalogMachineEntry[]>(
    () => getCachedMachineCatalog()?.machines ?? []
  );

  useEffect(() => {
    if (catalogItems.length > 0) return;
    let active = true;
    void fetchMachineCatalog(false)
      .then((payload) => {
        if (active) setCatalogItems(payload.machines);
      })
      .catch(() => {
        // スペック表示のみのため失敗時は無視
      });
    return () => {
      active = false;
    };
  }, [catalogItems.length]);

  const matchedPreset = useMemo(() => {
    const nameKey = normalizeCompareKey(machineName);
    const byId = machineId ? machines.find((m) => m.id === machineId) : undefined;
    if (byId && (!nameKey || normalizeCompareKey(byId.name) === nameKey)) return byId;
    if (!nameKey) return undefined;
    return machines.find((m) => normalizeCompareKey(m.name) === nameKey);
  }, [machineId, machineName, machines]);

  const matchedCatalog = useMemo(() => {
    const nameKey = normalizeCompareKey(machineName);
    if (matchedPreset?.catalogId) {
      const byCid = catalogItems.find((c) => c.catalogId === matchedPreset.catalogId);
      if (byCid) return byCid;
    }
    if (!nameKey) return undefined;
    return catalogItems.find((c) => normalizeCompareKey(c.name) === nameKey);
  }, [matchedPreset?.catalogId, machineName, catalogItems]);

  const metrics = useMemo(
    () => (matchedCatalog ? extractCatalogSpecMetrics(matchedCatalog) : null),
    [matchedCatalog]
  );

  const effectiveCategory = machineCategory ?? matchedPreset?.category ?? matchedCatalog?.category;
  const isCustomName = Boolean(machineName.trim()) && !matchedPreset && !matchedCatalog;

  return (
    <section className="space-y-3.5 rounded-[10px] border border-hairline bg-panel p-4">
      {/* 日付 */}
      <div className="min-w-0">
        <label htmlFor="edit-date" className="block text-[12px] font-medium text-pewter">
          日付
        </label>
        <input
          id="edit-date"
          type="date"
          value={dateKey}
          onChange={(e) => onChangeDateKey(e.target.value)}
          className="mt-1 block h-11 w-full max-w-full min-w-0 appearance-none rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[15px] text-chalk focus:border-brass focus:outline-none"
        />
      </div>

      {/* 店舗（＋新規店舗その場登録） */}
      {!isEditGroupAdjustment && (
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="edit-hall" className="block text-[12px] font-medium text-pewter">
              店舗{playStyle === 'group' ? '（任意）' : ''}
            </label>
            <button
              type="button"
              onClick={onToggleCreatingHall}
              className="hit-44 inline-flex h-9 items-center gap-1 rounded-[8px] px-2 text-[12px] font-semibold text-brass active:bg-brass/10"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{creatingHall ? '一覧から選ぶ' : '新規店舗'}</span>
            </button>
          </div>

          {!creatingHall ? (
            <>
              <CompactSelect
                id="edit-hall"
                ariaLabel="店舗を選択"
                value={hallId}
                onChange={onChangeHallId}
                options={hallOptions}
                className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-chalk"
                textClassName="text-[14px]"
              />
              {selectedHall?.replayMemo && (
                <p className="mt-1 truncate text-[11px] text-pewter">{selectedHall.replayMemo}</p>
              )}
            </>
          ) : (
            <div className="mt-1.5 space-y-2 rounded-[8px] border border-hairline bg-obsidian p-3">
              <input
                type="text"
                value={newHallName}
                onChange={(e) => onChangeNewHallName(e.target.value)}
                placeholder="店舗名（例：アイランド秋葉原店）"
                className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk focus:border-brass focus:outline-none"
              />
              <ExchangeRateSelector
                compact
                value={newHallRateDraft}
                onChange={onChangeNewHallRateDraft}
              />
              <input
                type="text"
                value={newHallReplayMemo}
                onChange={(e) => onChangeNewHallReplayMemo(e.target.value)}
                placeholder="再プレイメモ（任意）"
                className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk focus:border-brass focus:outline-none"
              />
              <button
                type="button"
                onClick={onQuickCreateHall}
                className="h-10 w-full rounded-[8px] border border-brass/50 bg-brass/15 text-[13px] font-semibold text-brass active:bg-brass/25"
              >
                この店舗を保存して選択
              </button>
            </div>
          )}
        </div>
      )}

      {/* 機種選択カード（タップで MachinePickerSheet） */}
      {!isEditGroupAdjustment && (
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-pewter">機種</span>
            <span className="text-[11px] text-pewter/80">お気に入り・全機種・自由入力</span>
          </div>
          <button
            type="button"
            onClick={onOpenMachinePicker}
            aria-label="機種を選択・変更"
            className="mt-1.5 flex w-full items-center justify-between gap-3 rounded-[10px] border border-hairline bg-obsidian px-3.5 py-3 text-left transition-colors active:border-brass"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                {matchedPreset?.isFavorite && <FavoriteStar active size="sm" />}
                <span className="truncate text-[14.5px] font-bold text-chalk">
                  {machineName.trim() || '機種を選択してください'}
                </span>
                {isCustomName && (
                  <span className="shrink-0 rounded-[4px] border border-brass/40 bg-brass/12 px-1.5 py-0.5 text-[10px] font-semibold text-brass">
                    自由入力
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-pewter">
                {effectiveCategory && <span>{getCatalogCategoryLabel(effectiveCategory)}</span>}
                {metrics?.coinPriceNum !== null && metrics?.coinPriceNum !== undefined && (
                  <span className="font-num text-brass">
                    単価{metrics.coinPriceNum.toFixed(1)}円
                  </span>
                )}
                {metrics?.firstHitDenom !== null && metrics?.firstHitDenom !== undefined && (
                  <span className="font-num">1/{Math.round(metrics.firstHitDenom)}</span>
                )}
                {matchedCatalog?.maker && <span>{matchedCatalog.maker}</span>}
              </div>
            </div>
            <span className="inline-flex h-10 shrink-0 items-center gap-1 rounded-[8px] border border-brass/45 bg-brass/12 px-3 text-[12.5px] font-semibold text-brass">
              <span>変更</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>
      )}
    </section>
  );
}
