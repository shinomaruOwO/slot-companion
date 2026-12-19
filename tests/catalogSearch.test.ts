import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractCatalogSpecMetrics,
  filterAndSortCatalogMachines,
  parseCatalogQuery,
} from '../src/db/catalogSearch';
import type { CatalogMachineEntry } from '../src/db/presetCatalog';

const HIGH_COIN_AT: CatalogMachineEntry = {
  catalogId: 'high-coin-at',
  category: 'smart-at',
  name: 'L 荒波マシン',
  aliases: ['あらなみ'],
  maker: 'サミー',
  releaseMonth: '2026-10',
  memo: '上位AT搭載',
  quickSpec: {
    coinPrice: '約4.2円（設定1）',
    firstHit: 'CZ 1/180.0(設1) / AT初当り 1/385.5(設1) 〜 1/260.0(設6)',
    payoutOrBorder: '97.7%(設1) 〜 114.9%(設6)',
  },
  counterDefs: [],
};

const MILD_SLOT: CatalogMachineEntry = {
  catalogId: 'mild-slot',
  category: 'juggler',
  name: 'マイジャグラーV',
  aliases: ['マイジャグ'],
  maker: '北電子',
  releaseMonth: '2021-12',
  memo: 'ブドウ確率に注目',
  quickSpec: {
    coinPrice: '2.3円（設定1）',
    firstHit: '合算 1/163.8(設1) 〜 1/114.6(設6)',
    payoutOrBorder: '97.0%(設1) 〜 109.4%(設6)',
  },
  counterDefs: [],
};

const STANDARD_AT: CatalogMachineEntry = {
  catalogId: 'standard-at',
  category: 'smart-at',
  name: 'L スタンダードAT',
  aliases: ['スタAT'],
  maker: 'サミー',
  releaseMonth: '2025-06',
  memo: 'バランス型',
  quickSpec: {
    coinPrice: '約3.3円（設定1）',
    firstHit: 'AT初当り 1/285.0(設1) 〜 1/210.0(設6)',
    payoutOrBorder: '97.9%(設1) 〜 113.0%(設6)',
  },
  counterDefs: [],
};

const SAMPLE_MACHINES: CatalogMachineEntry[] = [HIGH_COIN_AT, MILD_SLOT, STANDARD_AT];

test('extractCatalogSpecMetrics: コイン単価・AT初当り分母・設定6機械割を正しく抽出できる', () => {
  const high = extractCatalogSpecMetrics(HIGH_COIN_AT);
  assert.equal(high.coinPriceNum, 4.2);
  // CZ 1/180 ではなく AT初当り 1/385.5 を優先抽出
  assert.equal(high.firstHitDenom, 385.5);
  assert.equal(high.maxPayoutPct, 114.9);

  const mild = extractCatalogSpecMetrics(MILD_SLOT);
  assert.equal(mild.coinPriceNum, 2.3);
  assert.equal(mild.firstHitDenom, 163.8);
  assert.equal(mild.maxPayoutPct, 109.4);
});

test('parseCatalogQuery & filterAndSortCatalogMachines: クエリ構文（単価・初当り・割・自然語・AND）で絞り込める', () => {
  const parsed = parseCatalogQuery('サミー 単価>=3.5 割>=114');
  assert.equal(parsed.conditions.length, 2);
  assert.equal(parsed.textTokens.length, 1);

  const hits = filterAndSortCatalogMachines(SAMPLE_MACHINES, {
    query: 'サミー 単価>=3.5 割>=114',
  });
  assert.deepEqual(
    hits.map((m) => m.catalogId),
    ['high-coin-at']
  );

  const lightHits = filterAndSortCatalogMachines(SAMPLE_MACHINES, {
    query: '初当り<=200',
  });
  assert.deepEqual(
    lightHits.map((m) => m.catalogId),
    ['mild-slot']
  );

  const mildWordHits = filterAndSortCatalogMachines(SAMPLE_MACHINES, {
    query: 'マイルド',
  });
  assert.deepEqual(
    mildWordHits.map((m) => m.catalogId),
    ['mild-slot']
  );
});

test('filterAndSortCatalogMachines: コイン単価・初当りフィルターと並び替えが正しく動作する', () => {
  const extreme = filterAndSortCatalogMachines(SAMPLE_MACHINES, {
    coinPrice: 'extreme',
  });
  assert.deepEqual(
    extreme.map((m) => m.catalogId),
    ['high-coin-at']
  );

  const byCoinDesc = filterAndSortCatalogMachines(SAMPLE_MACHINES, {
    sortBy: 'coin-desc',
  });
  assert.deepEqual(
    byCoinDesc.map((m) => m.catalogId),
    ['high-coin-at', 'standard-at', 'mild-slot']
  );

  const byFirstHitAsc = filterAndSortCatalogMachines(SAMPLE_MACHINES, {
    sortBy: 'first-hit-asc',
  });
  assert.deepEqual(
    byFirstHitAsc.map((m) => m.catalogId),
    ['mild-slot', 'standard-at', 'high-coin-at']
  );
});
