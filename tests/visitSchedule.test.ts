import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractVisitPrefectures,
  formatVisitEventTitle,
  groupVisitsByDateForMonth,
  sanitizeVisitSchedule,
} from '../src/db/visitSchedule';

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
});
