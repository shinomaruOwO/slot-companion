import { Banknote, Coins, RotateCcw } from 'lucide-react';
import type { InvestmentSource } from '../../db/types';
import { HapticTapControl } from '../counter/haptics';

interface InvestmentKeypadProps {
  source: InvestmentSource;
  onChangeSource: (source: InvestmentSource) => void;
  showSourceToggle?: boolean;
  hasStoredOption?: boolean;
  carryInMedals?: number;
  remainingCarryMedals?: number;
  loanMedals: number;
  hallStoredMedals?: number | null;
  canUndo: boolean;
  undoLabel?: string;
  onPush: (pushes: number, exactMedals?: number) => void;
  onUndo: () => void;
}

export function InvestmentKeypad({
  source,
  onChangeSource,
  showSourceToggle = true,
  hasStoredOption = true,
  carryInMedals = 0,
  remainingCarryMedals = 0,
  loanMedals,
  hallStoredMedals,
  canUndo,
  undoLabel = '-1k',
  onPush,
  onUndo,
}: InvestmentKeypadProps) {
  const isStored = source === 'stored';
  const isCarry = source === 'carry';
  const push1Medals = Math.round(loanMedals);
  const push5Medals = Math.round(loanMedals * 5);
  const push10Medals = Math.round(loanMedals * 10);

  const cycleOrder: InvestmentSource[] = [];
  if (carryInMedals > 0 || isCarry) cycleOrder.push('carry');
  cycleOrder.push('cash');
  if (hasStoredOption || isStored) cycleOrder.push('stored');

  const nextSource = (): InvestmentSource => {
    const idx = cycleOrder.indexOf(source);
    return cycleOrder[(idx + 1) % cycleOrder.length] ?? 'cash';
  };

  const carryDisabled = isCarry && remainingCarryMedals <= 0;
  const carryPush1 = isCarry ? Math.min(push1Medals, remainingCarryMedals) : push1Medals;
  const carryPush5 = isCarry ? Math.min(push5Medals, remainingCarryMedals) : push5Medals;

  const sourceLabel = isCarry ? '持ち玉' : isStored ? '貯メダル' : '現金';
  const sourceSubLabel = isCarry
    ? `残${remainingCarryMedals.toLocaleString('ja-JP')}`
    : isStored && typeof hallStoredMedals === 'number' && hallStoredMedals > 0
      ? `残${hallStoredMedals.toLocaleString('ja-JP')}`
      : '切替 ⇄';

  return (
    <div className="safe-bottom ios-glass shrink-0 border-t px-2.5 py-2">
      <div className={`grid gap-1.5 ${showSourceToggle ? 'grid-cols-5' : 'grid-cols-4'}`}>
        {showSourceToggle && (
          <button
            type="button"
            onClick={() => onChangeSource(nextSource())}
            aria-label={`投資原資を切替（現在：${sourceLabel}）`}
            className={`flex h-[50px] flex-col items-center justify-center rounded-[13px] px-1 transition-transform active:scale-95 ${
              isCarry
                ? 'bg-brass/18 text-brass ring-1 ring-brass/30'
                : isStored
                  ? 'bg-jade/16 text-jade'
                  : 'bg-panel-raised/85 text-chalk'
            }`}
          >
            <span className="inline-flex items-center gap-0.5 text-[11px] font-bold leading-none">
              {isCarry || isStored ? (
                <Coins className="h-3 w-3 shrink-0" />
              ) : (
                <Banknote className="h-3 w-3 shrink-0" />
              )}
              <span>{sourceLabel}</span>
            </span>
            <span className="mt-1 truncate font-num text-[9.5px] opacity-85">
              {sourceSubLabel}
            </span>
          </button>
        )}

        <HapticTapControl
          vibrateMs={12}
          disabled={carryDisabled}
          ariaLabel={
            isCarry
              ? `持ち玉 ${carryPush1}枚を台へ移す`
              : isStored
                ? `貯メダル ${push1Medals}枚追加`
                : '現金 1,000円追加'
          }
          onTap={() => onPush(1)}
          className={`flex h-[50px] flex-col items-center justify-center rounded-[13px] transition-transform active:scale-95 disabled:opacity-40 ${
            isCarry
              ? 'bg-brass/14 text-chalk'
              : isStored
                ? 'bg-jade/14 text-chalk'
                : 'bg-panel-raised/80 text-chalk'
          }`}
        >
          <span
            className={`font-num text-[15.5px] font-bold leading-none ${
              isCarry ? 'text-brass' : isStored ? 'text-jade' : 'text-chalk'
            }`}
          >
            {isCarry ? `+${carryPush1}` : isStored ? `+${push1Medals}` : '+1k'}
          </span>
          <span className="mt-0.5 font-num text-[9.5px] text-pewter">
            {isCarry ? '台へ移す' : isStored ? '1プッシュ' : '1,000円'}
          </span>
        </HapticTapControl>

        <HapticTapControl
          vibrateMs={12}
          disabled={carryDisabled}
          ariaLabel={
            isCarry
              ? `持ち玉 ${carryPush5}枚を台へ移す`
              : isStored
                ? `貯メダル ${push5Medals}枚追加`
                : '現金 5,000円追加'
          }
          onTap={() => onPush(5)}
          className={`flex h-[50px] flex-col items-center justify-center rounded-[13px] transition-transform active:scale-95 disabled:opacity-40 ${
            isCarry
              ? 'bg-brass/14 text-chalk'
              : isStored
                ? 'bg-jade/14 text-chalk'
                : 'bg-panel-raised/80 text-chalk'
          }`}
        >
          <span
            className={`font-num text-[15.5px] font-bold leading-none ${
              isCarry ? 'text-brass' : isStored ? 'text-jade' : 'text-chalk'
            }`}
          >
            {isCarry ? `+${carryPush5}` : isStored ? `+${push5Medals}` : '+5k'}
          </span>
          <span className="mt-0.5 font-num text-[9.5px] text-pewter">
            {isCarry ? '5プッシュ' : isStored ? '5プッシュ' : '5,000円'}
          </span>
        </HapticTapControl>

        <HapticTapControl
          vibrateMs={12}
          disabled={carryDisabled}
          ariaLabel={
            isCarry
              ? `残り持ち玉 ${remainingCarryMedals}枚をすべて台へ移す`
              : isStored
                ? `貯メダル ${push10Medals}枚追加`
                : '現金 10,000円追加'
          }
          onTap={() => (isCarry ? onPush(0, remainingCarryMedals) : onPush(10))}
          className={`flex h-[50px] flex-col items-center justify-center rounded-[13px] transition-transform active:scale-95 disabled:opacity-40 ${
            isCarry
              ? 'bg-brass/22 text-chalk ring-1 ring-brass/30'
              : isStored
                ? 'bg-jade/22 text-chalk'
                : 'bg-brass/14 text-chalk ring-1 ring-brass/25'
          }`}
        >
          <span
            className={`font-num text-[15.5px] font-bold leading-none ${
              isCarry ? 'text-brass' : isStored ? 'text-jade' : 'text-brass'
            }`}
          >
            {isCarry ? '全額' : isStored ? `+${push10Medals}` : '+10k'}
          </span>
          <span className="mt-0.5 font-num text-[9.5px] text-pewter">
            {isCarry ? `残${remainingCarryMedals}枚` : isStored ? '10プッシュ' : '10,000円'}
          </span>
        </HapticTapControl>

        <HapticTapControl
          vibrateMs={12}
          disabled={!canUndo}
          ariaLabel={`直前の投資を取り消す（${undoLabel}）`}
          onTap={onUndo}
          className={`flex h-[50px] flex-col items-center justify-center rounded-[13px] transition-transform active:scale-95 ${
            canUndo
              ? 'bg-panel-raised/45 text-pewter active:text-chalk'
              : 'bg-panel-raised/25 text-pewter/35'
          }`}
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
