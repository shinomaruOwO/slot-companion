import { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck2,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  fetchHallCatalog,
  fetchHallEvents,
  findMatchingHallScheduledEvent,
  formatHallEventTitle,
  getCachedHallCatalog,
  getCachedHallEvents,
  getHallEventKindLabel,
  matchCatalogHall,
  type CatalogHallEntry,
  type HallEventItem,
} from '../../db/hallCatalog';
import { normalizeCompareKey } from '../../db/normalize';
import { addHallScheduledEvent, deleteHallScheduledEvent } from '../../db/repositories/halls';
import type { HallPreset, HallScheduledEvent } from '../../db/types';
import {
  fetchVisitSchedule,
  findMatchingScheduledEvent,
  formatVisitEventTitle,
  getCachedVisitSchedule,
  type VisitScheduleItem,
} from '../../db/visitSchedule';
import { useTodayDate } from '../../hooks/useTodayDate';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { getMonthPrefix, toDateKey } from '../session/calculations';
import {
  collectHallEventsForMonth,
  detectStrongMediaKind,
  findMatchingSpecialDayScheduledEvent,
  formatSpecialDayEventTitle,
} from './hallEvents';

interface HallGuideCalendarSectionProps {
  hall: HallPreset;
  defaultDateKey?: string;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'] as const;

export function HallGuideCalendarSection({
  hall,
  defaultDateKey,
  onNotify,
}: HallGuideCalendarSectionProps) {
  const { today, todayDateKey } = useTodayDate();
  const initialDateKey = defaultDateKey ?? todayDateKey;

  const [viewYear, setViewYear] = useState<number>(() => {
    const [y] = initialDateKey.split('-').map(Number);
    return typeof y === 'number' && Number.isFinite(y) && y > 1990 ? y : today.getFullYear();
  });
  const [viewMonthIndex, setViewMonthIndex] = useState<number>(() => {
    const [, m] = initialDateKey.split('-').map(Number);
    return typeof m === 'number' && Number.isFinite(m) && m >= 1 && m <= 12
      ? m - 1
      : today.getMonth();
  });
  const [selectedDateKey, setSelectedDateKey] = useState<string>(initialDateKey);

  const [hallEvents, setHallEvents] = useState<HallEventItem[]>(
    () => getCachedHallEvents()?.items ?? []
  );
  const [visitItems, setVisitItems] = useState<VisitScheduleItem[]>(
    () => getCachedVisitSchedule()?.items ?? []
  );
  const [catalogHalls, setCatalogHalls] = useState<CatalogHallEntry[]>(
    () => getCachedHallCatalog()?.halls ?? []
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchHallEvents(false)
      .then((payload) => {
        if (active) setHallEvents(payload.items);
      })
      .catch(() => {});
    void fetchVisitSchedule(false)
      .then((payload) => {
        if (active) setVisitItems(payload.items);
      })
      .catch(() => {});
    void fetchHallCatalog(false)
      .then((payload) => {
        if (active) setCatalogHalls(payload.halls);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const monthPrefix = getMonthPrefix(viewYear, viewMonthIndex);
  const hallNameKey = normalizeCompareKey(hall.name);

  const hallMatchKeys = useMemo(() => {
    const keys = new Set<string>();
    if (hallNameKey) keys.add(hallNameKey);
    const catalogEntry = matchCatalogHall(hall.name, catalogHalls, hall.catalogId);
    if (catalogEntry) {
      const entryKey = normalizeCompareKey(catalogEntry.name);
      if (entryKey) keys.add(entryKey);
      for (const alias of catalogEntry.aliases ?? []) {
        const aliasKey = normalizeCompareKey(alias);
        if (aliasKey) keys.add(aliasKey);
      }
    }
    return keys;
  }, [hall.name, hall.catalogId, hallNameKey, catalogHalls]);

  // 1. 特定日ルール（月別）
  const specialDaysMap = useMemo(() => {
    const raw = collectHallEventsForMonth(viewYear, viewMonthIndex, [hall]);
    const map = new Map<string, string[]>();
    for (const [dateKey, list] of raw.entries()) {
      const labels = list.flatMap((h) => h.specialDayLabels);
      if (labels.length > 0) map.set(dateKey, labels);
    }
    return map;
  }, [viewYear, viewMonthIndex, hall]);

  // 2. この店舗の登録済み予定（月別）
  const scheduledMap = useMemo(() => {
    const map = new Map<string, HallScheduledEvent[]>();
    for (const ev of hall.scheduledEvents ?? []) {
      if (!ev.dateKey.startsWith(monthPrefix)) continue;
      const list = map.get(ev.dateKey) ?? [];
      list.push(ev);
      map.set(ev.dateKey, list);
    }
    return map;
  }, [hall.scheduledEvents, monthPrefix]);

  // 3. この店舗に一致する配信店舗イベント（月別）
  const matchedHallEventsMap = useMemo(() => {
    const map = new Map<string, HallEventItem[]>();
    for (const ev of hallEvents) {
      if (!ev.dateKey.startsWith(monthPrefix)) continue;
      const evKey = normalizeCompareKey(ev.hallName);
      const matched =
        (hall.catalogId && ev.hallCatalogId && hall.catalogId === ev.hallCatalogId) ||
        (evKey !== '' && hallMatchKeys.has(evKey));
      if (!matched) continue;
      const list = map.get(ev.dateKey) ?? [];
      list.push(ev);
      map.set(ev.dateKey, list);
    }
    return map;
  }, [hallEvents, monthPrefix, hall.catalogId, hallMatchKeys]);

  // 4. この店舗に一致する来店スケジュール（月別・別名一致対応）
  const matchedVisitsMap = useMemo(() => {
    const map = new Map<string, VisitScheduleItem[]>();
    if (hallMatchKeys.size === 0) return map;
    for (const v of visitItems) {
      if (!v.dateKey.startsWith(monthPrefix)) continue;
      const visitKey = v.hallName ? normalizeCompareKey(v.hallName) : '';
      if (!visitKey || !hallMatchKeys.has(visitKey)) continue;
      const list = map.get(v.dateKey) ?? [];
      list.push(v);
      map.set(v.dateKey, list);
    }
    return map;
  }, [visitItems, monthPrefix, hallMatchKeys]);

  // カレンダーセル配列
  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonthIndex, 1);
    const startOffset = firstDay.getDay();
    const daysInMonth = new Date(viewYear, viewMonthIndex + 1, 0).getDate();
    const cells: ({ dateKey: string; day: number } | null)[] = [];
    for (let i = 0; i < startOffset; i += 1) cells.push(null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateKey = toDateKey(new Date(viewYear, viewMonthIndex, day));
      cells.push({ dateKey, day });
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewYear, viewMonthIndex]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonthIndex + delta, 1);
    const nextY = next.getFullYear();
    const nextM = next.getMonth();
    setViewYear(nextY);
    setViewMonthIndex(nextM);
    const nextPrefix = getMonthPrefix(nextY, nextM);
    if (!selectedDateKey.startsWith(nextPrefix)) {
      setSelectedDateKey(
        todayDateKey.startsWith(nextPrefix) ? todayDateKey : `${nextPrefix}-01`
      );
    }
  };

  const selectedSpecialLabels = specialDaysMap.get(selectedDateKey) ?? [];
  const selectedScheduled = scheduledMap.get(selectedDateKey) ?? [];
  const selectedHallEvents = matchedHallEventsMap.get(selectedDateKey) ?? [];
  const selectedVisits = matchedVisitsMap.get(selectedDateKey) ?? [];
  const selectedHasAny =
    selectedSpecialLabels.length > 0 ||
    selectedScheduled.length > 0 ||
    selectedHallEvents.length > 0 ||
    selectedVisits.length > 0;

  const handleToggleSpecialDay = async () => {
    if (selectedSpecialLabels.length === 0 || busyKey) return;
    setBusyKey(`special:${selectedDateKey}`);
    try {
      const existing = findMatchingSpecialDayScheduledEvent(
        hall,
        selectedDateKey,
        selectedSpecialLabels
      );
      if (existing) {
        await deleteHallScheduledEvent(hall.id, existing.eventId);
        onNotify('カレンダーから特定日予定を解除しました');
      } else {
        const title = formatSpecialDayEventTitle(selectedSpecialLabels);
        await addHallScheduledEvent(hall.id, { dateKey: selectedDateKey, title });
        onNotify(`「${title}」をカレンダーに登録しました`);
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleHallEvent = async (ev: HallEventItem) => {
    if (busyKey) return;
    setBusyKey(`ev:${ev.id}`);
    try {
      const existing = findMatchingHallScheduledEvent([hall], ev);
      const title = formatHallEventTitle(ev);
      if (existing) {
        await deleteHallScheduledEvent(hall.id, existing.eventId);
        onNotify(`「${title}」をカレンダーから解除しました`);
      } else {
        await addHallScheduledEvent(hall.id, {
          dateKey: ev.dateKey,
          title,
          memo: ev.note,
        });
        onNotify(`「${title}」をカレンダーに登録しました`);
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleVisit = async (visit: VisitScheduleItem) => {
    if (busyKey) return;
    setBusyKey(`visit:${visit.id}`);
    try {
      const existing = findMatchingScheduledEvent([hall], visit);
      const title = formatVisitEventTitle(visit);
      if (existing) {
        await deleteHallScheduledEvent(hall.id, existing.eventId);
        onNotify(`「${title}」をカレンダーから解除しました`);
      } else {
        await addHallScheduledEvent(hall.id, {
          dateKey: visit.dateKey,
          title,
          memo: visit.note,
        });
        onNotify(`「${title}」をカレンダーに登録しました`);
      }
    } finally {
      setBusyKey(null);
    }
  };

  const calendarSwipe = useHorizontalSwipe({
    onSwipeLeft: () => shiftMonth(1),
    onSwipeRight: () => shiftMonth(-1),
  });

  return (
    <section
      {...calendarSwipe.handlers}
      className="space-y-3 rounded-[18px] bg-panel p-4 shadow-[var(--ios-card-shadow)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[13px] font-semibold text-chalk">
          <CalendarDays className="h-4 w-4 text-brass" />
          <span>熱い日カレンダー</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="前の月"
            className="hit-44 flex h-8 w-8 items-center justify-center rounded-[7px] border border-hairline bg-obsidian text-pewter active:text-chalk"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[82px] text-center font-num text-[13px] font-bold text-chalk">
            {viewYear}年{viewMonthIndex + 1}月
          </span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="次の月"
            className="hit-44 flex h-8 w-8 items-center justify-center rounded-[7px] border border-hairline bg-obsidian text-pewter active:text-chalk"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 凡例 */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-pewter">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-brass" />
          特定日
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-crimson" />
          取材・来店
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-jade" />
          カレンダー登録済み
        </span>
      </div>

      {/* 曜日ヘッダー */}
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold">
        {WEEKDAYS.map((w, idx) => (
          <div
            key={w}
            className={
              idx === 0 ? 'text-sunday' : idx === 6 ? 'text-saturday' : 'text-pewter'
            }
          >
            {w}
          </div>
        ))}
      </div>

      {/* 日付グリッド */}
      <div className="grid grid-cols-7 gap-1">
        {calendarCells.map((cell, idx) => {
          if (!cell) {
            return <div key={`empty-${idx}`} className="h-10" />;
          }
          const hasSpecial = specialDaysMap.has(cell.dateKey);
          const hasMedia =
            matchedHallEventsMap.has(cell.dateKey) || matchedVisitsMap.has(cell.dateKey);
          const hasScheduled = scheduledMap.has(cell.dateKey);
          const isSelected = cell.dateKey === selectedDateKey;
          const isToday = cell.dateKey === todayDateKey;

          return (
            <button
              key={cell.dateKey}
              type="button"
              onClick={() => setSelectedDateKey(cell.dateKey)}
              className={`flex h-10 flex-col items-center justify-center rounded-[8px] border transition-colors ${
                isSelected
                  ? 'border-brass bg-brass/15 text-chalk'
                  : isToday
                    ? 'border-brass/45 bg-obsidian text-chalk'
                    : hasSpecial || hasMedia || hasScheduled
                      ? 'border-hairline bg-obsidian/80 text-chalk'
                      : 'border-transparent bg-obsidian/35 text-pewter'
              }`}
            >
              <span className="font-num text-[12px] font-semibold leading-none">
                {cell.day}
              </span>
              <span className="mt-1 flex h-1.5 items-center gap-0.5">
                {hasSpecial && <span className="h-1.5 w-1.5 rounded-full bg-brass" />}
                {hasMedia && <span className="h-1.5 w-1.5 rounded-full bg-crimson" />}
                {hasScheduled && <span className="h-1.5 w-1.5 rounded-full bg-jade" />}
              </span>
            </button>
          );
        })}
      </div>

      {/* 選択日の詳細 */}
      <div className="space-y-2 rounded-[12px] border border-hairline bg-obsidian p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-num text-[12px] font-bold text-chalk">
            {selectedDateKey} の情報
          </span>
          {!selectedHasAny && (
            <span className="text-[11px] text-pewter/75">特定日・取材・来店なし</span>
          )}
        </div>

        {selectedSpecialLabels.length > 0 && (() => {
          const registered = Boolean(
            findMatchingSpecialDayScheduledEvent(
              hall,
              selectedDateKey,
              selectedSpecialLabels
            )
          );
          return (
            <div className="flex items-center justify-between gap-2 rounded-[8px] border border-brass/35 bg-brass/10 px-2.5 py-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-brass" />
                <span className="truncate text-[12px] font-semibold text-chalk">
                  特定日：{selectedSpecialLabels.join('・')}
                </span>
              </div>
              <button
                type="button"
                disabled={busyKey === `special:${selectedDateKey}`}
                onClick={() => void handleToggleSpecialDay()}
                className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-[6px] px-2.5 text-[11px] font-bold ${
                  registered
                    ? 'border border-jade/45 bg-jade/15 text-jade'
                    : 'bg-brass text-on-brass'
                }`}
              >
                {registered ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                <span>{registered ? '登録済み' : '登録'}</span>
              </button>
            </div>
          );
        })()}

        {selectedHallEvents.map((ev) => {
          const registered = Boolean(
            findMatchingHallScheduledEvent([hall], ev)
          );
          return (
            <div
              key={ev.id}
              className="flex items-center justify-between gap-2 rounded-[8px] border border-crimson/35 bg-crimson/10 px-2.5 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <Flame className="h-3.5 w-3.5 shrink-0 text-crimson" />
                  <span className="truncate text-[12px] font-semibold text-chalk">
                    [{getHallEventKindLabel(ev.kind)}] {ev.title}
                  </span>
                </div>
                {ev.media && (
                  <p className="mt-0.5 truncate pl-5 text-[10.5px] text-pewter">
                    媒体：{ev.media}
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={busyKey === `ev:${ev.id}`}
                onClick={() => void handleToggleHallEvent(ev)}
                className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-[6px] px-2.5 text-[11px] font-bold ${
                  registered
                    ? 'border border-jade/45 bg-jade/15 text-jade'
                    : 'bg-brass text-on-brass'
                }`}
              >
                {registered ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                <span>{registered ? '登録済み' : '登録'}</span>
              </button>
            </div>
          );
        })}

        {selectedVisits.map((visit) => {
          const registered = Boolean(
            findMatchingScheduledEvent([hall], visit)
          );
          return (
            <div
              key={visit.id}
              className="flex items-center justify-between gap-2 rounded-[8px] border border-brass/45 bg-brass/10 px-2.5 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <Flame className="h-3.5 w-3.5 shrink-0 text-brass" />
                  <span className="truncate text-[12px] font-semibold text-chalk">
                    {formatVisitEventTitle(visit)}
                  </span>
                </div>
                {visit.note && (
                  <p className="mt-0.5 truncate pl-5 text-[10.5px] text-pewter">{visit.note}</p>
                )}
              </div>
              <button
                type="button"
                disabled={busyKey === `visit:${visit.id}`}
                onClick={() => void handleToggleVisit(visit)}
                className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-[6px] px-2.5 text-[11px] font-bold ${
                  registered
                    ? 'border border-jade/45 bg-jade/15 text-jade'
                    : 'bg-brass text-on-brass'
                }`}
              >
                {registered ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                <span>{registered ? '登録済み' : '登録'}</span>
              </button>
            </div>
          );
        })}

        {selectedScheduled.map((ev) => {
          const mediaKind = detectStrongMediaKind(ev.title);
          return (
            <div
              key={ev.id}
              className="flex items-center gap-2 rounded-[8px] border border-jade/35 bg-jade/10 px-2.5 py-1.5 text-[12px] text-chalk"
            >
              <CalendarCheck2 className="h-3.5 w-3.5 shrink-0 text-jade" />
              <span className="min-w-0 flex-1 truncate">
                登録済み：{ev.title}
                {mediaKind ? '' : ''}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
