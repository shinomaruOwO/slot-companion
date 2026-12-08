import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight, Pencil, Search } from 'lucide-react';
import { db } from '../../db/database';
import {
  renameHallAcrossSessions,
  renameMachineAcrossSessions,
} from '../../db/repositories';
import type { SessionRecord } from '../../db/types';
import { AmountText } from '../../components/AmountText';
import { BottomSheet } from '../../components/BottomSheet';
import { formatYen } from '../session/calculations';
import { SessionDetailModal } from '../session/SessionDetailModal';
import {
  buildCumulativeSeriesFromDays,
  buildCumulativeSeriesFromSessions,
  buildHallBreakdown,
  buildMachineBreakdown,
  buildMonthlyBucketsFromDays,
  buildWeekdayBreakdownFromDays,
  calcAnalyticsSummaryFromDays,
  filterEffectiveDays,
  flattenPlaySessions,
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

interface AnalyticsScreenProps {
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

const SCOPE_OPTIONS: { value: AnalyticsScope; label: string }[] = [
  { value: 'this_month', label: '今月' },
  { value: 'last_month', label: '先月' },
  { value: 'last_3m', label: '3ヶ月' },
  { value: 'year', label: '年別' },
  { value: 'all', label: '全期間' },
];

export function AnalyticsScreen({ onNotify }: AnalyticsScreenProps) {
  const now = useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();

  const allSessions = useLiveQuery(() => db.sessions.toArray(), []) ?? [];
  const allSettlements = useLiveQuery(() => db.dayGroupSettlements.toArray(), []) ?? [];

  const [scope, setScope] = useState<AnalyticsScope>('year');
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [styleFilter, setStyleFilter] = useState<PlayStyleFilter>('all');
  const [chartMode, setChartMode] = useState<ChartMode>('slump');
  const [breakdownTab, setBreakdownTab] = useState<BreakdownTab>('monthly');
  const [sortKey, setSortKey] = useState<SortKey>('profit');

  // ドリルダウン（機種別・店舗別の詳細シート）
  const [drilldown, setDrilldown] = useState<{
    kind: 'machine' | 'hall';
    label: string;
  } | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameText, setRenameText] = useState('');

  // 横断検索シート
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // 実戦詳細モーダル
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const selectedSession =
    useLiveQuery(
      () => (selectedSessionId ? db.sessions.get(selectedSessionId) : undefined),
      [selectedSessionId]
    ) ?? null;

  const availableYears = useMemo(
    () => getAvailableYears(allSessions, allSettlements, currentYear),
    [allSessions, allSettlements, currentYear]
  );

  const filteredDays = useMemo(
    () => filterEffectiveDays(allSessions, allSettlements, scope, selectedYear, styleFilter, now),
    [allSessions, allSettlements, scope, selectedYear, styleFilter, now]
  );

  const filteredPlaySessions = useMemo(
    () => flattenPlaySessions(filteredDays),
    [filteredDays]
  );

  const summary = useMemo(
    () => calcAnalyticsSummaryFromDays(filteredDays),
    [filteredDays]
  );

  const cumulativePoints = useMemo(
    () => buildCumulativeSeriesFromDays(filteredDays, scope),
    [filteredDays, scope]
  );

  const monthlyBuckets = useMemo(
    () => buildMonthlyBucketsFromDays(filteredDays, scope, selectedYear),
    [filteredDays, scope, selectedYear]
  );

  const machineBreakdown = useMemo(() => {
    const list = buildMachineBreakdown(filteredPlaySessions);
    return [...list].sort((a, b) =>
      sortKey === 'profit'
        ? b.profit - a.profit || b.count - a.count
        : b.count - a.count || b.profit - a.profit
    );
  }, [filteredPlaySessions, sortKey]);

  const hallBreakdown = useMemo(() => {
    const list = buildHallBreakdown(filteredPlaySessions);
    return [...list].sort((a, b) =>
      sortKey === 'profit'
        ? b.profit - a.profit || b.count - a.count
        : b.count - a.count || b.profit - a.profit
    );
  }, [filteredPlaySessions, sortKey]);

  const weekdayBreakdown = useMemo(
    () => buildWeekdayBreakdownFromDays(filteredDays),
    [filteredDays]
  );

  // ドリルダウン対象の実戦データ
  const drilldownSessions = useMemo(() => {
    if (!drilldown) return [];
    return filteredPlaySessions
      .filter((s) =>
        drilldown.kind === 'machine'
          ? (s.machineName.trim() || '未設定') === drilldown.label
          : (s.hallSnapshot.name.trim() || '店舗未設定') === drilldown.label
      )
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey) || b.startedAt - a.startedAt);
  }, [drilldown, filteredPlaySessions]);

  const drilldownStat = useMemo(() => {
    if (!drilldown) return null;
    const list = drilldown.kind === 'machine' ? machineBreakdown : hallBreakdown;
    return list.find((i) => i.label === drilldown.label) ?? null;
  }, [drilldown, machineBreakdown, hallBreakdown]);

  const drilldownSeries = useMemo(
    () => buildCumulativeSeriesFromSessions(drilldownSessions),
    [drilldownSessions]
  );

  // 横断検索結果
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const completed = allSessions
      .filter((s) => s.status === 'completed')
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey) || b.startedAt - a.startedAt);
    if (!q) return completed.slice(0, 30);
    return completed
      .filter(
        (s) =>
          s.machineName.toLowerCase().includes(q) ||
          s.hallSnapshot.name.toLowerCase().includes(q) ||
          s.memo.toLowerCase().includes(q) ||
          s.dateKey.includes(q)
      )
      .slice(0, 80);
  }, [allSessions, searchQuery]);

  const scopeTitle = useMemo(() => {
    if (scope === 'this_month') return `${now.getMonth() + 1}月（今月）`;
    if (scope === 'last_month') {
      const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return `${last.getFullYear()}年${last.getMonth() + 1}月`;
    }
    if (scope === 'last_3m') return '直近3ヶ月';
    if (scope === 'year') return `${selectedYear}年`;
    return '全期間';
  }, [scope, selectedYear, now]);

  const minYear = Math.min(...availableYears, currentYear - 5);
  const maxYear = Math.max(...availableYears, currentYear);

  const handleOpenDrilldown = (kind: 'machine' | 'hall', item: BreakdownItem) => {
    setDrilldown({ kind, label: item.label });
    setRenaming(false);
    setRenameText(item.label);
  };

  const handleRenameSubmit = async () => {
    if (!drilldown) return;
    const next = renameText.trim();
    if (!next || next === drilldown.label) {
      setRenaming(false);
      return;
    }
    const updatedCount =
      drilldown.kind === 'machine'
        ? await renameMachineAcrossSessions(drilldown.label, next)
        : await renameHallAcrossSessions(drilldown.label, next);
    setRenaming(false);
    setDrilldown({ kind: drilldown.kind, label: next });
    onNotify(`${updatedCount}件の記録を「${next}」に統一しました`);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-28">
      {/* ヘッダー：期間切替・検索・稼働スタイルフィルタ */}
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
              <h1 className="min-w-[80px] text-center font-num text-[19px] font-semibold tracking-tight text-chalk">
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
              {scopeTitle}データ
            </h1>
          )}

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-hairline bg-obsidian px-2.5 text-[12px] font-medium text-chalk active:border-brass active:text-brass"
          >
            <Search className="h-3.5 w-3.5 text-brass" />
            <span>検索</span>
          </button>
        </div>

        {/* 5期間ピル切替 */}
        <div className="grid grid-cols-5 gap-1 border-b border-hairline px-3 py-2">
          {SCOPE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setScope(opt.value)}
              className={`h-7 rounded-[6px] text-[11px] font-semibold transition-colors ${
                scope === opt.value
                  ? 'bg-brass text-obsidian'
                  : 'border border-hairline bg-obsidian text-pewter'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* 稼働スタイルフィルタ（日単位） */}
        <div className="flex items-center justify-between gap-2 px-4 py-2">
          <span className="text-[11px] text-pewter">対象稼働（日単位）</span>
          <div className="flex gap-1.5">
            {(
              [
                ['all', 'すべて'],
                ['solo', 'ピン日'],
                ['group', 'ノリ打ち日'],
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

      {/* サマリーストリップ */}
      <section className="border-b border-hairline bg-panel">
        <div className="flex items-end justify-between gap-3 px-4 pt-3.5 pb-3">
          <div>
            <div className="text-[11px] font-medium text-pewter">{scopeTitle}の合計収支</div>
            <AmountText
              amount={summary.totalProfit}
              className="mt-0.5 block text-[36px] font-bold leading-none tracking-tight"
            />
          </div>

          <div className="text-right">
            <div className="text-[11px] font-medium text-pewter">日別勝率</div>
            <div className="mt-0.5 font-num text-[24px] font-semibold leading-none text-chalk">
              {summary.activeDays > 0 ? `${summary.dayWinRate}%` : '—'}
            </div>
            <div className="mt-1 font-num text-[11px] text-pewter">
              {summary.activeDays > 0
                ? `${summary.dayWins}勝 ${summary.dayLosses}敗${summary.dayDraws > 0 ? ` ${summary.dayDraws}分` : ''}`
                : '稼働 0日'}
            </div>
          </div>
        </div>

        {/* 6指標グリッド */}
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
            <span className="text-[11px] text-pewter">1日平均</span>
            {summary.activeDays > 0 ? (
              <AmountText amount={summary.avgProfitPerDay} className="text-[15px] font-semibold" />
            ) : (
              <span className="font-num text-[15px] text-pewter">—</span>
            )}
          </div>
          <div className="flex items-baseline justify-between bg-obsidian/70 px-4 py-2">
            <span className="text-[11px] text-pewter">台別勝率</span>
            <span className="font-num text-[13px] font-semibold text-chalk">
              {summary.count > 0 ? `${summary.winRate}%（${summary.wins}勝${summary.losses}敗）` : '—'}
            </span>
          </div>
          <div className="flex items-baseline justify-between bg-obsidian/70 px-4 py-2">
            <span className="text-[11px] text-pewter">1台平均</span>
            {summary.count > 0 ? (
              <AmountText
                amount={summary.avgProfitPerSession}
                className="text-[14px] font-semibold"
              />
            ) : (
              <span className="font-num text-[14px] text-pewter">—</span>
            )}
          </div>
        </div>

        {/* 稼働数・ベスト／ワースト・ノリ精算調整額 */}
        <div className="space-y-1 border-t border-hairline bg-panel px-4 py-2 text-[11px] text-pewter">
          <div className="flex items-center justify-between">
            <span className="font-num">
              稼働 {summary.activeDays}日 / {summary.count}台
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
          {summary.totalTransferAmount !== 0 && (
            <div className="flex items-center justify-between border-t border-hairline/60 pt-1">
              <span>ノリ打ち精算の調整累計（台実収支との差額）</span>
              <AmountText
                amount={summary.totalTransferAmount}
                className="text-[12px] font-semibold"
              />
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
          <h2 className="text-[13px] font-semibold text-chalk">
            内訳データ
            {(breakdownTab === 'machine' || breakdownTab === 'hall') && (
              <span className="ml-1.5 text-[11px] font-normal text-pewter">（タップで詳細）</span>
            )}
          </h2>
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
          <BreakdownList
            items={machineBreakdown}
            emptyLabel="この期間の機種別データはありません"
            unitLabel="台"
            onSelectItem={(item) => handleOpenDrilldown('machine', item)}
          />
        )}
        {breakdownTab === 'hall' && (
          <BreakdownList
            items={hallBreakdown}
            emptyLabel="この期間の店舗別データはありません"
            unitLabel="台"
            onSelectItem={(item) => handleOpenDrilldown('hall', item)}
          />
        )}
        {breakdownTab === 'weekday' && (
          <BreakdownList
            items={weekdayBreakdown}
            emptyLabel="この期間の曜日別データはありません"
            unitLabel="日"
            showZeroRows
          />
        )}
      </section>

      {/* 機種別・店舗別 詳細ドリルダウンシート（＋一括名寄せ） */}
      <BottomSheet
        open={drilldown !== null}
        onClose={() => setDrilldown(null)}
        title={drilldown?.label ?? ''}
        subtitle={`${scopeTitle}・${drilldown?.kind === 'machine' ? '機種別詳細（台実収支）' : '店舗別詳細（台実収支）'}`}
      >
        {drilldown && drilldownStat && (
          <div className="space-y-4">
            {/* 名寄せ（表記統一・一括リネーム） */}
            <div className="rounded-[8px] border border-hairline bg-obsidian p-3">
              {!renaming ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] text-pewter">表記ゆれの整理・統合</span>
                  <button
                    type="button"
                    onClick={() => {
                      setRenameText(drilldown.label);
                      setRenaming(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-[6px] border border-hairline bg-panel px-2.5 py-1 text-[12px] font-medium text-brass"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    名称を一括変更
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="block text-[11px] text-pewter">
                    全期間の同じ名称をまとめて変更（既存名にすると統合されます）
                  </label>
                  <input
                    type="text"
                    value={renameText}
                    onChange={(e) => setRenameText(e.target.value)}
                    className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk focus:border-brass focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setRenaming(false)}
                      className="h-9 flex-1 rounded-[6px] border border-hairline bg-panel text-[12px] text-pewter"
                    >
                      キャンセル
                    </button>
                    <button
                      type="button"
                      onClick={handleRenameSubmit}
                      className="h-9 flex-1 rounded-[6px] bg-brass text-[12px] font-bold text-obsidian"
                    >
                      一括変更する
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* サマリー */}
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[8px] border border-hairline bg-hairline">
              <div className="bg-obsidian px-3.5 py-2.5">
                <div className="text-[11px] text-pewter">合計収支</div>
                <AmountText amount={drilldownStat.profit} className="mt-0.5 block text-[20px] font-bold" />
              </div>
              <div className="bg-obsidian px-3.5 py-2.5">
                <div className="text-[11px] text-pewter">勝率 / 平均</div>
                <div className="mt-0.5 font-num text-[14px] font-semibold text-chalk">
                  {drilldownStat.winRate}%（{drilldownStat.wins}勝{drilldownStat.losses}敗）
                </div>
                <div className="font-num text-[11px] text-pewter">
                  平均 {formatYen(drilldownStat.avgProfit, { showSign: true })}
                </div>
              </div>
              <div className="bg-obsidian px-3.5 py-2">
                <div className="text-[11px] text-pewter">総投資 / 総回収</div>
                <div className="mt-0.5 font-num text-[12px] text-chalk">
                  {formatYen(drilldownStat.investment)} / {formatYen(drilldownStat.recovery)}
                </div>
              </div>
              <div className="bg-obsidian px-3.5 py-2">
                <div className="text-[11px] text-pewter">回収率</div>
                <div
                  className={`mt-0.5 font-num text-[15px] font-semibold ${
                    drilldownStat.returnRate === null
                      ? 'text-pewter'
                      : drilldownStat.returnRate >= 100
                        ? 'text-jade'
                        : 'text-crimson'
                  }`}
                >
                  {drilldownStat.returnRate === null ? '—' : `${drilldownStat.returnRate.toFixed(1)}%`}
                </div>
              </div>
            </div>

            {/* 推移グラフ */}
            {drilldownSeries.length >= 2 && (
              <div className="overflow-hidden rounded-[8px] border border-hairline">
                <SlumpLineChart points={drilldownSeries} />
              </div>
            )}

            {/* 実戦一覧 */}
            <div>
              <h3 className="mb-2 text-[12px] font-semibold text-pewter">
                実戦履歴（{drilldownSessions.length}件・タップで編集）
              </h3>
              <SessionCompactList
                sessions={drilldownSessions}
                onSelect={(s) => setSelectedSessionId(s.id)}
              />
            </div>
          </div>
        )}
      </BottomSheet>

      {/* 過去実戦 横断検索シート */}
      <BottomSheet
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="実戦記録を検索"
        subtitle="機種名・店舗名・メモ・日付（例: 2026-09）で検索"
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-pewter" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="キーワードを入力…"
              className="h-11 w-full rounded-[8px] border border-hairline bg-obsidian pr-3 pl-9 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
            />
          </div>
          <div className="text-[11px] text-pewter">
            {searchQuery.trim()
              ? `一致 ${searchResults.length}件`
              : `最新 ${searchResults.length}件を表示`}
          </div>
          <SessionCompactList
            sessions={searchResults}
            onSelect={(s) => setSelectedSessionId(s.id)}
          />
        </div>
      </BottomSheet>

      {/* 実戦詳細・編集モーダル */}
      <SessionDetailModal
        session={selectedSession}
        onClose={() => setSelectedSessionId(null)}
        onNotify={onNotify}
      />
    </div>
  );
}

function SessionCompactList({
  sessions,
  onSelect,
}: {
  sessions: SessionRecord[];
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
      {sessions.map((s) => (
        <li key={s.id}>
          <button
            type="button"
            onClick={() => onSelect(s)}
            className="flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left active:bg-panel"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="shrink-0 font-num text-[11px] text-pewter">{s.dateKey}</span>
                <span className="truncate text-[13px] font-semibold text-chalk">
                  {s.machineName}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-pewter">
                <span className="truncate">{s.hallSnapshot.name}</span>
                <span className="font-num">投資 {formatYen(s.myInvestment)}</span>
              </div>
              {s.memo && (
                <p className="mt-0.5 truncate text-[11px] text-brass/85">{s.memo}</p>
              )}
            </div>
            <AmountText amount={s.netProfit} className="shrink-0 text-[16px] font-bold" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function MonthlyTable({ buckets }: { buckets: ReturnType<typeof buildMonthlyBucketsFromDays> }) {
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
                {b.count > 0 ? `${b.wins}勝${b.losses}敗（日別${b.winRate}%）` : '稼働なし'}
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
                <div className="truncate text-[14px] font-medium text-chalk">{item.label}</div>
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
