import type { PointerEvent } from 'react';
import { ArrowDown, ArrowUp, Check, ChevronRight, Pencil, Plus, Sparkles, Store } from 'lucide-react';
import { HALL_CATALOG, type HallCatalogEntry } from '../../data/hallCatalog';
import { normalizeCompareKey } from '../../db/normalize';
import type { HallPreset } from '../../db/types';
import { formatExchangeRateLabel } from '../../db/repositories/halls';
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
  onAddFromCatalog: (entry: HallCatalogEntry) => void;
}

export function HallsTabView({
  halls,
  reorderMode,
  makeLongPressHandlers,
  onOpenCreateHall,
  onOpenGuideHall,
  onOpenEditHall,
  onMoveHall,
  onAddFromCatalog,
}: HallsTabViewProps) {
  const registeredKeys = new Set(halls.map((h) => normalizeCompareKey(h.name)));

  const catalogSection = !reorderMode ? (
    <section className="mx-3 mt-4 space-y-2 lg:mx-0">
      <div className="flex items-center gap-1.5 px-1 text-[12px] font-semibold text-pewter">
        <Store className="h-3.5 w-3.5 text-brass" />
        <span>店舗カタログから追加</span>
      </div>
      <ul className="divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]">
        {HALL_CATALOG.map((entry) => {
          const isAdded = registeredKeys.has(normalizeCompareKey(entry.name));
          const rateLabel = formatExchangeRateLabel(
            entry.exchangeRateType,
            entry.loanMedals,
            entry.exchangeMedals
          );
          return (
            <li key={entry.id} className="flex items-center justify-between gap-2.5 px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-[13.5px] font-semibold text-chalk">
                    {entry.name}
                  </span>
                  <span className="shrink-0 text-[10.5px] text-pewter">{entry.area}</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {rateLabel && (
                    <span className="shrink-0 rounded-[4px] border border-hairline bg-obsidian px-1.5 py-0.5 text-[10px] font-medium text-brass">
                      {rateLabel}
                    </span>
                  )}
                  {entry.specialDayRules.map((rule) => (
                    <span
                      key={serializeSpecialDayRuleKey(rule)}
                      className="inline-flex shrink-0 items-center gap-0.5 rounded-[4px] border border-jade/30 bg-jade/10 px-1.5 py-0.5 text-[10px] font-semibold text-jade"
                    >
                      {formatSpecialDayRuleLabel(rule)}
                    </span>
                  ))}
                </div>
              </div>
              {isAdded ? (
                <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-jade/12 px-2.5 text-[11px] font-semibold text-jade">
                  <Check className="h-3.5 w-3.5" />
                  <span>登録済</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onAddFromCatalog(entry)}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-brass/16 px-3 text-[11.5px] font-semibold text-brass active:bg-brass/25"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>追加</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="px-1 text-[10.5px] text-pewter/80">
        ※交換率・特定日は参考値のため、追加後に編集画面で店頭状況に合わせて変更できます。
      </p>
    </section>
  ) : null;

  if (halls.length === 0) {
    return (
      <div className="pb-4">
        <div className="px-4 py-8 text-center">
          <p className="text-[14px] text-chalk">登録済みの店舗はまだありません</p>
          <p className="mt-1.5 text-[12px] text-pewter">
            下の店舗カタログからワンタップ追加するか、新規登録できます。
          </p>
          <button
            type="button"
            onClick={onOpenCreateHall}
            className="mt-4 h-10 rounded-[8px] border border-hairline bg-panel px-5 text-[13px] font-medium text-chalk active:bg-panel-raised"
          >
            手動で店舗を登録
          </button>
        </div>
        {catalogSection}
      </div>
    );
  }

  return (
    <div className="pb-4">
    <ul className="mx-3 mt-2 divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)] lg:mx-0">
      {halls.map((hall, idx) => {
        const rules = hall.specialDayRules ?? [];
        const visibleRules = rules.slice(0, 2);
        const extraRuleCount = Math.max(0, rules.length - 2);
        return (
        <li key={hall.id} className="flex items-center">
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
    {catalogSection}
    </div>
  );
}
