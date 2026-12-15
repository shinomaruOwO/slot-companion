import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleNewsRssUrls,
  filterAndSanitizeNewMachines,
  formatUpdateSummaryMarkdown,
  getDefaultTargetMonths,
  parseRssItems,
  prependCatalogAnnouncement,
  sanitizeCounterDefs,
  slugifyCatalogId,
} from '../scripts/catalog-update-lib.mjs';

test('getDefaultTargetMonths は JST 基準で当月と翌月（年跨ぎ含む）を返すこと', () => {
  assert.deepEqual(
    getDefaultTargetMonths(new Date('2026-12-15T10:00:00+09:00')),
    ['2026-12', '2027-01']
  );
  assert.deepEqual(
    getDefaultTargetMonths(new Date('2026-12-31T23:30:00+09:00')),
    ['2026-12', '2027-01']
  );
});

test('sanitizeCounterDefs は「初当り」ラベルを自動除外し、空になればフォールバックを返すこと', () => {
  const defs = sanitizeCounterDefs(
    [
      {
        id: 'test-first-hit',
        label: 'AT初当り',
        kind: 'count',
        icon: 'star',
        rarity: 'strong',
        showPerGame: true,
        referenceText: '禁止項目',
      },
      {
        id: 'test-cherry',
        label: '弱チェリー',
        kind: 'count',
        icon: 'invalid-icon',
        rarity: 'normal',
        showPerGame: true,
        referenceText: '設定差あり',
      },
    ],
    'sample-slot',
    'smart-at'
  );

  assert.equal(defs.length, 1);
  assert.equal(defs[0].label, '弱チェリー');
  assert.equal(defs[0].icon, 'star');

  const fallbackPachinko = sanitizeCounterDefs(
    [{ id: 'ng', label: '大当り初当り', kind: 'count' }],
    'e-sample',
    'pachinko-middle'
  );
  assert.equal(fallbackPachinko.length, 1);
  assert.equal(fallbackPachinko[0].label, 'RUSH / LT突入');
});

test('filterAndSanitizeNewMachines は重複機種・対象外月・不正カテゴリを除外して新規機種のみ返すこと', () => {
  const existing = [
    {
      catalogId: 'assault-lily',
      name: 'L アサルトリリィ',
      aliases: ['アサリリ'],
    },
  ];

  const candidates = [
    {
      catalogId: 'assault-lily-dup',
      category: 'smart-at',
      name: 'Lアサルトリリィ', // 空白違いの重複
      aliases: [],
      maker: 'スパイキー',
      releaseMonth: '2026-12',
      memo: '重複テスト',
      counterDefs: [],
    },
    {
      catalogId: 'out-of-month',
      category: 'smart-at',
      name: 'L 対象外の台',
      aliases: [],
      maker: 'サミー',
      releaseMonth: '2026-10',
      memo: '対象外月',
      counterDefs: [],
    },
    {
      catalogId: 'L New Slot 2027!!',
      category: 'smart-at',
      name: 'L テスト新台2027',
      aliases: ['テスト新台', 'L テスト新台2027'],
      maker: '大都技研',
      releaseMonth: '2027-01',
      tags: ['スマスロ', 'スマスロ'],
      memo: '純増3.0枚AT。弱チェリーとCZ当選率を軸に判別。',
      counterDefs: [
        {
          id: 'weak-cherry',
          label: '弱チェリー',
          kind: 'count',
          icon: 'cherry',
          rarity: 'normal',
          showPerGame: true,
          referenceText: '1/80〜1/65',
        },
      ],
    },
  ];

  const { added, skipped } = filterAndSanitizeNewMachines(
    candidates,
    existing,
    ['2026-12', '2027-01']
  );

  assert.equal(skipped.length, 2);
  assert.equal(added.length, 1);
  assert.equal(added[0].catalogId, slugifyCatalogId('L New Slot 2027!!'));
  assert.deepEqual(added[0].aliases, ['テスト新台']);
  assert.deepEqual(added[0].tags, ['スマスロ']);

  const md = formatUpdateSummaryMarkdown(added, ['2026-12', '2027-01']);
  assert.ok(md.includes('L テスト新台2027'));
  assert.ok(md.includes('新規追加: **1機種**'));
});

test('parseRssItems と buildGoogleNewsRssUrls が RSS フィードを正しく処理できること', () => {
  const urls = buildGoogleNewsRssUrls(['2027-01']);
  assert.equal(urls.length, 2);
  assert.ok(urls[0].url.includes('news.google.com/rss/search'));

  const sampleXml = `
    <rss version="2.0"><channel>
      <item>
        <title><![CDATA[【新台】L テスト機種（サミー）2027年1月導入]]></title>
        <pubDate>Tue, 15 Dec 2026 01:00:00 GMT</pubDate>
        <description>&lt;p&gt;純増3.5枚のスマスロAT&lt;/p&gt;</description>
        <source>パチスロニュース</source>
      </item>
    </channel></rss>
  `;
  const items = parseRssItems(sampleXml);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, '【新台】L テスト機種（サミー）2027年1月導入');
  assert.equal(items[0].description, '純増3.5枚のスマスロAT');
  assert.equal(items[0].source, 'パチスロニュース');
});

test('prependCatalogAnnouncement は先頭に最新お知らせを追加し最大10件に制限すること', () => {
  const existing = Array.from({ length: 10 }, (_, i) => ({
    id: `old-${i}`,
    date: '2026-11-01',
    addedCount: 1,
    machines: [],
  }));
  const updated = prependCatalogAnnouncement(
    existing,
    [
      {
        catalogId: 'new-slot-1',
        name: 'L テスト新台',
        category: 'smart-at',
        maker: 'サミー',
        releaseMonth: '2027-01',
      },
    ],
    '2027-01-05'
  );
  assert.equal(updated.length, 10);
  assert.equal(updated[0].date, '2027-01-05');
  assert.equal(updated[0].addedCount, 1);
  assert.equal(updated[0].machines[0].name, 'L テスト新台');
  assert.equal(updated[9].id, 'old-8');
});
