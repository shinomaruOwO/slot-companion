import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Flag } from 'lucide-react';
import { HapticTapControl } from '../counter/haptics';

interface InvestmentKeypadProps {
  canUndo: boolean;
  undoLabel?: string;
  onAdjust: (delta: number) => void;
  onUndo: () => void;
  onFinish: () => void;
}

type KeypadId = '1k' | '5k' | '10k' | 'undo';

export function InvestmentKeypad({
  canUndo,
  undoLabel = '-1k',
  onAdjust,
  onUndo,
  onFinish,
}: InvestmentKeypadProps) {
  const [receiptKey, setReceiptKey] = useState<KeypadId | null>(null);
  const receiptTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (receiptTimerRef.current !== null) {
        window.clearTimeout(receiptTimerRef.current);
      }
    };
  }, []);

  const triggerReceipt = (id: KeypadId) => {
    if (receiptTimerRef.current !== null) {
      window.clearTimeout(receiptTimerRef.current);
    }
    setReceiptKey(id);
    receiptTimerRef.current = window.setTimeout(() => {
      setReceiptKey(null);
      receiptTimerRef.current = null;
    }, 80);
  };

  return (
    <div className="safe-bottom shrink-0 border-t border-hairline bg-panel px-3 pt-2.5 pb-3">
      <div className="grid grid-cols-4 gap-1.5">
        <HapticTapControl
          vibrateMs={12}
          ariaLabel="1,000円追加"
          onTap={() => {
            triggerReceipt('1k');
            onAdjust(1000);
          }}
          className={`tactile-key flex h-[52px] flex-col items-center justify-center rounded-[9px] border border-hairline bg-panel-raised text-chalk active:bg-hairline ${
            receiptKey === '1k' ? 'tactile-receipt' : ''
          }`}
        >
          <span className="font-num text-[18px] font-bold leading-none">+1k</span>
          <span className="mt-0.5 font-num text-[10px] text-pewter">1,000円</span>
        </HapticTapControl>

        <HapticTapControl
          vibrateMs={12}
          ariaLabel="5,000円追加"
          onTap={() => {
            triggerReceipt('5k');
            onAdjust(5000);
          }}
          className={`tactile-key flex h-[52px] flex-col items-center justify-center rounded-[9px] border border-hairline bg-panel-raised text-chalk active:bg-hairline ${
            receiptKey === '5k' ? 'tactile-receipt' : ''
          }`}
        >
          <span className="font-num text-[18px] font-bold leading-none">+5k</span>
          <span className="mt-0.5 font-num text-[10px] text-pewter">5,000円</span>
        </HapticTapControl>

        <HapticTapControl
          vibrateMs={12}
          ariaLabel="10,000円追加"
          onTap={() => {
            triggerReceipt('10k');
            onAdjust(10000);
          }}
          className={`tactile-key flex h-[52px] flex-col items-center justify-center rounded-[9px] border border-crimson/40 bg-crimson/10 text-chalk active:bg-crimson/20 ${
            receiptKey === '10k' ? 'tactile-receipt' : ''
          }`}
        >
          <span className="font-num text-[18px] font-bold leading-none text-crimson">+10k</span>
          <span className="mt-0.5 font-num text-[10px] text-pewter">10,000円</span>
        </HapticTapControl>

        <HapticTapControl
          vibrateMs={12}
          disabled={!canUndo}
          ariaLabel={`直前の投資を取り消す（${undoLabel}）`}
          onTap={() => {
            triggerReceipt('undo');
            onUndo();
          }}
          className={`tactile-key flex h-[52px] flex-col items-center justify-center rounded-[9px] border ${
            canUndo
              ? 'border-hairline bg-obsidian text-pewter active:bg-panel-raised active:text-chalk'
              : 'border-hairline/50 bg-obsidian/50 text-pewter/35'
          } ${receiptKey === 'undo' ? 'tactile-receipt' : ''}`}
        >
          <span className="inline-flex items-center gap-0.5 font-num text-[13px] font-bold leading-none">
            <RotateCcw className="h-3 w-3" />
            {undoLabel}
          </span>
          <span className="mt-1 text-[10px] font-semibold">戻す</span>
        </HapticTapControl>
      </div>

      <button
        type="button"
        onClick={onFinish}
        className="tactile-brass mt-2 flex h-[42px] w-full items-center justify-center gap-1.5 rounded-[9px] bg-brass text-[14px] font-bold text-on-brass active:bg-brass-pressed"
      >
        <Flag className="h-4 w-4" />
        実戦を終了
      </button>
    </div>
  );
}
