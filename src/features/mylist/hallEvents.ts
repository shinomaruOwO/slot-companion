import { normalizeCompareKey } from '../../db/normalize';
import type { HallPreset, HallSpecialDayRule } from '../../db/types';

const WEEKDAYS_JA = ['日', '月', '火', '水', '木', '金', '土'] as const;

export type StrongMediaKind = 'slopachi' | 'sevens';

export interface StrongMediaPreset {
  id: StrongMediaKind;
  label: string;
  shortLabel: string;
  performers: readonly string[];
}

export const STRONG_MEDIA_PRESETS: readonly StrongMediaPreset[] = [
  {
    id: 'slopachi',
    label: 'スロパチステーション来店',
    shortLabel: 'スロパチ来店',
    performers: ['いそまる', 'よしき', 'じゃんじゃん', 'れんじろう', 'るいべえ', 'じゅりそん', 'スロパチガール'],
  },
  {
    id: 'sevens',
    label: 'セブンズTV来店',
    shortLabel: 'セブンズTV来店',
    performers: ['ytr', 'ワロス', '司芭扶', 'ティナ'],
  },
] as const;

const SLOPACHI_RE = /スロ[パぱ]チ|いそまる|よしき|じゃんじゃん|れんじろう|るいべえ|じゅりそん/i;
const SEVENS_RE = /セブンズ|sevens|ytr|ワロス|司芭扶|ティナ/i;

export function detectStrongMediaKind(title: string): StrongMediaKind | null {
  const trimmed = title.trim();
  if (!trimmed) return null;
  if (SLOPACHI_RE.test(trimmed)) return 'slopachi';
  if (SEVENS_RE.test(trimmed)) return 'sevens';
  return null;
}

/**
 * イベント名に強媒体＋演者名（・区切り）をトグル反映する
 */
export function togglePerformerInEventTitle(
  currentTitle: string,
  mediaLabel: string,
  performer: string
): string {
  const trimmed = currentTitle.trim();
  if (!trimmed) return `${mediaLabel}（${performer}）`;

  if (trimmed === mediaLabel) {
    return `${mediaLabel}（${performer}）`;
  }

  const parenMatch = trimmed.match(/^(.*)[（(]([^）)]*)[）)]$/);
  if (parenMatch && parenMatch[1]?.trim() === mediaLabel) {
    const inner = (parenMatch[2] ?? '').trim();
    const list = inner
      ? inner
          .split(/[・、,]+/)
          .map((p) => p.trim())
          .filter(Boolean)
      : [];
    const exists = list.includes(performer);
    const nextList = exists ? list.filter((p) => p !== performer) : [...list, performer];
    return nextList.length > 0 ? `${mediaLabel}（${nextList.join('・')}）` : mediaLabel;
  }

  return `${mediaLabel}（${performer}）`;
}

export function formatSpecialDayRuleLabel(rule: HallSpecialDayRule): string {
  switch (rule.type) {
    case 'digit':
      return `${rule.digit}の付く日`;
    case 'zorome':
      return 'ゾロ目';
    case 'weekday':
      return `毎週${WEEKDAYS_JA[rule.weekday] ?? ''}曜`;
    case 'month_day':
      return `毎月${rule.day}日`;
  }
}

export function serializeSpecialDayRuleKey(rule: HallSpecialDayRule): string {
  switch (rule.type) {
    case 'digit':
      return `digit:${rule.digit}`;
    case 'zorome':
      return 'zorome';
    case 'weekday':
      return `weekday:${rule.weekday}`;
    case 'month_day':
      return `month_day:${rule.day}`;
  }
}

export function matchesSpecialDayRule(dateKey: string, rule: HallSpecialDayRule): boolean {
  const parts = dateKey.split('-').map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];
  if (!year || !month || !day) return false;

  switch (rule.type) {
    case 'digit':
      return day % 10 === rule.digit;
    case 'zorome':
      return day === 11 || day === 22 || month === day;
    case 'weekday': {
      const d = new Date(year, month - 1, day);
      return d.getDay() === rule.weekday;
    }
    case 'month_day':
      return day === rule.day;
  }
}

export interface DayHallHighlight {
  hallId: string;
  hallName: string;
  tags: string[];
  hasScheduledEvent: boolean;
  scheduledEvents: { id: string; title: string; memo?: string }[];
  specialDayLabels: string[];
}

export function collectHallEventsForDate(
  dateKey: string,
  halls: HallPreset[]
): DayHallHighlight[] {
  const results: DayHallHighlight[] = [];
  for (const hall of halls) {
    const tags: string[] = [];
    const scheduledEvents: { id: string; title: string; memo?: string }[] = [];
    const specialDayLabels: string[] = [];
    let hasScheduledEvent = false;

    for (const ev of hall.scheduledEvents ?? []) {
      const title = ev.title.trim();
      if (ev.dateKey === dateKey && title) {
        tags.push(title);
        scheduledEvents.push({
          id: ev.id,
          title,
          ...(ev.memo?.trim() ? { memo: ev.memo.trim() } : {}),
        });
        hasScheduledEvent = true;
      }
    }

    for (const rule of hall.specialDayRules ?? []) {
      if (matchesSpecialDayRule(dateKey, rule)) {
        const label = formatSpecialDayRuleLabel(rule);
        if (!specialDayLabels.includes(label)) {
          specialDayLabels.push(label);
        }
        if (!tags.includes(label)) {
          tags.push(label);
        }
      }
    }

    if (tags.length > 0) {
      results.push({
        hallId: hall.id,
        hallName: hall.name,
        tags,
        hasScheduledEvent,
        scheduledEvents,
        specialDayLabels,
      });
    }
  }
  return results;
}

export function collectHallEventsForMonth(
  year: number,
  monthIndex: number,
  halls: HallPreset[]
): Map<string, DayHallHighlight[]> {
  const map = new Map<string, DayHallHighlight[]>();
  if (halls.length === 0) return map;

  const hasAnyRulesOrEvents = halls.some(
    (h) => (h.specialDayRules?.length ?? 0) > 0 || (h.scheduledEvents?.length ?? 0) > 0
  );
  if (!hasAnyRulesOrEvents) return map;

  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const monthStr = String(monthIndex + 1).padStart(2, '0');
  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = `${year}-${monthStr}-${String(day).padStart(2, '0')}`;
    const list = collectHallEventsForDate(dateKey, halls);
    if (list.length > 0) {
      map.set(dateKey, list);
    }
  }
  return map;
}

export function collectScheduledEventsForDate(
  dateKey: string,
  halls: readonly HallPreset[]
): DayHallHighlight[] {
  const results: DayHallHighlight[] = [];
  for (const hall of halls) {
    const scheduledEvents: { id: string; title: string; memo?: string }[] = [];
    for (const ev of hall.scheduledEvents ?? []) {
      const title = ev.title.trim();
      if (ev.dateKey === dateKey && title) {
        scheduledEvents.push({
          id: ev.id,
          title,
          ...(ev.memo?.trim() ? { memo: ev.memo.trim() } : {}),
        });
      }
    }

    if (scheduledEvents.length > 0) {
      results.push({
        hallId: hall.id,
        hallName: hall.name,
        tags: scheduledEvents.map((e) => e.title),
        hasScheduledEvent: true,
        scheduledEvents,
        specialDayLabels: [],
      });
    }
  }
  return results;
}

export function collectScheduledEventsForMonth(
  year: number,
  monthIndex: number,
  halls: readonly HallPreset[]
): Map<string, DayHallHighlight[]> {
  const map = new Map<string, DayHallHighlight[]>();
  if (halls.length === 0) return map;
  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`;

  for (const hall of halls) {
    const byDate = new Map<string, { id: string; title: string; memo?: string }[]>();
    for (const ev of hall.scheduledEvents ?? []) {
      const title = ev.title.trim();
      if (!ev.dateKey.startsWith(monthPrefix) || !title) continue;
      const item = {
        id: ev.id,
        title,
        ...(ev.memo?.trim() ? { memo: ev.memo.trim() } : {}),
      };
      const list = byDate.get(ev.dateKey);
      if (list) list.push(item);
      else byDate.set(ev.dateKey, [item]);
    }

    for (const [dateKey, scheduledEvents] of byDate.entries()) {
      const highlight: DayHallHighlight = {
        hallId: hall.id,
        hallName: hall.name,
        tags: scheduledEvents.map((e) => e.title),
        hasScheduledEvent: true,
        scheduledEvents,
        specialDayLabels: [],
      };
      const bucket = map.get(dateKey);
      if (bucket) bucket.push(highlight);
      else map.set(dateKey, [highlight]);
    }
  }
  return map;
}

export function formatSpecialDayEventTitle(labels: readonly string[]): string {
  return labels
    .map((l) => l.trim())
    .filter(Boolean)
    .join('・');
}

export function findMatchingSpecialDayScheduledEvent(
  hall: HallPreset | undefined,
  dateKey: string,
  specialDayLabels: readonly string[]
): { hallId: string; eventId: string } | null {
  if (!hall) return null;
  const expectedKey = normalizeCompareKey(formatSpecialDayEventTitle(specialDayLabels));
  if (!expectedKey) return null;

  for (const ev of hall.scheduledEvents ?? []) {
    if (ev.dateKey === dateKey && normalizeCompareKey(ev.title) === expectedKey) {
      return { hallId: hall.id, eventId: ev.id };
    }
  }
  return null;
}

export interface NextHallHighlight {
  dateKey: string;
  shortDateLabel: string;
  daysUntil: number;
  primaryLabel: string;
  extraCount: number;
  hasScheduledEvent: boolean;
}

function addDaysToDateKey(dateKey: string, days: number): string | null {
  const m = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days);
  const y = d.getFullYear();
  const mon = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${mon}-${day}`;
}

export function findNextHallHighlight(
  hall: HallPreset,
  todayDateKey: string,
  lookaheadDays = 7
): NextHallHighlight | null {
  const hasRules = (hall.specialDayRules?.length ?? 0) > 0;
  const hasEvents = (hall.scheduledEvents?.length ?? 0) > 0;
  if (!hasRules && !hasEvents) return null;

  for (let offset = 0; offset <= lookaheadDays; offset += 1) {
    const dateKey = addDaysToDateKey(todayDateKey, offset);
    if (!dateKey) return null;
    const hits = collectHallEventsForDate(dateKey, [hall]);
    const hit = hits[0];
    if (!hit || hit.tags.length === 0) continue;
    const [, monStr, dayStr] = dateKey.split('-');
    return {
      dateKey,
      shortDateLabel: `${Number(monStr)}/${Number(dayStr)}`,
      daysUntil: offset,
      primaryLabel: hit.tags[0] ?? '',
      extraCount: Math.max(0, hit.tags.length - 1),
      hasScheduledEvent: hit.hasScheduledEvent,
    };
  }
  return null;
}
