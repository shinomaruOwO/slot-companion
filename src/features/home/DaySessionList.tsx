import { Plus, Users } from 'lucide-react';
import type { SessionRecord } from '../../db/types';
import { AmountText } from '../../components/AmountText';
import { formatTimeHM, formatYen } from '../session/calculations';

interface DaySessionListProps {
  dateKey: string;
  sessions: SessionRecord[];
  onSelectSession: (session: SessionRecord) => void;
  onAddPastSession: () => void;
}

const WEEKDAY_JA = ['日', '月', '火', '水', '木', '金', '土'];

function formatDateHeading(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return `${m}月${d}日（${WEEKDAY_JA[date.getDay()]}）`;
}

export function DaySessionList({
  dateKey,
  sessions,
  onSelectSession,
  onAddPastSession,
}: DaySessionListProps) {
  const dayTotal = sessions.reduce((sum, s) => sum + s.netProfit, 0);

  return (
    <section className="flex-1">
      <div className="flex items-center justify-between gap-2 border-b border-hairline bg-panel/60 px-4 py-2">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-[13px] font-semibold text-chalk">{formatDateHeading(dateKey)}</h2>
          {sessions.length > 0 && (
            <AmountText amount={dayTotal} className="text-[15px] font-bold" />
          )}
        </div>
        <button
          type="button"
          onClick={onAddPastSession}
          className="inline-flex h-8 items-center gap-1 rounded-[6px] border border-hairline bg-obsidian px-2.5 text-[12px] font-medium text-brass active:bg-panel-raised"
        >
          <Plus className="h-3.5 w-3.5" />
          実戦を追加
        </button>
      </div>

      {sessions.length === 0 ? (
        <div className="px-4 py-7 text-center">
          <p className="text-[13px] text-pewter">
            この日は稼働なし — 過去分は「実戦を追加」から直接登録できます
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-hairline border-b border-hairline">
          {sessions.map((session) => {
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
                  className="relative flex w-full items-center justify-between gap-3 py-3 pr-4 pl-4 text-left active:bg-panel"
                >
                  <span
                    aria-hidden="true"
                    className={`absolute inset-y-2 left-0 w-[3px] rounded-r-[2px] ${barClass}`}
                  />

                  <div className="min-w-0 flex-1 pl-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[15px] font-semibold text-chalk">
                        {session.machineName}
                      </span>
                      {session.playStyle === 'group' && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-[4px] border border-hairline bg-panel px-1.5 py-0.5 text-[10px] font-medium text-brass">
                          <Users className="h-2.5 w-2.5" />
                          ノリ打ち
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-pewter">
                      <span className="truncate">{session.hallSnapshot.name}</span>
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
                  </div>

                  <div className="shrink-0 text-right">
                    <AmountText amount={session.netProfit} className="text-[20px] font-bold" />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
