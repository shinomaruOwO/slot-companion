import { ArrowRight, Banknote, Coins, Copy, Users } from 'lucide-react';
import { AmountText } from '../../components/AmountText';
import { BottomSheet } from '../../components/BottomSheet';
import type { SessionRecord } from '../../db/types';
import {
  formatMedals,
  formatSameDayShareText,
  formatTimeHM,
  formatYen,
  type SameDayPlaySummary,
} from './calculations';

interface SameDayProgressSheetProps {
  open: boolean;
  session: SessionRecord;
  summary: SameDayPlaySummary;
  onClose: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function SameDayProgressSheet({
  open,
  session,
  summary,
  onClose,
  onNotify,
}: SameDayProgressSheetProps) {
  const orderedSessions = [...summary.completedSessions, session];
  const recentLogs = session.investmentLogs.slice().reverse();

  const handleCopyShare = async () => {
    const text = formatSameDayShareText(summary);
    try {
      await navigator.clipboard.writeText(text);
      onNotify('本日の途中経過をコピーしました');
    } catch {
      onNotify('クリップボードへのコピーに失敗しました', 'error');
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="本日の投資・稼働タイムライン"
      subtitle={`${session.dateKey}（${summary.currentMachineIndex}台目 稼働中）`}
      footer={
        <button
          type="button"
          onClick={() => void handleCopyShare()}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-[10px] border border-brass/45 bg-brass/14 text-[13.5px] font-bold text-brass active:bg-brass/22"
        >
          <Copy className="h-4 w-4" />
          <span>ノリ打ち共有用に途中経過をコピー</span>
        </button>
      }
    >
      <div className="space-y-4">
        {/* 本日トータルサマリー */}
        <section className="overflow-hidden rounded-[12px] border border-hairline bg-obsidian">
          <div className="flex items-center justify-between border-b border-hairline bg-panel/60 px-3.5 py-2">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-chalk">
              <span>本日トータル（{summary.machineCount}台）</span>
              {summary.isGroupDay && (
                <span className="inline-flex items-center gap-0.5 rounded-[4px] bg-brass/18 px-1.5 py-0.5 text-[10px] font-bold text-brass">
                  <Users className="h-2.5 w-2.5" />
                  ノリ打ち
                </span>
              )}
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[11px] text-pewter">見込み</span>
              <AmountText amount={summary.estimatedDayProfit} className="text-[16px] font-bold" />
            </div>
          </div>

          <div className="grid grid-cols-2 divide-x divide-hairline">
            <div className="px-3.5 py-2.5">
              <div className="text-[11px] text-pewter">本日総投資</div>
              <div className="mt-0.5 font-num text-[20px] font-bold leading-tight text-chalk">
                {formatYen(summary.totalInvestment)}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10.5px] text-pewter font-num">
                <span>現金 {formatYen(summary.cashInvestment)}</span>
                {summary.storedMedalInvestment > 0 && (
                  <span className="text-jade">
                    貯 {formatMedals(summary.storedMedalInvestment)}
                  </span>
                )}
              </div>
            </div>

            <div className="px-3.5 py-2.5">
              <div className="text-[11px] text-pewter">現在持ち玉 / 確定回収</div>
              <div className="mt-0.5 font-num text-[20px] font-bold leading-tight text-brass">
                {summary.currentHoldingMedals !== null
                  ? formatMedals(summary.currentHoldingMedals)
                  : '—'}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10.5px] text-pewter font-num">
                {summary.currentHoldingRoundedYen > 0 && (
                  <span>換金目安 {formatYen(summary.currentHoldingRoundedYen)}</span>
                )}
                {summary.confirmedRecoveryTotalYen > 0 && (
                  <span className="text-jade">
                    回収済 {formatYen(summary.confirmedRecoveryTotalYen)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 本日の台別タイムライン */}
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5 text-[11.5px] font-semibold text-pewter">
            <span>本日の稼働の流れ</span>
            <span>投資＝お金 ／ 移動＝枚数</span>
          </div>
          <ol className="divide-y divide-hairline overflow-hidden rounded-[12px] border border-hairline bg-obsidian">
            {orderedSessions.map((s, idx) => {
              const isCurrent = s.id === session.id;
              const carryIn = s.carryInMedals && s.carryInMedals > 0 ? s.carryInMedals : null;
              const currentOrOutMedals = s.recoveryMedals ?? (isCurrent ? carryIn : null);
              const medalDiff =
                carryIn !== null && currentOrOutMedals !== null
                  ? currentOrOutMedals - carryIn
                  : null;
              return (
                <li
                  key={s.id}
                  className={`px-3.5 py-2.5 ${isCurrent ? 'bg-brass/8' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-num text-[10.5px] font-bold ${
                          isCurrent
                            ? 'bg-brass text-on-brass'
                            : 'bg-panel-raised text-pewter'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span className="truncate text-[13.5px] font-semibold text-chalk">
                        {s.machineName}
                      </span>
                      {isCurrent && (
                        <span className="shrink-0 rounded-[4px] bg-brass/20 px-1.5 py-0.5 text-[10px] font-bold text-brass">
                          稼働中
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 font-num text-[11px] text-pewter">
                      {formatTimeHM(s.startedAt)}〜
                    </span>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 pl-6.5 text-[11.5px] font-num">
                    {carryIn !== null && (
                      <span className="inline-flex items-center gap-0.5 text-brass">
                        <Coins className="h-3 w-3 shrink-0" />
                        持込 {formatMedals(carryIn)}
                      </span>
                    )}
                    <span className="text-pewter">
                      投資{' '}
                      <span className="font-semibold text-chalk">
                        {formatYen(s.myInvestment)}
                      </span>
                      {(s.storedMedalInvestment ?? 0) > 0 && (
                        <span className="ml-1 text-[10.5px] text-jade">
                          (貯{formatMedals(s.storedMedalInvestment ?? 0)})
                        </span>
                      )}
                    </span>

                    {isCurrent ? (
                      <span className="text-brass">
                        持ち玉{' '}
                        <span className="font-semibold">
                          {currentOrOutMedals !== null ? formatMedals(currentOrOutMedals) : '未入力'}
                        </span>
                        {medalDiff !== null && (
                          <span
                            className={`ml-1 text-[10.5px] ${
                              medalDiff >= 0 ? 'text-jade' : 'text-crimson'
                            }`}
                          >
                            ({medalDiff >= 0 ? '+' : ''}
                            {medalDiff.toLocaleString('ja-JP')})
                          </span>
                        )}
                      </span>
                    ) : s.carriedOutToNext && (s.recoveryMedals ?? 0) > 0 ? (
                      <span className="inline-flex items-center gap-0.5 rounded-[4px] border border-brass/35 bg-brass/12 px-1.5 py-0.5 font-semibold text-brass">
                        <ArrowRight className="h-2.5 w-2.5 shrink-0" />
                        {formatMedals(s.recoveryMedals ?? 0)} 移動
                        {medalDiff !== null && (
                          <span
                            className={`ml-0.5 text-[10px] ${
                              medalDiff >= 0 ? 'text-jade' : 'text-crimson'
                            }`}
                          >
                            ({medalDiff >= 0 ? '+' : ''}
                            {medalDiff.toLocaleString('ja-JP')})
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-pewter">
                        {s.myRecovery > 0 && (
                          <span>
                            換金 <span className="font-semibold text-chalk">{formatYen(s.myRecovery)}</span>
                          </span>
                        )}
                        {(s.storedOutMedals ?? 0) > 0 && (
                          <span className={s.myRecovery > 0 ? 'ml-1.5 text-jade' : 'text-jade'}>
                            貯預入 {formatMedals(s.storedOutMedals ?? 0)}
                          </span>
                        )}
                        {s.myRecovery === 0 && (s.storedOutMedals ?? 0) === 0 && (
                          <span>回収 ¥0</span>
                        )}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {/* この台の投資打刻履歴 */}
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5 text-[11.5px] font-semibold text-pewter">
            <span>この台の投資ログ（{session.machineName}）</span>
            <span className="font-num text-chalk">計 {formatYen(session.myInvestment)}</span>
          </div>
          {recentLogs.length === 0 ? (
            <p className="rounded-[10px] border border-hairline bg-obsidian px-3.5 py-3 text-center text-[12px] text-pewter">
              この台での投資打刻はまだありません
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5 rounded-[10px] border border-hairline bg-obsidian p-2.5">
              {recentLogs.map((log) => {
                const isCarry = log.source === 'carry';
                const isStored = log.source === 'stored';
                const label =
                  isCarry && (log.medals ?? 0) > 0
                    ? `持 +${log.medals}枚`
                    : isStored && (log.medals ?? 0) > 0
                      ? `貯 +${log.medals}枚 (${formatYen(log.amount)})`
                      : log.amount > 0
                        ? `+${formatYen(log.amount)}`
                        : formatYen(log.amount);
                return (
                  <span
                    key={log.id}
                    className={`inline-flex items-center gap-1 rounded-[7px] border px-2 py-1 font-num text-[11px] ${
                      isCarry
                        ? 'border-brass/35 bg-brass/12 text-brass'
                        : isStored
                          ? 'border-jade/30 bg-jade/10 text-jade'
                          : log.amount > 0
                            ? 'border-hairline bg-panel text-chalk'
                            : 'border-crimson/35 bg-crimson/10 text-crimson'
                    }`}
                  >
                    {isCarry || isStored ? (
                      <Coins className="h-3 w-3 shrink-0" />
                    ) : (
                      <Banknote className="h-3 w-3 shrink-0 text-pewter" />
                    )}
                    <span className="text-pewter">{formatTimeHM(log.at)}</span>
                    <span className="font-semibold">{label}</span>
                  </span>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </BottomSheet>
  );
}
