import { formatStructuredExchangeRateLabel } from '../db/normalize';
import type { ExchangeRateType } from '../db/types';

export interface ExchangeRateDraft {
  type: ExchangeRateType;
  loanText: string;
  exchangeText: string;
}

export function parseMedalInputText(text: string): number | null {
  const cleaned = text.trim();
  if (!cleaned) return null;
  const val = Number.parseFloat(cleaned);
  if (!Number.isFinite(val) || val <= 0) return null;
  return Math.round(val * 10) / 10;
}

interface ExchangeRateSelectorProps {
  value: ExchangeRateDraft;
  onChange: (next: ExchangeRateDraft) => void;
  compact?: boolean;
}

const RATE_TYPE_OPTIONS: { value: ExchangeRateType; label: string }[] = [
  { value: 'none', label: '未設定' },
  { value: 'equal', label: '等価' },
  { value: 'non_equal', label: '非等価' },
];

const NON_EQUAL_PRESETS: { label: string; loan: string; exchange: string }[] = [
  { label: '46枚貸し / 52枚回収', loan: '46', exchange: '52' },
  { label: '46枚貸し / 51.5枚回収', loan: '46', exchange: '51.5' },
  { label: '50枚貸し / 56枚回収', loan: '50', exchange: '56' },
];

export function ExchangeRateSelector({
  value,
  onChange,
  compact = false,
}: ExchangeRateSelectorProps) {
  const loanNum = parseMedalInputText(value.loanText);
  const exchNum = parseMedalInputText(value.exchangeText);
  const previewLabel = formatStructuredExchangeRateLabel(
    value.type,
    loanNum,
    value.type === 'equal' ? loanNum : exchNum
  );

  const btnHeight = compact ? 'h-9 text-[12px]' : 'h-10 text-[13px]';
  const inputBg = compact ? 'bg-panel' : 'bg-obsidian';

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-1.5">
        {RATE_TYPE_OPTIONS.map((opt) => {
          const selected = value.type === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                if (opt.value === 'none') {
                  onChange({ type: 'none', loanText: '', exchangeText: '' });
                } else if (opt.value === 'equal') {
                  onChange({ type: 'equal', loanText: value.loanText, exchangeText: '' });
                } else {
                  onChange({
                    type: 'non_equal',
                    loanText: value.loanText,
                    exchangeText: value.exchangeText,
                  });
                }
              }}
              className={`rounded-[7px] border font-semibold transition-colors ${btnHeight} ${
                selected
                  ? 'border-brass bg-brass/15 text-brass'
                  : `border-hairline ${inputBg} text-pewter active:bg-panel-raised`
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {value.type === 'non_equal' && (
        <div className={`space-y-2 rounded-[8px] border border-hairline ${inputBg} p-2.5`}>
          <div className="flex items-center justify-between text-[11px] text-pewter">
            <span>1,000円あたりの枚数（任意）</span>
            {previewLabel && (
              <span className="font-num font-semibold text-brass">{previewLabel}</span>
            )}
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
            <div className="flex items-center gap-1">
              <input
                type="number"
                inputMode="decimal"
                step="0.5"
                value={value.loanText}
                onChange={(e) => onChange({ ...value, loanText: e.target.value })}
                placeholder="46"
                aria-label="1,000円あたりの貸し枚数"
                className="h-9 min-w-0 flex-1 rounded-[6px] border border-hairline bg-obsidian px-2.5 font-num text-[14px] font-semibold text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none"
              />
              <span className="shrink-0 text-[11.5px] text-pewter">枚貸し</span>
            </div>

            <span className="text-[12px] text-pewter/60">／</span>

            <div className="flex items-center gap-1">
              <input
                type="number"
                inputMode="decimal"
                step="0.5"
                value={value.exchangeText}
                onChange={(e) => onChange({ ...value, exchangeText: e.target.value })}
                placeholder="52"
                aria-label="1,000円あたりの回収枚数"
                className="h-9 min-w-0 flex-1 rounded-[6px] border border-hairline bg-obsidian px-2.5 font-num text-[14px] font-semibold text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none"
              />
              <span className="shrink-0 text-[11.5px] text-pewter">枚回収</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-1">
            {NON_EQUAL_PRESETS.map((preset) => {
              const active =
                value.loanText.trim() === preset.loan &&
                value.exchangeText.trim() === preset.exchange;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    onChange({
                      type: 'non_equal',
                      loanText: preset.loan,
                      exchangeText: preset.exchange,
                    })
                  }
                  className={`rounded-[5px] border px-2 py-1 font-num text-[11px] font-medium ${
                    active
                      ? 'border-brass bg-brass/15 text-brass'
                      : 'border-hairline bg-panel text-pewter active:text-chalk'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {value.type === 'equal' && (
        <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-pewter">
          <span>貸し枚数（任意・枚数換算用）</span>
          <div className="flex gap-1">
            {(
              [
                ['', '指定なし'],
                ['46', '46枚貸し'],
                ['50', '50枚貸し'],
              ] as const
            ).map(([loanVal, label]) => {
              const active = value.loanText.trim() === loanVal;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => onChange({ type: 'equal', loanText: loanVal, exchangeText: '' })}
                  className={`rounded-[5px] border px-2 py-0.5 font-num text-[11px] font-medium ${
                    active
                      ? 'border-brass bg-brass/15 text-brass'
                      : `border-hairline ${inputBg} text-pewter active:text-chalk`
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
