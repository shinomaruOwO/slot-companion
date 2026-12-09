import { RotateCcw, Flag } from 'lucide-react';
import { HapticTapControl } from '../counter/haptics';

interface InvestmentKeypadProps {
  canUndo: boolean;
  undoLabel?: string;
  onAdjust: (delta: number) => void;
  onUndo: () => void;
  onFinish: () => void;
}

export function InvestmentKeypad({
  canUndo,
  undoLabel = '-1k',
  onAdjust,
  onUndo,
  onFinish,
}: InvestmentKeypadProps) {
  return (
    <div className="safe-bottom border-t border-hairline bg-panel px-4 pt-3.5 pb-4">
      <div className="grid grid-cols-3 gap-2.5">
        <HapticTapControl
          vibrateMs={12}
          ariaLabel="1,000円追加"
          onTap={() => onAdjust(1000)}
          className="tactile-key flex h-[74px] flex-col items-center justify-center rounded-[10px] border border-hairline bg-panel-raised text-chalk active:bg-[#2c313b]"
        >
          <span className="font-num text-[28px] font-bold leading-none">+1k</span>
          <span className="mt-1 font-num text-[11px] text-pewter">1,000円</span>
        </HapticTapControl>

        <HapticTapControl
          vibrateMs={12}
          ariaLabel="5,000円追加"
          onTap={() => onAdjust(5000)}
          className="tactile-key flex h-[74px] flex-col items-center justify-center rounded-[10px] border border-hairline bg-panel-raised text-chalk active:bg-[#2c313b]"
        >
          <span className="font-num text-[28px] font-bold leading-none">+5k</span>
          <span className="mt-1 font-num text-[11px] text-pewter">5,000円</span>
        </HapticTapControl>

        <HapticTapControl
          vibrateMs={12}
          ariaLabel="10,000円追加"
          onTap={() => onAdjust(10000)}
          className="tactile-key flex h-[74px] flex-col items-center justify-center rounded-[10px] border border-hairline bg-panel-raised text-chalk active:bg-[#2c313b]"
        >
          <span className="font-num text-[28px] font-bold leading-none">+10k</span>
          <span className="mt-1 font-num text-[11px] text-pewter">10,000円</span>
        </HapticTapControl>
      </div>

      <div className="mt-3 grid grid-cols-5 gap-2.5">
        <HapticTapControl
          vibrateMs={12}
          disabled={!canUndo}
          ariaLabel={`直前の投資を取り消す（${undoLabel}）`}
          onTap={onUndo}
          className={`tactile-key col-span-2 flex h-[54px] items-center justify-center gap-1.5 rounded-[10px] border text-[14px] font-semibold ${
            canUndo
              ? 'border-hairline bg-obsidian text-pewter active:bg-panel-raised active:text-chalk'
              : 'border-hairline/50 bg-obsidian/50 text-pewter/35'
          }`}
        >
          <RotateCcw className="h-4 w-4" />
          <span className="font-num">{undoLabel}</span>
          <span>戻す</span>
        </HapticTapControl>

        <button
          type="button"
          onClick={onFinish}
          className="tactile-brass col-span-3 flex h-[54px] items-center justify-center gap-2 rounded-[10px] bg-brass text-[16px] font-bold text-obsidian active:bg-brass-pressed"
        >
          <Flag className="h-4 w-4" />
          実戦を終了
        </button>
      </div>
    </div>
  );
}
