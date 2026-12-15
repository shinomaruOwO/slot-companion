import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AnalyticsSummary } from '../src/features/analytics/analytics';
import {
  buildProfitImageFilename,
  buildProfitShareText,
  normalizeSparklinePoints,
  type ProfitShareOptions,
} from '../src/features/analytics/profitShare';

function makeSummary(overrides: Partial<AnalyticsSummary> = {}): AnalyticsSummary {
  return {
    count: 18,
    activeDays: 12,
    wins: 11,
    losses: 7,
    draws: 0,
    winRate: 61,
    dayWins: 8,
    dayLosses: 4,
    dayDraws: 0,
    dayWinRate: 67,
    totalInvestment: 240000,
    totalRecovery: 368500,
    totalProfit: 128500,
    returnRate: 153.54,
    avgProfitPerSession: 7139,
    avgProfitPerDay: 10708,
    bestSession: { profit: 64000, machineName: 'モンキーターンV', dateKey: '2026-12-05' },
    worstSession: { profit: -32000, machineName: 'からくりサーカス', dateKey: '2026-12-09' },
    personalTotalProfit: 120000,
    settledTotalProfit: 128500,
    totalTransferAmount: 8500,
    hasGroupAdjustment: true,
    ...overrides,
  };
}

function makeOptions(overrides: Partial<ProfitShareOptions> = {}): ProfitShareOptions {
  return {
    scopeTitle: '2026年12月',
    scopeKey: '2026-12',
    basisLabel: '精算後',
    styleLabel: null,
    summary: makeSummary(),
    cumulativePoints: [
      { label: '12/01', cumulative: 20000 },
      { label: '12/05', cumulative: 84000 },
      { label: '12/12', cumulative: 128500 },
    ],
    topMachines: [
      { label: 'モンキーターンV', profit: 85000, count: 4, winRate: 75 },
      { label: '北斗の拳', profit: 42000, count: 3, winRate: 67 },
    ],
    showGraph: true,
    showInvestment: true,
    showTopMachines: true,
    theme: 'dark',
    ...overrides,
  };
}

describe('profitShare', () => {
  it('収支レポートテキストを全項目ONで正しく整形する', () => {
    const text = buildProfitShareText(makeOptions());
    assert.ok(text.includes('📊 2026年12月 収支レポート（精算後）'));
    assert.ok(text.includes('トータル収支：+¥128,500'));
    assert.ok(text.includes('稼働：12日 / 18台（日別勝率 67%：8勝4敗）'));
    assert.ok(text.includes('総投資 ¥240,000 / 総回収 ¥368,500（回収率 153.5%）'));
    assert.ok(text.includes('1日平均 +¥10,708 / 1台最高 +¥64,000'));
    assert.ok(text.includes('🏆 機種別TOP3'));
    assert.ok(text.includes('1. モンキーターンV +¥85,000（4台 / 勝率75%）'));
    assert.ok(text.endsWith('#スロット収支'));
  });

  it('showInvestment=false / showTopMachines=false で該当セクションを省略する', () => {
    const text = buildProfitShareText(
      makeOptions({ styleLabel: 'ピン日', showInvestment: false, showTopMachines: false })
    );
    assert.ok(text.includes('（精算後・ピン日）'));
    assert.ok(!text.includes('総投資'));
    assert.ok(!text.includes('機種別TOP3'));
  });

  it('収支画像のファイル名を期間キーと日付から生成する', () => {
    assert.equal(
      buildProfitImageFilename('2026-12', new Date(2026, 11, 15)),
      'profit-2026-12-20261215.png'
    );
  });

  it('スランプ推移ポイントが2件未満のときはnull、2件以上で0..1に正規化される', () => {
    assert.equal(normalizeSparklinePoints([{ label: '12/01', cumulative: 10000 }]), null);

    const norm = normalizeSparklinePoints([
      { label: '12/01', cumulative: -20000 },
      { label: '12/05', cumulative: 50000 },
    ]);
    assert.ok(norm !== null);
    assert.equal(norm.points.length, 3); // 0起点 + 2点
    assert.equal(norm.points[0].x, 0);
    assert.equal(norm.points[2].x, 1);
    assert.equal(norm.lastValue, 50000);
    assert.ok(norm.zeroY > 0 && norm.zeroY < 1);
  });
});
