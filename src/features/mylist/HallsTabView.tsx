import { useMemo, type PointerEvent } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  GripVertical,
  MapPin,
  Pencil,
  Sparkles,
} from 'lucide-react';
import { UnlinkedBadge } from '../../components/UnlinkedBadge';
import { normalizeCompareKey } from '../../db/normalize';
import type { HallPreset } from '../../db/types';
import { useDragReorder } from '../../hooks/useDragReorder';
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
  unlinkedCount: number;
  unlinkedHallKeys: ReadonlySet<string>;
  makeLongPressHandlers: (canReorder: boolean, onTap: () => void) => LongPressButtonHandlers;
  onOpenCatalog: () => void;
  onOpenUnlinked: () => void;
  onOpenCreateHall: () => void;
  onOpenGuideHall: (hall: HallPreset) => void;
  onOpenEditHall: (hall: HallPreset) => void;
  onCommitHallOrder: (nextIds: string[]) => void;
}

export function HallsTabView({
  halls,
  reorderMode,
  unlinkedCount,
  unlinkedHallKeys,
  makeLongPressHandlers,
  onOpenCatalog,
  onOpenUnlinked,
  onOpenCreateHall,
  onOpenGuideHall,
  onOpenEditHall,
  onCommitHallOrder,
}: HallsTabViewProps) {
  const hallIds = useMemo(() => halls.map((h) => h.id), [halls]);
  const { listRef, orderedIds, draggingId, getHandleProps } = useDragReorder({
    ids: hallIds,
    enabled: reorderMode,
    onCommitOrder: onCommitHallOrder,
  });
  const displayHalls = useMemo(() => {
    const byId = new Map(halls.map((h) => [h.id, h]));
    return orderedIds.map((id) => byId.get(id)).filter((h): h is HallPreset => Boolean(h));
  }, [halls, orderedIds]);
  const catalogBanner = (
    <div className="mx-3 mt-2 space-y-2.5 rounded-[18px] bg-panel p-3.5 shadow-[var(--ios-card-shadow)] lg:mx-0 lg:mt-0">
      <button
        type="button"
        onClick={onOpenCatalog}
        className="flex w-full items-center justify-between gap-3 rounded-[12px] bg-brass/12 px-3.5 py-3 text-left transition-colors hover:bg-brass/16 active:bg-brass/22"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-brass/18 text-brass">
            <MapPin className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="text-[14px] font-bold text-chalk">店舗一覧から追加</div>
            <div className="mt-0.5 truncate text-[11.5px] text-pewter">
              東京・神奈川・埼玉の主要ホールを検索
            </div>
          </div>
        </div>
        <ChevronRight className="h-4.5 w-4.5 shrink-0 text-brass" />
      </button>

      {unlinkedCount > 0 && (
        <button
          type="button"
          onClick={onOpenUnlinked}
          className="flex w-full items-center justify-between gap-2.5 rounded-[10px] border px-3 py-2.5 text-left transition-colors active:opacity-85"
          style={{
            borderColor: 'var(--warn-border)',
            backgroundColor: 'var(--warn-bg)',
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertTriangle
              className="h-4 w-4 shrink-0"
              style={{ color: 'var(--warn-text)' }}
            />
            <div className="min-w-0">
              <div className="text-[12.5px] font-bold" style={{ color: 'var(--warn-text)' }}>
                店舗一覧に未連携の店舗が {unlinkedCount}件 あります
              </div>
              <div className="truncate text-[11px] text-pewter">
                貯メダルやメモを保ったまま正式名へ変更できます
              </div>
            </div>
          </div>
          <ChevronRight
            className="h-4 w-4 shrink-0"
            style={{ color: 'var(--warn-text)' }}
          />
        </button>
      )}
    </div>
  );

  if (halls.length === 0) {
    return (
      <div className="pb-4 lg:space-y-4">
        {catalogBanner}
        <div className="px-4 py-10 text-center">
          <p className="text-[14px] text-chalk">登録済みの店舗はまだありません</p>
          <p className="mt-1.5 text-[12px] text-pewter">
            上の店舗一覧、または下のボタンからよく行く店舗を登録できます。
          </p>
          <button
            type="button"
            onClick={onOpenCreateHall}
            className="mt-4 h-10 rounded-[8px] bg-brass px-5 text-[13px] font-semibold text-on-brass active:bg-brass-pressed"
          >
            自由入力で店舗を登録
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-4 lg:space-y-4">
    {catalogBanner}
    <ul
      ref={listRef}
      className="mx-3 mt-2 divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)] lg:mx-0"
    >
      {displayHalls.map((hall) => {
        const rules = hall.specialDayRules ?? [];
        const visibleRules = rules.slice(0, 2);
        const extraRuleCount = Math.max(0, rules.length - 2);
        const isDragging = draggingId === hall.id;
        const isUnlinked = unlinkedHallKeys.has(normalizeCompareKey(hall.name));
        return (
        <li
          key={hall.id}
          data-reorder-item-id={hall.id}
          className={`flex items-center transition-colors ${
            isDragging ? 'relative z-10 bg-panel-raised ring-1 ring-brass/60 shadow-lg' : ''
          }`}
        >
          <button
            type="button"
            {...makeLongPressHandlers(halls.length > 1, () => onOpenGuideHall(hall))}
            className="flex min-w-0 flex-1 select-none items-center justify-between gap-2.5 px-3.5 py-2.5 text-left hover:bg-panel-raised/60 active:bg-panel-raised"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-[14.5px] font-semibold text-chalk">{hall.name}</span>
                {isUnlinked && <UnlinkedBadge />}
              </div>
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
            <div className="flex shrink-0 items-center pr-2.5">
              <button
                type="button"
                {...getHandleProps(hall.id)}
                aria-label={`${hall.name}をドラッグして並び替え`}
                className="flex h-9 w-9 touch-none cursor-grab items-center justify-center rounded-[8px] text-brass active:cursor-grabbing"
              >
                <GripVertical className="h-4.5 w-4.5" />
              </button>
            </div>
          )}
        </li>
        );
      })}
    </ul>
    </div>
  );
}
