import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCombinedCounterSummaries,
  calcAverageHitGames,
  formatPerGameProb,
  formatRatePercent,
  getHitSuggestionsForMachine,
  mergeCounterDefsWithPayload,
  parseSessionCounterPayload,
} from '../src/features/counter/counterHelpers';
import type { CounterRecord, MachineCounterDef, SessionCounterPayload } from '../src/db/types';

describe('counterHelpers', () => {
  it('parseSessionCounterPayload が不正入力に null を返し、負値・不正数値を正規化する', () => {
    assert.equal(parseSessionCounterPayload(null), null);
    assert.equal(parseSessionCounterPayload(undefined), null);

    const record: CounterRecord = {
      id: 'c1',
      sessionId: 's1',
      pluginId: 'custom-counter',
      payload: {
        totalGames: 1000,
        items: [
          {
            defId: 'd1',
            label: '強チェリー',
            kind: 'count',
            referenceText: '',
            count: -5,
            hits: -1,
          },
        ],
        hitLogs: [
          {
            id: 'h1',
            games: -10,
            hitType: 'AT',
            trigger: 'CZ',
            medals: 250.6,
            memo: 'test',
            at: 1700000000000,
          },
        ],
      },
      updatedAt: 1000,
    };

    const parsed = parseSessionCounterPayload(record);
    assert.ok(parsed);
    assert.equal(parsed.totalGames, 1000);
    assert.equal(parsed.items[0]?.count, 0);
    assert.equal(parsed.items[0]?.hits, 0);
    assert.equal(parsed.hitLogs?.[0]?.games, 0);
    assert.equal(parsed.hitLogs?.[0]?.medals, 251);
  });

  it('mergeCounterDefsWithPayload が定義更新・hits<=count補正・独自追加項目保持を同時に行う', () => {
    const defs: MachineCounterDef[] = [
      {
        id: 'rate-1',
        label: '最新CZ確率',
        kind: 'rate',
        showPerGame: false,
        referenceText: '設定6: 40%',
      },
      {
        id: 'cnt-2',
        label: 'スイカ',
        kind: 'count',
        showPerGame: true,
        referenceText: '',
      },
    ];
    const saved: SessionCounterPayload = {
      totalGames: 500,
      startGames: 0,
      currentGames: 500,
      items: [
        {
          defId: 'rate-1',
          label: '旧CZ確率',
          kind: 'rate',
          showPerGame: false,
          referenceText: '旧メモ',
          count: 5,
          hits: 8,
        },
        {
          defId: 'custom-99',
          label: '独自メモ項目',
          kind: 'count',
          showPerGame: false,
          referenceText: '',
          count: 3,
          hits: 0,
        },
      ],
      hitLogs: [],
    };

    const merged = mergeCounterDefsWithPayload(defs, saved);
    assert.equal(merged.items.length, 3);
    assert.equal(merged.items[0]?.label, '最新CZ確率');
    assert.equal(merged.items[0]?.count, 5);
    assert.equal(merged.items[0]?.hits, 5);
    assert.equal(merged.items[1]?.defId, 'cnt-2');
    assert.equal(merged.items[1]?.count, 0);
    assert.equal(merged.items[2]?.defId, 'custom-99');
    assert.equal(merged.items[2]?.count, 3);
  });

  it('buildCombinedCounterSummaries が2項目以上の同種・同グループのみを合算する', () => {
    const summaries = buildCombinedCounterSummaries([
      {
        defId: '1',
        label: '弱チェ',
        kind: 'count',
        combineGroup: 'レア役',
        showPerGame: true,
        referenceText: '',
        count: 10,
        hits: 0,
      },
      {
        defId: '2',
        label: '強チェ',
        kind: 'count',
        combineGroup: 'レア役',
        showPerGame: true,
        referenceText: '',
        count: 5,
        hits: 0,
      },
      {
        defId: '3',
        label: '単独項目',
        kind: 'count',
        combineGroup: '単独',
        showPerGame: true,
        referenceText: '',
        count: 7,
        hits: 0,
      },
      {
        defId: '4',
        label: '異種グループ',
        kind: 'rate',
        combineGroup: 'レア役',
        showPerGame: false,
        referenceText: '',
        count: 4,
        hits: 2,
      },
    ]);

    assert.equal(summaries.length, 1);
    assert.equal(summaries[0]?.groupName, 'レア役');
    assert.equal(summaries[0]?.totalCount, 15);
    assert.equal(summaries[0]?.memberCount, 2);
  });

  it('getHitSuggestionsForMachine が機種・カテゴリごとの候補を返す', () => {
    assert.ok(getHitSuggestionsForMachine('モンキーターンV').hitTypes.includes('SG RUSH'));
    assert.ok(getHitSuggestionsForMachine('マイジャグラーV', 'juggler').hitTypes.includes('REG'));
    assert.ok(getHitSuggestionsForMachine('Pエヴァ', 'pachinko-middle').hitTypes.includes('LT'));
    assert.ok(getHitSuggestionsForMachine('未知の台').hitTypes.includes('AT'));

    // ガンゲイル・オンラインは本家SAOに誤マッチせず専用候補（BIG/REG/エピボ/SJ等）を返すこと
    const ggoFull = getHitSuggestionsForMachine(
      'L ソードアート・オンライン オルタナティブ ガンゲイル・オンライン',
      'smart-at'
    );
    assert.ok(ggoFull.hitTypes.includes('BIG'));
    assert.ok(ggoFull.hitTypes.includes('REG'));
    assert.ok(ggoFull.hitTypes.includes('エピボ'));
    assert.ok(ggoFull.hitTypes.includes('SJ(ST)'));
    assert.ok(ggoFull.hitTypes.includes("CZ(Yes Ma'am)"));
    assert.ok(!ggoFull.hitTypes.includes('マザーズ・ロザリオ'));
    assert.ok(ggoFull.triggers.includes('グレネードジャッジ'));
    assert.ok(ggoFull.triggers.includes('バレット高確'));

    const ggoAlias = getHitSuggestionsForMachine('SAO GGO', 'smart-at');
    assert.deepEqual(ggoAlias, ggoFull);

    // 本家SAOは引き続きマザーズ・ロザリオ等のSAO候補を返すこと
    const saoMain = getHitSuggestionsForMachine('スマスロ ソードアート・オンライン2', 'smart-at');
    assert.ok(saoMain.hitTypes.includes('マザーズ・ロザリオ'));
  });

  it('平均G数・確率・当選率フォーマットの境界値を正しく処理する', () => {
    assert.equal(
      calcAverageHitGames([
        { id: '1', games: 100, hitType: 'AT', trigger: '', medals: null, memo: '', at: 1 },
        { id: '2', games: 300, hitType: 'AT', trigger: '', medals: null, memo: '', at: 2 },
        { id: '3', games: null, hitType: 'AT', trigger: '', medals: null, memo: '', at: 3 },
      ]),
      200
    );
    assert.equal(calcAverageHitGames([]), null);
    assert.equal(formatRatePercent(0, 0), '—');
    assert.equal(formatRatePercent(1, 4), '25.0%');
    assert.equal(formatPerGameProb(5, null), null);
    assert.equal(formatPerGameProb(0, 500), '1/—');
    assert.equal(formatPerGameProb(10, 500), '1/50.00');
    assert.equal(formatPerGameProb(2, 500), '1/250.0');
  });
});
