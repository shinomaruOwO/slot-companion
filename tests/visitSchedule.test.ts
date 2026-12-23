import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearVisitScheduleCache,
  extractVisitPrefectures,
  findMatchingScheduledEvent,
  formatVisitEventTitle,
  getCachedVisitSchedule,
  groupVisitsByDateForMonth,
  resolveVisitTargetHallName,
  sanitizeVisitSchedule,
} from '../src/db/visitSchedule';
import { STORAGE_KEYS } from '../src/db/storageKeys';
import type { HallPreset } from '../src/db/types';

describe('visitSchedule', () => {
  it('sanitizeVisitSchedule が不正項目・重複IDを除外し日付順に整列する', () => {
    const result = sanitizeVisitSchedule({
      updatedAt: ' 2026-12-23 ',
      items: [
        {
          id: 'v2',
          dateKey: '2026-12-28',
          media: 'sevens',
          performers: [' ワロス ', 'ytr'],
          hallName: '新！ガーデン亀戸',
          prefecture: '東京都',
          area: '江東区',
        },
        {
          id: 'v1',
          dateKey: '2026-12-23',
          media: 'slopachi',
          performers: ['いそまる'],
          hallName: 'ベニス守口店',
          prefecture: '大阪府',
        },
        // 重複ID
        {
          id: 'v1',
          dateKey: '2026-12-24',
          media: 'slopachi',
          performers: ['よしき'],
          hallName: '重複店舗',
          prefecture: '東京都',
        },
        // 不正 dateKey
        {
          id: 'bad-date',
          dateKey: '2026/12/25',
          media: 'slopachi',
          performers: ['よしき'],
          hallName: '',
          prefecture: '東京都',
        },
        // 不正 media
        {
          id: 'bad-media',
          dateKey: '2026-12-25',
          media: 'unknown',
          performers: ['よしき'],
          hallName: '',
          prefecture: '東京都',
        },
        // 演者空
        {
          id: 'empty-performers',
          dateKey: '2026-12-25',
          media: 'sevens',
          performers: ['  '],
          hallName: '',
          prefecture: '東京都',
        },
      ],
    });

    assert.equal(result.updatedAt, '2026-12-23');
    assert.equal(result.items.length, 2);
    assert.equal(result.items[0]?.id, 'v1');
    assert.equal(result.items[1]?.id, 'v2');
    assert.deepEqual(result.items[1]?.performers, ['ワロス', 'ytr']);
  });

  it('extractVisitPrefectures が JIS 都道府県順で重複排除して返す', () => {
    const prefs = extractVisitPrefectures([
      {
        id: '1',
        dateKey: '2026-12-23',
        media: 'slopachi',
        performers: ['いそまる'],
        hallName: '',
        prefecture: '鹿児島県',
      },
      {
        id: '2',
        dateKey: '2026-12-23',
        media: 'sevens',
        performers: ['ytr'],
        hallName: '',
        prefecture: '東京都',
      },
      {
        id: '3',
        dateKey: '2026-12-24',
        media: 'slopachi',
        performers: ['よしき'],
        hallName: '',
        prefecture: '宮城県',
      },
      {
        id: '4',
        dateKey: '2026-12-25',
        media: 'sevens',
        performers: ['ワロス'],
        hallName: '',
        prefecture: '東京都',
      },
    ]);

    assert.deepEqual(prefs, ['宮城県', '東京都', '鹿児島県']);
  });

  it('groupVisitsByDateForMonth が月・媒体・都道府県・minDateKey で絞り込む', () => {
    const items = [
      {
        id: 'a',
        dateKey: '2026-12-22',
        media: 'slopachi' as const,
        performers: ['いそまる'],
        hallName: 'A店',
        prefecture: '東京都',
      },
      {
        id: 'b',
        dateKey: '2026-12-24',
        media: 'sevens' as const,
        performers: ['ワロス'],
        hallName: 'B店',
        prefecture: '東京都',
      },
      {
        id: 'c',
        dateKey: '2026-12-24',
        media: 'slopachi' as const,
        performers: ['よしき'],
        hallName: 'C店',
        prefecture: '大阪府',
      },
      {
        id: 'd',
        dateKey: '2027-01-05',
        media: 'sevens' as const,
        performers: ['ティナ'],
        hallName: 'D店',
        prefecture: '東京都',
      },
    ];

    const decUpcoming = groupVisitsByDateForMonth(items, 2026, 11, {
      minDateKey: '2026-12-23',
    });
    assert.equal(decUpcoming.length, 1);
    assert.equal(decUpcoming[0]?.dateKey, '2026-12-24');
    assert.equal(decUpcoming[0]?.items.length, 2);

    const decTokyoSevens = groupVisitsByDateForMonth(items, 2026, 11, {
      media: 'sevens',
      prefecture: '東京都',
    });
    assert.equal(decTokyoSevens.length, 1);
    assert.equal(decTokyoSevens[0]?.items[0]?.id, 'b');
  });

  it('formatVisitEventTitle が媒体名と演者名を整形する', () => {
    assert.equal(
      formatVisitEventTitle({ media: 'slopachi', performers: ['いそまる'] }),
      'スロパチステーション来店（いそまる）'
    );
    assert.equal(
      formatVisitEventTitle({ media: 'sevens', performers: ['ワロス', 'ytr', '司芭扶'] }),
      'セブンズTV来店（ワロス・ytr・司芭扶）'
    );
  });

  it('実ファイル data/visits.json が全件バリデーションを通過する', () => {
    const raw = JSON.parse(readFileSync(join(process.cwd(), 'data', 'visits.json'), 'utf-8')) as {
      updatedAt: string;
      items: unknown[];
    };
    const sanitized = sanitizeVisitSchedule(raw);
    assert.ok(sanitized.updatedAt.length > 0);
    assert.ok(sanitized.items.length > 0);
    assert.equal(sanitized.items.length, raw.items.length);
  });

  it('resolveVisitTargetHallName が店舗名ありと未公開を正しく解決する', () => {
    assert.equal(
      resolveVisitTargetHallName({
        hallName: ' ベニス守口店 ',
        prefecture: '大阪府',
        area: '守口市',
      }),
      'ベニス守口店'
    );
    assert.equal(
      resolveVisitTargetHallName({
        hallName: '',
        prefecture: '東京都',
        area: '新宿区',
      }),
      '東京都新宿区'
    );
    assert.equal(
      resolveVisitTargetHallName({
        hallName: '   ',
        prefecture: '福岡県',
      }),
      '福岡県'
    );
  });

  it('findMatchingScheduledEvent が正規化一致・未公開一致・誤マッチ防止を判定する', () => {
    const halls: HallPreset[] = [
      {
        id: 'h1',
        name: '新!ガーデン亀戸',
        exchangeRateType: 'equal',
        replayMemo: '',
        createdAt: 1,
        updatedAt: 1,
        scheduledEvents: [
          {
            id: 'e1',
            dateKey: '2026-12-28',
            title: 'セブンズTV来店(ワロス・ytr)',
          },
        ],
      },
      {
        id: 'h2',
        name: '東京都江東区',
        exchangeRateType: 'none',
        replayMemo: '',
        createdAt: 1,
        updatedAt: 1,
        scheduledEvents: [
          {
            id: 'e2',
            dateKey: '2026-12-29',
            title: 'スロパチステーション来店（いそまる）',
          },
        ],
      },
    ];

    // 全角/半角・記号差異ありで一致
    assert.deepEqual(
      findMatchingScheduledEvent(halls, {
        id: 'v1',
        dateKey: '2026-12-28',
        media: 'sevens',
        performers: ['ワロス', 'ytr'],
        hallName: '新！ガーデン亀戸',
        prefecture: '東京都',
        area: '江東区',
      }),
      { hallId: 'h1', eventId: 'e1' }
    );

    // 店舗名未公開アイテムが都道府県＋エリア仮店舗と一致
    assert.deepEqual(
      findMatchingScheduledEvent(halls, {
        id: 'v2',
        dateKey: '2026-12-29',
        media: 'slopachi',
        performers: ['いそまる'],
        hallName: '',
        prefecture: '東京都',
        area: '江東区',
      }),
      { hallId: 'h2', eventId: 'e2' }
    );

    // 別日は不一致
    assert.equal(
      findMatchingScheduledEvent(halls, {
        id: 'v3',
        dateKey: '2026-12-30',
        media: 'slopachi',
        performers: ['いそまる'],
        hallName: '',
        prefecture: '東京都',
        area: '江東区',
      }),
      null
    );

    // 別演者は不一致
    assert.equal(
      findMatchingScheduledEvent(halls, {
        id: 'v4',
        dateKey: '2026-12-28',
        media: 'sevens',
        performers: ['ティナ'],
        hallName: '新！ガーデン亀戸',
        prefecture: '東京都',
      }),
      null
    );

    // 別店舗は不一致
    assert.equal(
      findMatchingScheduledEvent(halls, {
        id: 'v5',
        dateKey: '2026-12-28',
        media: 'sevens',
        performers: ['ワロス', 'ytr'],
        hallName: '全く別の店舗',
        prefecture: '大阪府',
      }),
      null
    );
  });

  it('getCachedVisitSchedule と clearVisitScheduleCache が localStorage を同期復元・破損回避する', () => {
    const store = new Map<string, string>();
    const prevStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, val: string) => {
          store.set(key, val);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      },
    });

    try {
      clearVisitScheduleCache();
      assert.equal(getCachedVisitSchedule(), null);

      store.set(STORAGE_KEYS.VISIT_SCHEDULE_CACHE, '{broken-json');
      assert.equal(getCachedVisitSchedule(), null);

      store.set(
        STORAGE_KEYS.VISIT_SCHEDULE_CACHE,
        JSON.stringify({
          updatedAt: '2026-12-23',
          items: [
            {
              id: 'cached-1',
              dateKey: '2026-12-25',
              media: 'slopachi',
              performers: ['よしき'],
              hallName: 'キャッシュ店',
              prefecture: '東京都',
            },
          ],
        })
      );

      const restored = getCachedVisitSchedule();
      assert.ok(restored);
      assert.equal(restored.updatedAt, '2026-12-23');
      assert.equal(restored.items.length, 1);
      assert.equal(restored.items[0]?.id, 'cached-1');

      clearVisitScheduleCache();
      assert.equal(store.has(STORAGE_KEYS.VISIT_SCHEDULE_CACHE), false);
      assert.equal(getCachedVisitSchedule(), null);
    } finally {
      clearVisitScheduleCache();
      if (prevStorage) {
        Object.defineProperty(globalThis, 'localStorage', prevStorage);
      } else {
        delete (globalThis as { localStorage?: unknown }).localStorage;
      }
    }
  });
});
