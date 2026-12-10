import { useMemo } from 'react';
import { ChevronRight, Plus, Users } from 'lucide-react';
import type { SessionRecord } from '../../db/types';
import { AmountText } from '../../components/AmountText';
import { SettingBadges } from '../../components/SettingTagSelector';
import {
  formatTimeHM,
  formatYen,
  isLegacyGroupAdjustmentName,
  type EffectiveDayResult,
  type MonthSummary,
} from '../session/calculations';

interface HomeDashboardViewProps {
  monthIndex: number;
  isCurrentMonth: boolean;
  summary: MonthSummary;
  effectiveDays: EffectiveDayResult[];
  onSelectSession: (session: SessionRecord) => void;
  onAddPastSession: (dateKey?: string) => void;
  onOpenGroupSettlement: (dateKey: string) => void;
}

const WEEKDAYS_SHORT = ['日', '月', '火', '水', '木', '金', '土'] as const;

function formatShortDate(dateKey: string): { label: string; weekdayIndex: number } {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  const wd = dt.getDay();
  return { label: `${m}/${d}（${WEEKDAYS_SHORT[wd]}）`, weekdayIndex: wd };
}

function weekdayClass(weekdayIndex: number): string {
  return weekdayIndex === 0
    ? 'text-crimson/90'
    : weekdayIndex === 6
      ? 'text-[#6c9bd2]'
      : 'text-pewter';
}

/**
 * 通常日の台タイルは連続する日をまとめて1つのグリッドに並べ、
 * ノリ精算のある日だけ「見出し帯＋その日の台」のブロックとして区切る。
 */
type Segment =
  | { kind: 'plain'; key: string; sessions: SessionRecord[] }
  | { kind: 'settled'; key: string; day: EffectiveDayResult; sessions: SessionRecord[] };

export function HomeDashboardView({
  monthIndex,
  isCurrentMonth,
  summary,
  effectiveDays,
  onSelectSession,
  onAddPastSession,
  onOpenGroupSettlement,
}: HomeDashboardViewProps) {
  const segments = useMemo(() => {
    const daysDesc = [...effectiveDays].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
    const list: Segment[] = [];
    for (const day of daysDesc) {
      const sessions = [...day.playSessions].sort((a, b) => b.startedAt - a.startedAt);
      if (day.daySettlement) {
        list.push({ kind: 'settled', key: `settled-${day.dateKey}`, day, sessions });
        continue;
      }
      const last = list[list.length - 1];
      if (last && last.kind === 'plain') {
        last.sessions.push(...sessions);
      } else if (sessions.length > 0) {
        list.push({ kind: 'plain', key: `plain-${day.dateKey}`, sessions: [...sessions] });
      }
    }
    return list;
  }, [effectiveDays]);

  const listHeading = isCurrentMonth ? '今月の実戦' : `${monthIndex + 1}月の実戦`;

  const renderTile = (s: SessionRecord, grouped: boolean) => {
    const { label, weekdayIndex } = formatShortDate(s.dateKey);
    const accent =
      s.netProfit > 0 ? 'bg-jade' : s.netProfit < 0 ? 'bg-crimson' : 'bg-pewter/50';

    return (
      <button
        key={s.id}
        type="button"
        onClick={() => onSelectSession(s)}
        className="relative flex min-h-[112px] flex-col justify-between overflow-hidden rounded-[12px] border border-hairline bg-panel p-3 pt-3.5 text-left active:bg-panel-raised"
      >
        <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-[3px] ${accent}`} />

        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className={`font-num text-[11px] font-semibold ${weekdayClass(weekdayIndex)}`}>
              {grouped ? formatTimeHM(s.startedAt) : label}
            </span>
            {!grouped && (
              <span className="font-num text-[10px] text-pewter/70">
                {formatTimeHM(s.startedAt)}
              </span>
            )}
          </div>

          <div className="mt-1 line-clamp-2 text-[13px] font-semibold leading-snug text-chalk">
            {s.machineName}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-1">
            <SettingBadges
              confirmedSetting={s.confirmedSetting}
              estimatedSetting={s.estimatedSetting}
            />
          </div>

          {!isLegacyGroupAdjustmentName(s) && s.hallSnapshot.name && (
            <div className="mt-1 truncate text-[10.5px] text-pewter">{s.hallSnapshot.name}</div>
          )}
        </div>

        <div className="mt-2">
          <AmountText
            amount={s.netProfit}
            className="block text-[21px] font-bold leading-none"
          />
          <div className="mt-1 font-num text-[10px] text-pewter">
            投資 {formatYen(s.myInvestment)}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-2.5 px-3.5 pt-3 pb-4">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-baseline gap-2">
          <h2 className="text-[13px] font-semibold text-chalk">{listHeading}</h2>
          <span className="font-num text-[11px] text-pewter">
            新しい順 · {summary.activeDays}日 / {summary.count}台
          </span>
        </div>
        <button
          type="button"
          onClick={() => onAddPastSession()}
          className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-hairline bg-panel px-2.5 text-[11.5px] font-semibold text-brass active:bg-panel-raised"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>実戦を追加</span>
        </button>
      </div>

      {segments.length === 0 ? (
        <div className="rounded-[12px] border border-hairline bg-panel px-4 py-8 text-center">
          <p className="text-[13px] text-pewter">この月の実戦記録はまだありません</p>
          <button
            type="button"
            onClick={() => onAddPastSession()}
            className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-brass/40 bg-brass/12 px-3.5 text-[12.5px] font-semibold text-brass active:bg-brass/20"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>過去の実戦を追加する</span>
          </button>
        </div>
      ) : (
        segments.map((seg) => {
          if (seg.kind === 'plain') {
            return (
              <div key={seg.key} className="grid grid-cols-2 gap-2.5">
                {seg.sessions.map((s) => renderTile(s, false))}
              </div>
            );
          }

          // ノリ精算日：日付と精算結果を1行の帯にまとめ、その日の台を枠内に収める
          const { day } = seg;
          const { label, weekdayIndex } = formatShortDate(day.dateKey);
          const transferText =
            day.transferAmount > 0
              ? `受取 ${formatYen(day.transferAmount)}`
              : day.transferAmount < 0
                ? `支払 ${formatYen(Math.abs(day.transferAmount))}`
                : '差額なし';

          return (
            <section
              key={seg.key}
              className="overflow-hidden rounded-[14px] border border-brass/45 bg-brass/6"
            >
              <button
                type="button"
                onClick={() => onOpenGroupSettlement(day.dateKey)}
                className="flex w-full items-center justify-between gap-2 border-b border-brass/30 bg-brass/12 px-3 py-2 text-left active:bg-brass/20"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 shrink-0 text-brass" />
                  <span className={`font-num text-[12px] font-bold ${weekdayClass(weekdayIndex)}`}>
                    {label}
                  </span>
                  <span className="truncate text-[11px] font-semibold text-brass">
                    ノリ{day.daySettlement?.headcount}人 · {transferText}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <span className="text-[10px] text-pewter">取り分</span>
                  <AmountText amount={day.finalProfit} className="text-[15px] font-bold" />
                  <ChevronRight className="h-3.5 w-3.5 text-brass/70" />
                </div>
              </button>

              {seg.sessions.length > 0 && (
                <div className="grid grid-cols-2 gap-2 p-2">
                  {seg.sessions.map((s) => renderTile(s, true))}
                </div>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}
