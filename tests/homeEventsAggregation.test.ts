import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { HallEventItem } from '../src/db/hallCatalog';
import type { HallPreset } from '../src/db/types';
import type { VisitScheduleItem } from '../src/db/visitSchedule';
import { buildCandidateDateGroups } from '../src/features/home/homeEventsAggregation';

function makeHall(overrides: Partial<HallPreset>): HallPreset {
  return {
    id: 'h1',
    name: 'テストホール秋葉原',
    exchangeRateType: 'equal',
    exchangeRateLabel: '50枚等価',
    replayMemo: '',
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

describe('home/homeEventsAggregation', () => {
  const halls: HallPreset[] = [
    makeHall({ id: 'h1', name: 'テストホール秋葉原', catalogId: 'cat-h1', prefecture: '東京都' }),
  ];

  const hallEvents: HallEventItem[] = [
    {
      id: 'ev-past',
      dateKey: '2026-12-10',
      prefecture: '東京都',
      hallName: 'テストホール秋葉原',
      hallCatalogId: 'cat-h1',
      title: '過去イベント',
      kind: 'event',
    },
    {
      id: 'ev-reg',
      dateKey: '2026-12-28',
      prefecture: '東京都',
      hallName: 'テストホール秋葉原',
      hallCatalogId: 'cat-h1',
      title: '登録済み店舗取材',
      kind: 'event',
    },
    {
      id: 'ev-kanagawa',
      dateKey: '2026-12-27',
      prefecture: '神奈川県',
      hallName: '横浜サンプル店',
      title: '神奈川イベント',
      kind: 'event',
    },
  ];

  const visits: VisitScheduleItem[] = [
    {
      id: 'v-1',
      dateKey: '2026-12-27',
      prefecture: '東京都',
      hallName: 'テストホール秋葉原',
      media: 'dmm',
      mediaLabel: 'DMMぱちタウン',
      performers: ['演者A'],
      sourceUrl: 'https://example.com',
    },
  ];

  it('upcomingOnly=true かつ registered スコープで今日以降の登録済み店舗候補のみを日付昇順で返す', () => {
    const groups = buildCandidateDateGroups({
      candidateSource: 'all',
      isCurrentMonth: true,
      upcomingOnly: true,
      todayDateKey: '2026-12-26',
      eventScope: 'registered',
      eventQuery: '',
      halls,
      activityAreas: ['東京都'],
      specialMonthEntries: [
        {
          dateKey: '2026-12-25',
          items: [{ hallId: 'h1', hallName: 'テストホール秋葉原', specialDayLabels: ['5の付く日'] }],
        },
        {
          dateKey: '2026-12-27',
          items: [{ hallId: 'h1', hallName: 'テストホール秋葉原', specialDayLabels: ['7の付く日'] }],
        },
      ],
      effectiveSelectedSpecialHallId: 'all',
      monthHallEvents: hallEvents,
      visitItems: visits,
      year: 2026,
      monthIndex: 11,
      visitMediaFilter: 'all',
      visitPrefecture: 'all',
    });

    assert.deepEqual(
      groups.map((g) => g.dateKey),
      ['2026-12-27', '2026-12-28']
    );
    assert.equal(groups[0]?.specials.length, 1);
    assert.equal(groups[0]?.visits.length, 1);
    assert.equal(groups[0]?.hallEvents.length, 0);
    assert.equal(groups[1]?.hallEvents[0]?.id, 'ev-reg');
  });

  it('area スコープでは activityAreas とフリーワード検索で絞り込まれる', () => {
    const groups = buildCandidateDateGroups({
      candidateSource: 'hallEvents',
      isCurrentMonth: false,
      upcomingOnly: true,
      todayDateKey: '2026-12-26',
      eventScope: 'area',
      eventQuery: '横浜',
      halls,
      activityAreas: ['東京都', '神奈川県'],
      specialMonthEntries: [],
      effectiveSelectedSpecialHallId: 'all',
      monthHallEvents: hallEvents,
      visitItems: visits,
      year: 2026,
      monthIndex: 11,
      visitMediaFilter: 'all',
      visitPrefecture: 'all',
    });

    assert.equal(groups.length, 1);
    assert.equal(groups[0]?.dateKey, '2026-12-27');
    assert.equal(groups[0]?.hallEvents[0]?.id, 'ev-kanagawa');
  });
});
