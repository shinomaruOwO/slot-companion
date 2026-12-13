import type { ConfirmedSettingTag, EstimatedSetting, SessionRecord } from '../../db/types';
import { normalizeSearchKey } from '../../db/normalize';

export interface ConfirmedSettingOption {
  value: ConfirmedSettingTag;
  label: string;
  compactLabel: string;
  rank: number;
  badgeClass: string;
  activeButtonClass: string;
  calendarClass: string;
}

export const CONFIRMED_SETTING_OPTIONS: readonly ConfirmedSettingOption[] = [
  {
    value: 'over6',
    label: '6確',
    compactLabel: '6確',
    rank: 6,
    badgeClass: 'border-[var(--tag-over6-accent)]/70 bg-[var(--tag-over6-accent)]/20 text-[var(--tag-over6-text)]',
    activeButtonClass: 'border-[var(--tag-over6-accent)] bg-[var(--tag-over6-accent)]/20 text-[var(--tag-over6-text)]',
    calendarClass: 'bg-[var(--tag-over6-accent)]/22 text-[var(--tag-over6-text)]',
  },
  {
    value: 'over5',
    label: '5以上',
    compactLabel: '5+',
    rank: 5,
    badgeClass: 'border-[var(--tag-over5-accent)]/60 bg-[var(--tag-over5-accent)]/18 text-[var(--tag-over5-text)]',
    activeButtonClass: 'border-[var(--tag-over5-accent)] bg-[var(--tag-over5-accent)]/20 text-[var(--tag-over5-text)]',
    calendarClass: 'bg-[var(--tag-over5-accent)]/20 text-[var(--tag-over5-text)]',
  },
  {
    value: 'over4',
    label: '4以上',
    compactLabel: '4+',
    rank: 4,
    badgeClass: 'border-jade/60 bg-jade/18 text-jade',
    activeButtonClass: 'border-jade bg-jade/20 text-jade',
    calendarClass: 'bg-jade/22 text-jade',
  },
  {
    value: 'over3',
    label: '3以上',
    compactLabel: '3+',
    rank: 3,
    badgeClass: 'border-[var(--tag-over3-accent)]/55 bg-[var(--tag-over3-accent)]/15 text-[var(--tag-over3-text)]',
    activeButtonClass: 'border-[var(--tag-over3-accent)] bg-[var(--tag-over3-accent)]/20 text-[var(--tag-over3-text)]',
    calendarClass: 'bg-[var(--tag-over3-accent)]/18 text-[var(--tag-over3-text)]',
  },
  {
    value: 'over2',
    label: '2以上',
    compactLabel: '2+',
    rank: 2,
    badgeClass: 'border-pewter/50 bg-pewter/15 text-chalk',
    activeButtonClass: 'border-pewter bg-pewter/25 text-chalk',
    calendarClass: 'bg-pewter/25 text-chalk',
  },
] as const;

export const ESTIMATED_SETTING_OPTIONS: readonly {
  value: EstimatedSetting;
  label: string;
  compactLabel: string;
  shortLabel: string;
}[] = [
  { value: 6, label: '推定6', compactLabel: '推6', shortLabel: '6' },
  { value: 5, label: '推定5', compactLabel: '推5', shortLabel: '5' },
  { value: 4, label: '推定4', compactLabel: '推4', shortLabel: '4' },
  { value: 3, label: '推定3', compactLabel: '推3', shortLabel: '3' },
  { value: 2, label: '推定2', compactLabel: '推2', shortLabel: '2' },
  { value: 1, label: '推定1', compactLabel: '推1', shortLabel: '1' },
] as const;

const CONFIRMED_MAP = new Map<ConfirmedSettingTag, ConfirmedSettingOption>(
  CONFIRMED_SETTING_OPTIONS.map((o) => [o.value, o])
);

export function getConfirmedSettingOption(
  tag: ConfirmedSettingTag | null | undefined
): ConfirmedSettingOption | null {
  if (!tag) return null;
  return CONFIRMED_MAP.get(tag) ?? null;
}

export function formatConfirmedSettingLabel(tag: ConfirmedSettingTag | null | undefined): string {
  return getConfirmedSettingOption(tag)?.label ?? '';
}

export function formatEstimatedSettingLabel(
  est: EstimatedSetting | null | undefined
): string {
  if (!est) return '';
  return `推定${est}`;
}

export interface DaySettingBadge {
  compactLabel: string;
  title: string;
  calendarClass: string;
}

/**
 * 1日の複数台からカレンダーセルに表示する代表設定バッジを選出する。
 * 確定系がある場合は最高ランクの確定系を優先、無ければ最高推定設定を表示。
 */
export function pickBestDaySettingBadge(sessions: SessionRecord[]): DaySettingBadge | null {
  let bestConfirmed: ConfirmedSettingOption | null = null;
  let bestEstimated: EstimatedSetting | null = null;

  for (const s of sessions) {
    const c = getConfirmedSettingOption(s.confirmedSetting);
    if (c && (!bestConfirmed || c.rank > bestConfirmed.rank)) {
      bestConfirmed = c;
    }
    if (s.estimatedSetting && (!bestEstimated || s.estimatedSetting > bestEstimated)) {
      bestEstimated = s.estimatedSetting;
    }
  }

  if (bestConfirmed) {
    return {
      compactLabel: bestConfirmed.compactLabel,
      title: `設定${bestConfirmed.label}`,
      calendarClass: bestConfirmed.calendarClass,
    };
  }

  if (bestEstimated !== null) {
    return {
      compactLabel: `推${bestEstimated}`,
      title: `推定設定${bestEstimated}`,
      calendarClass:
        bestEstimated >= 4
          ? 'bg-jade/18 text-jade'
          : 'bg-pewter/20 text-pewter',
    };
  }

  return null;
}

export function matchesSettingSearchQuery(session: SessionRecord, query: string): boolean {
  const q = normalizeSearchKey(query);
  if (!q) return false;
  const confirmed = formatConfirmedSettingLabel(session.confirmedSetting);
  const estimated = formatEstimatedSettingLabel(session.estimatedSetting);
  if (
    confirmed &&
    (normalizeSearchKey(confirmed).includes(q) || normalizeSearchKey(`設定${confirmed}`).includes(q))
  ) {
    return true;
  }
  if (
    estimated &&
    (normalizeSearchKey(estimated).includes(q) ||
      normalizeSearchKey(`設定${session.estimatedSetting}`).includes(q))
  ) {
    return true;
  }
  return false;
}
