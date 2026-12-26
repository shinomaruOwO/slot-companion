import { formatYen } from './calculations';

interface MedalRateConverterPanelProps {
  mode: 'full' | 'rate-only';
  title?: string;
  medalsText?: string;
  onChangeMedalsText?: (val: string) => void;
  ratePer1000Text: string;
  onChangeRatePer1000Text: (val: string) => void;
  roundUnit: 500 | 100;
  onChangeRoundUnit: (val: 500 | 100) => void;
  convertedYen?: number;
  onApplyYen?: () => void;
  applyLabel?: string;
  medalsInputId?: string;
  rateInputId?: string;
  containerClassName?: string;
}

/**
 * 獲得枚数 → 換金額換算＆交換レート設定の共通パネル
 * - full: ManualSessionSheet / SessionEditFinanceSection 用（枚数・レート・丸め・反映ボタン）
 * - rate-only: FinishSessionSheet 用（レート・丸め単位のみ）
 */
export function MedalRateConverterPanel({
  mode,
  title = '獲得枚数から換算',
  medalsText = '',
  onChangeMedalsText,
  ratePer1000Text,
  onChangeRatePer1000Text,
  roundUnit,
  onChangeRoundUnit,
  convertedYen = 0,
  onApplyYen,
  applyLabel = '回収額に反映',
  medalsInputId,
  rateInputId,
  containerClassName = 'space-y-2 rounded-[8px] border border-brass/35 bg-obsidian p-3',
}: MedalRateConverterPanelProps) {
  if (mode === 'rate-only') {
    return (
      <div className="flex items-end justify-between gap-2 border-t border-hairline pt-2.5">
        <div className="w-36">
          <label htmlFor={rateInputId} className="block text-[11px] text-pewter">
            1,000円あたり回収枚数
          </label>
          <input
            id={rateInputId}
            type="number"
            inputMode="decimal"
            step="0.5"
            value={ratePer1000Text}
            onChange={(e) => onChangeRatePer1000Text(e.target.value)}
            className="mt-1 h-8 w-full rounded-[6px] border border-hairline bg-panel px-2 font-num text-[14px] font-semibold text-chalk focus:border-brass focus:outline-none"
          />
        </div>
        <div className="flex gap-1 text-[11px]">
          {([500, 100] as const).map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => onChangeRoundUnit(u)}
              className={`h-9 rounded-[8px] border px-2.5 font-num text-[12px] ${
                roundUnit === u
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-panel text-pewter'
              }`}
            >
              {u}円単位
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={containerClassName}>
      <div className="flex items-center justify-between text-[12px]">
        <span className="font-semibold text-brass">{title}</span>
        <span className="font-num text-[15px] font-bold text-chalk">
          {formatYen(convertedYen)}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          {medalsInputId && (
            <label htmlFor={medalsInputId} className="block text-[11px] text-pewter">
              枚数
            </label>
          )}
          <input
            id={medalsInputId}
            type="number"
            inputMode="numeric"
            value={medalsText}
            onChange={(e) => onChangeMedalsText?.(e.target.value)}
            placeholder="枚数（例：1500）"
            className={`${medalsInputId ? 'mt-1 ' : ''}h-9 w-full rounded-[6px] border border-hairline bg-panel px-2.5 font-num text-[15px] text-chalk`}
          />
        </div>
        <div>
          {rateInputId && (
            <label htmlFor={rateInputId} className="block text-[11px] text-pewter">
              回収枚数 / 1,000円
            </label>
          )}
          <input
            id={rateInputId}
            type="number"
            inputMode="decimal"
            step="0.5"
            value={ratePer1000Text}
            onChange={(e) => onChangeRatePer1000Text(e.target.value)}
            placeholder="回収枚数/1000円"
            className={`${rateInputId ? 'mt-1 ' : ''}h-9 w-full rounded-[6px] border border-hairline bg-panel px-2.5 font-num text-[15px] text-chalk`}
          />
        </div>
      </div>
      <div className="flex items-center justify-between">
        <div className="flex gap-1 text-[11px]">
          {([500, 100] as const).map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => onChangeRoundUnit(u)}
              className={`h-9 rounded-[8px] border px-2.5 font-num text-[12px] ${
                roundUnit === u
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-panel text-pewter'
              }`}
            >
              {u}円単位
            </button>
          ))}
        </div>
        {onApplyYen && (
          <button
            type="button"
            onClick={onApplyYen}
            className="h-9 rounded-[8px] bg-brass px-3 text-[12px] font-bold text-on-brass"
          >
            {applyLabel}
          </button>
        )}
      </div>
    </div>
  );
}
