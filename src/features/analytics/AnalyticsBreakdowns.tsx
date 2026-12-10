import { ChevronRight } from 'lucide-react';
import type { SessionRecord } from '../../db/types';
import { AmountText } from '../../components/AmountText';
import { SettingBadges } from '../../components/SettingTagSelector';
import { formatYen } from '../session/calculations';
import {
  getSessionPersonalProfit,
  type BreakdownItem,
  type DailyBucket,
  type MonthlyBucket,
  type ProfitBasis,
} from './analytics';

export function SessionCompactList({
  sessions,
  basis = 'personal',
  onSelect,
}: {
  sessions: SessionRecord[];
  basis?: ProfitBasis;
  onSelect: (session: SessionRecord) => void;
}) {
  if (sessions.length === 0) {
    return (
      <div className="rounded-[8px] border border-hairline bg-obsidian px-4 py-8 text-center text-[13px] text-pewter">
        該当する実戦記録はありません
      </div>
    );
  }
  return (
    <ul className="divide-y divide-hairline overflow-hidden rounded-[8px] border border-hairline bg-obsidian">
      {sessions.map((s) => {
        const displayProfit = basis === 'personal' ? getSessionPersonalProfit(s) : s.netProfit;
        return (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => onSelect(s)}
              className="flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left active:bg-panel"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="shrink-0 font-num text-[11px] text-pewter">{s.dateKey}</span>
                  <span className="text-[13px] font-semibold leading-snug text-chalk">
                    {s.machineName}
                  </span>
                  <SettingBadges
                    confirmedSetting={s.confirmedSetting}
                    estimatedSetting={s.estimatedSetting}
                  />
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-pewter">
                  <span className="truncate">{s.hallSnapshot.name}</span>
                  <span className="font-num">投資 {formatYen(s.myInvestment)}</span>
                </div>
                {s.memo && (
                  <p className="mt-0.5 truncate text-[11px] text-brass/85">{s.memo}</p>
                )}
              </div>
              <AmountText amount={displayProfit} className="shrink-0 text-[16px] font-bold" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function DailyTable({
  buckets,
  onSelectDate,
}: {
  buckets: DailyBucket[];
  onSelectDate?: (dateKey: string) => void;
}) {
  if (buckets.length === 0) {
    return (
      <div className="border-b border-hairline bg-obsidian px-4 py-10 text-center text-[13px] text-pewter">
        この月の稼働データはまだありません
      </div>
    );
  }

  return (
    <ul className="divide-y divide-hairline border-b border-hairline bg-obsidian">
      {buckets.map((b) => {
        const inner = (
          <>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-num text-[14px] font-semibold text-chalk">{b.fullLabel}</span>
                <span className="font-num text-[11px] text-pewter">{b.playCount}台稼働</span>
                {b.isGroupDay && (
                  <span className="rounded-[4px] bg-brass/18 px-1.5 py-0.5 text-[9px] font-bold text-brass">
                    ノリ日
                  </span>
                )}
              </div>
              <div className="mt-0.5 font-num text-[11px] text-pewter">
                投資 {formatYen(b.investment)} / 回収 {formatYen(b.recovery)}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <AmountText amount={b.profit} className="text-[16px] font-bold" />
              {onSelectDate && <ChevronRight className="h-4 w-4 text-pewter/60" />}
            </div>
          </>
        );

        return (
          <li key={b.dateKey}>
            {onSelectDate ? (
              <button
                type="button"
                onClick={() => onSelectDate(b.dateKey)}
                className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left active:bg-panel"
              >
                {inner}
              </button>
            ) : (
              <div className="flex items-center justify-between gap-3 px-4 py-2.5">{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function MonthlyTable({
  buckets,
  onSelectMonth,
}: {
  buckets: MonthlyBucket[];
  onSelectMonth: (monthKey: string) => void;
}) {
  const hasAny = buckets.some((b) => b.count > 0);
  if (!hasAny) {
    return (
      <div className="border-b border-hairline bg-obsidian px-4 py-10 text-center text-[13px] text-pewter">
        この期間の月別データはまだありません
      </div>
    );
  }

  return (
    <ul className="divide-y divide-hairline border-b border-hairline bg-obsidian">
      {buckets.map((b) => (
        <li key={b.monthKey} className={b.count === 0 ? 'opacity-45' : ''}>
          <button
            type="button"
            onClick={() => onSelectMonth(b.monthKey)}
            className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left active:bg-panel"
          >
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="font-num text-[14px] font-semibold text-chalk">{b.label}</span>
                <span className="font-num text-[11px] text-pewter">
                  {b.count > 0 ? `${b.wins}勝${b.losses}敗（日別${b.winRate}%）` : '稼働なし'}
                </span>
              </div>
              {b.count > 0 && (
                <div className="mt-0.5 font-num text-[11px] text-pewter">
                  投資 {formatYen(b.investment)} / 回収 {formatYen(b.recovery)}
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {b.count > 0 ? (
                <AmountText amount={b.profit} className="text-[16px] font-bold" />
              ) : (
                <span className="font-num text-[13px] text-pewter">—</span>
              )}
              <ChevronRight className="h-4 w-4 text-pewter/60" />
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function BreakdownList({
  items,
  emptyLabel,
  unitLabel = '戦',
  showZeroRows = false,
  onSelectItem,
}: {
  items: BreakdownItem[];
  emptyLabel: string;
  unitLabel?: string;
  showZeroRows?: boolean;
  onSelectItem?: (item: BreakdownItem) => void;
}) {
  const visible = showZeroRows ? items : items.filter((i) => i.count > 0);
  const hasData = items.some((i) => i.count > 0);

  if (!hasData || visible.length === 0) {
    return (
      <div className="border-b border-hairline bg-obsidian px-4 py-10 text-center text-[13px] text-pewter">
        {emptyLabel}
      </div>
    );
  }

  const maxAbs = Math.max(1, ...visible.map((i) => Math.abs(i.profit)));

  return (
    <ul className="divide-y divide-hairline border-b border-hairline bg-obsidian">
      {visible.map((item) => {
        const barPct = item.count > 0 ? Math.min(100, (Math.abs(item.profit) / maxAbs) * 100) : 0;
        const barColor =
          item.profit > 0 ? 'bg-jade' : item.profit < 0 ? 'bg-crimson' : 'bg-pewter/50';

        const inner = (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-medium leading-snug text-chalk">{item.label}</div>
                <div className="mt-0.5 font-num text-[11px] text-pewter">
                  {item.count > 0
                    ? `${item.count}${unitLabel}（${item.wins}勝${item.losses}敗 / 勝率${item.winRate}%）`
                    : '稼働なし'}
                </div>
              </div>

              <div className="shrink-0 text-right">
                {item.count > 0 ? (
                  <>
                    <AmountText amount={item.profit} className="block text-[16px] font-bold" />
                    <div className="mt-0.5 font-num text-[11px] text-pewter">
                      平均 {formatYen(item.avgProfit, { showSign: true })}
                    </div>
                  </>
                ) : (
                  <span className="font-num text-[13px] text-pewter">—</span>
                )}
              </div>
            </div>

            {item.count > 0 && (
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-panel">
                <div
                  className={`h-full rounded-full ${barColor}`}
                  style={{ width: `${Math.max(4, barPct)}%` }}
                />
              </div>
            )}
          </>
        );

        return (
          <li key={item.key} className={item.count === 0 ? 'opacity-45' : ''}>
            {onSelectItem && item.count > 0 ? (
              <button
                type="button"
                onClick={() => onSelectItem(item)}
                className="w-full px-4 py-3 text-left active:bg-panel"
              >
                {inner}
              </button>
            ) : (
              <div className="px-4 py-3">{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
