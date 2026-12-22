import type { HallPreset, HallSpecialDayRule } from '../../db/types';

const WEEKDAYS_JA = ['日', '月', '火', '水', '木', '金', '土'] as const;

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
