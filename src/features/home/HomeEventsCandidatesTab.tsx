import { Coins, Flame, Loader2, MapPin, Plus, Sparkles, Store, Trash2 } from 'lucide-react';
import {
  findMatchingHallScheduledEvent,
  getHallEventKindLabel,
  type HallEventItem,
} from '../../db/hallCatalog';
import type { HallPreset } from '../../db/types';
import {
  findMatchingScheduledEvent,
  type VisitScheduleItem,
  type VisitSchedulePayload,
} from '../../db/visitSchedule';
import {
  findMatchingSpecialDayScheduledEvent,
  type DayHallHighlight,
} from '../mylist/hallEvents';
import { formatMedals } from '../session/calculations';
import { EventDateCardHeader } from './EventDateCardHeader';
import { diffDaysFromToday, formatDateHeading, weekdayTextClass } from './homeEventsHelpers';

type CandidateSourceFilter = 'all' | 'special' | 'hallEvents' | 'visits';

interface HomeEventsCandidatesTabProps {
  todayDateKey: string;
  halls: HallPreset[];
  hallById: Map<string, HallPreset>;
  candidateSource: CandidateSourceFilter;
  visitLoading: boolean;
  visitError: string | null;
  visitPayload: VisitSchedulePayload | null;
  candidateDateGroups: Array<{
    dateKey: string;
    specials: DayHallHighlight[];
    hallEvents: HallEventItem[];
    visits: VisitScheduleItem[];
  }>;
  hasPastCandidatesHidden: boolean;
  hasAnySpecialRule: boolean;
  busyCandidateKey: string | null;
  onReloadVisits: () => void;
  onShowAllDates: () => void;
  onResetFilters: () => void;
  onSelectHall: (hallId: string) => void;
  onOpenMyList?: () => void;
  onToggleSpecialDay: (
    dateKey: string,
    hallId: string,
    hallName: string,
    specialDayLabels: string[]
  ) => Promise<void>;
  onToggleHallEvent: (event: HallEventItem) => Promise<void>;
  onToggleVisit: (visit: VisitScheduleItem) => Promise<void>;
}

export function HomeEventsCandidatesTab({
  todayDateKey,
  halls,
  hallById,
  candidateSource,
  visitLoading,
  visitError,
  visitPayload,
  candidateDateGroups,
  hasPastCandidatesHidden,
  hasAnySpecialRule,
  busyCandidateKey,
  onReloadVisits,
  onShowAllDates,
  onResetFilters,
  onSelectHall,
  onOpenMyList,
  onToggleSpecialDay,
  onToggleHallEvent,
  onToggleVisit,
}: HomeEventsCandidatesTabProps) {
  if (candidateSource === 'visits' && visitLoading && !visitPayload) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-[18px] bg-panel px-4 py-10 text-[13px] text-pewter shadow-[var(--ios-card-shadow)]">
        <Loader2 className="h-4 w-4 animate-spin text-brass" />
        <span>来店スケジュールを読み込み中…</span>
      </div>
    );
  }

  if (candidateSource === 'visits' && visitError && !visitPayload) {
    return (
      <div className="space-y-2.5 rounded-[18px] border border-crimson/35 bg-crimson/10 px-4 py-8 text-center">
        <p className="text-[12.5px] text-crimson">{visitError}</p>
        <button
          type="button"
          onClick={onReloadVisits}
          className="h-9 rounded-[8px] border border-hairline bg-panel px-4 text-[12px] font-semibold text-chalk"
        >
          再読み込み
        </button>
      </div>
    );
  }

  if (candidateDateGroups.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2.5 rounded-[18px] bg-panel px-4 py-8 text-center shadow-[var(--ios-card-shadow)]">
        <Sparkles className="h-7 w-7 text-brass/75" />
        <div className="text-[13px] font-semibold text-chalk">
          {hasPastCandidatesHidden
            ? '今日以降の候補はありません'
            : candidateSource === 'special' && !hasAnySpecialRule
              ? '特定日が登録された店舗がまだありません'
              : '条件に一致する候補がありません'}
        </div>

        {hasPastCandidatesHidden ? (
          <button
            type="button"
            onClick={onShowAllDates}
            className="inline-flex h-9 items-center rounded-[8px] border border-jade/45 bg-jade/12 px-4 text-[12px] font-semibold text-jade active:opacity-80"
          >
            今月の過去日も表示する
          </button>
        ) : candidateSource === 'special' && !hasAnySpecialRule ? (
          <>
            <p className="max-w-[300px] text-[11.5px] leading-relaxed text-pewter">
              店舗の設定で特定日ルール（5の付く日・ゾロ目・曜日・毎月◯日）を登録すると、ここに候補が表示されます。
            </p>
            {halls.length > 0 ? (
              <div className="mt-1 flex max-w-full flex-wrap justify-center gap-1.5">
                {halls.slice(0, 6).map((hall) => (
                  <button
                    key={hall.id}
                    type="button"
                    onClick={() => onSelectHall(hall.id)}
                    className="inline-flex h-9 max-w-[180px] items-center gap-1.5 rounded-[8px] border border-hairline bg-obsidian px-3 text-[12px] font-medium text-chalk active:border-brass"
                  >
                    <Store className="h-3.5 w-3.5 shrink-0 text-brass" />
                    <span className="truncate">{hall.name}</span>
                  </button>
                ))}
              </div>
            ) : (
              onOpenMyList && (
                <button
                  type="button"
                  onClick={onOpenMyList}
                  className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-brass px-4 text-[13px] font-semibold text-on-brass active:bg-brass-pressed"
                >
                  <Store className="h-3.5 w-3.5" />
                  <span>マイリストで店舗を登録</span>
                </button>
              )
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex h-9 items-center rounded-[8px] border border-hairline bg-obsidian px-4 text-[12px] font-semibold text-pewter active:text-chalk"
          >
            絞り込みをリセット
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
      {candidateDateGroups.map(({ dateKey, specials, hallEvents, visits }) => {
        const { label, weekdayIndex } = formatDateHeading(dateKey);
        const diffDays = diffDaysFromToday(dateKey, todayDateKey);
        const isToday = diffDays === 0;
        const totalCount = specials.length + hallEvents.length + visits.length;

        return (
          <section
            key={`cand-${dateKey}`}
            className={`overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)] ${
              isToday ? 'ring-1 ring-brass/45' : ''
            }`}
          >
            <EventDateCardHeader
              dateKey={dateKey}
              label={label}
              weekdayTextClass={weekdayTextClass(weekdayIndex)}
              diffDays={diffDays}
              rightSlot={
                <span className="font-num text-[11.5px] font-semibold text-pewter">
                  {totalCount}件
                </span>
              }
            />

            <ul className="divide-y divide-hairline">
              {specials.map((item) => {
                const hall = hallById.get(item.hallId);
                const storedMedals = hall?.storedMedals ?? 0;
                const tendencyMemo = hall?.tendencyMemo?.trim();
                const matched = findMatchingSpecialDayScheduledEvent(
                  hall,
                  dateKey,
                  item.specialDayLabels
                );
                const isAdded = matched !== null;
                const isBusy = busyCandidateKey === `special:${dateKey}:${item.hallId}`;

                return (
                  <li
                    key={`sp-${dateKey}-${item.hallId}`}
                    className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 transition-colors ${
                      isAdded ? 'bg-jade/[0.04]' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectHall(item.hallId)}
                      className="min-w-0 flex-1 space-y-1 text-left active:opacity-75"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex shrink-0 items-center rounded-[5px] border border-jade/45 bg-jade/14 px-1.5 py-0.5 text-[10.5px] font-bold text-jade">
                          特定日
                        </span>
                        <span className="truncate text-[13.5px] font-bold text-chalk">
                          {item.hallName}
                        </span>
                        {isAdded && (
                          <span className="shrink-0 rounded-[4px] bg-jade/15 px-1.5 py-0.5 text-[10px] font-semibold text-jade">
                            登録済
                          </span>
                        )}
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
                      <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                        <span className="font-semibold text-jade">
                          {item.specialDayLabels.join('・')}
                        </span>
                        {tendencyMemo && (
                          <span className="truncate text-[11px] text-pewter">
                            傾向：{tendencyMemo}
                          </span>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void onToggleSpecialDay(
                          dateKey,
                          item.hallId,
                          item.hallName,
                          item.specialDayLabels
                        )
                      }
                      aria-label={
                        isAdded
                          ? `${item.hallName}の特定日予定を削除`
                          : `${item.hallName}の特定日をカレンダー予定に追加`
                      }
                      className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] border px-2.5 text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                        isAdded
                          ? 'border-crimson/35 bg-crimson/10 text-crimson active:bg-crimson/20'
                          : 'border-brass/40 bg-brass/12 text-brass active:bg-brass/22'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : isAdded ? (
                        <Trash2 className="h-3.5 w-3.5" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      <span>{isAdded ? '削除' : '追加'}</span>
                    </button>
                  </li>
                );
              })}

              {hallEvents.map((ev) => {
                const matchedEvent = findMatchingHallScheduledEvent(halls, ev);
                const isAdded = matchedEvent !== null;
                const isBusy = busyCandidateKey === `hallEvent:${ev.id}`;
                const kindLabel = getHallEventKindLabel(ev.kind);
                const kindBadgeClass =
                  ev.kind === 'anniversary'
                    ? 'border-brass/60 bg-brass/20 text-brass'
                    : ev.kind === 'open'
                      ? 'border-crimson/45 bg-crimson/15 text-crimson'
                      : 'border-jade/45 bg-jade/14 text-jade';
                const locationLabel = `${ev.prefecture}${ev.area ? ` ${ev.area}` : ''}`;

                return (
                  <li
                    key={`hev-${ev.id}`}
                    className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 transition-colors ${
                      isAdded ? 'bg-jade/[0.04]' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex shrink-0 items-center rounded-[5px] border px-1.5 py-0.5 text-[10.5px] font-bold ${kindBadgeClass}`}
                        >
                          {kindLabel}
                        </span>
                        <span className="truncate text-[13.5px] font-bold text-chalk">
                          {ev.hallName}
                        </span>
                        {isAdded && (
                          <span className="shrink-0 rounded-[4px] bg-jade/15 px-1.5 py-0.5 text-[10px] font-semibold text-jade">
                            登録済
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px]">
                        <span className="font-medium text-chalk/90">
                          {ev.media ? `${ev.media}：${ev.title}` : ev.title}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[11px] text-pewter">
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span>{locationLabel}</span>
                        </span>
                      </div>
                      {ev.note && (
                        <p className="truncate text-[11px] text-pewter">{ev.note}</p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void onToggleHallEvent(ev)}
                      aria-label={
                        isAdded
                          ? `${ev.hallName}のイベント予定を削除`
                          : `${ev.hallName}のイベントをカレンダー予定に追加`
                      }
                      className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] border px-2.5 text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                        isAdded
                          ? 'border-crimson/35 bg-crimson/10 text-crimson active:bg-crimson/20'
                          : 'border-brass/40 bg-brass/12 text-brass active:bg-brass/22'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : isAdded ? (
                        <Trash2 className="h-3.5 w-3.5" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      <span>{isAdded ? '削除' : '追加'}</span>
                    </button>
                  </li>
                );
              })}

              {visits.map((item) => {
                const isSlopachi = item.media === 'slopachi';
                const locationLabel = `${item.prefecture}${item.area ? ` ${item.area}` : ''}`;
                const matchedEvent = findMatchingScheduledEvent(halls, item);
                const isAdded = matchedEvent !== null;
                const isBusy = busyCandidateKey === `visit:${item.id}`;

                return (
                  <li
                    key={item.id}
                    className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 transition-colors ${
                      isAdded ? 'bg-jade/[0.04]' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-[5px] border px-1.5 py-0.5 text-[10.5px] font-bold ${
                            isSlopachi
                              ? 'border-crimson/45 bg-crimson/15 text-crimson'
                              : 'border-brass/60 bg-brass/22 text-brass'
                          }`}
                        >
                          {isSlopachi ? (
                            <Flame className="h-3 w-3 shrink-0" />
                          ) : (
                            <Sparkles className="h-3 w-3 shrink-0" />
                          )}
                          <span>{isSlopachi ? 'スロパチ' : 'セブンズTV'}</span>
                        </span>
                        <span className="text-[13.5px] font-bold text-chalk">
                          {item.performers.join('・')}
                        </span>
                        {isAdded && (
                          <span className="shrink-0 rounded-[4px] bg-jade/15 px-1.5 py-0.5 text-[10px] font-semibold text-jade">
                            登録済
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
                        <span
                          className={item.hallName ? 'font-medium text-chalk/90' : 'text-pewter'}
                        >
                          {item.hallName || `${locationLabel}（店舗名未公開）`}
                        </span>
                        {item.hallName && (
                          <span className="inline-flex items-center gap-0.5 text-[11px] text-pewter">
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span>{locationLabel}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void onToggleVisit(item)}
                      aria-label={
                        isAdded
                          ? `${item.performers.join('・')}の来店予定を削除`
                          : `${item.performers.join('・')}の来店をカレンダー予定に追加`
                      }
                      className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] border px-2.5 text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                        isAdded
                          ? 'border-crimson/35 bg-crimson/10 text-crimson active:bg-crimson/20'
                          : 'border-brass/40 bg-brass/12 text-brass active:bg-brass/22'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : isAdded ? (
                        <Trash2 className="h-3.5 w-3.5" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      <span>{isAdded ? '削除' : '追加'}</span>
                    </button>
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
