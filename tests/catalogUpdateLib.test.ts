import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleNewsRssUrls,
  filterAndSanitizeNewMachines,
  formatUpdateSummaryMarkdown,
  getDefaultTargetMonths,
  mergeNewsletterIssues,
  mergeVisitSchedule,
  parseRssItems,
  prependCatalogAnnouncement,
  sanitizeCounterDefs,
  sanitizeNewsletterIssue,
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

test('sanitizeNewsletterIssue は catalogId・URL・table を正規化し不正セクションを除外すること', () => {
  const validIds = new Set(['basilisk-4']);
  const issue = sanitizeNewsletterIssue(
    {
      title: 'バジリスクⅣ導入速報',
      summary: '12月の注目新台情報をまとめました。',
      sections: [
        {
          category: 'invalid_cat',
          title: '除外対象',
          items: [{ headline: 'x', detail: 'y' }],
        },
        {
          category: 'new_machine',
          title: '新台情報',
          items: [
            {
              headline: 'スマスロ バジリスクⅣ',
              detail: '12月21日導入。',
              catalogId: 'basilisk-4',
              paragraphs: ['  詳細段落1  ', ''],
              table: {
                caption: '初当り確率',
                headers: ['設定', '確率'],
                rows: [
                  ['設定1', '1/334.7'],
                  ['設定2', ''],
                ],
              },
              sourceUrl: 'javascript:alert(1)',
              sourceLabel: '',
            },
            {
              headline: '未登録機種',
              detail: 'カタログ未登録。',
              catalogId: 'unknown-id',
              sourceUrl: 'https://chonborista.com/slot/sample/',
              sourceLabel: 'ちょんぼりすた',
            },
          ],
        },
      ],
    },
    validIds,
    '2026-12-25'
  );

  assert.ok(issue);
  assert.equal(issue.id, 'news-2026-12-25');
  assert.equal(issue.date, '2026-12-25');
  assert.equal(issue.sections.length, 1);
  const first = issue.sections[0].items[0];
  assert.equal(first.catalogId, 'basilisk-4');
  assert.deepEqual(first.paragraphs, ['詳細段落1']);
  assert.deepEqual(first.table.rows[1], ['設定2', '-']);
  assert.ok(first.sourceUrl.startsWith('https://www.google.com/search?q='));
  assert.equal(first.sourceLabel, '関連記事を検索する');

  const second = issue.sections[0].items[1];
  assert.equal(second.catalogId, undefined);
  assert.equal(second.sourceUrl, 'https://chonborista.com/slot/sample/');
  assert.equal(second.sourceLabel, 'ちょんぼりすた');

  assert.equal(sanitizeNewsletterIssue({ title: '', summary: 's', sections: [] }, validIds, '2026-12-25'), null);
});

test('mergeNewsletterIssues は同日付の号を差し替え最大件数に制限すること', () => {
  const existing = [
    { id: 'news-2026-12-25', date: '2026-12-25', title: '旧版', summary: 'old', sections: [] },
    { id: 'news-2026-12-20', date: '2026-12-20', title: '前号', summary: 'prev', sections: [] },
    { id: 'news-2026-12-15', date: '2026-12-15', title: 'さらに前', summary: 'older', sections: [] },
  ];
  const merged = mergeNewsletterIssues(
    existing,
    { id: 'news-2026-12-25', date: '2026-12-25', title: '新版', summary: 'new', sections: [] },
    2
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0].title, '新版');
  assert.equal(merged[1].date, '2026-12-20');
});

test('mergeVisitSchedule は前月以前を除外し重複時に店舗名ありを優先してソートすること', () => {
  const existing = {
    updatedAt: '2026-12-01',
    items: [
      {
        id: 'old-nov',
        dateKey: '2026-11-30',
        media: 'slopachi',
        performers: ['いそまる'],
        hallName: '過去店舗',
        prefecture: '大阪府',
      },
      {
        id: 'dec-tbd',
        dateKey: '2026-12-27',
        media: 'slopachi',
        performers: ['よしき'],
        hallName: '',
        prefecture: '大阪府',
        area: '東大阪市',
      },
      {
        id: 'dec-keep',
        dateKey: '2026-12-28',
        media: 'sevens',
        performers: ['ワロス'],
        hallName: '既存維持店',
        prefecture: '東京都',
      },
    ],
  };

  const candidates = [
    {
      dateKey: '2026-12-27',
      media: 'slopachi',
      performers: ['よしき'],
      hallName: '公開後店舗名',
      prefecture: '大阪府',
    },
    {
      dateKey: '2027-01-05',
      media: 'sevens',
      performers: ['ytr'],
      hallName: '新来店店',
      prefecture: '愛知県',
      area: '名古屋市',
    },
    {
      dateKey: '2027-02-01',
      media: 'sevens',
      performers: ['ティナ'],
      hallName: '対象外月',
      prefecture: '東京都',
    },
  ];

  const merged = mergeVisitSchedule(existing, candidates, ['2026-12', '2027-01'], '2026-12-25');
  assert.equal(merged.updatedAt, '2026-12-25');
  assert.equal(merged.items.length, 3);
  assert.equal(merged.items[0].dateKey, '2026-12-27');
  assert.equal(merged.items[0].hallName, '公開後店舗名');
  assert.equal(merged.items[0].area, '東大阪市');
  assert.equal(merged.items[1].hallName, '既存維持店');
  assert.equal(merged.items[2].dateKey, '2027-01-05');
});
