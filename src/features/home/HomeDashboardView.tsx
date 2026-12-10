import { useMemo } from 'react';
import { Plus, Users } from 'lucide-react';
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

type BoardTile =
  | { kind: 'session'; key: string; sortKey: number; session: SessionRecord }
  | { kind: 'settlement'; key: string; sortKey: number; day: EffectiveDayResult };

export function HomeDashboardView({
  monthIndex,
  isCurrentMonth,
  summary,
  effectiveDays,
  onSelectSession,
  onAddPastSession,
  onOpenGroupSettlement,
}: HomeDashboardViewProps) {
  // 1台ごとのタイル（新しい順）。ノリ精算は日単位のタイルとして同日の先頭に表示
  const tiles = useMemo(() => {
    const list: BoardTile[] = [];
    for (const day of effectiveDays) {
      const dayBase = new Date(`${day.dateKey}T00:00:00`).getTime();
      for (const s of day.playSessions) {
        list.push({ kind: 'session', key: s.id, sortKey: s.startedAt, session: s });
      }
      if (day.daySettlement) {
        list.push({
          kind: 'settlement',
          key: `settle-${day.dateKey}`,
          sortKey: day.playSessions.length > 0
            ? Math.max(...day.playSessions.map((s) => s.startedAt)) + 1
            : dayBase,
          day,
        });
      }
    }
    return list.sort((a, b) => b.sortKey - a.sortKey);
  }, [effectiveDays]);

  const listHeading = isCurrentMonth ? '今月の実戦' : `${monthIndex + 1}月の実戦`;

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

      {tiles.length === 0 ? (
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
        <div className="grid grid-cols-2 gap-2.5">
          {tiles.map((tile) => {
            if (tile.kind === 'settlement') {
              const { day } = tile;
              const { label, weekdayIndex } = formatShortDate(day.dateKey);
              return (
                <button
                  key={tile.key}
                  type="button"
                  onClick={() => onOpenGroupSettlement(day.dateKey)}
                  className="flex min-h-[112px] flex-col justify-between rounded-[12px] border border-brass/40 bg-brass/10 p-3 text-left active:bg-brass/15"
                >
                  <div>
                    <div
                      className={`font-num text-[11px] font-semibold ${
                        weekdayIndex === 0
                          ? 'text-crimson/90'
                          : weekdayIndex === 6
                            ? 'text-[#6c9bd2]'
                            : 'text-pewter'
                      }`}
                    >
                      {label}
                    </div>
                    <div className="mt-1 flex items-center gap-1 text-[12.5px] font-bold text-brass">
                      <Users className="h-3.5 w-3.5 shrink-0" />
                      <span>ノリ精算（{day.daySettlement?.headcount}人）</span>
                    </div>
                    <div className="mt-0.5 font-num text-[10.5px] text-pewter">
                      {day.transferAmount > 0
                        ? `受取 ${formatYen(day.transferAmount)}`
                        : day.transferAmount < 0
                          ? `支払 ${formatYen(Math.abs(day.transferAmount))}`
                          : '差額なし'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-pewter">日の最終取り分</div>
                    <AmountText amount={day.finalProfit} className="text-[20px] font-bold" />
                  </div>
                </button>
              );
            }

            const s = tile.session;
            const { label, weekdayIndex } = formatShortDate(s.dateKey);
            const accent =
              s.netProfit > 0 ? 'bg-jade' : s.netProfit < 0 ? 'bg-crimson' : 'bg-pewter/50';

            return (
              <button
                key={tile.key}
                type="button"
                onClick={() => onSelectSession(s)}
                className="relative flex min-h-[112px] flex-col justify-between overflow-hidden rounded-[12px] border border-hairline bg-panel p-3 pt-3.5 text-left active:bg-panel-raised"
              >
                <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-[3px] ${accent}`} />

                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`font-num text-[11px] font-semibold ${
                        weekdayIndex === 0
                          ? 'text-crimson/90'
                          : weekdayIndex === 6
                            ? 'text-[#6c9bd2]'
                            : 'text-pewter'
                      }`}
                    >
                      {label}
                    </span>
                    <span className="font-num text-[10px] text-pewter/70">
                      {formatTimeHM(s.startedAt)}
                    </span>
                  </div>

                  <div className="mt-1 line-clamp-2 text-[13px] font-semibold leading-snug text-chalk">
                    {s.machineName}
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <SettingBadges
                      confirmedSetting={s.confirmedSetting}
                      estimatedSetting={s.estimatedSetting}
                    />
                    {s.playStyle === 'group' && (
                      <span className="inline-flex items-center gap-0.5 rounded-[4px] border border-hairline bg-obsidian px-1 py-0.5 text-[9.5px] font-medium text-brass">
                        <Users className="h-2.5 w-2.5" />
                        ノリ
                      </span>
                    )}
                  </div>

                  {!isLegacyGroupAdjustmentName(s) && s.hallSnapshot.name && (
                    <div className="mt-1 truncate text-[10.5px] text-pewter">
                      {s.hallSnapshot.name}
                    </div>
                  )}
                </div>

                <div className="mt-2">
                  <AmountText amount={s.netProfit} className="block text-[21px] font-bold leading-none" />
                  <div className="mt-1 font-num text-[10px] text-pewter">
                    投資 {formatYen(s.myInvestment)}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
