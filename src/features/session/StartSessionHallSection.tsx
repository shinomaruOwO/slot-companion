import { MapPin, Plus } from 'lucide-react';
import { CompactSelect } from '../../components/CompactSelect';
import {
  ExchangeRateSelector,
  type ExchangeRateDraft,
} from '../../components/ExchangeRateSelector';
import type { HallPreset } from '../../db/types';

interface StartSessionHallSectionProps {
  selectedHallId: string;
  selectedHall: HallPreset | null;
  hallSelectOptions: { value: string; label: string }[];
  creatingHall: boolean;
  newHallName: string;
  newHallRateDraft: ExchangeRateDraft;
  newHallReplayMemo: string;
  onSelectHall: (hallId: string) => void;
  onToggleCreatingHall: () => void;
  onChangeNewHallName: (value: string) => void;
  onChangeNewHallRateDraft: (value: ExchangeRateDraft) => void;
  onChangeNewHallReplayMemo: (value: string) => void;
  onQuickCreateHall: () => void;
}

export function StartSessionHallSection({
  selectedHallId,
  selectedHall,
  hallSelectOptions,
  creatingHall,
  newHallName,
  newHallRateDraft,
  newHallReplayMemo,
  onSelectHall,
  onToggleCreatingHall,
  onChangeNewHallName,
  onChangeNewHallRateDraft,
  onChangeNewHallReplayMemo,
  onQuickCreateHall,
}: StartSessionHallSectionProps) {
  return (
    <div className="border-t border-hairline/70 bg-obsidian/60 px-4 py-2">
      <div className="flex items-center gap-2">
        <div className="flex shrink-0 items-center gap-1 text-[11.5px] font-medium text-pewter">
          <MapPin className="h-3.5 w-3.5 text-brass" />
          <span>店舗</span>
        </div>
        <CompactSelect
          id="start-hall"
          ariaLabel="店舗を選択"
          value={selectedHallId}
          onChange={onSelectHall}
          options={hallSelectOptions}
          className="h-9 min-w-0 flex-1 rounded-[7px] border border-hairline bg-panel px-2.5 text-chalk"
          textClassName="text-[12.5px] font-semibold"
        />
        <button
          type="button"
          onClick={onToggleCreatingHall}
          className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-[7px] border px-2.5 text-[11.5px] font-semibold transition-colors ${
            creatingHall
              ? 'border-brass bg-brass/15 text-brass'
              : 'border-hairline bg-panel text-pewter active:text-chalk'
          }`}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{creatingHall ? '閉じる' : '新規'}</span>
        </button>
      </div>

      {!creatingHall && selectedHall?.replayMemo && (
        <p className="mt-1 truncate text-[11px] text-pewter">{selectedHall.replayMemo}</p>
      )}

      {creatingHall && (
        <div className="mt-2 space-y-2 rounded-[8px] border border-hairline bg-panel p-2.5">
          <input
            type="text"
            value={newHallName}
            onChange={(e) => onChangeNewHallName(e.target.value)}
            placeholder="店舗名（例：アイランド秋葉原店）"
            className="h-9 w-full rounded-[6px] border border-hairline bg-obsidian px-3 text-[13.5px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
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
            placeholder="再プレイメモ（例：上限500枚/日）"
            className="h-9 w-full rounded-[6px] border border-hairline bg-obsidian px-3 text-[13.5px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
          />
          <button
            type="button"
            onClick={onQuickCreateHall}
            className="h-9 w-full rounded-[6px] border border-brass/50 bg-brass/15 text-[12.5px] font-semibold text-brass"
          >
            この店舗を保存して選択
          </button>
        </div>
      )}
    </div>
  );
}
