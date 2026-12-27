import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { DayGroupSettlement, MemberPreset, SessionRecord } from '../src/db/types';
import {
  buildBreakdownRankings,
  buildCumulativeSeriesFromDays,
  buildDailyBucketsFromDays,
  buildDayProfitRankings,
  buildGroupAffinityAnalytics,
  buildHallBreakdown,
  buildInvestmentBandStats,
  buildMachineBreakdown,
  buildMonthlyBucketsFromDays,
  buildProfitDistribution,
  buildSessionProfitRankings,
  calcAnalyticsSummaryFromDays,
  filterSessionsByMediaKind,
  isMachineNameSet,
  calcBestWorstRecords,
  calcSessionBestWorst,
  calcStreakAndDrawdown,
  filterEffectiveDays,
  formatScopeTitle,
  getMonthlyStatusByYear,
  resolveSessionMediaKind,
  type AnalyticsScopeParams,
} from '../src/features/analytics/analytics';
import { buildChartYScale } from '../src/features/analytics/chartUtils';

function makeSession(overrides: Partial<SessionRecord>): SessionRecord {
  const myInvestment = overrides.myInvestment ?? 10000;
  const myRecovery = overrides.myRecovery ?? 20000;
  return {
    id: overrides.id ?? 's1',
    status: 'completed',
    dateKey: overrides.dateKey ?? '2026-03-10',
    startedAt: 1000,
    endedAt: 2000,
    hallId: 'h1',
    hallSnapshot: { name: 'テストホール', exchangeRateLabel: '等価', replayMemo: '' },
    machineName: overrides.machineName ?? 'ヴァルヴレイヴ',
    playStyle: overrides.playStyle ?? 'solo',
    myInvestment,
    investmentLogs: [],
    myRecovery,
    groupSettlement: overrides.groupSettlement ?? null,
    netProfit: overrides.netProfit ?? myRecovery - myInvestment,
    memo: '',
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

const sessions: SessionRecord[] = [
  makeSession({
    id: 's-mar10',
    dateKey: '2026-03-10',
    myInvestment: 20000,
    myRecovery: 70000,
    netProfit: 50000,
    machineName: 'からくりサーカス',
  }),
  makeSession({
    id: 's-mar20',
    dateKey: '2026-03-20',
    myInvestment: 25000,
    myRecovery: 10000,
    netProfit: -15000,
    machineName: 'モンキーターンV',
  }),
  makeSession({
    id: 's-may05',
    dateKey: '2026-05-05',
    myInvestment: 10000,
    myRecovery: 40000,
    netProfit: 30000,
    machineName: 'モンキーターンV',
  }),
  makeSession({
    id: 's-nov15',
    dateKey: '2025-11-15',
    myInvestment: 10000,
    myRecovery: 15000,
    netProfit: 5000,
  }),
];

const settlements: DayGroupSettlement[] = [
  {
    id: 'st-mar10',
    dateKey: '2026-03-10',
    mode: 'detailed',
    members: [{ id: 'm1', name: '友達A', netProfit: -10000 }],
    myRawProfit: 50000,
    groupTotalProfit: 40000,
    headcount: 2,
    perPersonProfit: 20000,
    myTransferAmount: -30000,
    memo: '',
    createdAt: 1000,
    updatedAt: 1000,
  },
  {
    id: 'st-mar25',
    dateKey: '2026-03-25',
    mode: 'rough_mine',
    members: [],
    myRawProfit: 0,
    groupTotalProfit: 10000,
    headcount: 2,
    perPersonProfit: 10000,
    myTransferAmount: 10000,
    memo: '精算のみ',
    createdAt: 1000,
    updatedAt: 1000,
  },
];

describe('analytics', () => {
  it('個人実収支モードはノリ精算差額と精算のみ日を除外し、精算後モードは反映する', () => {
    const marParams: AnalyticsScopeParams = {
      scope: 'month',
      selectedMonthKey: '2026-03',
      rangeStartMonthKey: '2026-03',
      rangeEndMonthKey: '2026-05',
      selectedYear: 2026,
    };

    const personalDays = filterEffectiveDays(sessions, settlements, marParams, 'all', 'personal');
    assert.equal(personalDays.length, 2);

    const personalSummary = calcAnalyticsSummaryFromDays(personalDays, 'personal');
    assert.equal(personalSummary.totalProfit, 35000);
    assert.equal(personalSummary.settledTotalProfit, 5000);
    assert.equal(personalSummary.totalTransferAmount, -30000);
    assert.equal(personalSummary.hasGroupAdjustment, true);
    assert.equal(personalSummary.totalInvestment, 45000);
    assert.equal(personalSummary.totalRecovery, 80000);

    const settledDays = filterEffectiveDays(sessions, settlements, marParams, 'all', 'settled');
    assert.equal(settledDays.length, 3);
    const settledSummary = calcAnalyticsSummaryFromDays(settledDays, 'settled');
    assert.equal(settledSummary.totalProfit, 15000);
  });

  it('比較ライン付きの累計推移シリーズが同軸で生成される', () => {
    const marParams: AnalyticsScopeParams = {
      scope: 'month',
      selectedMonthKey: '2026-03',
      rangeStartMonthKey: '2026-03',
      rangeEndMonthKey: '2026-05',
      selectedYear: 2026,
    };
    const days = filterEffectiveDays(sessions, settlements, marParams, 'all', 'personal');
    const series = buildCumulativeSeriesFromDays(days, 'month', 'personal', true);
    assert.equal(series.length, 2);
    assert.equal(series[0].cumulativeProfit, 50000);
    assert.equal(series[0].comparisonCumulativeProfit, 20000);
    assert.equal(series[1].cumulativeProfit, 35000);
    assert.equal(series[1].comparisonCumulativeProfit, 5000);
  });

  it('期間指定（3月〜5月）で稼働ゼロの空き月が補完される', () => {
    const rangeParams: AnalyticsScopeParams = {
      scope: 'range',
      selectedMonthKey: '2026-03',
      rangeStartMonthKey: '2026-03',
      rangeEndMonthKey: '2026-05',
      selectedYear: 2026,
    };
    assert.equal(formatScopeTitle(rangeParams), '2026年3月〜5月');
    const days = filterEffectiveDays(sessions, settlements, rangeParams, 'all', 'personal');
    const buckets = buildMonthlyBucketsFromDays(days, rangeParams, 'personal');
    assert.deepEqual(
      buckets.map((b) => [b.label, b.profit, b.count]),
      [
        ['3月', 35000, 2],
        ['4月', 0, 0],
        ['5月', 30000, 1],
      ]
    );
  });

  it('年またぎ・逆順の期間指定でも正規化され年プレフィックス付きで生成される', () => {
    const crossYearParams: AnalyticsScopeParams = {
      scope: 'range',
      selectedMonthKey: '2026-02',
      rangeStartMonthKey: '2026-02',
      rangeEndMonthKey: '2025-11',
      selectedYear: 2026,
    };
    assert.equal(formatScopeTitle(crossYearParams), '2025年11月〜2026年2月');
    const days = filterEffectiveDays(sessions, settlements, crossYearParams, 'all', 'personal');
    const buckets = buildMonthlyBucketsFromDays(days, crossYearParams, 'personal');
    assert.deepEqual(
      buckets.map((b) => [b.label, b.profit]),
      [
        ['25/11', 5000],
        ['25/12', 0],
        ['26/1', 0],
        ['26/2', 0],
      ]
    );
  });

  it('単月日別バケット・年月ピッカー・Y軸スケール計算が正しく動作する', () => {
    const marParams: AnalyticsScopeParams = {
      scope: 'month',
      selectedMonthKey: '2026-03',
      rangeStartMonthKey: '2026-03',
      rangeEndMonthKey: '2026-03',
      selectedYear: 2026,
    };
    const days = filterEffectiveDays(sessions, settlements, marParams, 'all', 'personal');
    const daily = buildDailyBucketsFromDays(days, 'personal');
    assert.deepEqual(
      daily.map((d) => [d.fullLabel, d.profit, d.isGroupDay]),
      [
        ['3/10', 50000, true],
        ['3/20', -15000, false],
      ]
    );

    const picker = getMonthlyStatusByYear(sessions, settlements, 2026, 'personal');
    assert.equal(picker.length, 12);
    assert.equal(picker[2].profit, 35000);
    assert.equal(picker[3].activeDays, 0);
    assert.equal(picker[4].profit, 30000);

    const zeroScale = buildChartYScale([0]);
    assert.equal(zeroScale.maxVal, 10000);
    assert.equal(zeroScale.minVal, -10000);
    assert.equal(zeroScale.zeroRatio, 0.5);
  });

  it('立ち回り傾向（収支分布・投資帯別・連勝連敗・最大ドローダウン）が正しく算出される', () => {
    const allParams: AnalyticsScopeParams = {
      scope: 'all',
      selectedMonthKey: '2026-05',
      rangeStartMonthKey: '2025-11',
      rangeEndMonthKey: '2026-05',
      selectedYear: 2026,
    };
    const days = filterEffectiveDays(sessions, settlements, allParams, 'all', 'personal');
    const dist = buildProfitDistribution(sessions, 'personal');
    assert.equal(dist.find((b) => b.key === 'p50')?.count, 1);
    assert.equal(dist.find((b) => b.key === 'p20')?.count, 1);
    assert.equal(dist.find((b) => b.key === 'p0')?.count, 1);
    assert.equal(dist.find((b) => b.key === 'm20')?.count, 1);

    const bands = buildInvestmentBandStats(sessions, 'personal');
    // 〜1万円: s-may05 (+30k) と s-nov15 (+5k) の2台（勝率100%）
    const u10 = bands.find((b) => b.key === 'u10');
    assert.equal(u10?.count, 2);
    assert.equal(u10?.winRate, 100);
    assert.equal(u10?.totalProfit, 35000);

    // 1〜3万円: s-mar10 (+50k) と s-mar20 (-15k) の2台（勝率50%）
    const u30 = bands.find((b) => b.key === 'u30');
    assert.equal(u30?.count, 2);
    assert.equal(u30?.winRate, 50);

    // 累計推移（個人）：+5k -> +55k -> +40k（DD -15k）-> +70k
    const streaks = calcStreakAndDrawdown(days, sessions, 'personal');
    assert.equal(streaks.maxDayWinStreak, 2);
    assert.equal(streaks.maxDayLossStreak, 1);
    assert.equal(streaks.currentDayStreak.type, 'win');
    assert.equal(streaks.currentDayStreak.count, 1);
    assert.equal(streaks.maxDrawdown, -15000);
  });

  it('ノリ打ち相性分析がメンバー別・精算バランスを集計できる', () => {
    const marParams: AnalyticsScopeParams = {
      scope: 'month',
      selectedMonthKey: '2026-03',
      rangeStartMonthKey: '2026-03',
      rangeEndMonthKey: '2026-03',
      selectedYear: 2026,
    };
    const presetMembers: MemberPreset[] = [
      { id: 'pm-a', name: '友達A', memo: '', createdAt: 1, updatedAt: 1 },
    ];
    const settledDays = filterEffectiveDays(sessions, settlements, marParams, 'all', 'settled');
    const affinity = buildGroupAffinityAnalytics(settledDays, presetMembers);
    assert.equal(affinity.groupDaysCount, 2); // 3/10 と 3/25
    assert.equal(affinity.totalPaid, 30000);
    assert.equal(affinity.totalReceived, 10000);
    assert.equal(affinity.netTransfer, -20000);
    assert.equal(affinity.members.length, 1);
    assert.equal(affinity.members[0].name, '友達A');
    assert.equal(affinity.members[0].isPreset, true);
    assert.equal(affinity.members[0].totalFinalProfit, 20000);
  });

  it('1日・1台・機種ごとの最高勝ち額（>0）と最大負け額（<0）が正しく算出される', () => {
    const allParams: AnalyticsScopeParams = {
      scope: 'all',
      selectedMonthKey: '2026-05',
      rangeStartMonthKey: '2025-11',
      rangeEndMonthKey: '2026-05',
      selectedYear: 2026,
    };
    const days = filterEffectiveDays(sessions, settlements, allParams, 'all', 'personal');
    const bw = calcBestWorstRecords(days, sessions, 'personal');
    assert.equal(bw.bestDayWin?.profit, 50000);
    assert.equal(bw.bestDayWin?.dateKey, '2026-03-10');
    assert.equal(bw.worstDayLoss?.profit, -15000);
    assert.equal(bw.worstDayLoss?.dateKey, '2026-03-20');
    assert.equal(bw.bestSessionWin?.machineName, 'からくりサーカス');
    assert.equal(bw.worstSessionLoss?.machineName, 'モンキーターンV');

    // 全勝の機種では最大負けが null になる
    const karakuriOnly = sessions.filter((s) => s.machineName === 'からくりサーカス');
    const karakuriBw = calcSessionBestWorst(karakuriOnly, 'personal');
    assert.equal(karakuriBw.bestSessionWin?.profit, 50000);
    assert.equal(karakuriBw.worstSessionLoss, null);
  });

  it('勝ち額順ランキング・負け額順ランキング（1台・1日・機種別）が正しく順位付けされる', () => {
    const allParams: AnalyticsScopeParams = {
      scope: 'all',
      selectedMonthKey: '2026-05',
      rangeStartMonthKey: '2025-11',
      rangeEndMonthKey: '2026-05',
      selectedYear: 2026,
    };
    const days = filterEffectiveDays(sessions, settlements, allParams, 'all', 'personal');

    const sessionRanks = buildSessionProfitRankings(sessions, 'personal');
    assert.deepEqual(
      sessionRanks.wins.map((r) => [r.rank, r.session.id, r.profit]),
      [
        [1, 's-mar10', 50000],
        [2, 's-may05', 30000],
        [3, 's-nov15', 5000],
      ]
    );
    assert.deepEqual(
      sessionRanks.losses.map((r) => [r.rank, r.session.id, r.profit]),
      [[1, 's-mar20', -15000]]
    );

    const dayRanks = buildDayProfitRankings(days, 'personal');
    assert.equal(dayRanks.wins[0].profit, 50000);
    assert.equal(dayRanks.wins[1].profit, 30000);
    assert.equal(dayRanks.losses[0].profit, -15000);

    const machineList = buildMachineBreakdown(
      [
        ...sessions,
        makeSession({
          id: 's-loss-heavy',
          dateKey: '2026-05-10',
          machineName: 'L 東京喰種',
          myInvestment: 60000,
          myRecovery: 0,
          netProfit: -60000,
        }),
      ],
      'personal'
    );
    const machineRanks = buildBreakdownRankings(machineList);
    assert.equal(machineRanks.wins[0].item.label, 'からくりサーカス');
    assert.equal(machineRanks.wins[0].item.profit, 50000);
    assert.equal(machineRanks.losses[0].item.label, 'L 東京喰種');
    assert.equal(machineRanks.losses[0].item.profit, -60000);
  });

  it('機種未設定の実戦はランキングから除外される', () => {
    assert.equal(isMachineNameSet(''), false);
    assert.equal(isMachineNameSet('  未設定 '), false);
    assert.equal(isMachineNameSet('ノリ打ち精算'), false);
    assert.equal(isMachineNameSet('L 東京喰種'), true);

    const unset = makeSession({
      id: 's-unset',
      dateKey: '2026-06-01',
      machineName: '',
      myInvestment: 10000,
      myRecovery: 90000,
      netProfit: 80000,
    });
    const unsetLoss = makeSession({
      id: 's-unset-loss',
      dateKey: '2026-06-02',
      machineName: '未設定',
      myInvestment: 90000,
      myRecovery: 0,
      netProfit: -90000,
    });
    const all = [...sessions, unset, unsetLoss];
    const ranks = buildSessionProfitRankings(all, 'personal');
    assert.equal(ranks.wins[0].session.id, 's-mar10');
    assert.ok(!ranks.wins.some((r) => r.session.id === 's-unset'));
    assert.ok(!ranks.losses.some((r) => r.session.id === 's-unset-loss'));

    const machineRanks = buildBreakdownRankings(buildMachineBreakdown(all, 'personal'), {
      excludeUnsetMachine: true,
    });
    assert.ok(machineRanks.wins.every((r) => isMachineNameSet(r.item.label)));
    assert.ok(machineRanks.losses.every((r) => isMachineNameSet(r.item.label)));
  });

  it('resolveSessionMediaKind と filterSessionsByMediaKind がスロット・パチンコを正しく分類する', () => {
    const slotSession = makeSession({
      id: 'slot-1',
      machineName: 'モンキーターンV',
      machineCategory: 'smart-at',
    });
    const pachinkoSession = makeSession({
      id: 'pachi-1',
      machineName: 'エヴァ15',
      machineCategory: 'pachinko-middle',
    });
    const fallbackByNameSession = makeSession({
      id: 'pachi-2',
      machineName: 'Pフィーバー機動戦士ガンダムSEED',
    });
    const categoryByName = new Map([
      ['pフィーバー機動戦士ガンダムseed', 'pachinko-middle' as const],
    ]);

    assert.equal(resolveSessionMediaKind(slotSession, categoryByName), 'slot');
    assert.equal(resolveSessionMediaKind(pachinkoSession, categoryByName), 'pachinko');
    assert.equal(resolveSessionMediaKind(fallbackByNameSession, categoryByName), 'pachinko');

    const all = [slotSession, pachinkoSession, fallbackByNameSession];
    assert.equal(filterSessionsByMediaKind(all, 'all', categoryByName).length, 3);
    assert.deepEqual(
      filterSessionsByMediaKind(all, 'slot', categoryByName).map((s) => s.id),
      ['slot-1']
    );
    assert.deepEqual(
      filterSessionsByMediaKind(all, 'pachinko', categoryByName).map((s) => s.id),
      ['pachi-1', 'pachi-2']
    );
  });

  it('持ち込みメダルのある台は機種別・1台ランキング・投資帯別で実質投資集計され、店舗別は財布ベース投資を維持する', () => {
    const s1 = makeSession({
      id: 'carry-s1',
      dateKey: '2026-12-27',
      machineName: 'スマスロ北斗の拳',
      myInvestment: 10000,
      myRecovery: 0,
      recoveryMedals: 100,
      carriedOutToNext: true,
      netProfit: -8000,
    });
    const s2 = makeSession({
      id: 'carry-s2',
      dateKey: '2026-12-27',
      machineName: 'モンキーターンV',
      myInvestment: 5000,
      carryInMedals: 100,
      myRecovery: 42000,
      recoveryMedals: 2100,
      netProfit: 35000,
    });
    const s3 = makeSession({
      id: 'carry-s3',
      dateKey: '2026-12-27',
      machineName: 'ヴァルヴレイヴ',
      myInvestment: 0,
      carryInMedals: 1000,
      myRecovery: 0,
      recoveryMedals: 500,
      carriedOutToNext: true,
      netProfit: -10000,
    });

    // 機種別：持込込みの実質投資・実質回収で集計される（回収がマイナスにならない）
    const machineBreakdown = buildMachineBreakdown([s1, s2, s3], 'personal');
    const monkey = machineBreakdown.find((b) => b.label === 'モンキーターンV');
    assert.ok(monkey);
    assert.equal(monkey.investment, 7000);
    assert.equal(monkey.recovery, 42000);
    assert.equal(monkey.returnRate, 600);

    const vvv = machineBreakdown.find((b) => b.label === 'ヴァルヴレイヴ');
    assert.ok(vvv);
    assert.equal(vvv.investment, 20000);
    assert.equal(vvv.recovery, 10000);
    assert.equal(vvv.returnRate, 50);

    // 店舗別：同店舗内台移動の二重計上を防ぐため財布ベース（新規投資合計=15,000円）を維持
    const hallBreakdown = buildHallBreakdown([s1, s2], 'personal');
    assert.equal(hallBreakdown[0]?.investment, 15000);
    assert.equal(hallBreakdown[0]?.recovery, 42000);

    // 1台ランキング：実質投資・実質回収で出力される
    const ranks = buildSessionProfitRankings([s2, s3], 'personal');
    assert.equal(ranks.wins[0]?.investment, 7000);
    assert.equal(ranks.wins[0]?.recovery, 42000);
    assert.equal(ranks.losses[0]?.investment, 20000);
    assert.equal(ranks.losses[0]?.recovery, 10000);

    // 投資帯別：持込1,000枚（2万円相当）の台は「1〜3万円」帯に入る
    const bands = buildInvestmentBandStats([s3], 'personal');
    const band1to3 = bands.find((b) => b.key === 'u30');
    assert.equal(band1to3?.count, 1);
  });
});
