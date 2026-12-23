import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import {
  formatCompactCalendarYen,
  getMonthPrefix,
} from '../features/session/calculations';
import {
  formatMonthKey,
  getMonthlyStatusByYear,
  normalizeMonthRange,
  parseMonthKey,
  type ProfitBasis,
} from '../features/analytics/analytics';
import type { DayGroupSettlement, SessionRecord } from '../db/types';
import { useTodayDate } from '../hooks/useTodayDate';

interface MonthPickerSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  selectedMonthKey: string; // YYYY-MM
  rangeHighlight?: { startKey: string; endKey: string } | null;
  sessions: SessionRecord[];
  settlements: DayGroupSettlement[];
  basis?: ProfitBasis;
  onSelectMonth: (monthKey: string) => void;
}

export function MonthPickerSheet({
  open,
  onClose,
  title = '年月を選択',
  subtitle = 'タップした月へ移動します',
  selectedMonthKey,
  rangeHighlight = null,
  sessions,
  settlements,
  basis = 'settled',
  onSelectMonth,
}: MonthPickerSheetProps) {
  const { today: now } = useTodayDate();
  const currentMonthKey = getMonthPrefix(now.getFullYear(), now.getMonth());
  const initialYear = parseMonthKey(selectedMonthKey).year;

  const [pickerYear, setPickerYear] = useState(initialYear);

  useEffect(() => {
    if (open) {
      setPickerYear(parseMonthKey(selectedMonthKey).year);
    }
  }, [open, selectedMonthKey]);

  const monthStatuses = useMemo(
    () => getMonthlyStatusByYear(sessions, settlements, pickerYear, basis),
    [sessions, settlements, pickerYear, basis]
  );

  const normalizedRange = useMemo(() => {
    if (!rangeHighlight) return null;
    return normalizeMonthRange(rangeHighlight.startKey, rangeHighlight.endKey);
  }, [rangeHighlight]);

  const minYear = useMemo(() => {
    let earliest = 2020;
    for (const s of sessions) {
      const y = Number.parseInt(s.dateKey.slice(0, 4), 10);
      if (Number.isFinite(y) && y > 1990 && y < earliest) earliest = y;
    }
    return earliest;
  }, [sessions]);
  const maxYear = now.getFullYear() + 1;

  return (
    <BottomSheet open={open} onClose={onClose} title={title} subtitle={subtitle}>
      <div className="space-y-4">
        {/* 年ナビ */}
        <div className="flex items-center justify-between rounded-[10px] border border-hairline bg-obsidian px-2 py-1.5">
          <button
            type="button"
            disabled={pickerYear <= minYear}
            onClick={() => setPickerYear((y) => y - 1)}
            aria-label="前年"
            className="flex h-9 w-10 items-center justify-center rounded-[7px] text-pewter active:bg-panel-raised active:text-chalk disabled:opacity-35"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-2">
            <span className="font-num text-[20px] font-bold text-chalk">{pickerYear}年</span>
            {pickerYear !== now.getFullYear() && (
              <button
                type="button"
                onClick={() => setPickerYear(now.getFullYear())}
                className="hit-44 h-9 rounded-[8px] border border-hairline bg-panel px-3 text-[12px] font-medium text-brass active:bg-panel-raised"
              >
                今年
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={pickerYear >= maxYear}
            onClick={() => setPickerYear((y) => y + 1)}
            aria-label="翌年"
            className="flex h-9 w-10 items-center justify-center rounded-[7px] text-pewter active:bg-panel-raised active:text-chalk disabled:opacity-35"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {/* 12ヶ月グリッド */}
        <div className="grid grid-cols-3 gap-2">
          {monthStatuses.map((st) => {
            const isSelected = st.monthKey === selectedMonthKey;
            const isCurrent = st.monthKey === currentMonthKey;
            const inRange =
              normalizedRange !== null &&
              st.monthKey >= normalizedRange[0] &&
              st.monthKey <= normalizedRange[1];

            const profitColor =
              st.activeDays === 0
                ? 'text-pewter/50'
                : st.profit > 0
                  ? 'text-jade'
                  : st.profit < 0
                    ? 'text-crimson'
                    : 'text-pewter';

            const dotColor =
              st.activeDays === 0
                ? null
                : st.profit > 0
                  ? 'bg-jade'
                  : st.profit < 0
                    ? 'bg-crimson'
                    : 'bg-pewter';

            return (
              <button
                key={st.monthKey}
                type="button"
                onClick={() => {
                  onSelectMonth(st.monthKey);
                  onClose();
                }}
                className={`relative flex flex-col items-center justify-center rounded-[10px] border px-2 py-3 transition-colors ${
                  isSelected
                    ? 'border-brass bg-brass/18 text-chalk'
                    : inRange
                      ? 'border-brass/45 bg-brass/8 text-chalk'
                      : st.activeDays > 0
                        ? 'border-hairline bg-obsidian text-chalk active:bg-panel-raised'
                        : 'border-hairline/50 bg-obsidian/55 text-pewter active:bg-panel-raised'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className={`font-num text-[16px] font-bold ${
                      isSelected ? 'text-brass' : isCurrent ? 'text-chalk' : ''
                    }`}
                  >
                    {st.month}月
                  </span>
                  {dotColor && (
                    <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} aria-hidden="true" />
                  )}
                </div>

                <div className={`mt-1 font-num text-[11px] font-semibold ${profitColor}`}>
                  {st.activeDays > 0 ? formatCompactCalendarYen(st.profit) : '稼働なし'}
                </div>

                {isCurrent && (
                  <span className="absolute top-1.5 right-1.5 rounded-[4px] bg-brass/20 px-1 text-[9px] font-bold text-brass">
                    今月
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* 今月へワンタップ */}
        <div className="flex items-center justify-between border-t border-hairline pt-3">
          <span className="inline-flex items-center gap-2.5 text-[11px] text-pewter">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-jade" aria-hidden="true" />
              プラス
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-crimson" aria-hidden="true" />
              マイナス
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              onSelectMonth(formatMonthKey(now.getFullYear(), now.getMonth() + 1));
              onClose();
            }}
            className="h-9 rounded-[8px] border border-brass/50 bg-brass/12 px-3 text-[12px] font-semibold text-brass active:bg-brass/20"
          >
            今月（{now.getMonth() + 1}月）へ
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
