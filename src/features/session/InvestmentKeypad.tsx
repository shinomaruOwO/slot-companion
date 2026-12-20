import { useEffect, useRef, useState } from 'react';
import { Banknote, Coins, Flag, RotateCcw } from 'lucide-react';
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
  onFinish: () => void;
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

  const isStored = source === 'stored';
  const push1Medals = Math.round(loanMedals);
  const push5Medals = Math.round(loanMedals * 5);
  const push10Medals = Math.round(loanMedals * 10);

  return (
    <div className="safe-bottom shrink-0 border-t border-hairline bg-panel px-3 pt-2 pb-3">
      {/* 原資切替バー（現金 ⇄ 貯メダル） */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="grid flex-1 grid-cols-2 gap-1 rounded-[8px] border border-hairline bg-obsidian p-0.5">
          <button
            type="button"
            onClick={() => onChangeSource('cash')}
            className={`flex h-7 items-center justify-center gap-1 rounded-[6px] text-[11.5px] font-bold transition-colors ${
              !isStored
                ? 'bg-crimson/20 text-crimson ring-1 ring-crimson/45'
                : 'text-pewter active:text-chalk'
            }`}
          >
            <Banknote className="h-3.5 w-3.5" />
            <span>現金投資</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeSource('stored')}
            className={`flex h-7 items-center justify-center gap-1 rounded-[6px] text-[11.5px] font-bold transition-colors ${
              isStored
                ? 'bg-jade/20 text-jade ring-1 ring-jade/45'
                : 'text-pewter active:text-chalk'
            }`}
          >
            <Coins className="h-3.5 w-3.5" />
            <span>貯メダル ({push1Medals}枚)</span>
          </button>
        </div>

        {typeof hallStoredMedals === 'number' && hallStoredMedals > 0 && (
          <span className="shrink-0 rounded-[6px] border border-jade/30 bg-jade/10 px-2 py-1 font-num text-[10.5px] font-semibold text-jade">
            残 {hallStoredMedals.toLocaleString('ja-JP')}枚
          </span>
        )}
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        <HapticTapControl
          vibrateMs={12}
          ariaLabel={isStored ? `貯メダル ${push1Medals}枚追加` : '現金 1,000円追加'}
          onTap={() => {
            triggerReceipt('p1');
            onPush(1);
          }}
          className={`tactile-key flex h-[52px] flex-col items-center justify-center rounded-[9px] border ${
            isStored
              ? 'border-jade/35 bg-jade/10 text-chalk active:bg-jade/20'
              : 'border-hairline bg-panel-raised text-chalk active:bg-hairline'
          } ${receiptKey === 'p1' ? 'tactile-receipt' : ''}`}
        >
          <span
            className={`font-num text-[17px] font-bold leading-none ${
              isStored ? 'text-jade' : 'text-chalk'
            }`}
          >
            {isStored ? `+${push1Medals}` : '+1k'}
          </span>
          <span className="mt-0.5 font-num text-[10px] text-pewter">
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
          className={`tactile-key flex h-[52px] flex-col items-center justify-center rounded-[9px] border ${
            isStored
              ? 'border-jade/40 bg-jade/12 text-chalk active:bg-jade/22'
              : 'border-hairline bg-panel-raised text-chalk active:bg-hairline'
          } ${receiptKey === 'p5' ? 'tactile-receipt' : ''}`}
        >
          <span
            className={`font-num text-[17px] font-bold leading-none ${
              isStored ? 'text-jade' : 'text-chalk'
            }`}
          >
            {isStored ? `+${push5Medals}` : '+5k'}
          </span>
          <span className="mt-0.5 font-num text-[10px] text-pewter">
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
          className={`tactile-key flex h-[52px] flex-col items-center justify-center rounded-[9px] border ${
            isStored
              ? 'border-jade/55 bg-jade/18 text-chalk active:bg-jade/25'
              : 'border-crimson/40 bg-crimson/10 text-chalk active:bg-crimson/20'
          } ${receiptKey === 'p10' ? 'tactile-receipt' : ''}`}
        >
          <span
            className={`font-num text-[17px] font-bold leading-none ${
              isStored ? 'text-jade' : 'text-crimson'
            }`}
          >
            {isStored ? `+${push10Medals}` : '+10k'}
          </span>
          <span className="mt-0.5 font-num text-[10px] text-pewter">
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
          className={`tactile-key flex h-[52px] flex-col items-center justify-center rounded-[9px] border ${
            canUndo
              ? 'border-hairline bg-obsidian text-pewter active:bg-panel-raised active:text-chalk'
              : 'border-hairline/50 bg-obsidian/50 text-pewter/35'
          } ${receiptKey === 'undo' ? 'tactile-receipt' : ''}`}
        >
          <span className="inline-flex items-center gap-0.5 font-num text-[12.5px] font-bold leading-none">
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
