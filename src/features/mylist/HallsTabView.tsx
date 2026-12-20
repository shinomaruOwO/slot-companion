import type { PointerEvent } from 'react';
import { ArrowDown, ArrowUp, ChevronRight, Pencil, Sparkles } from 'lucide-react';
import type { HallPreset } from '../../db/types';
import { useDesignPref } from '../../hooks/useDesignPref';
import { formatSpecialDayRuleLabel, serializeSpecialDayRuleKey } from './hallEvents';

export type LongPressButtonHandlers = {
  onPointerDown: (e: PointerEvent<HTMLButtonElement>) => void;
  onPointerMove: (e: PointerEvent<HTMLButtonElement>) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  onContextMenu: (e: { preventDefault: () => void }) => void;
  onClick: () => void;
};

interface HallsTabViewProps {
  halls: HallPreset[];
  reorderMode: boolean;
  makeLongPressHandlers: (canReorder: boolean, onTap: () => void) => LongPressButtonHandlers;
  onOpenCreateHall: () => void;
  onOpenGuideHall: (hall: HallPreset) => void;
  onOpenEditHall: (hall: HallPreset) => void;
  onMoveHall: (idx: number, delta: -1 | 1) => void;
}

export function HallsTabView({
  halls,
  reorderMode,
  makeLongPressHandlers,
  onOpenCreateHall,
  onOpenGuideHall,
  onOpenEditHall,
  onMoveHall,
}: HallsTabViewProps) {
  const isRefined = useDesignPref() === 'refined';
  if (halls.length === 0) {
    return (
      <div className="px-4 py-12 text-center">
        <p className="text-[14px] text-chalk">登録済みの店舗はまだありません</p>
        <p className="mt-1.5 text-[12px] text-pewter">
          よく行く店舗を登録しておくと、実戦開始や過去記録の入力時にすぐ選べます。
        </p>
        <button
          type="button"
          onClick={onOpenCreateHall}
          className="mt-5 h-11 rounded-[8px] border border-hairline bg-panel px-5 text-[14px] font-medium text-chalk active:bg-panel-raised"
        >
          最初の店舗を登録
        </button>
      </div>
    );
  }

  return (
    <ul
      className={
        isRefined
          ? 'mx-3 mt-2 divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)] lg:mx-0'
          : 'space-y-2 px-3 py-3 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0 lg:p-0'
      }
    >
      {halls.map((hall, idx) => {
        const rules = hall.specialDayRules ?? [];
        const visibleRules = rules.slice(0, 2);
        const extraRuleCount = Math.max(0, rules.length - 2);
        return (
        <li
          key={hall.id}
          className={
            isRefined
              ? 'flex items-center'
              : 'flex items-center overflow-hidden rounded-[10px] border border-hairline bg-panel'
          }
        >
          <button
            type="button"
            {...makeLongPressHandlers(halls.length > 1, () => onOpenGuideHall(hall))}
            className="flex min-w-0 flex-1 select-none items-center justify-between gap-2.5 px-3.5 py-2.5 text-left hover:bg-panel-raised/60 active:bg-panel-raised"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14.5px] font-semibold text-chalk">{hall.name}</div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                {hall.exchangeRateLabel && (
                  <span className="shrink-0 rounded-[4px] border border-hairline bg-obsidian px-1.5 py-0.5 text-[10.5px] font-medium text-brass">
                    {hall.exchangeRateLabel}
                  </span>
                )}
                {(hall.storedMedals ?? 0) > 0 && (
                  <span className="shrink-0 rounded-[4px] border border-jade/35 bg-jade/10 px-1.5 py-0.5 font-num text-[10.5px] font-semibold text-jade">
                    貯 {(hall.storedMedals ?? 0).toLocaleString('ja-JP')}枚
                  </span>
                )}
                {visibleRules.map((rule) => (
                  <span
                    key={serializeSpecialDayRuleKey(rule)}
                    className="inline-flex shrink-0 items-center gap-0.5 rounded-[4px] border border-brass/35 bg-brass/10 px-1.5 py-0.5 text-[10px] font-semibold text-brass"
                  >
                    <Sparkles className="h-2.5 w-2.5" />
                    {formatSpecialDayRuleLabel(rule)}
                  </span>
                ))}
                {extraRuleCount > 0 && (
                  <span className="font-num text-[10px] font-semibold text-brass">
                    +{extraRuleCount}
                  </span>
                )}
                {hall.replayMemo ? (
                  <span className="min-w-0 truncate text-[11.5px] text-pewter">
                    {hall.replayMemo}
                  </span>
                ) : !hall.exchangeRateLabel && !(hall.storedMedals ?? 0) && rules.length === 0 ? (
                  <span className="text-[11px] text-pewter/55">交換率・メモ未設定</span>
                ) : null}
              </div>
            </div>
            {!reorderMode && <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />}
          </button>
          {!reorderMode && (
            <button
              type="button"
              onClick={() => onOpenEditHall(hall)}
              aria-label={`${hall.name}を編集`}
              className="flex h-12 w-10 shrink-0 items-center justify-center border-l border-hairline/70 text-pewter hover:bg-panel-raised/60 hover:text-chalk active:bg-panel-raised"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
          {reorderMode && (
            <div className="flex shrink-0 items-center gap-1 pr-3">
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => onMoveHall(idx, -1)}
                aria-label="上へ移動"
                className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-panel text-chalk active:border-brass disabled:opacity-30"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={idx === halls.length - 1}
                onClick={() => onMoveHall(idx, 1)}
                aria-label="下へ移動"
                className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-panel text-chalk active:border-brass disabled:opacity-30"
              >
                <ArrowDown className="h-4 w-4" />
              </button>
            </div>
          )}
        </li>
        );
      })}
    </ul>
  );
}
