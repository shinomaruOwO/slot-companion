const WEEKDAYS_SHORT = ['日', '月', '火', '水', '木', '金', '土'] as const;

export function parseLocalDate(dateKey: string): Date {
  const [y = 2026, m = 1, d = 1] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatDateHeading(dateKey: string): { label: string; weekdayIndex: number } {
  const dt = parseLocalDate(dateKey);
  const wd = dt.getDay();
  return {
    label: `${dt.getMonth() + 1}/${dt.getDate()}（${WEEKDAYS_SHORT[wd] ?? ''}）`,
    weekdayIndex: wd,
  };
}

export function diffDaysFromToday(dateKey: string, todayDateKey: string): number {
  const target = parseLocalDate(dateKey);
  const today = parseLocalDate(todayDateKey);
  target.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function weekdayTextClass(weekdayIndex: number): string {
  if (weekdayIndex === 0) return 'text-crimson/90';
  if (weekdayIndex === 6) return 'text-saturday';
  return 'text-chalk';
}

export function formatHallEventDisplayTitle(media: string | undefined, title: string): string {
  const cleanMedia = (media ?? '').trim();
  const cleanTitle = title.trim();
  if (!cleanMedia) return cleanTitle;
  if (cleanTitle.startsWith(cleanMedia)) return cleanTitle;
  // 「スロパチステーション：スロパチ来店 for 埼玉」のような部分重複を抑止
  if (cleanMedia.startsWith('スロパチ') && cleanTitle.startsWith('スロパチ')) {
    return cleanTitle;
  }
  if (cleanMedia.startsWith('セブンズ') && cleanTitle.startsWith('セブンズ')) {
    return cleanTitle;
  }
  return `${cleanMedia}：${cleanTitle}`;
}
