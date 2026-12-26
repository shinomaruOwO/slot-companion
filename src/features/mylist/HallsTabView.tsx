import { useMemo } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  ChevronRight,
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
  reorderMode: boolean;
  unlinkedCount: number;
  unlinkedHallKeys: ReadonlySet<string>;
  sessionCountByHallId?: ReadonlyMap<string, number>;
  onEnterReorderMode: () => void;
  onOpenCatalog: () => void;
  onOpenUnlinked: () => void;
  onOpenCreateHall: () => void;
  onOpenGuideHall: (hall: HallPreset) => void;
  onOpenHallHistory?: (hallName: string) => void;
  onCommitHallOrder: (nextIds: string[]) => void;
}

function formatCompactExchangeRate(hall: HallPreset): string | null {
  if (hall.exchangeRateType === 'equal') return '等価';
  if (hall.loanMedals && hall.exchangeMedals) {
    return `${hall.loanMedals}/${hall.exchangeMedals}`;
  }
  const raw = hall.exchangeRateLabel?.trim();
  if (!raw) return null;
  const match = raw.match(/(\d+)\s*枚貸し\s*(\d+)\s*枚/);
  if (match) return `${match[1]}/${match[2]}`;
  return raw;
}

export function HallsTabView({
  halls,
  reorderMode,
  unlinkedCount,
  unlinkedHallKeys,
  sessionCountByHallId,
  onEnterReorderMode,
  onOpenCatalog,
  onOpenUnlinked,
  onOpenCreateHall,
  onOpenGuideHall,
  onOpenHallHistory,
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

  const unlinkedBanner =
    unlinkedCount > 0 ? (
      <div className="mx-3 mt-2 lg:mx-0 lg:mt-0">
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
      </div>
    ) : null;

  if (halls.length === 0) {
    return (
      <div className="pb-4 lg:space-y-4">
        {unlinkedBanner}
        <div className="px-4 py-12 text-center">
          <p className="text-[14px] text-chalk">登録済みの店舗はまだありません</p>
          <p className="mt-1.5 text-[12px] text-pewter">
            右上の「＋ 店舗を追加」または下のボタンからよく行く店舗を追加できます。
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onOpenCatalog}
              className="h-11 rounded-[8px] bg-brass px-5 text-[14px] font-semibold text-on-brass active:bg-brass-pressed"
            >
              店舗一覧から探す
            </button>
            <button
              type="button"
              onClick={onOpenCreateHall}
              className="h-11 rounded-[8px] border border-hairline bg-panel px-4 text-[13px] font-semibold text-chalk active:bg-panel-raised"
            >
              自由入力で登録
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-4 lg:space-y-4">
      {unlinkedBanner}
      <ul
        ref={listRef}
        className="space-y-2 px-3 py-2.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0 lg:p-0"
      >
        {displayHalls.map((hall) => {
          const rules = hall.specialDayRules ?? [];
          const visibleRules = rules.slice(0, 2);
          const extraRuleCount = Math.max(0, rules.length - 2);
          const isDragging = draggingId === hall.id;
          const isUnlinked = unlinkedHallKeys.has(normalizeCompareKey(hall.name));
          const nextHighlight = findNextHallHighlight(hall, todayDateKey, 7);
          const storedMedals = hall.storedMedals ?? 0;
          const compactRate = formatCompactExchangeRate(hall);
          const sessionCount = sessionCountByHallId?.get(hall.id) ?? 0;
          const hasTodayHighlight = nextHighlight?.daysUntil === 0;
          const hasUpcomingHighlight = Boolean(nextHighlight && nextHighlight.daysUntil > 0);
          const hasMetaRow =
            Boolean(nextHighlight) ||
            visibleRules.length > 0 ||
            Boolean(compactRate) ||
            storedMedals > 0;

          return (
            <li
              key={hall.id}
              data-reorder-item-id={hall.id}
              style={getDragItemStyle(hall.id)}
              className={`flex min-h-[62px] w-full items-center overflow-hidden rounded-[12px] border bg-panel shadow-[var(--ios-card-shadow)] transition-colors ${
                reorderMode && !isDragging ? 'reorder-jiggle' : ''
              } ${
                isDragging
                  ? 'border-brass bg-panel-raised shadow-[0_14px_34px_rgba(0,0,0,0.45)] ring-1 ring-brass/40'
                  : 'border-hairline'
              }`}
            >
              <span
                aria-hidden="true"
                className={`w-[3.5px] shrink-0 self-stretch ${
                  hasTodayHighlight
                    ? ''
                    : hasUpcomingHighlight
                      ? 'bg-brass'
                      : 'bg-transparent'
                }`}
                style={hasTodayHighlight ? { backgroundColor: 'var(--warn-text)' } : undefined}
              />

              <button
                type="button"
                {...getLongPressDragProps(hall.id, {
                  isReorderMode: reorderMode,
                  onTap: () => onOpenGuideHall(hall),
                  onEnterReorderMode,
                })}
                className={`flex min-w-0 flex-1 select-none items-center justify-between gap-2 py-2.5 pr-2 pl-3.5 text-left hover:bg-panel-raised/40 active:bg-panel-raised/70 ${
                  reorderMode ? 'touch-none cursor-grab active:cursor-grabbing' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[14.5px] font-bold text-chalk">
                      {hall.name}
                    </span>
                    {isUnlinked && <UnlinkedBadge compact />}
                  </div>

                  {hasMetaRow && (
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {nextHighlight ? (
                        nextHighlight.daysUntil === 0 ? (
                          <span
                            className="inline-flex max-w-full items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[10.5px] font-bold"
                            style={{
                              backgroundColor: 'var(--warn-bg)',
                              color: 'var(--warn-text)',
                            }}
                          >
                            <Sparkles className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate">本日：{nextHighlight.primaryLabel}</span>
                            {nextHighlight.extraCount > 0 && (
                              <span className="shrink-0 font-num opacity-85">
                                +{nextHighlight.extraCount}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="inline-flex max-w-full items-center gap-1 rounded-[5px] bg-brass/12 px-1.5 py-0.5 text-[10.5px] font-semibold text-brass">
                            <Calendar className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate">
                              {nextHighlight.shortDateLabel} {nextHighlight.primaryLabel}
                            </span>
                          </span>
                        )
                      ) : visibleRules.length > 0 ? (
                        <>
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
                        </>
                      ) : null}

                      {compactRate && (
                        <span className="shrink-0 rounded-[5px] border border-hairline bg-obsidian px-1.5 py-0.5 font-num text-[10px] font-semibold text-brass">
                          {compactRate}
                        </span>
                      )}

                      {storedMedals > 0 && (
                        <span className="shrink-0 font-num text-[10.5px] font-semibold text-jade">
                          貯 {storedMedals.toLocaleString('ja-JP')}枚
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {!reorderMode && <ChevronRight className="h-4 w-4 shrink-0 text-pewter/70" />}
              </button>

              {!reorderMode && onOpenHallHistory && (
                <button
                  type="button"
                  onClick={() => onOpenHallHistory(hall.name)}
                  aria-label={`${hall.name}の実戦履歴を見る`}
                  className="mr-2.5 flex h-9 min-w-[66px] shrink-0 items-center justify-center gap-1 rounded-[8px] border border-hairline bg-obsidian px-2.5 text-[11.5px] font-semibold text-brass transition-colors hover:border-brass/50 active:bg-panel-raised"
                >
                  <BarChart3 className="h-3.5 w-3.5 shrink-0" />
                  <span className="font-num">
                    {sessionCount > 0 ? `${sessionCount}戦` : '履歴'}
                  </span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
