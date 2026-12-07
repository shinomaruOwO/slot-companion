import { RotateCcw, Flag } from 'lucide-react';

interface InvestmentKeypadProps {
  canUndo: boolean;
  onAdjust: (delta: number) => void;
  onFinish: () => void;
}

function pulseHaptic() {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(12);
  }
}

export function InvestmentKeypad({ canUndo, onAdjust, onFinish }: InvestmentKeypadProps) {
  const handlePress = (delta: number) => {
    pulseHaptic();
    onAdjust(delta);
  };

  return (
    <div className="safe-bottom border-t border-hairline bg-panel px-4 pt-3.5 pb-4">
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => handlePress(1000)}
          className="tactile-key flex h-[74px] flex-col items-center justify-center rounded-[10px] border border-hairline bg-panel-raised text-chalk active:bg-[#2c313b]"
        >
          <span className="font-num text-[28px] font-bold leading-none">+1k</span>
          <span className="mt-1 font-num text-[11px] text-pewter">1,000円</span>
        </button>

        <button
          type="button"
          onClick={() => handlePress(5000)}
          className="tactile-key flex h-[74px] flex-col items-center justify-center rounded-[10px] border border-hairline bg-panel-raised text-chalk active:bg-[#2c313b]"
        >
          <span className="font-num text-[28px] font-bold leading-none">+5k</span>
          <span className="mt-1 font-num text-[11px] text-pewter">5,000円</span>
        </button>

        <button
          type="button"
          onClick={() => handlePress(10000)}
          className="tactile-key flex h-[74px] flex-col items-center justify-center rounded-[10px] border border-hairline bg-panel-raised text-chalk active:bg-[#2c313b]"
        >
          <span className="font-num text-[28px] font-bold leading-none">+10k</span>
          <span className="mt-1 font-num text-[11px] text-pewter">10,000円</span>
        </button>
      </div>

      <div className="mt-3 grid grid-cols-5 gap-2.5">
        <button
          type="button"
          disabled={!canUndo}
          onClick={() => handlePress(-1000)}
          className={`tactile-key col-span-2 flex h-[54px] items-center justify-center gap-1.5 rounded-[10px] border text-[14px] font-semibold ${
            canUndo
              ? 'border-hairline bg-obsidian text-pewter active:bg-panel-raised active:text-chalk'
              : 'border-hairline/50 bg-obsidian/50 text-pewter/35'
          }`}
        >
          <RotateCcw className="h-4 w-4" />
          <span className="font-num">-1k</span>
          <span>戻す</span>
        </button>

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
