import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRankingImageFilename,
  buildRankingShareText,
  wrapCanvasTextLines,
  type RankingShareOptions,
} from '../src/features/mylist/rankingShare';

function makeOptions(overrides: Partial<RankingShareOptions> = {}): RankingShareOptions {
  return {
    mediaKind: 'slot',
    eraId: 'all',
    eraLabel: '総合（殿堂入り）',
    showStats: true,
    showComments: true,
    theme: 'dark',
    items: [
      {
        rank: 1,
        machineName: 'モンキーターンV',
        categoryLabel: 'スマスロAT',
        maker: '山佐',
        releaseMonth: '2023-12',
        comment: '演出が神 / ゲーム性が面白い',
        stat: { count: 10, wins: 6, totalProfit: 85000 },
      },
      {
        rank: 2,
        machineName: 'からくりサーカス',
        categoryLabel: 'スマスロAT',
        maker: 'SANKYO',
        comment: '',
        stat: { count: 4, wins: 1, totalProfit: -32000 },
      },
    ],
    ...overrides,
  };
}

describe('rankingShare', () => {
  it('共有用テキストを成績・コメントONで正しく整形する（総合はTOP10）', () => {
    const text = buildRankingShareText(makeOptions());
    assert.ok(text.includes('🏆 スロット 総合（殿堂入り） TOP10'));
    assert.ok(text.includes('1位 モンキーターンV（スマスロAT / 山佐）'));
    assert.ok(text.includes('実戦10回 / 勝率60% / +¥85,000'));
    assert.ok(text.includes('「演出が神 / ゲーム性が面白い」'));
    assert.ok(text.includes('2位 からくりサーカス（スマスロAT / SANKYO）'));
    assert.ok(text.includes('実戦4回 / 勝率25% / -¥32,000'));
    assert.ok(text.endsWith('#マイ機種ランキング'));
  });

  it('showStats=false / showComments=false かつ年代別(TOP5)のときは該当行を出力しない', () => {
    const text = buildRankingShareText(
      makeOptions({
        mediaKind: 'pachinko',
        eraId: '2026',
        eraLabel: '2026年',
        showStats: false,
        showComments: false,
      })
    );
    assert.ok(text.includes('🏆 パチンコ 2026年 TOP5'));
    assert.ok(!text.includes('実戦10回'));
    assert.ok(!text.includes('演出が神'));
  });

  it('画像ファイル名を種別・年代・日付から生成する', () => {
    const name = buildRankingImageFilename('slot', '2026', new Date(2026, 11, 15));
    assert.equal(name, 'ranking-slot-2026-20261215.png');
  });

  it('Canvas用テキスト折り返しが最大幅・最大行数で切り詰めて省略記号を付ける', () => {
    const measure = (s: string) => Array.from(s).length * 10;
    const lines = wrapCanvasTextLines('あいうえおかきくけこさしすせそ', 50, measure, 2);
    assert.equal(lines.length, 2);
    assert.equal(lines[0], 'あいうえお');
    assert.equal(lines[1], 'かきくけ…');
  });

  it('改行を含むテキストでも最大行数を超えずに折り返せる', () => {
    const measure = (s: string) => Array.from(s).length * 10;
    const lines = wrapCanvasTextLines('一行目\n二行目\n三行目', 100, measure, 2);
    assert.deepEqual(lines, ['一行目', '二行目…']);
  });
});
