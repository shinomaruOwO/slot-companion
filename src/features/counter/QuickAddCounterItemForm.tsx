import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { CounterIconId, CounterItemKind, CounterRarity } from '../../db/types';
import {
  COUNTER_ICON_LIST,
  CounterIconSvg,
  inferCounterIcon,
  inferCounterRarity,
} from './CounterIcons';

export interface QuickAddCounterDraft {
  label: string;
  kind: CounterItemKind;
  icon: CounterIconId;
  rarity: CounterRarity;
  combineGroup: string;
  denomLabel: string;
  numerLabel: string;
  showPerGame: boolean;
  referenceText: string;
  saveToPreset: boolean;
}

interface QuickAddCounterItemFormProps {
  matchedMachineName?: string | null;
  onCancel: () => void;
  onSubmit: (draft: QuickAddCounterDraft) => Promise<void> | void;
}

export function QuickAddCounterItemForm({
  matchedMachineName,
  onCancel,
  onSubmit,
}: QuickAddCounterItemFormProps) {
  const [newKind, setNewKind] = useState<CounterItemKind>('count');
  const [newLabel, setNewLabel] = useState('');
  const [newIcon, setNewIcon] = useState<CounterIconId>('medal');
  const [newRarity, setNewRarity] = useState<CounterRarity>('normal');
  const [iconManuallyPicked, setIconManuallyPicked] = useState(false);
  const [rarityManuallyPicked, setRarityManuallyPicked] = useState(false);
  const [newCombineGroup, setNewCombineGroup] = useState('');
  const [newDenomLabel, setNewDenomLabel] = useState('試行');
  const [newNumerLabel, setNewNumerLabel] = useState('当選');
  const [newShowPerGame, setNewShowPerGame] = useState(true);
  const [newRefText, setNewRefText] = useState('');
  const [saveToPreset, setSaveToPreset] = useState(true);

  const handleSubmit = () => {
    void onSubmit({
      label: newLabel,
      kind: newKind,
      icon: newIcon,
      rarity: newRarity,
      combineGroup: newCombineGroup,
      denomLabel: newDenomLabel,
      numerLabel: newNumerLabel,
      showPerGame: newShowPerGame,
      referenceText: newRefText,
      saveToPreset,
    });
  };

  return (
    <div className="space-y-3 rounded-[10px] border border-brass/40 bg-panel p-3.5">
      <div className="text-[13px] font-semibold text-chalk">カウント項目を追加</div>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => setNewKind('count')}
          className={`h-9 rounded-[6px] border text-[12px] font-semibold ${
            newKind === 'count'
              ? 'border-brass bg-brass/15 text-brass'
              : 'border-hairline bg-obsidian text-pewter'
          }`}
        >
          小役・回数カウント
        </button>
        <button
          type="button"
          onClick={() => setNewKind('rate')}
          className={`h-9 rounded-[6px] border text-[12px] font-semibold ${
            newKind === 'rate'
              ? 'border-brass bg-brass/15 text-brass'
              : 'border-hairline bg-obsidian text-pewter'
          }`}
        >
          当選率・発光率（%）
        </button>
      </div>

      <input
        type="text"
        value={newLabel}
        onChange={(e) => {
          const v = e.target.value;
          setNewLabel(v);
          if (!iconManuallyPicked) setNewIcon(inferCounterIcon(v));
          if (!rarityManuallyPicked) setNewRarity(inferCounterRarity(v));
        }}
        placeholder={
          newKind === 'rate'
            ? '項目名（例：強チェリー → CZ当選）'
            : '項目名（例：弱チェリー、強チェリー、スイカ）'
        }
        className="h-10 w-full rounded-[6px] border border-hairline bg-obsidian px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
      />

      {/* アイコン10種ピッカー */}
      <div>
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-pewter">
          <span>小役アイコン</span>
          <button
            type="button"
            onClick={() => {
              setRarityManuallyPicked(true);
              setNewRarity((r) => (r === 'strong' ? 'normal' : 'strong'));
            }}
            className={`inline-flex h-9 items-center gap-1 rounded-[8px] border px-2.5 text-[12px] font-semibold ${
              newRarity === 'strong'
                ? 'border-brass bg-brass/20 text-brass'
                : 'border-hairline bg-obsidian text-pewter'
            }`}
          >
            <Sparkles className="h-3 w-3" />
            <span>{newRarity === 'strong' ? '強レア役（金縁ON）' : '通常枠（強レア切替）'}</span>
          </button>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {COUNTER_ICON_LIST.map((ic) => {
            const selected = newIcon === ic.id;
            return (
              <button
                key={ic.id}
                type="button"
                onClick={() => {
                  setIconManuallyPicked(true);
                  setNewIcon(ic.id);
                }}
                className={`flex flex-col items-center gap-1 rounded-[7px] border py-1.5 text-[10px] ${
                  selected
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-obsidian text-pewter'
                }`}
              >
                <CounterIconSvg icon={ic.id} className="h-4 w-4" />
                <span className="truncate">{ic.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {newKind === 'rate' ? (
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            value={newDenomLabel}
            onChange={(e) => setNewDenomLabel(e.target.value)}
            placeholder="分母（例：スイカ）"
            className="h-9 rounded-[6px] border border-hairline bg-obsidian px-2.5 text-[13px] text-chalk"
          />
          <input
            type="text"
            value={newNumerLabel}
            onChange={(e) => setNewNumerLabel(e.target.value)}
            placeholder="分子（例：当選）"
            className="h-9 rounded-[6px] border border-hairline bg-obsidian px-2.5 text-[13px] text-chalk"
          />
        </div>
      ) : (
        <label className="flex items-center justify-between rounded-[6px] border border-hairline bg-obsidian px-3 py-2 text-[12px] text-chalk">
          <span>消化G数から確率（1/○）を計算</span>
          <input
            type="checkbox"
            checked={newShowPerGame}
            onChange={(e) => setNewShowPerGame(e.target.checked)}
            className="h-4 w-4 accent-[var(--color-brass)]"
          />
        </label>
      )}

      <input
        type="text"
        value={newCombineGroup}
        onChange={(e) => setNewCombineGroup(e.target.value)}
        placeholder="合算グループ名（任意・例：レア役合算、ボーナス合算）"
        className="h-9 w-full rounded-[6px] border border-hairline bg-obsidian px-2.5 text-[12px] text-chalk placeholder:text-pewter/50"
      />

      <input
        type="text"
        value={newRefText}
        onChange={(e) => setNewRefText(e.target.value)}
        placeholder="参考解析メモ（任意・例：設定1 1/100 〜 設定6 1/80）"
        className="h-9 w-full rounded-[6px] border border-hairline bg-obsidian px-2.5 text-[12px] text-chalk placeholder:text-pewter/50"
      />

      {matchedMachineName && (
        <label className="flex items-center gap-2 text-[12px] text-pewter">
          <input
            type="checkbox"
            checked={saveToPreset}
            onChange={(e) => setSaveToPreset(e.target.checked)}
            className="h-4 w-4 accent-[var(--color-brass)]"
          />
          <span>「{matchedMachineName}」のお気に入り機種にも保存する</span>
        </label>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="h-10 flex-1 rounded-[6px] border border-hairline bg-obsidian text-[13px] text-pewter"
        >
          キャンセル
        </button>
        <button
          type="button"
          onClick={handleSubmit}
          className="h-10 flex-1 rounded-[6px] bg-brass text-[13px] font-semibold text-on-brass"
        >
          追加する
        </button>
      </div>
    </div>
  );
}
