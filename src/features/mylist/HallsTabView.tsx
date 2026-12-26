import { useMemo } from 'react';
import {
  AlertTriangle,
  Calendar,
  ChevronRight,
  MapPin,
  Pencil,
  Sparkles,
} from 'lucide-react';
import { UnlinkedBadge } from '../../components/UnlinkedBadge';
import { normalizeCompareKey } from '../../db/normalize';
import type { HallPreset } from '../../db/types';
import { useDragReorder } from '../../hooks/useDragReorder';
import { useTodayDate } from '../../hooks/useTodayDate';
import {
  findNextHallHighlight,
  formatSpecialDayRuleLabel,
  serializeSpecialDayRuleKey,
} from './hallEvents';

interface HallsTabViewProps {
  halls: HallPreset[];
  hallCatalogCount: number;
  reorderMode: boolean;
  unlinkedCount: number;
  unlinkedHallKeys: ReadonlySet<string>;
  lastVisitDateByHallKey?: ReadonlyMap<string, string>;
  onEnterReorderMode: () => void;
  onOpenCatalog: () => void;
  onOpenUnlinked: () => void;
  onOpenCreateHall: () => void;
  onOpenGuideHall: (hall: HallPreset) => void;
  onOpenEditHall: (hall: HallPreset) => void;
  onCommitHallOrder: (nextIds: string[]) => void;
}

function formatShortVisitDate(dateKey: string): string {
  const m = dateKey.match(/^\d{4}-(\d{2})-(\d{2})$/);
  if (!m) return dateKey;
  return `${Number(m[1])}/${Number(m[2])}`;
}

export function HallsTabView({
  halls,
  hallCatalogCount,
  reorderMode,
  unlinkedCount,
  unlinkedHallKeys,
  lastVisitDateByHallKey,
  onEnterReorderMode,
  onOpenCatalog,
  onOpenUnlinked,
  onOpenCreateHall,
  onOpenGuideHall,
  onOpenEditHall,
  onCommitHallOrder,
}: HallsTabViewProps) {
  const { todayDateKey } = useTodayDate();
  const hallIds = useMemo(() => halls.map((h) => h.id), [halls]);
  const { listRef, orderedIds, draggingId, getLongPressDragProps, getDragItemStyle } =
    useDragReorder({
      ids: hallIds,
      enabled: halls.length > 1,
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
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[14.5px] font-bold tracking-tight text-chalk">
                店舗一覧から探す
              </span>
              {hallCatalogCount > 0 && (
                <span className="rounded-full bg-obsidian/80 px-2 py-0.5 font-num text-[11px] font-semibold text-brass">
                  {hallCatalogCount}店舗
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11.5px] leading-snug text-pewter">
              東京・神奈川・埼玉の主要ホールを検索
            </p>
          </div>
        </div>
        <span className="inline-flex h-10 shrink-0 items-center gap-0.5 rounded-[9px] bg-brass px-3.5 text-[13px] font-bold text-on-brass">
          <span>開く</span>
          <ChevronRight className="h-4 w-4 shrink-0" />
        </span>
      </button>

      {unlinkedCount > 0 && (
        <button
          type="button"
          onClick={onOpenUnlinked}
          className="flex min-h-10 w-full items-center justify-between gap-2 rounded-[10px] border px-3 py-2 text-left transition-colors active:opacity-85"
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
            <span className="truncate text-[12.5px] font-semibold text-chalk">
              店舗一覧に未連携の店舗が {unlinkedCount}件 あります
            </span>
          </div>
          <span
            className="inline-flex h-8 shrink-0 items-center rounded-[6px] border px-2.5 text-[11.5px] font-bold"
            style={{
              color: 'var(--warn-text)',
              borderColor: 'var(--warn-border)',
              backgroundColor: 'var(--color-obsidian)',
            }}
          >
            確認・変更
          </span>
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
        className="space-y-2.5 px-3 py-2.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0 lg:p-0"
      >
        {displayHalls.map((hall) => {
          const rules = hall.specialDayRules ?? [];
          const visibleRules = rules.slice(0, 2);
          const extraRuleCount = Math.max(0, rules.length - 2);
          const isDragging = draggingId === hall.id;
          const isUnlinked = unlinkedHallKeys.has(normalizeCompareKey(hall.name));
          const nextHighlight = findNextHallHighlight(hall, todayDateKey, 7);
          const storedMedals = hall.storedMedals ?? 0;
          const lastVisitDate =
            lastVisitDateByHallKey?.get(hall.id) ??
            lastVisitDateByHallKey?.get(normalizeCompareKey(hall.name));

          return (
            <li
              key={hall.id}
              data-reorder-item-id={hall.id}
              style={getDragItemStyle(hall.id)}
              className={`rounded-[16px] border bg-panel shadow-[var(--ios-card-shadow)] transition-colors ${
                reorderMode && !isDragging ? 'reorder-jiggle' : ''
              } ${
                isDragging
                  ? 'border-brass bg-panel-raised shadow-[0_14px_34px_rgba(0,0,0,0.45)] ring-1 ring-brass/40'
                  : 'border-hairline'
              }`}
            >
              <div className="flex items-start justify-between gap-2 px-3.5 pt-3.5">
                <button
                  type="button"
                  {...getLongPressDragProps(hall.id, {
                    isReorderMode: reorderMode,
                    onTap: () => onOpenGuideHall(hall),
                    onEnterReorderMode,
                  })}
                  className={`min-w-0 flex-1 select-none text-left ${
                    reorderMode ? 'touch-none cursor-grab active:cursor-grabbing' : ''
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[14.5px] font-bold text-chalk">
                      {hall.name}
                    </span>
                    {isUnlinked && <UnlinkedBadge />}
                  </div>
                  {(hall.prefecture || hall.area) && (
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      {[hall.prefecture, hall.area].filter(Boolean).join('・')}
                    </div>
                  )}
                </button>

                <div className="flex shrink-0 items-center gap-1.5">
                  {hall.exchangeRateLabel && (
                    <span className="rounded-[6px] border border-hairline bg-obsidian px-2 py-0.5 text-[10.5px] font-semibold text-brass">
                      {hall.exchangeRateLabel}
                    </span>
                  )}
                  {!reorderMode && (
                    <button
                      type="button"
                      onClick={() => onOpenEditHall(hall)}
                      aria-label={`${hall.name}を編集`}
                      className="hit-44 flex h-8 w-8 items-center justify-center rounded-[8px] text-pewter transition-colors hover:bg-panel-raised hover:text-chalk active:bg-panel-raised"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <button
                type="button"
                {...getLongPressDragProps(hall.id, {
                  isReorderMode: reorderMode,
                  onTap: () => onOpenGuideHall(hall),
                  onEnterReorderMode,
                })}
                className={`block w-full select-none px-3.5 pt-2.5 pb-3 text-left ${
                  reorderMode ? 'touch-none cursor-grab active:cursor-grabbing' : ''
                }`}
              >
                {/* 中段：本日または直近7日の予定ハイライト帯 */}
                {nextHighlight ? (
                  nextHighlight.daysUntil === 0 ? (
                    <div
                      className="flex items-center justify-between gap-2 rounded-[9px] px-2.5 py-1.5 text-[11.5px] font-bold"
                      style={{
                        backgroundColor: 'var(--warn-bg)',
                        color: 'var(--warn-text)',
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">本日：{nextHighlight.primaryLabel}</span>
                      </span>
                      {nextHighlight.extraCount > 0 && (
                        <span className="shrink-0 font-num text-[10.5px] opacity-85">
                          +{nextHighlight.extraCount}件
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 rounded-[9px] bg-brass/12 px-2.5 py-1.5 text-[11.5px] font-semibold text-brass">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          次回：{nextHighlight.shortDateLabel} {nextHighlight.primaryLabel}
                        </span>
                      </span>
                      <span className="shrink-0 font-num text-[10.5px]">
                        あと{nextHighlight.daysUntil}日
                      </span>
                    </div>
                  )
                ) : visibleRules.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {visibleRules.map((rule) => (
                      <span
                        key={serializeSpecialDayRuleKey(rule)}
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-[5px] border border-brass/30 bg-brass/10 px-1.5 py-0.5 text-[10px] font-semibold text-brass"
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
                  </div>
                ) : null}

                {/* 下段フッター */}
                <div
                  className={`flex items-center justify-between gap-2 border-t border-hairline/70 pt-2 text-[11px] ${
                    nextHighlight || visibleRules.length > 0 ? 'mt-2.5' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {storedMedals > 0 && (
                      <span className="shrink-0 font-medium text-chalk">
                        貯メダル{' '}
                        <strong className="font-num text-jade">
                          {storedMedals.toLocaleString('ja-JP')}枚
                        </strong>
                      </span>
                    )}
                    {hall.replayMemo ? (
                      <span className="min-w-0 truncate text-pewter">{hall.replayMemo}</span>
                    ) : storedMedals === 0 && !nextHighlight && visibleRules.length === 0 ? (
                      <span className="text-pewter/65">特定日・メモ未設定</span>
                    ) : null}
                  </div>
                  <span className="shrink-0 font-num text-pewter">
                    {lastVisitDate ? `最終 ${formatShortVisitDate(lastVisitDate)}` : '攻略ノート ›'}
                  </span>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
