import { useEffect, useRef, useState } from 'react';
import { Banknote, Coins, RotateCcw } from 'lucide-react';
import type { InvestmentSource } from '../../db/types';
import { HapticTapControl } from '../counter/haptics';

interface InvestmentKeypadProps {
  source: InvestmentSource;
  onChangeSource: (source: InvestmentSource) => void;
  loanMedals: number;
  hallStoredMedals?: number | null;
  canUndo: boolean;
  undoLabel?: string;
  onPush: (pushes: number) => void;
  onUndo: () => void;
}

type KeypadId = 'p1' | 'p5' | 'p10' | 'undo';

export function InvestmentKeypad({
  source,
  onChangeSource,
  loanMedals,
  hallStoredMedals,
  canUndo,
  undoLabel = '-1k',
  onPush,
  onUndo,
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

  const isStored = source === 'stored';
  const push1Medals = Math.round(loanMedals);
  const push5Medals = Math.round(loanMedals * 5);
  const push10Medals = Math.round(loanMedals * 10);

  return (
    <div className="safe-bottom shrink-0 border-t border-hairline bg-panel px-2.5 py-2">
      <div className="grid grid-cols-5 gap-1.5">
        <button
          type="button"
          onClick={() => onChangeSource(isStored ? 'cash' : 'stored')}
          aria-label={`投資原資を${isStored ? '現金' : '貯メダル'}へ切替`}
          className={`flex h-[50px] flex-col items-center justify-center rounded-[9px] border px-1 transition-colors active:scale-95 ${
            isStored
              ? 'border-jade/50 bg-jade/15 text-jade'
              : 'border-crimson/45 bg-crimson/12 text-crimson'
          }`}
        >
          <span className="inline-flex items-center gap-0.5 text-[11px] font-bold leading-none">
            {isStored ? (
              <Coins className="h-3 w-3 shrink-0" />
            ) : (
              <Banknote className="h-3 w-3 shrink-0" />
            )}
            <span>{isStored ? '貯メダル' : '現金'}</span>
          </span>
          <span className="mt-1 truncate font-num text-[9.5px] opacity-85">
            {typeof hallStoredMedals === 'number' && hallStoredMedals > 0
              ? `残${hallStoredMedals.toLocaleString('ja-JP')}`
              : '切替 ⇄'}
          </span>
        </button>

        <HapticTapControl
          vibrateMs={12}
          ariaLabel={isStored ? `貯メダル ${push1Medals}枚追加` : '現金 1,000円追加'}
          onTap={() => {
            triggerReceipt('p1');
            onPush(1);
          }}
          className={`tactile-key flex h-[50px] flex-col items-center justify-center rounded-[9px] border ${
            isStored
              ? 'border-jade/35 bg-jade/10 text-chalk active:bg-jade/20'
              : 'border-hairline bg-panel-raised text-chalk active:bg-hairline'
          } ${receiptKey === 'p1' ? 'tactile-receipt' : ''}`}
        >
          <span
            className={`font-num text-[15.5px] font-bold leading-none ${
              isStored ? 'text-jade' : 'text-chalk'
            }`}
          >
            {isStored ? `+${push1Medals}` : '+1k'}
          </span>
          <span className="mt-0.5 font-num text-[9.5px] text-pewter">
            {isStored ? '1プッシュ' : '1,000円'}
          </span>
        </HapticTapControl>

        <HapticTapControl
          vibrateMs={12}
          ariaLabel={isStored ? `貯メダル ${push5Medals}枚追加` : '現金 5,000円追加'}
          onTap={() => {
            triggerReceipt('p5');
            onPush(5);
          }}
          className={`tactile-key flex h-[50px] flex-col items-center justify-center rounded-[9px] border ${
            isStored
              ? 'border-jade/40 bg-jade/12 text-chalk active:bg-jade/22'
              : 'border-hairline bg-panel-raised text-chalk active:bg-hairline'
          } ${receiptKey === 'p5' ? 'tactile-receipt' : ''}`}
        >
          <span
            className={`font-num text-[15.5px] font-bold leading-none ${
              isStored ? 'text-jade' : 'text-chalk'
            }`}
          >
            {isStored ? `+${push5Medals}` : '+5k'}
          </span>
          <span className="mt-0.5 font-num text-[9.5px] text-pewter">
            {isStored ? '5プッシュ' : '5,000円'}
          </span>
        </HapticTapControl>

        <HapticTapControl
          vibrateMs={12}
          ariaLabel={isStored ? `貯メダル ${push10Medals}枚追加` : '現金 10,000円追加'}
          onTap={() => {
            triggerReceipt('p10');
            onPush(10);
          }}
          className={`tactile-key flex h-[50px] flex-col items-center justify-center rounded-[9px] border ${
            isStored
              ? 'border-jade/55 bg-jade/18 text-chalk active:bg-jade/25'
              : 'border-crimson/40 bg-crimson/10 text-chalk active:bg-crimson/20'
          } ${receiptKey === 'p10' ? 'tactile-receipt' : ''}`}
        >
          <span
            className={`font-num text-[15.5px] font-bold leading-none ${
              isStored ? 'text-jade' : 'text-crimson'
            }`}
          >
            {isStored ? `+${push10Medals}` : '+10k'}
          </span>
          <span className="mt-0.5 font-num text-[9.5px] text-pewter">
            {isStored ? '10プッシュ' : '10,000円'}
          </span>
        </HapticTapControl>

        <HapticTapControl
          vibrateMs={12}
          disabled={!canUndo}
          ariaLabel={`直前の投資を取り消す（${undoLabel}）`}
          onTap={() => {
            triggerReceipt('undo');
            onUndo();
          }}
          className={`tactile-key flex h-[50px] flex-col items-center justify-center rounded-[9px] border ${
            canUndo
              ? 'border-hairline bg-obsidian text-pewter active:bg-panel-raised active:text-chalk'
              : 'border-hairline/50 bg-obsidian/50 text-pewter/35'
          } ${receiptKey === 'undo' ? 'tactile-receipt' : ''}`}
        >
          <span className="inline-flex items-center gap-0.5 font-num text-[12px] font-bold leading-none">
            <RotateCcw className="h-3 w-3" />
            {undoLabel}
          </span>
          <span className="mt-1 text-[9.5px] font-semibold">戻す</span>
        </HapticTapControl>
      </div>
    </div>
  );
}
