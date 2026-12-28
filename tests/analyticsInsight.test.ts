import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildAnalyticsHeadlineInsight } from '../src/domain/analyticsInsight';

describe('buildAnalyticsHeadlineInsight', () => {
  it('データ0件のときは null を返す', () => {
    const res = buildAnalyticsHeadlineInsight({
      machineBreakdown: [],
      hallBreakdown: [],
      activeDays: 0,
      totalProfit: 0,
    });
    assert.equal(res, null);
  });

  it('プラス機種がある場合は最も好調な機種を返す', () => {
    const res = buildAnalyticsHeadlineInsight({
      machineBreakdown: [
        { label: 'マイジャグラーVI', profit: 13500, count: 1 },
        { label: 'モンキーターンV', profit: 42000, count: 2 },
        { label: '北斗の拳', profit: -10000, count: 1 },
      ],
      hallBreakdown: [],
      activeDays: 3,
      totalProfit: 45500,
    });
    assert.deepEqual(res, {
      label: '好調機種：モンキーターンV',
      valueText: '+¥42,000',
      tone: 'positive',
      targetKind: 'machine',
      targetLabel: 'モンキーターンV',
    });
  });

  it('全機種マイナスの場合は最も負け額が大きい要注意機種を返す', () => {
    const res = buildAnalyticsHeadlineInsight({
      machineBreakdown: [
        { label: 'A機種', profit: -5000, count: 1 },
        { label: 'B機種', profit: -28000, count: 2 },
      ],
      hallBreakdown: [],
      activeDays: 2,
      totalProfit: -33000,
    });
    assert.deepEqual(res, {
      label: '要注意機種：B機種',
      valueText: '-¥28,000',
      tone: 'negative',
      targetKind: 'machine',
      targetLabel: 'B機種',
    });
  });
});
