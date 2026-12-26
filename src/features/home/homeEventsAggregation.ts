import { isHallRegisteredInMyList, type HallEventItem } from '../../db/hallCatalog';
import { normalizeSearchKey } from '../../db/normalize';
import type { HallPreset } from '../../db/types';
import {
  groupVisitsByDateForMonth,
  type VisitMediaKind,
  type VisitScheduleItem,
} from '../../db/visitSchedule';
import type { DayHallHighlight } from '../mylist/hallEvents';

export type CandidateSourceFilter = 'all' | 'special' | 'hallEvents' | 'visits';

export type EventScopeFilter = 'registered' | 'area';

export interface CandidateDateGroup {
  dateKey: string;
  specials: DayHallHighlight[];
  hallEvents: HallEventItem[];
  visits: VisitScheduleItem[];
}

export function buildCandidateDateGroups(params: {
  candidateSource: CandidateSourceFilter;
  isCurrentMonth: boolean;
  upcomingOnly: boolean;
  todayDateKey: string;
  eventScope: EventScopeFilter;
  eventQuery: string;
  halls: HallPreset[];
  activityAreas: readonly string[];
  specialMonthEntries: readonly { dateKey: string; items: DayHallHighlight[] }[];
  effectiveSelectedSpecialHallId: string;
  monthHallEvents: readonly HallEventItem[];
  visitItems: readonly VisitScheduleItem[];
  year: number;
  monthIndex: number;
  visitMediaFilter: 'all' | VisitMediaKind;
  visitPrefecture: string;
}): CandidateDateGroup[] {
  const {
    candidateSource,
    isCurrentMonth,
    upcomingOnly,
    todayDateKey,
    eventScope,
    eventQuery,
    halls,
    activityAreas,
    specialMonthEntries,
    effectiveSelectedSpecialHallId,
    monthHallEvents,
    visitItems,
    year,
    monthIndex,
    visitMediaFilter,
    visitPrefecture,
  } = params;

  const applyUpcoming = isCurrentMonth && upcomingOnly;
  const normalizedQ = normalizeSearchKey(eventQuery);
  const map = new Map<
    string,
    {
      specials: DayHallHighlight[];
      hallEvents: HallEventItem[];
      visits: VisitScheduleItem[];
    }
  >();

  const ensureBucket = (dateKey: string) => {
    const existing = map.get(dateKey);
    if (existing) return existing;
    const created = {
      specials: [] as DayHallHighlight[],
      hallEvents: [] as HallEventItem[],
      visits: [] as VisitScheduleItem[],
    };
    map.set(dateKey, created);
    return created;
  };

  if (candidateSource === 'all' || candidateSource === 'special') {
    for (const entry of specialMonthEntries) {
      if (applyUpcoming && entry.dateKey < todayDateKey) continue;
      let filtered =
        candidateSource === 'special' && effectiveSelectedSpecialHallId !== 'all'
          ? entry.items.filter((h) => h.hallId === effectiveSelectedSpecialHallId)
          : entry.items;
      if (normalizedQ) {
        filtered = filtered.filter((h) =>
          normalizeSearchKey(`${h.hallName} ${h.specialDayLabels.join(' ')}`).includes(normalizedQ)
        );
      }
      if (filtered.length > 0) {
        ensureBucket(entry.dateKey).specials.push(...filtered);
      }
    }
  }

  if (candidateSource === 'all' || candidateSource === 'hallEvents') {
    for (const ev of monthHallEvents) {
      if (applyUpcoming && ev.dateKey < todayDateKey) continue;
      if (eventScope === 'registered') {
        if (!isHallRegisteredInMyList(ev.hallName, halls, ev.hallCatalogId)) continue;
      } else if (activityAreas.length > 0 && !activityAreas.includes(ev.prefecture)) {
        continue;
      }
      if (normalizedQ) {
        const hay = normalizeSearchKey(
          `${ev.hallName} ${ev.prefecture} ${ev.area ?? ''} ${ev.title} ${ev.media ?? ''}`
        );
        if (!hay.includes(normalizedQ)) continue;
      }
      ensureBucket(ev.dateKey).hallEvents.push(ev);
    }
  }

  if (candidateSource === 'all' || candidateSource === 'visits') {
    const groupedVisits = groupVisitsByDateForMonth(visitItems, year, monthIndex, {
      media: candidateSource === 'visits' ? visitMediaFilter : 'all',
      prefecture: visitPrefecture === 'activity' ? 'all' : visitPrefecture,
      prefectures: visitPrefecture === 'activity' ? [...activityAreas] : undefined,
      minDateKey: applyUpcoming ? todayDateKey : undefined,
    });
    for (const group of groupedVisits) {
      const filteredVisits = group.items.filter((item) => {
        if (eventScope === 'registered') {
          if (!item.hallName || !isHallRegisteredInMyList(item.hallName, halls)) return false;
        }
        if (normalizedQ) {
          const hay = normalizeSearchKey(
            `${item.hallName} ${item.prefecture} ${item.area ?? ''} ${item.performers.join(' ')}`
          );
          if (!hay.includes(normalizedQ)) return false;
        }
        return true;
      });
      if (filteredVisits.length > 0) {
        ensureBucket(group.dateKey).visits.push(...filteredVisits);
      }
    }
  }

  return Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([dateKey, bucket]) => ({ dateKey, ...bucket }));
}
