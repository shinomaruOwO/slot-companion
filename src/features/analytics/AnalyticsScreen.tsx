import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { db } from '../../db/database';
import { AmountText } from '../../components/AmountText';
import { formatYen } from '../session/calculations';
import {
  buildCumulativeSeries,
  buildHallBreakdown,
  buildMachineBreakdown,
  buildMonthlyBuckets,
  buildWeekdayBreakdown,
  calcAnalyticsSummary,
  filterCompletedSessions,
  getAvailableYears,
  type AnalyticsScope,
  type BreakdownItem,
  type PlayStyleFilter,
} from './analytics';
import { SlumpLineChart } from './SlumpLineChart';
import { MonthlyBarChart } from './MonthlyBarChart';

type ChartMode = 'slump' | 'monthly';
type BreakdownTab = 'monthly' | 'machine' | 'hall' | 'weekday';
type SortKey = 'profit' | 'count';

export function AnalyticsScreen() {
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const allSessions = useLiveQuery(() => db.sessions.toArray(), []) ?? [];

  const [scope, setScope] = useState<AnalyticsScope>('year');
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [styleFilter, setStyleFilter] = useState<PlayStyleFilter>('all');
  const [chartMode, setChartMode] = useState<ChartMode>('slump');
  const [breakdownTab, setBreakdownTab] = useState<BreakdownTab>('monthly');
  const [sortKey, setSortKey] = useState<SortKey>('profit');

  const availableYears = useMemo(
    () => getAvailableYears(allSessions, currentYear),
    [allSessions, currentYear]
  );

  const filteredSessions = useMemo(
    () => filterCompletedSessions(allSessions, scope, selectedYear, styleFilter),
    [allSessions, scope, selectedYear, styleFilter]
  );

  const summary = useMemo(
    () => calcAnalyticsSummary(filteredSessions),
    [filteredSessions]
  );

  const cumulativePoints = useMemo(
    () => buildCumulativeSeries(filteredSessions, scope),
    [filteredSessions, scope]
  );

  const monthlyBuckets = useMemo(
    () => buildMonthlyBuckets(filteredSessions, scope, selectedYear),
    [filteredSessions, scope, selectedYear]
  );

  const machineBreakdown = useMemo(() => {
    const list = buildMachineBreakdown(filteredSessions);
    return [...list].sort((a, b) =>
      sortKey === 'profit'
        ? b.profit - a.profit || b.count - a.count
        : b.count - a.count || b.profit - a.profit
    );
  }, [filteredSessions, sortKey]);

  const hallBreakdown = useMemo(() => {
    const list = buildHallBreakdown(filteredSessions);
    return [...list].sort((a, b) =>
      sortKey === 'profit'
        ? b.profit - a.profit || b.count - a.count
        : b.count - a.count || b.profit - a.profit
    );
  }, [filteredSessions, sortKey]);

  const weekdayBreakdown = useMemo(
    () => buildWeekdayBreakdown(filteredSessions),
    [filteredSessions]
  );

  const minYear = Math.min(...availableYears, currentYear - 5);
  const maxYear = Math.max(...availableYears, currentYear);

  return (
    <div className="flex flex-1 flex-col overflow-y-auto pb-28">
      {/* ヘッダー：期間切替・稼働スタイルフィルタ */}
      <header className="border-b border-hairline bg-panel">
        <div className="flex items-center justify-between gap-2 border-b border-hairline px-3 py-2">
          {scope === 'year' ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={selectedYear <= minYear}
                onClick={() => setSelectedYear((y) => y - 1)}
                aria-label="前年"
                className="flex h-9 w-9 items-center justify-center rounded-[6px] text-pewter active:bg-panel-raised active:text-chalk disabled:opacity-35"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <h1 className="min-w-[84px] text-center font-num text-[19px] font-semibold tracking-tight text-chalk">
                {selectedYear}年
              </h1>
              <button
                type="button"
                disabled={selectedYear >= maxYear}
                onClick={() => setSelectedYear((y) => y + 1)}
                aria-label="翌年"
                className="flex h-9 w-9 items-center justify-center rounded-[6px] text-pewter active:bg-panel-raised active:text-chalk disabled:opacity-35"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          ) : (
            <h1 className="px-1.5 text-[18px] font-semibold tracking-tight text-chalk">
              全期間データ
            </h1>
          )}

          {/* 年別 / 全期間 切替 */}
          <div className="grid grid-cols-2 rounded-[7px] border border-hairline bg-obsidian p-0.5">
            <button
              type="button"
              onClick={() => setScope('year')}
              className={`h-7 rounded-[5px] px-2.5 text-[12px] font-semibold ${
                scope === 'year' ? 'bg-brass text-obsidian' : 'text-pewter'
              }`}
            >
              年別
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`h-7 rounded-[5px] px-2.5 text-[12px] font-semibold ${
                scope === 'all' ? 'bg-brass text-obsidian' : 'text-pewter'
              }`}
            >
              全期間
            </button>
          </div>
        </div>

        {/* 稼働スタイルフィルタ */}
        <div className="flex items-center justify-between gap-2 px-4 py-2">
          <span className="text-[11px] text-pewter">対象稼働</span>
          <div className="flex gap-1.5">
            {(
              [
                ['all', 'すべて'],
                ['solo', 'ピン'],
                ['group', 'ノリ打ち'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStyleFilter(val)}
                className={`h-7 rounded-[6px] border px-2.5 text-[12px] font-medium ${
                  styleFilter === val
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-obsidian text-pewter'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* 年間・通算サマリーストリップ */}
      <section className="border-b border-hairline bg-panel">
        <div className="flex items-end justify-between gap-3 px-4 pt-3.5 pb-3">
          <div>
            <div className="text-[11px] font-medium text-pewter">
              {scope === 'year' ? `${selectedYear}年の合計収支` : '通算の合計収支'}
            </div>
            <AmountText
              amount={summary.totalProfit}
              className="mt-0.5 block text-[36px] font-bold leading-none tracking-tight"
            />
          </div>

          <div className="text-right">
            <div className="text-[11px] font-medium text-pewter">勝率</div>
            <div className="mt-0.5 font-num text-[24px] font-semibold leading-none text-chalk">
              {summary.count > 0 ? `${summary.winRate}%` : '—'}
            </div>
            <div className="mt-1 font-num text-[11px] text-pewter">
              {summary.count > 0
                ? `${summary.wins}勝 ${summary.losses}敗${summary.draws > 0 ? ` ${summary.draws}分` : ''}`
                : '実戦 0件'}
            </div>
          </div>
        </div>

        {/* 4指標グリッド */}
        <div className="grid grid-cols-2 gap-px border-t border-hairline bg-hairline">
          <div className="flex items-baseline justify-between bg-obsidian/70 px-4 py-2">
            <span className="text-[11px] text-pewter">総投資</span>
            <span className="font-num text-[15px] font-semibold text-chalk">
              {formatYen(summary.totalInvestment)}
            </span>
          </div>
          <div className="flex items-baseline justify-between bg-obsidian/70 px-4 py-2">
            <span className="text-[11px] text-pewter">総回収</span>
            <span className="font-num text-[15px] font-semibold text-chalk">
              {formatYen(summary.totalRecovery)}
            </span>
          </div>
          <div className="flex items-baseline justify-between bg-obsidian/70 px-4 py-2">
            <span className="text-[11px] text-pewter">回収率</span>
            <span
              className={`font-num text-[15px] font-semibold ${
                summary.returnRate === null
                  ? 'text-pewter'
                  : summary.returnRate >= 100
                    ? 'text-jade'
                    : 'text-crimson'
              }`}
            >
              {summary.returnRate === null ? '—' : `${summary.returnRate.toFixed(1)}%`}
            </span>
          </div>
          <div className="flex items-baseline justify-between bg-obsidian/70 px-4 py-2">
            <span className="text-[11px] text-pewter">1戦平均</span>
            {summary.count > 0 ? (
              <AmountText amount={summary.avgProfitPerSession} className="text-[15px] font-semibold" />
            ) : (
              <span className="font-num text-[15px] text-pewter">—</span>
            )}
          </div>
        </div>

        {/* 稼働数・ベスト／ワースト */}
        <div className="flex items-center justify-between border-t border-hairline bg-panel px-4 py-2 text-[11px] text-pewter">
          <span className="font-num">
            稼働 {summary.activeDays}日 / {summary.count}戦
          </span>
          {summary.bestSession && summary.worstSession && (
            <div className="flex items-center gap-3">
              <span>
                最高{' '}
                <AmountText
                  amount={summary.bestSession.profit}
                  className="text-[12px] font-semibold"
                />
              </span>
              <span>
                最低{' '}
                <AmountText
                  amount={summary.worstSession.profit}
                  className="text-[12px] font-semibold"
                />
              </span>
            </div>
          )}
        </div>
      </section>

      {/* 推移グラフセクション */}
      <section className="mt-4">
        <div className="flex items-center justify-between px-4 pb-2">
          <h2 className="text-[13px] font-semibold text-chalk">収支推移グラフ</h2>
          <div className="grid grid-cols-2 rounded-[6px] border border-hairline bg-panel p-0.5">
            <button
              type="button"
              onClick={() => setChartMode('slump')}
              className={`h-7 rounded-[4px] px-2.5 text-[11px] font-semibold ${
                chartMode === 'slump' ? 'bg-brass text-obsidian' : 'text-pewter'
              }`}
            >
              累計推移
            </button>
            <button
              type="button"
              onClick={() => setChartMode('monthly')}
              className={`h-7 rounded-[4px] px-2.5 text-[11px] font-semibold ${
                chartMode === 'monthly' ? 'bg-brass text-obsidian' : 'text-pewter'
              }`}
            >
              月別棒
            </button>
          </div>
        </div>

        {chartMode === 'slump' ? (
          <SlumpLineChart points={cumulativePoints} />
        ) : (
          <MonthlyBarChart buckets={monthlyBuckets} />
        )}
      </section>

      {/* 内訳分析セクション */}
      <section className="mt-5">
        <div className="flex items-center justify-between px-4 pb-2">
          <h2 className="text-[13px] font-semibold text-chalk">内訳データ</h2>
          {(breakdownTab === 'machine' || breakdownTab === 'hall') && (
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setSortKey('profit')}
                className={`h-6 rounded-[5px] border px-2 text-[11px] font-medium ${
                  sortKey === 'profit'
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-panel text-pewter'
                }`}
              >
                収支順
              </button>
              <button
                type="button"
                onClick={() => setSortKey('count')}
                className={`h-6 rounded-[5px] border px-2 text-[11px] font-medium ${
                  sortKey === 'count'
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-panel text-pewter'
                }`}
              >
                稼働順
              </button>
            </div>
          )}
        </div>

        {/* 4タブ */}
        <div className="grid grid-cols-4 border-y border-hairline bg-panel">
          {(
            [
              ['monthly', '月別'],
              ['machine', '機種別'],
              ['hall', '店舗別'],
              ['weekday', '曜日別'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setBreakdownTab(key)}
              className={`h-10 text-[12px] font-semibold transition-colors ${
                breakdownTab === key
                  ? 'border-b-2 border-brass text-chalk'
                  : 'text-pewter active:text-chalk'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {breakdownTab === 'monthly' && (
          <MonthlyTable
            buckets={scope === 'year' ? monthlyBuckets : [...monthlyBuckets].reverse()}
          />
        )}
        {breakdownTab === 'machine' && (
          <BreakdownList items={machineBreakdown} emptyLabel="この期間の機種別データはありません" />
        )}
        {breakdownTab === 'hall' && (
          <BreakdownList items={hallBreakdown} emptyLabel="この期間の店舗別データはありません" />
        )}
        {breakdownTab === 'weekday' && (
          <BreakdownList
            items={weekdayBreakdown}
            emptyLabel="この期間の曜日別データはありません"
            showZeroRows
          />
        )}
      </section>
    </div>
  );
}

function MonthlyTable({ buckets }: { buckets: ReturnType<typeof buildMonthlyBuckets> }) {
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
        <li
          key={b.monthKey}
          className={`flex items-center justify-between gap-3 px-4 py-2.5 ${
            b.count === 0 ? 'opacity-45' : ''
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="font-num text-[14px] font-semibold text-chalk">{b.label}</span>
              <span className="font-num text-[11px] text-pewter">
                {b.count > 0 ? `${b.wins}勝${b.losses}敗（${b.winRate}%）` : '稼働なし'}
              </span>
            </div>
            {b.count > 0 && (
              <div className="mt-0.5 font-num text-[11px] text-pewter">
                投資 {formatYen(b.investment)} / 回収 {formatYen(b.recovery)}
              </div>
            )}
          </div>
          {b.count > 0 ? (
            <AmountText amount={b.profit} className="shrink-0 text-[16px] font-bold" />
          ) : (
            <span className="font-num text-[13px] text-pewter">—</span>
          )}
        </li>
      ))}
    </ul>
  );
}

function BreakdownList({
  items,
  emptyLabel,
  showZeroRows = false,
}: {
  items: BreakdownItem[];
  emptyLabel: string;
  showZeroRows?: boolean;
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

        return (
          <li
            key={item.key}
            className={`px-4 py-3 ${item.count === 0 ? 'opacity-45' : ''}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-medium text-chalk">{item.label}</div>
                <div className="mt-0.5 font-num text-[11px] text-pewter">
                  {item.count > 0
                    ? `${item.count}戦（${item.wins}勝${item.losses}敗 / 勝率${item.winRate}%）`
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
          </li>
        );
      })}
    </ul>
  );
}
