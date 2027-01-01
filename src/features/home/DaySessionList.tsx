import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Flame,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { db } from '../../db/database';
import { normalizeCompareKey } from '../../db/normalize';
import type { SessionRecord } from '../../db/types';
import { AmountText } from '../../components/AmountText';
import { FavoriteStar } from '../../components/FavoriteStar';
import { SessionPhotoBadge } from '../../components/SessionPhotoBadge';
import { SettingBadges } from '../../components/SettingTagSelector';
import { detectStrongMediaKind, type DayHallHighlight } from '../mylist/hallEvents';
import {
  buildMachineTierMapFromMachines,
  resolveMachineTier,
  TIER_META_BY_RANK,
} from '../mylist/tierMeta';
import {
  calcDayCashflowSummary,
  calcSessionEffectiveMetrics,
  formatMedals,
  formatSignedMedals,
  formatTimeHM,
  formatYen,
  isLegacyGroupAdjustmentName,
  type EffectiveDayResult,
} from '../session/calculations';

interface DaySessionListProps {
  dateKey: string;
  todayDateKey?: string;
  sessions: SessionRecord[];
  activeSession?: SessionRecord | null;
  pendingCarryOutSession?: SessionRecord | null;
  effectiveDay: EffectiveDayResult | null;
  dayHighlights?: DayHallHighlight[];
  specialDayHalls?: DayHallHighlight[];
  photoCountsBySession?: Map<string, number>;
  hasHalls?: boolean;
  isFirstTimeUser?: boolean;
  showGroupSettlementAction?: boolean;
  loading?: boolean;
  onPrevDay?: () => void;
  onNextDay?: () => void;
  onSelectSession: (session: SessionRecord) => void;
  onStartLiveSession?: () => void;
  onResumeActiveSession?: () => void;
  onFinishActiveSession?: () => void;
  onContinueFromCarryOut?: (session: SessionRecord) => void;
  onSettleCarryOut?: (session: SessionRecord) => void;
  onFixCarryOut?: (sessionId: string, medals: number) => void;
  onAddPastSession: () => void;
  onOpenGroupSettlement: () => void;
  onSelectHallHighlight?: (hallId: string) => void;
  onAddDayEvent?: () => void;
  onDeleteScheduledEvent?: (hallId: string, eventId: string, title: string) => void;
}

const WEEKDAY_JA = ['日', '月', '火', '水', '木', '金', '土'];

function formatDateHeading(dateKey: string): string {
  const [y = 2026, m = 1, d = 1] = dateKey.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return `${m}月${d}日（${WEEKDAY_JA[date.getDay()] ?? ''}）`;
}

export function DaySessionList({
  dateKey,
  todayDateKey,
  sessions,
  activeSession = null,
  pendingCarryOutSession = null,
  effectiveDay,
  dayHighlights = [],
  specialDayHalls = [],
  photoCountsBySession,
  hasHalls = false,
  isFirstTimeUser = false,
  showGroupSettlementAction = true,
  loading = false,
  onPrevDay,
  onNextDay,
  onSelectSession,
  onStartLiveSession,
  onResumeActiveSession,
  onFinishActiveSession,
  onContinueFromCarryOut,
  onSettleCarryOut,
  onFixCarryOut,
  onAddPastSession,
  onOpenGroupSettlement,
  onSelectHallHighlight,
  onAddDayEvent,
  onDeleteScheduledEvent,
}: DaySessionListProps) {
  const [confirmDeleteEventKey, setConfirmDeleteEventKey] = useState<string | null>(null);
  const [prevDateKey, setPrevDateKey] = useState(dateKey);
  if (dateKey !== prevDateKey) {
    setPrevDateKey(dateKey);
    setConfirmDeleteEventKey(null);
  }

  const machines = useLiveQuery(() => db.machines.toArray(), []) ?? [];
  const tierByKey = useMemo(
    () => buildMachineTierMapFromMachines(machines, normalizeCompareKey),
    [machines]
  );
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
  const dayInvestmentWithActive = dayTotalInvestment + (activeSession?.myInvestment ?? 0);
  const cashflow = useMemo(() => calcDayCashflowSummary(sessions), [sessions]);
  const hasDaySettlement = Boolean(effectiveDay?.daySettlement);
  const hasAnyActivity = sessions.length > 0 || hasDaySettlement || Boolean(activeSession);

  const dayHeader = (
    <div className="flex items-start justify-between gap-2 px-1 pb-2.5">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex min-w-0 items-center gap-0.5">
          {onPrevDay && (
            <button
              type="button"
              onClick={onPrevDay}
              aria-label="前の日"
              className="hit-44 flex h-8 w-7 shrink-0 items-center justify-center rounded-full text-pewter active:bg-panel-raised active:text-chalk"
            >
              <ChevronLeft className="h-4 w-4 shrink-0" />
            </button>
          )}
          <h2 className="shrink-0 text-[14.5px] font-bold whitespace-nowrap text-chalk">
            {formatDateHeading(dateKey)}
          </h2>
          {onNextDay && (
            <button
              type="button"
              onClick={onNextDay}
              aria-label="次の日"
              className="hit-44 flex h-8 w-7 shrink-0 items-center justify-center rounded-full text-pewter active:bg-panel-raised active:text-chalk"
            >
              <ChevronRight className="h-4 w-4 shrink-0" />
            </button>
          )}
        </div>
        {hasAnyActivity && (
          <div className="flex items-baseline gap-1.5 pl-1.5">
            <span className="shrink-0 text-[11px] font-medium text-pewter">日収支</span>
            <AmountText
              amount={dayTotal}
              className="text-[17px] font-bold leading-tight whitespace-nowrap"
            />
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
        {showGroupSettlementAction && (
          <button
            type="button"
            onClick={onOpenGroupSettlement}
            className={`hit-44 inline-flex h-9 items-center gap-1 rounded-full px-3 text-[12px] font-semibold whitespace-nowrap ${
              hasDaySettlement
                ? 'bg-brass/15 text-brass'
                : 'bg-panel text-pewter shadow-xs active:text-brass'
            }`}
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span>{hasDaySettlement ? 'ノリ精算済' : 'ノリ精算'}</span>
          </button>
        )}
        {hasAnyActivity && (
          <button
            type="button"
            onClick={onAddPastSession}
            className="hit-44 inline-flex h-9 items-center gap-1 rounded-full border border-brass/35 bg-brass/14 px-3.5 text-[12.5px] font-bold whitespace-nowrap text-brass shadow-xs active:bg-brass/25"
          >
            <Plus className="h-4 w-4 shrink-0" />
            追加
          </button>
        )}
      </div>
    </div>
  );

  const dayCardContent = (
    <>
      {/* 注目店舗・イベントバー（登録がある日のみ表示） */}
      {dayHighlights.length > 0 && (
        <div className="space-y-2 border-b border-hairline bg-panel-raised/30 px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-semibold text-pewter">この日の予定</span>
            {onAddDayEvent && (
              <button
                type="button"
                onClick={onAddDayEvent}
                className="hit-44 inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] border border-brass/35 bg-brass/12 px-3 text-[12px] font-semibold text-brass active:bg-brass/20"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>予定</span>
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {dayHighlights.flatMap((h) =>
              h.scheduledEvents.map((ev) => {
                const mediaKind = detectStrongMediaKind(ev.title);
                const accentClass =
                  mediaKind === 'slopachi' ? 'text-crimson' : 'text-brass';
                return (
                  <div
                    key={`${h.hallId}-${ev.id}`}
                    className="flex items-center justify-between gap-2 rounded-[10px] border border-hairline/70 bg-obsidian/55 px-2.5 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectHallHighlight?.(h.hallId)}
                      className="min-w-0 flex-1 space-y-0.5 text-left active:opacity-75"
                    >
                      <div className={`flex min-w-0 items-center gap-1 text-[12.5px] font-bold ${accentClass}`}>
                        {mediaKind === 'slopachi' ? (
                          <Flame className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span className="truncate">{ev.title}</span>
                      </div>
                      <div className="truncate text-[11px] text-pewter">{h.hallName}</div>
                    </button>
                    {onDeleteScheduledEvent && (() => {
                      const evKey = `${h.hallId}:${ev.id}`;
                      if (confirmDeleteEventKey === evKey) {
                        return (
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteEventKey(null)}
                              className="hit-44 h-9 rounded-[8px] border border-hairline bg-panel px-2.5 text-[11.5px] font-semibold text-pewter active:text-chalk"
                            >
                              戻す
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteEventKey(null);
                                onDeleteScheduledEvent(h.hallId, ev.id, ev.title);
                              }}
                              className="hit-44 h-9 rounded-[8px] bg-crimson px-2.5 text-[11.5px] font-bold text-on-brass"
                            >
                              削除確定
                            </button>
                          </div>
                        );
                      }
                      return (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteEventKey(evKey)}
                          aria-label={`「${ev.title}」を削除`}
                          className="hit-44 inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] border border-crimson/35 bg-crimson/10 px-2.5 text-[12px] font-semibold text-crimson active:bg-crimson/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>削除</span>
                        </button>
                      );
                    })()}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 特定日のマイ店舗（予定未登録の日の気づき表示） */}
      {specialDayHalls.length > 0 && (
        <div className="space-y-1.5 border-b border-hairline bg-brass/8 px-3.5 py-2">
          <div className="flex items-center gap-1 text-[11px] font-semibold text-brass">
            <Sparkles className="h-3 w-3 shrink-0" />
            <span>
              {dateKey === todayDateKey ? '本日の特定日（マイ店舗）' : 'この日の特定日（マイ店舗）'}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {specialDayHalls.map((h) => (
              <button
                key={h.hallId}
                type="button"
                onClick={() => onSelectHallHighlight?.(h.hallId)}
                className="hit-44 inline-flex h-9 max-w-full items-center gap-1.5 rounded-[8px] border border-brass/30 bg-panel px-2.5 text-[12px] active:bg-panel-raised"
              >
                <span className="truncate font-semibold text-chalk">{h.hallName}</span>
                <span className="shrink-0 text-[10.5px] font-bold text-brass">
                  {h.specialDayLabels[0]}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 日別サマリー帯（総投資・総回収・最大凹み・台数） */}
      {(sessions.length > 0 || activeSession) && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-hairline bg-panel-raised/20 px-4 py-2 text-[11.5px] font-num">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span className="text-pewter">
              総投資{' '}
              <span className="font-semibold text-chalk">
                {formatYen(activeSession ? dayInvestmentWithActive : dayTotalInvestment)}
              </span>
              {activeSession && (
                <span className="ml-1 text-[10.5px] text-brass">(稼働中込)</span>
              )}
              {!activeSession && cashflow.storedMedalInvestment > 0 && (
                <span className="ml-1 text-[10.5px] text-jade">
                  (現金{formatYen(cashflow.cashInvestment)}＋貯{formatMedals(cashflow.storedMedalInvestment)})
                </span>
              )}
            </span>
            {sessions.length > 0 && (
              <span className="text-pewter">
                総回収{' '}
                <span className="font-semibold text-chalk">{formatYen(dayTotalRecovery)}</span>
              </span>
            )}
            {effectiveDay && effectiveDay.totalDiffMedals !== null && (
              <span className="text-pewter">
                日差枚{' '}
                <span
                  className={`font-semibold ${
                    effectiveDay.totalDiffMedals > 0
                      ? 'text-jade'
                      : effectiveDay.totalDiffMedals < 0
                        ? 'text-crimson'
                        : 'text-chalk'
                  }`}
                >
                  {formatSignedMedals(effectiveDay.totalDiffMedals)}
                </span>
              </span>
            )}
            {cashflow.maxDrawdown < 0 && (
              <span className="text-pewter">
                最大投資凹み{' '}
                <span className="font-semibold text-crimson">
                  {formatYen(cashflow.maxDrawdown)}
                </span>
              </span>
            )}
          </div>
          <span className="text-[11px] text-pewter">
            {sessions.length + (activeSession ? 1 : 0)}台
          </span>
        </div>
      )}

      {/* 持ち玉チェーン切れ・回収未確定の自動検知＆1タップ修復バー */}
      {effectiveDay && effectiveDay.medalFlowIssues.length > 0 && (
        <div
          className="space-y-2 border-b px-4 py-2.5 text-[11.5px]"
          style={{
            borderColor: 'var(--warn-border)',
            backgroundColor: 'var(--warn-bg)',
          }}
        >
          {effectiveDay.medalFlowIssues.map((issue) => {
            const targetSession = sessions.find((s) => s.id === issue.sessionId);
            return (
              <div
                key={`${issue.kind}:${issue.sessionId}`}
                className="flex flex-col gap-1.5"
              >
                <div className="flex items-start gap-1.5 text-chalk">
                  <AlertTriangle
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--warn-text)' }}
                  />
                  <span className="leading-snug">
                    {issue.kind === 'missing_carry_out' ? (
                      <>
                        「{issue.machineName}」の {formatMedals(issue.medals)} は次の台へ持込済みですが台移動になっていません（収支が二重にマイナス計上されています）。
                      </>
                    ) : issue.kind === 'carry_chain_mismatch' ? (
                      <>
                        「{issue.machineName}」の台移動（{formatMedals(issue.medals)}）と次の台の持込（
                        {formatMedals(issue.nextCarryInMedals ?? 0)}）が一致していません。
                      </>
                    ) : (
                      <>
                        「{issue.machineName}」の回収 {formatMedals(issue.medals)} が換金・貯メダルに未反映（回収 ¥0 扱い）です。
                      </>
                    )}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 pl-5">
                  {issue.kind === 'missing_carry_out' && onFixCarryOut && (
                    <button
                      type="button"
                      onClick={() =>
                        onFixCarryOut(issue.sessionId, issue.nextCarryInMedals ?? issue.medals)
                      }
                      className="h-9 rounded-[8px] bg-brass px-3 text-[12px] font-bold text-on-brass active:bg-brass-pressed"
                    >
                      台移動（{formatMedals(issue.nextCarryInMedals ?? issue.medals)}）に修正
                    </button>
                  )}
                  {issue.kind === 'carry_chain_mismatch' &&
                    onFixCarryOut &&
                    issue.nextCarryInMedals && (
                      <button
                        type="button"
                        onClick={() =>
                          onFixCarryOut(issue.sessionId, issue.nextCarryInMedals as number)
                        }
                        className="h-9 rounded-[8px] bg-brass px-3 text-[12px] font-bold text-on-brass active:bg-brass-pressed"
                      >
                        台移動を {formatMedals(issue.nextCarryInMedals)} に合わせる
                      </button>
                    )}
                  {issue.kind === 'unsettled_recovery_medals' &&
                    targetSession &&
                    onSettleCarryOut && (
                      <button
                        type="button"
                        onClick={() => onSettleCarryOut(targetSession)}
                        className="h-9 rounded-[8px] bg-brass px-3 text-[12px] font-bold text-on-brass active:bg-brass-pressed"
                      >
                        換金・貯メダルを確定
                      </button>
                    )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 実戦中ライブカード（進行中の台がある日：戻る＋この日の収支を確定） */}
      {activeSession && (
        <div className="space-y-2.5 border-b border-brass/35 bg-brass/12 px-4 py-3">
          <button
            type="button"
            onClick={() => onResumeActiveSession?.()}
            className="block w-full min-w-0 text-left active:opacity-80"
          >
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 shrink-0 rounded-full bg-brass" />
              <span className="text-[11px] font-bold text-brass">
                実戦中（{sessions.length + 1}台目）
              </span>
              {activeSession.playStyle === 'group' && (
                <span className="inline-flex items-center gap-0.5 rounded-[4px] bg-brass/20 px-1.5 py-0.5 text-[10px] font-bold text-brass">
                  <Users className="h-2.5 w-2.5" />
                  ノリ打ち
                </span>
              )}
            </div>
            <div className="mt-0.5 truncate text-[15px] font-bold text-chalk">
              {activeSession.machineName}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[11.5px] font-num text-pewter">
              {activeSession.hallSnapshot.name && (
                <span className="truncate">{activeSession.hallSnapshot.name}</span>
              )}
              <span>この台投資 {formatYen(activeSession.myInvestment)}</span>
              {(activeSession.recoveryMedals ?? activeSession.carryInMedals ?? null) !== null && (
                <span className="font-semibold text-brass">
                  持ち玉 {formatMedals(activeSession.recoveryMedals ?? activeSession.carryInMedals ?? 0)}
                </span>
              )}
            </div>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onResumeActiveSession?.()}
              className="flex h-10 items-center justify-center gap-1.5 rounded-[10px] bg-brass px-2.5 text-[12.5px] font-bold text-on-brass active:bg-brass-pressed"
            >
              <Play className="h-3.5 w-3.5 shrink-0 fill-on-brass" />
              <span>実戦に戻る</span>
            </button>
            {onFinishActiveSession && (
              <button
                type="button"
                onClick={() => onFinishActiveSession()}
                className="flex h-10 items-center justify-center gap-1 rounded-[10px] border border-brass/40 bg-panel px-2.5 text-[12px] font-bold text-chalk active:bg-panel-raised"
              >
                <Check className="h-3.5 w-3.5 shrink-0 text-brass" />
                <span className="truncate">この日の収支を確定</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 持ち玉キープ中カード（台移動待ち・未換金の持ち玉がある日） */}
      {!activeSession && pendingCarryOutSession && (pendingCarryOutSession.recoveryMedals ?? 0) > 0 && (
        <div className="space-y-2.5 border-b border-brass/35 bg-brass/10 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[12px] font-bold text-brass">
                <Coins className="h-3.5 w-3.5 shrink-0" />
                <span>
                  持ち玉 {formatMedals(pendingCarryOutSession.recoveryMedals ?? 0)} キープ中
                </span>
              </div>
              <p className="mt-0.5 truncate text-[11.5px] text-pewter">
                {pendingCarryOutSession.hallSnapshot.name || '店舗未設定'} /{' '}
                {pendingCarryOutSession.machineName} から移動待ち
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onContinueFromCarryOut?.(pendingCarryOutSession)}
              className="flex h-10 items-center justify-center gap-1 rounded-[8px] bg-brass px-2.5 text-[12.5px] font-bold text-on-brass active:bg-brass-pressed"
            >
              <span className="truncate">
                {formatMedals(pendingCarryOutSession.recoveryMedals ?? 0)}で次の台へ
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => onSettleCarryOut?.(pendingCarryOutSession)}
              className="flex h-10 items-center justify-center rounded-[8px] border border-brass/45 bg-obsidian px-2.5 text-[12.5px] font-semibold text-brass active:bg-panel-raised"
            >
              換金・貯メダル確定
            </button>
          </div>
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
      ) : sessions.length === 0 && !activeSession ? (
        isFirstTimeUser ? (
          <div className="space-y-2.5 px-3.5 py-3.5">
            <div className="text-center">
              <p className="text-[14px] font-bold text-chalk">最初の実戦を記録しましょう</p>
              <p className="mt-0.5 text-[11.5px] text-pewter">
                リアルタイム記録と過去結果の登録を選べます
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {onStartLiveSession && (
                <button
                  type="button"
                  onClick={onStartLiveSession}
                  className="flex flex-col items-start gap-1 rounded-[12px] border border-brass/35 bg-brass/12 p-2.5 text-left active:bg-brass/18"
                >
                  <span className="inline-flex items-center gap-1 text-[13px] font-bold text-brass">
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>実戦を開始</span>
                  </span>
                  <span className="text-[11px] leading-snug text-pewter">
                    今から打つ台を記録
                  </span>
                </button>
              )}
              <button
                type="button"
                aria-label="この日に実戦を追加"
                onClick={onAddPastSession}
                className="flex flex-col items-start gap-1 rounded-[12px] border border-hairline bg-obsidian/65 p-2.5 text-left active:bg-panel-raised/60"
              >
                <span className="inline-flex items-center gap-1 text-[13px] font-bold text-chalk">
                  <Plus className="h-3.5 w-3.5 text-brass" />
                  <span>実戦を追加</span>
                </span>
                <span className="text-[11px] leading-snug text-pewter">
                  過去の結果をサッと登録
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2.5 px-4 py-7 text-center">
            <p className="text-[13px] text-pewter">この日はまだ稼働記録がありません</p>
            {dateKey === todayDateKey && onStartLiveSession ? (
              <div className="grid w-full max-w-[320px] grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onStartLiveSession}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[10px] bg-brass px-3 text-[13px] font-bold text-on-brass active:bg-brass-pressed"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>実戦を開始</span>
                </button>
                <button
                  type="button"
                  aria-label="この日に実戦を追加"
                  onClick={onAddPastSession}
                  className="inline-flex h-10 items-center justify-center gap-1 rounded-[10px] bg-brass/14 px-3 text-[13px] font-semibold text-brass active:bg-brass/20"
                >
                  <Plus className="h-4 w-4" />
                  <span>記録を追加</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onAddPastSession}
                className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-brass/14 px-4 text-[13px] font-semibold text-brass active:bg-brass/20"
              >
                <Plus className="h-4 w-4" />
                この日に実戦を追加
              </button>
            )}
          </div>
        )
      ) : sessions.length === 0 ? null : (
        <ul className="divide-y divide-hairline">
          {sessions.map((session) => {
            const isFavoriteMachine =
              (session.machineId ? favoriteLookup.ids.has(session.machineId) : false) ||
              favoriteLookup.names.has(normalizeCompareKey(session.machineName));
            const photoCount = photoCountsBySession?.get(session.id) ?? 0;
            const tier = resolveMachineTier(
              tierByKey,
              { machineId: session.machineId, machineName: session.machineName },
              normalizeCompareKey
            );
            const metrics = calcSessionEffectiveMetrics(session);
            const isCarryOutMove = Boolean(
              !isLegacyGroupAdjustmentName(session) &&
                !session.groupSettlement &&
                session.carriedOutToNext &&
                metrics.diffMedals !== null
            );
            const hasUsedBreakdown =
              metrics.carryInUsedMedals !== null &&
              metrics.machineInvestMedals !== null &&
              metrics.machineWonMedals !== null;

            return (
              <li key={session.id} className="relative">
                {tier && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 w-[3.5px]"
                    style={TIER_META_BY_RANK[tier].stripeStyle}
                  />
                )}
                <button
                  type="button"
                  onClick={() => onSelectSession(session)}
                  className="relative flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-panel-raised/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {isFavoriteMachine && (
                        <FavoriteStar aria-label="お気に入り台" size="md" />
                      )}
                      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold leading-snug text-chalk">
                        {session.machineName}
                      </span>
                    </div>

                    {((!isLegacyGroupAdjustmentName(session) && session.hallSnapshot.name) ||
                      session.confirmedSetting ||
                      session.estimatedSetting ||
                      session.playStyle === 'group') && (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {!isLegacyGroupAdjustmentName(session) && session.hallSnapshot.name && (
                          <span className="max-w-full truncate text-[12px] text-pewter">
                            {session.hallSnapshot.name}
                          </span>
                        )}
                        <SettingBadges
                          confirmedSetting={session.confirmedSetting}
                          estimatedSetting={session.estimatedSetting}
                        />
                        {session.playStyle === 'group' && (
                          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-hairline bg-panel-raised/60 px-1.5 py-0.5 text-[10px] font-medium text-brass">
                            <Users className="h-2.5 w-2.5 shrink-0" />
                            ノリ打ち
                          </span>
                        )}
                      </div>
                    )}

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-pewter">
                      {(session.myInvestment > 0 || !session.carryInMedals) && (
                        <span className="shrink-0 whitespace-nowrap font-num">
                          投資 {formatYen(session.myInvestment)}
                        </span>
                      )}
                      {session.carryInMedals && session.carryInMedals > 0 ? (
                        <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap font-num text-[11px] text-brass">
                          <Coins className="h-3 w-3 shrink-0" />
                          持込 {formatMedals(session.carryInMedals)}
                        </span>
                      ) : null}
                      {hasUsedBreakdown && (
                        <span className="shrink-0 whitespace-nowrap font-num text-[11px] text-chalk/85">
                          台投資 {formatMedals(metrics.machineInvestMedals as number)} → 獲得{' '}
                          {formatMedals(metrics.machineWonMedals as number)}
                        </span>
                      )}
                      {!isLegacyGroupAdjustmentName(session) &&
                        !session.groupSettlement &&
                        (session.carriedOutToNext &&
                        session.recoveryMedals !== null &&
                        session.recoveryMedals !== undefined &&
                        session.recoveryMedals > 0 ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-[4px] border border-brass/35 bg-brass/10 px-1.5 py-0.2 font-num text-[11px] font-medium text-brass">
                            <ArrowRight className="h-2.5 w-2.5 shrink-0" />
                            {formatMedals(session.recoveryMedals)} 台移動
                            {session.carryInMedals && session.carryInMedals > 0 ? (
                              <span
                                className={`ml-0.5 ${
                                  session.recoveryMedals - session.carryInMedals >= 0
                                    ? 'text-jade'
                                    : 'text-crimson'
                                }`}
                              >
                                ({session.recoveryMedals - session.carryInMedals >= 0 ? '+' : ''}
                                {(session.recoveryMedals - session.carryInMedals).toLocaleString(
                                  'ja-JP'
                                )}
                                )
                              </span>
                            ) : null}
                          </span>
                        ) : (
                          <>
                            <span className="shrink-0 whitespace-nowrap font-num">
                              回収 {formatYen(session.myRecovery)}
                              {session.recoveryMedals !== null &&
                              session.recoveryMedals !== undefined &&
                              session.recoveryMedals > 0
                                ? `（${formatMedals(session.recoveryMedals)}）`
                                : ''}
                            </span>
                            {(session.storedOutMedals ?? 0) > 0 && (
                              <span className="shrink-0 whitespace-nowrap font-num text-[11px] text-jade">
                                貯預入 {formatMedals(session.storedOutMedals ?? 0)}
                              </span>
                            )}
                          </>
                        ))}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 text-right">
                    <div>
                      {isCarryOutMove && metrics.diffMedals !== null ? (
                        <>
                          <span
                            className={`block font-num text-[19px] font-bold leading-none ${
                              metrics.diffMedals > 0
                                ? 'text-jade'
                                : metrics.diffMedals < 0
                                  ? 'text-crimson'
                                  : 'text-pewter'
                            }`}
                          >
                            {formatSignedMedals(metrics.diffMedals)}
                          </span>
                          <div className="mt-1 flex items-center justify-end gap-1.5 whitespace-nowrap font-num text-[11px] text-pewter/75">
                            <span>換算 {formatYen(session.netProfit, { showSign: true })}</span>
                            <SessionPhotoBadge count={photoCount} />
                            <span>{formatTimeHM(session.startedAt)}</span>
                          </div>
                        </>
                      ) : (
                        <>
                          <AmountText
                            amount={session.netProfit}
                            className="block text-[19px] font-bold leading-none"
                          />
                          <div className="mt-1 flex items-center justify-end gap-1.5 whitespace-nowrap font-num text-[11px] text-pewter/75">
                            {metrics.diffMedals !== null && (
                              <span
                                className={`font-semibold ${
                                  metrics.diffMedals > 0
                                    ? 'text-jade'
                                    : metrics.diffMedals < 0
                                      ? 'text-crimson'
                                      : 'text-pewter'
                                }`}
                              >
                                {formatSignedMedals(metrics.diffMedals)}
                              </span>
                            )}
                            <SessionPhotoBadge count={photoCount} />
                            <span>{formatTimeHM(session.startedAt)}</span>
                          </div>
                        </>
                      )}
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-pewter/45" aria-hidden="true" />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {dayHighlights.length === 0 && onAddDayEvent && !(isFirstTimeUser && !hasHalls) && (
        <div className="border-t border-hairline/60 px-4 py-2 text-center">
          <button
            type="button"
            onClick={onAddDayEvent}
            className="hit-44 inline-flex h-9 items-center gap-1.5 rounded-[8px] px-3 text-[12px] font-semibold text-brass active:bg-panel-raised/60"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>この日に取材・予定を登録</span>
          </button>
        </div>
      )}
    </>
  );

  return (
    <section className="mx-3 mt-3 flex-1 lg:mx-0 lg:mt-0">
      {dayHeader}
      <div className="overflow-hidden rounded-[24px] bg-panel shadow-[var(--ios-card-shadow)]">
        {dayCardContent}
      </div>
    </section>
  );
}
