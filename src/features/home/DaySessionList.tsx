import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, ChevronLeft, ChevronRight, Coins, Plus, Sparkles, Users } from 'lucide-react';
import { db } from '../../db/database';
import { normalizeCompareKey } from '../../db/normalize';
import type { SessionRecord } from '../../db/types';
import { AmountText } from '../../components/AmountText';
import { FavoriteStar } from '../../components/FavoriteStar';
import { SettingBadges } from '../../components/SettingTagSelector';
import { useDesignPref } from '../../hooks/useDesignPref';
import type { DayHallHighlight } from '../mylist/hallEvents';
import {
  calcDayCashflowSummary,
  formatMedals,
  formatTimeHM,
  formatYen,
  isLegacyGroupAdjustmentName,
  type EffectiveDayResult,
} from '../session/calculations';

interface DaySessionListProps {
  dateKey: string;
  sessions: SessionRecord[];
  effectiveDay: EffectiveDayResult | null;
  dayHighlights?: DayHallHighlight[];
  hasHalls?: boolean;
  loading?: boolean;
  onPrevDay?: () => void;
  onNextDay?: () => void;
  onSelectSession: (session: SessionRecord) => void;
  onAddPastSession: () => void;
  onOpenGroupSettlement: () => void;
  onSelectHallHighlight?: (hallId: string) => void;
  onAddDayEvent?: () => void;
}

const WEEKDAY_JA = ['日', '月', '火', '水', '木', '金', '土'];

function formatDateHeading(dateKey: string): string {
  const [y = 2026, m = 1, d = 1] = dateKey.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return `${m}月${d}日（${WEEKDAY_JA[date.getDay()] ?? ''}）`;
}

export function DaySessionList({
  dateKey,
  sessions,
  effectiveDay,
  dayHighlights = [],
  hasHalls = false,
  loading = false,
  onPrevDay,
  onNextDay,
  onSelectSession,
  onAddPastSession,
  onOpenGroupSettlement,
  onSelectHallHighlight,
  onAddDayEvent,
}: DaySessionListProps) {
  const isRefined = useDesignPref() === 'refined';
  const machines = useLiveQuery(() => db.machines.toArray(), []) ?? [];
  const favoriteLookup = useMemo(() => {
    const ids = new Set<string>();
    const names = new Set<string>();
    for (const m of machines) {
      if (!m.isFavorite) continue;
      ids.add(m.id);
      const key = normalizeCompareKey(m.name);
      if (key) names.add(key);
    }
    return { ids, names };
  }, [machines]);

  const dayTotal = effectiveDay
    ? effectiveDay.finalProfit
    : sessions.reduce((sum, s) => sum + s.netProfit, 0);
  const dayTotalInvestment = effectiveDay
    ? effectiveDay.totalInvestment
    : sessions.reduce((sum, s) => sum + s.myInvestment, 0);
  const dayTotalRecovery = effectiveDay
    ? effectiveDay.finalRecovery
    : sessions.reduce((sum, s) => sum + s.myRecovery, 0);
  const cashflow = useMemo(() => calcDayCashflowSummary(sessions), [sessions]);
  const hasDaySettlement = Boolean(effectiveDay?.daySettlement);
  const hasAnyActivity = sessions.length > 0 || hasDaySettlement;

  const dayHeader = (
    <div
      className={
        isRefined
          ? 'flex items-center justify-between gap-2 px-1 pb-2'
          : 'flex items-center justify-between gap-2 border-b border-hairline bg-panel/60 px-3 py-2'
      }
    >
      <div className="flex min-w-0 items-center gap-1">
        {onPrevDay && (
          <button
            type="button"
            onClick={onPrevDay}
            aria-label="前の日"
            className={`hit-44 flex h-8 w-7 shrink-0 items-center justify-center ${
              isRefined ? 'rounded-full' : 'rounded-[6px]'
            } text-pewter active:bg-panel-raised active:text-chalk`}
          >
            <ChevronLeft className="h-4 w-4 shrink-0" />
          </button>
        )}
        <div className="flex min-w-0 items-baseline gap-2">
          <h2 className={`shrink-0 ${isRefined ? 'text-[14px] font-bold' : 'text-[13px] font-semibold'} text-chalk`}>
            {formatDateHeading(dateKey)}
          </h2>
          {hasAnyActivity && (
            <AmountText amount={dayTotal} className="truncate text-[15px] font-bold" />
          )}
        </div>
        {onNextDay && (
          <button
            type="button"
            onClick={onNextDay}
            aria-label="次の日"
            className={`hit-44 flex h-8 w-7 shrink-0 items-center justify-center ${
              isRefined ? 'rounded-full' : 'rounded-[6px]'
            } text-pewter active:bg-panel-raised active:text-chalk`}
          >
            <ChevronRight className="h-4 w-4 shrink-0" />
          </button>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenGroupSettlement}
          className={`hit-44 inline-flex h-8 items-center gap-1 ${
            isRefined
              ? `rounded-full px-2.5 text-[11px] font-semibold ${
                  hasDaySettlement
                    ? 'bg-brass/15 text-brass'
                    : 'bg-panel text-pewter shadow-xs active:text-brass'
                }`
              : `rounded-[6px] border px-2 text-[11px] font-semibold ${
                  hasDaySettlement
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-control-border bg-obsidian text-pewter active:border-brass active:text-brass'
                }`
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>{hasDaySettlement ? 'ノリ精算済' : 'ノリ精算'}</span>
        </button>
        <button
          type="button"
          onClick={onAddPastSession}
          className={
            isRefined
              ? 'hit-44 inline-flex h-8 items-center gap-1 rounded-full bg-brass px-3 text-[12px] font-semibold text-on-brass shadow-xs active:bg-brass-pressed'
              : 'hit-44 inline-flex h-8 items-center gap-1 rounded-[6px] border border-control-border bg-obsidian px-2.5 text-[12px] font-medium text-brass active:bg-panel-raised'
          }
        >
          <Plus className="h-3.5 w-3.5" />
          追加
        </button>
      </div>
    </div>
  );

  const dayCardContent = (
    <>
      {/* 注目店舗・イベントバー（refined時は登録がある日のみ表示してノイズ削減） */}
      {(isRefined ? dayHighlights.length > 0 : dayHighlights.length > 0 || (hasHalls && onAddDayEvent)) && (
        <div
          className={`flex flex-wrap items-center justify-between gap-1.5 border-b border-hairline ${
            isRefined ? 'bg-panel-raised/30 px-3.5 py-2.5' : 'bg-panel/45 px-3 py-2'
          }`}
        >
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {dayHighlights.length > 0 ? (
              dayHighlights.map((h) => (
                <button
                  key={h.hallId}
                  type="button"
                  onClick={() => onSelectHallHighlight?.(h.hallId)}
                  className={`inline-flex max-w-full items-center gap-1 ${
                    isRefined
                      ? 'rounded-full bg-brass/12 px-2.5 py-1'
                      : 'rounded-[6px] border border-brass/40 bg-brass/12 px-2 py-1'
                  } text-left text-[11px] font-semibold text-chalk active:bg-brass/20`}
                >
                  <Sparkles className="h-3 w-3 shrink-0 text-brass" />
                  <span className="truncate">{h.hallName}</span>
                  <span className="shrink-0 text-brass">· {h.tags.slice(0, 2).join('/')}</span>
                </button>
              ))
            ) : (
              <span className="text-[11px] text-pewter/75">この日の特定日・取材予定はありません</span>
            )}
          </div>
          {hasHalls && onAddDayEvent && (
            <button
              type="button"
              onClick={onAddDayEvent}
              className={`inline-flex h-7 shrink-0 items-center gap-0.5 ${
                isRefined
                  ? 'rounded-full bg-panel-raised px-2.5 text-[10.5px] font-semibold text-pewter active:text-brass'
                  : 'rounded-[5px] border border-hairline bg-obsidian px-2 text-[10.5px] font-semibold text-pewter active:border-brass active:text-brass'
              }`}
            >
              <Plus className="h-3 w-3" />
              <span>取材/予定</span>
            </button>
          )}
        </div>
      )}

      {/* 日別サマリー帯（総投資・総回収・最大凹み・台数） */}
      {sessions.length > 0 && (
        <div
          className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-hairline ${
            isRefined ? 'bg-panel-raised/20 px-4 py-2' : 'bg-obsidian/55 px-4 py-1.5'
          } text-[11.5px] font-num`}
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span className="text-pewter">
              総投資{' '}
              <span className="font-semibold text-chalk">{formatYen(dayTotalInvestment)}</span>
              {cashflow.storedMedalInvestment > 0 && (
                <span className="ml-1 text-[10.5px] text-jade">
                  (現金{formatYen(cashflow.cashInvestment)}＋貯{formatMedals(cashflow.storedMedalInvestment)})
                </span>
              )}
            </span>
            <span className="text-pewter">
              総回収{' '}
              <span className="font-semibold text-chalk">{formatYen(dayTotalRecovery)}</span>
            </span>
            {cashflow.maxDrawdown < 0 && (
              <span className="text-pewter">
                最大凹み{' '}
                <span className="font-semibold text-crimson">
                  {formatYen(cashflow.maxDrawdown)}
                </span>
              </span>
            )}
          </div>
          <span className="text-[11px] text-pewter">{sessions.length}台</span>
        </div>
      )}

      {/* 日単位ノリ打ち精算サマリーカード */}
      {effectiveDay?.daySettlement && (
        <button
          type="button"
          onClick={onOpenGroupSettlement}
          className="flex w-full items-center justify-between gap-3 border-b border-brass/30 bg-brass/10 px-4 py-2.5 text-left active:bg-brass/15"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 shrink-0 text-brass" />
              <span className="text-[12px] font-bold text-brass">
                ノリ打ちまとめ精算（{effectiveDay.daySettlement.headcount}人）
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[11px] text-pewter font-num">
              <span className="whitespace-nowrap">
                台合計 {formatYen(effectiveDay.rawProfit, { showSign: true })}
              </span>
              <span className="whitespace-nowrap font-semibold text-chalk">
                {effectiveDay.transferAmount > 0
                  ? `精算 +${formatYen(effectiveDay.transferAmount)} 受取`
                  : effectiveDay.transferAmount < 0
                    ? `精算 ${formatYen(Math.abs(effectiveDay.transferAmount))} 支払`
                    : '精算差額なし'}
              </span>
            </div>
            {effectiveDay.daySettlement.memo && (
              <p className="mt-0.5 truncate text-[11px] text-pewter">
                {effectiveDay.daySettlement.memo}
              </p>
            )}
          </div>
          <div className="shrink-0 text-right">
            <div className="text-[10px] text-pewter">最終取り分</div>
            <AmountText amount={effectiveDay.finalProfit} className="text-[17px] font-bold" />
          </div>
        </button>
      )}

      {loading ? (
        <div className="px-4 py-7" aria-hidden="true" />
      ) : sessions.length === 0 ? (
        <div className="flex flex-col items-center gap-2.5 px-4 py-7 text-center">
          <p className="text-[13px] text-pewter">この日はまだ稼働記録がありません</p>
          <button
            type="button"
            onClick={onAddPastSession}
            className={`inline-flex h-9 items-center gap-1.5 ${
              isRefined
                ? 'rounded-full bg-brass/14 px-4 text-[12px] font-semibold text-brass active:bg-brass/20'
                : 'rounded-[7px] border border-brass/50 bg-brass/12 px-3.5 text-[12px] font-semibold text-brass active:bg-brass/20'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            この日に実戦を追加
          </button>
        </div>
      ) : (
        <ul className={`divide-y divide-hairline ${isRefined ? '' : 'border-b border-hairline'}`}>
          {sessions.map((session) => {
            const barClass =
              session.netProfit > 0
                ? 'bg-jade'
                : session.netProfit < 0
                  ? 'bg-crimson'
                  : 'bg-pewter/50';

            const isFavoriteMachine =
              (session.machineId ? favoriteLookup.ids.has(session.machineId) : false) ||
              favoriteLookup.names.has(normalizeCompareKey(session.machineName));

            return (
              <li key={session.id}>
                <button
                  type="button"
                  onClick={() => onSelectSession(session)}
                  className={`relative flex w-full items-center justify-between gap-3 py-3 text-left ${
                    isRefined
                      ? 'px-4 active:bg-panel-raised/60'
                      : 'pr-4 pl-4 active:bg-panel'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`session-accent-bar absolute inset-y-2 left-0 w-[3px] rounded-r-[2px] ${barClass}`}
                  />

                  <div className={`min-w-0 flex-1 ${isRefined ? '' : 'pl-1'}`}>
                    <div className="flex items-center gap-1.5">
                      {isFavoriteMachine && (
                        <FavoriteStar aria-label="お気に入り台" size="md" />
                      )}
                      <span className="min-w-0 truncate text-[15px] font-semibold leading-snug text-chalk">
                        {session.machineName}
                      </span>
                      <SettingBadges
                        confirmedSetting={session.confirmedSetting}
                        estimatedSetting={session.estimatedSetting}
                      />
                      {session.playStyle === 'group' && (
                        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[4px] border border-hairline bg-panel px-1.5 py-0.5 text-[10px] font-medium text-brass">
                          <Users className="h-2.5 w-2.5 shrink-0" />
                          ノリ打ち
                        </span>
                      )}
                    </div>

                    {!isLegacyGroupAdjustmentName(session) && session.hallSnapshot.name && (
                      <div className="mt-0.5 truncate text-[12px] text-pewter">
                        {session.hallSnapshot.name}
                      </div>
                    )}

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-pewter">
                      <span className="shrink-0 whitespace-nowrap font-num">
                        投資 {formatYen(session.myInvestment)}
                      </span>
                      {session.carryInMedals && session.carryInMedals > 0 ? (
                        <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap font-num text-[11px] text-brass">
                          <Coins className="h-3 w-3 shrink-0" />
                          持込 {formatMedals(session.carryInMedals)}
                        </span>
                      ) : null}
                      {session.playStyle === 'solo' &&
                        (session.carriedOutToNext &&
                        session.recoveryMedals !== null &&
                        session.recoveryMedals !== undefined &&
                        session.recoveryMedals > 0 ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-[4px] border border-brass/35 bg-brass/10 px-1.5 py-0.2 font-num text-[11px] font-medium text-brass">
                            <ArrowRight className="h-2.5 w-2.5 shrink-0" />
                            {formatMedals(session.recoveryMedals)} 台移動
                          </span>
                        ) : (
                          <span className="shrink-0 whitespace-nowrap font-num">
                            回収 {formatYen(session.myRecovery)}
                            {session.recoveryMedals !== null &&
                            session.recoveryMedals !== undefined &&
                            session.recoveryMedals > 0
                              ? `（${formatMedals(session.recoveryMedals)}）`
                              : ''}
                          </span>
                        ))}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 text-right">
                    <div>
                      <AmountText
                        amount={session.netProfit}
                        className="block text-[19px] font-bold leading-none"
                      />
                      <div className="mt-1 whitespace-nowrap font-num text-[11px] text-pewter/75">
                        {formatTimeHM(session.startedAt)}
                      </div>
                    </div>
                    {isRefined && (
                      <ChevronRight className="h-4 w-4 shrink-0 text-pewter/45" aria-hidden="true" />
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {isRefined && dayHighlights.length === 0 && hasHalls && onAddDayEvent && (
        <div className="border-t border-hairline/60 px-4 py-2 text-center">
          <button
            type="button"
            onClick={onAddDayEvent}
            className="inline-flex items-center gap-1 text-[11.5px] font-medium text-brass active:opacity-70"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>この日に取材・予定を登録</span>
          </button>
        </div>
      )}
    </>
  );

  if (isRefined) {
    return (
      <section className="mx-3 mt-3 flex-1 lg:mx-0 lg:mt-0">
        {dayHeader}
        <div className="overflow-hidden rounded-[20px] bg-panel shadow-[var(--ios-card-shadow)]">
          {dayCardContent}
        </div>
      </section>
    );
  }

  return (
    <section className="flex-1 lg:overflow-hidden lg:rounded-[10px] lg:border lg:border-hairline lg:bg-panel/35">
      {dayHeader}
      {dayCardContent}
    </section>
  );
}
