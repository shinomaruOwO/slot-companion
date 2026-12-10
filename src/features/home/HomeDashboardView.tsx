import { useMemo } from 'react';
import { Plus, Users } from 'lucide-react';
import type { SessionRecord } from '../../db/types';
import { AmountText } from '../../components/AmountText';
import { SettingBadges } from '../../components/SettingTagSelector';
import {
  formatCompactCalendarYen,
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

function formatDayHeadingJa(dateKey: string): { label: string; weekdayIndex: number } {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  const wd = dt.getDay();
  return {
    label: `${m}月${d}日（${WEEKDAYS_SHORT[wd]}）`,
    weekdayIndex: wd,
  };
}

export function HomeDashboardView({
  monthIndex,
  isCurrentMonth,
  summary,
  effectiveDays,
  onSelectSession,
  onAddPastSession,
  onOpenGroupSettlement,
}: HomeDashboardViewProps) {
  // 回収率と投資/回収比率バー
  const returnRate =
    summary.totalInvestment > 0
      ? Math.round((summary.totalRecovery / summary.totalInvestment) * 100)
      : null;

  const barTotal = summary.totalInvestment + summary.totalRecovery;
  const invRatio =
    barTotal > 0 ? Math.max(4, Math.round((summary.totalInvestment / barTotal) * 100)) : 50;
  const recRatio = barTotal > 0 ? Math.max(4, 100 - invRatio) : 50;

  // 今月の連勝/連敗（最新稼働日から遡る）、最高勝ち日、および最新順の日別リスト
  const { streakType, streakCount, bestDay, activeDays, latestFirstDays } = useMemo(() => {
    const asc = [...effectiveDays].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    let sType: 'win' | 'loss' | null = null;
    let sCount = 0;
    for (let i = asc.length - 1; i >= 0; i -= 1) {
      const p = asc[i].finalProfit;
      if (p === 0) break;
      const t = p > 0 ? 'win' : 'loss';
      if (sType === null) {
        sType = t;
        sCount = 1;
      } else if (sType === t) {
        sCount += 1;
      } else {
        break;
      }
    }

    let best: { dateKey: string; profit: number; machine: string } | null = null;
    for (const d of asc) {
      if (d.finalProfit <= 0) continue;
      if (!best || d.finalProfit > best.profit) {
        const topSession = [...d.playSessions].sort((a, b) => b.netProfit - a.netProfit)[0];
        best = {
          dateKey: d.dateKey,
          profit: d.finalProfit,
          machine: topSession?.machineName ?? 'ノリ打ち精算',
        };
      }
    }

    const desc = [...asc].reverse();
    return {
      streakType: sType,
      streakCount: sCount,
      bestDay: best,
      activeDays: asc.length,
      latestFirstDays: desc,
    };
  }, [effectiveDays]);

  const summaryHeading = isCurrentMonth ? '今月の合計収支' : `${monthIndex + 1}月の合計収支`;
  const listHeading = isCurrentMonth ? '今月の実戦履歴' : `${monthIndex + 1}月の実戦履歴`;

  const bestDayShortDate = bestDay
    ? (() => {
        const [, m, d] = bestDay.dateKey.split('-').map(Number);
        return `${m}/${d}`;
      })()
    : '';

  return (
    <div className="space-y-3 px-3.5 pt-3 pb-4">
      {/* 1. 月収支ヒーローカード */}
      <section className="space-y-2 rounded-[12px] border border-hairline bg-panel p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-pewter">{summaryHeading}</span>
          {returnRate !== null && (
            <span
              className={`rounded-full px-2 py-0.5 font-num text-[10.5px] font-bold ${
                returnRate >= 100
                  ? 'bg-jade/15 text-jade'
                  : 'bg-crimson/15 text-crimson'
              }`}
            >
              回収率 {returnRate}%
            </span>
          )}
        </div>

        <AmountText
          amount={summary.totalProfit}
          className="block text-[32px] font-bold leading-none tracking-tight"
        />

        {/* 投資 vs 回収 比率バー */}
        <div className="space-y-1.5 pt-0.5">
          <div className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full bg-panel-raised">
            {barTotal > 0 ? (
              <>
                <div
                  className="h-full rounded-full bg-pewter/55 transition-all"
                  style={{ width: `${invRatio}%` }}
                />
                <div
                  className={`h-full rounded-full transition-all ${
                    summary.totalProfit >= 0 ? 'bg-jade' : 'bg-crimson'
                  }`}
                  style={{ width: `${recRatio}%` }}
                />
              </>
            ) : (
              <div className="h-full w-full rounded-full bg-hairline/70" />
            )}
          </div>
          <div className="flex items-center justify-between font-num text-[11px] text-pewter">
            <span>
              総投資{' '}
              <strong className="font-semibold text-chalk">
                {formatYen(summary.totalInvestment)}
              </strong>
            </span>
            <span>
              総回収{' '}
              <strong className="font-semibold text-chalk">
                {formatYen(summary.totalRecovery)}
              </strong>
            </span>
          </div>
        </div>
      </section>

      {/* 2. 2列ミニKPIカード */}
      <section className="grid grid-cols-2 gap-2.5">
        <div className="rounded-[12px] border border-hairline bg-panel px-3.5 py-2.5">
          <div className="text-[10.5px] font-medium text-pewter">勝率 / 連続</div>
          <div className="mt-0.5 font-num text-[22px] font-bold leading-tight text-chalk">
            {summary.count > 0 ? `${summary.winRate}%` : '—'}
          </div>
          <div className="mt-0.5 truncate font-num text-[10.5px] text-pewter">
            {streakCount >= 2 ? (
              <span
                className={
                  streakType === 'win' ? 'font-semibold text-jade' : 'font-semibold text-crimson'
                }
              >
                {streakCount}連{streakType === 'win' ? '勝' : '敗'}中 ·{' '}
              </span>
            ) : null}
            {summary.count > 0
              ? `${summary.wins}勝${summary.losses}敗${summary.draws > 0 ? `${summary.draws}分` : ''}`
              : '実戦 0件'}
          </div>
        </div>

        <div className="rounded-[12px] border border-hairline bg-panel px-3.5 py-2.5">
          <div className="text-[10.5px] font-medium text-pewter">
            {isCurrentMonth ? '今月の最高勝ち' : `${monthIndex + 1}月の最高勝ち`}
          </div>
          {bestDay ? (
            <>
              <div className="mt-0.5 font-num text-[22px] font-bold leading-tight text-jade">
                {formatCompactCalendarYen(bestDay.profit)}
              </div>
              <div className="mt-0.5 truncate text-[10.5px] text-pewter">
                {bestDayShortDate} {bestDay.machine}
              </div>
            </>
          ) : (
            <>
              <div className="mt-0.5 font-num text-[22px] font-bold leading-tight text-pewter">
                —
              </div>
              <div className="mt-0.5 font-num text-[10.5px] text-pewter">稼働 {activeDays}日</div>
            </>
          )}
        </div>
      </section>

      {/* 3. その月の実戦履歴（最新順） */}
      <section className="space-y-2.5 pt-0.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-baseline gap-2">
            <h2 className="text-[13px] font-semibold text-chalk">{listHeading}</h2>
            <span className="font-num text-[11px] text-pewter">
              最新順 · {activeDays}日 / {summary.count}台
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

        {latestFirstDays.length === 0 ? (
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
          <div className="space-y-2.5">
            {latestFirstDays.map((day) => {
              const { label: dayLabel, weekdayIndex } = formatDayHeadingJa(day.dateKey);
              const sessionsLatestFirst = [...day.playSessions].sort(
                (a, b) => b.startedAt - a.startedAt
              );
              const hasDaySettlement = Boolean(day.daySettlement);
              const showDayTotalInHeader = sessionsLatestFirst.length >= 2 || hasDaySettlement;

              return (
                <div
                  key={day.dateKey}
                  className="overflow-hidden rounded-[12px] border border-hairline bg-panel"
                >
                  {/* 稼働日サブヘッダー */}
                  <div className="flex items-center justify-between gap-2 border-b border-hairline bg-obsidian/45 px-3.5 py-2">
                    <div className="flex min-w-0 items-baseline gap-2">
                      <span
                        className={`shrink-0 text-[12.5px] font-semibold ${
                          weekdayIndex === 0
                            ? 'text-crimson/90'
                            : weekdayIndex === 6
                              ? 'text-[#6c9bd2]'
                              : 'text-chalk'
                        }`}
                      >
                        {dayLabel}
                      </span>
                      {showDayTotalInHeader && (
                        <span className="truncate text-[11px] text-pewter">
                          日計{' '}
                          <AmountText
                            amount={day.finalProfit}
                            className="text-[13px] font-bold"
                          />
                        </span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenGroupSettlement(day.dateKey)}
                        className={`inline-flex h-6 items-center gap-1 rounded-[5px] border px-1.5 text-[10.5px] font-semibold ${
                          hasDaySettlement
                            ? 'border-brass bg-brass/15 text-brass'
                            : 'border-hairline bg-panel text-pewter active:border-brass active:text-brass'
                        }`}
                      >
                        <Users className="h-3 w-3" />
                        <span>{hasDaySettlement ? 'ノリ精算済' : 'ノリ精算'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddPastSession(day.dateKey)}
                        aria-label={`${dayLabel}に実戦を追加`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-[5px] border border-hairline bg-panel text-brass active:bg-panel-raised"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {/* 日単位ノリ打ち精算サマリー */}
                  {day.daySettlement && (
                    <button
                      type="button"
                      onClick={() => onOpenGroupSettlement(day.dateKey)}
                      className="flex w-full items-center justify-between gap-3 border-b border-brass/25 bg-brass/10 px-3.5 py-2 text-left active:bg-brass/15"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 shrink-0 text-brass" />
                          <span className="text-[11.5px] font-bold text-brass">
                            ノリ打ちまとめ精算（{day.daySettlement.headcount}人）
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 font-num text-[11px] text-pewter">
                          <span>台合計 {formatYen(day.rawProfit, { showSign: true })}</span>
                          <span className="font-semibold text-chalk">
                            {day.transferAmount > 0
                              ? `精算 +${formatYen(day.transferAmount)} 受取`
                              : day.transferAmount < 0
                                ? `精算 ${formatYen(Math.abs(day.transferAmount))} 支払`
                                : '精算差額なし'}
                          </span>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-[10px] text-pewter">最終取り分</div>
                        <AmountText amount={day.finalProfit} className="text-[15px] font-bold" />
                      </div>
                    </button>
                  )}

                  {/* その日の実戦リスト（最新順） */}
                  {sessionsLatestFirst.length > 0 && (
                    <ul className="divide-y divide-hairline">
                      {sessionsLatestFirst.map((session) => {
                        const barClass =
                          session.netProfit > 0
                            ? 'bg-jade'
                            : session.netProfit < 0
                              ? 'bg-crimson'
                              : 'bg-pewter/50';

                        return (
                          <li key={session.id}>
                            <button
                              type="button"
                              onClick={() => onSelectSession(session)}
                              className="relative flex w-full items-center justify-between gap-3 py-2.5 pr-3.5 pl-3.5 text-left active:bg-obsidian/55"
                            >
                              <span
                                aria-hidden="true"
                                className={`absolute inset-y-2 left-0 w-[3px] rounded-r-[2px] ${barClass}`}
                              />

                              <div className="min-w-0 flex-1 pl-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[14px] font-semibold leading-snug text-chalk">
                                    {session.machineName}
                                  </span>
                                  <SettingBadges
                                    confirmedSetting={session.confirmedSetting}
                                    estimatedSetting={session.estimatedSetting}
                                  />
                                  {session.playStyle === 'group' && (
                                    <span className="inline-flex shrink-0 items-center gap-1 rounded-[4px] border border-hairline bg-obsidian px-1.5 py-0.5 text-[10px] font-medium text-brass">
                                      <Users className="h-2.5 w-2.5" />
                                      ノリ打ち
                                    </span>
                                  )}
                                </div>

                                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-pewter">
                                  {!isLegacyGroupAdjustmentName(session) &&
                                    session.hallSnapshot.name && (
                                      <span className="truncate">{session.hallSnapshot.name}</span>
                                    )}
                                  <span className="font-num">
                                    投資 {formatYen(session.myInvestment)}
                                  </span>
                                  {session.playStyle === 'solo' && (
                                    <span className="font-num">
                                      回収 {formatYen(session.myRecovery)}
                                    </span>
                                  )}
                                  <span className="font-num text-pewter/70">
                                    {formatTimeHM(session.startedAt)}
                                  </span>
                                </div>

                                {session.memo && (
                                  <p className="mt-0.5 truncate text-[11px] text-brass/85">
                                    {session.memo}
                                  </p>
                                )}
                              </div>

                              <div className="shrink-0 text-right">
                                <AmountText
                                  amount={session.netProfit}
                                  className="text-[19px] font-bold"
                                />
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
