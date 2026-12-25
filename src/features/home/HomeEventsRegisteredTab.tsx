import {
  CalendarCheck2,
  CalendarDays,
  ChevronRight,
  Coins,
  Flame,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AmountText } from '../../components/AmountText';
import type { HallPreset } from '../../db/types';
import { detectStrongMediaKind, type DayHallHighlight } from '../mylist/hallEvents';
import { formatMedals } from '../session/calculations';
import { EventDateCardHeader } from './EventDateCardHeader';
import { diffDaysFromToday, formatDateHeading, weekdayTextClass } from './homeEventsHelpers';

interface HomeEventsRegisteredTabProps {
  todayDateKey: string;
  hallById: Map<string, HallPreset>;
  dailyTotals: Map<string, { profit: number; count: number }>;
  scheduledMonthEntriesLength: number;
  filteredRegisteredEntries: Array<{ dateKey: string; items: DayHallHighlight[] }>;
  hasPastRegisteredHidden: boolean;
  deletingEventKey: string | null;
  fallbackAddDateKey: string;
  onShowAllDates: () => void;
  onOpenCandidates: () => void;
  onResetFilters: () => void;
  onAddEventForDate: (dateKey?: string) => void;
  onJumpToDateCalendar: (dateKey: string) => void;
  onSelectHall: (hallId: string) => void;
  onDeleteEvent: (hallId: string, eventId: string, title: string) => Promise<void>;
}

export function HomeEventsRegisteredTab({
  todayDateKey,
  hallById,
  dailyTotals,
  scheduledMonthEntriesLength,
  filteredRegisteredEntries,
  hasPastRegisteredHidden,
  deletingEventKey,
  fallbackAddDateKey,
  onShowAllDates,
  onOpenCandidates,
  onResetFilters,
  onAddEventForDate,
  onJumpToDateCalendar,
  onSelectHall,
  onDeleteEvent,
}: HomeEventsRegisteredTabProps) {
  if (filteredRegisteredEntries.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2.5 rounded-[18px] bg-panel px-4 py-9 text-center shadow-[var(--ios-card-shadow)]">
        <CalendarCheck2 className="h-7 w-7 text-brass/75" />
        <div className="text-[13.5px] font-semibold text-chalk">
          {hasPastRegisteredHidden
            ? '今日以降の登録予定はありません'
            : scheduledMonthEntriesLength === 0
              ? 'カレンダーに登録済みの予定はありません'
              : '条件に一致する予定がありません'}
        </div>

        {hasPastRegisteredHidden ? (
          <button
            type="button"
            onClick={onShowAllDates}
            className="mt-1 inline-flex h-9 items-center gap-1 rounded-[8px] border border-jade/45 bg-jade/12 px-4 text-[12px] font-semibold text-jade active:opacity-80"
          >
            今月の過去日も表示する
          </button>
        ) : scheduledMonthEntriesLength === 0 ? (
          <>
            <p className="max-w-[300px] text-[12px] leading-relaxed text-pewter">
              特定日や来店スケジュールから1タップで追加するか、手動で予定を登録できます。
            </p>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onOpenCandidates}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-brass px-4 text-[12px] font-bold text-on-brass active:bg-brass-pressed"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>特定日・来店から探す</span>
              </button>
              <button
                type="button"
                onClick={() => onAddEventForDate(fallbackAddDateKey)}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-hairline bg-obsidian px-4 text-[12px] font-semibold text-chalk active:border-brass"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>手動で予定を追加</span>
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-1 inline-flex h-9 items-center rounded-[8px] border border-hairline bg-obsidian px-4 text-[12px] font-semibold text-pewter active:text-chalk"
          >
            絞り込みをリセット
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
      {filteredRegisteredEntries.map(({ dateKey, items }) => {
        const { label, weekdayIndex } = formatDateHeading(dateKey);
        const diffDays = diffDaysFromToday(dateKey, todayDateKey);
        const isToday = diffDays === 0;
        const isPast = diffDays < 0;
        const dayStat = dailyTotals.get(dateKey);

        return (
          <section
            key={`reg-${dateKey}`}
            className={`overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)] ${
              isToday ? 'ring-1 ring-brass/45' : ''
            }`}
          >
            <EventDateCardHeader
              dateKey={dateKey}
              label={label}
              weekdayTextClass={weekdayTextClass(weekdayIndex)}
              diffDays={diffDays}
              dayStatProfit={dayStat?.profit}
              onJumpToDateCalendar={onJumpToDateCalendar}
              rightSlot={
                <>
                  {!isPast && dayStat && (
                    <button
                      type="button"
                      onClick={() => onJumpToDateCalendar(dateKey)}
                      className="inline-flex h-9 items-center gap-1 rounded-[8px] bg-obsidian/80 px-2.5 text-[12px] font-semibold text-chalk active:opacity-80"
                    >
                      <CalendarDays className="h-3.5 w-3.5 text-brass" />
                      <AmountText amount={dayStat.profit} className="font-num" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onAddEventForDate(dateKey)}
                    aria-label={`${label}に取材・予定を追加`}
                    className="inline-flex h-9 items-center gap-1 rounded-[8px] bg-brass/12 px-3 text-[12px] font-semibold text-brass active:opacity-75"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>予定</span>
                  </button>
                </>
              }
            />

            <ul className="divide-y divide-hairline">
              {items.map((item) => {
                const hall = hallById.get(item.hallId);
                const storedMedals = hall?.storedMedals ?? 0;
                const tendencyMemo = hall?.tendencyMemo?.trim();

                return (
                  <li
                    key={`reg-${dateKey}-${item.hallId}`}
                    className="space-y-2 px-3.5 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectHall(item.hallId)}
                      className="flex w-full items-center justify-between gap-2 text-left transition-opacity active:opacity-75"
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="truncate text-[14px] font-semibold text-chalk">
                          {item.hallName}
                        </span>
                        {hall?.exchangeRateLabel && (
                          <span className="shrink-0 text-[10.5px] text-pewter">
                            {hall.exchangeRateLabel}
                          </span>
                        )}
                        {storedMedals > 0 && (
                          <span className="inline-flex shrink-0 items-center gap-0.5 font-num text-[10.5px] font-medium text-jade">
                            <Coins className="h-3 w-3" />
                            <span>貯{formatMedals(storedMedals)}</span>
                          </span>
                        )}
                      </div>
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-pewter/50"
                        aria-hidden="true"
                      />
                    </button>

                    <div className="space-y-1.5">
                      {item.scheduledEvents.map((ev) => {
                        const mediaKind = detectStrongMediaKind(ev.title);
                        const accentClass =
                          mediaKind === 'slopachi' ? 'text-crimson' : 'text-brass';
                        const isDeleting = deletingEventKey === `${item.hallId}:${ev.id}`;
                        return (
                          <div
                            key={ev.id}
                            className="flex items-center justify-between gap-2 rounded-[12px] bg-panel-raised/45 px-3 py-2"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div
                                className={`flex min-w-0 items-center gap-1 text-[12.5px] font-bold ${accentClass}`}
                              >
                                {mediaKind === 'slopachi' ? (
                                  <Flame className="h-3.5 w-3.5 shrink-0" />
                                ) : (
                                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                                )}
                                <span className="truncate">{ev.title}</span>
                              </div>
                              {ev.memo && (
                                <p className="truncate text-[11px] text-chalk/80">{ev.memo}</p>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() =>
                                void onDeleteEvent(item.hallId, ev.id, ev.title)
                              }
                              aria-label={`「${ev.title}」を削除`}
                              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] bg-crimson/12 px-3 text-[12px] font-semibold text-crimson active:opacity-75 disabled:opacity-50"
                            >
                              {isDeleting ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                              <span>削除</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {tendencyMemo && (
                      <p className="truncate text-[11px] text-pewter">傾向：{tendencyMemo}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
