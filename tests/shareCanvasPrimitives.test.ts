import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ellipsisToFit, wrapCanvasTextLines } from '../src/utils/shareCanvasPrimitives';

const charCountMeasure = (s: string) => Array.from(s).length;

describe('utils/shareCanvasPrimitives', () => {
  it('ellipsisToFit は収まる場合はそのまま末尾に … を付け、超過時は切り詰める', () => {
    assert.equal(ellipsisToFit('ABC', 4, charCountMeasure), 'ABC…');
    assert.equal(ellipsisToFit('ABCDEFG', 4, charCountMeasure), 'ABC…');
    assert.equal(ellipsisToFit('A', 1, charCountMeasure), '…');
  });

  it('wrapCanvasTextLines は空文字や maxLines<=0 で空配列を返す', () => {
    assert.deepEqual(wrapCanvasTextLines('   ', 10, charCountMeasure, 3), []);
    assert.deepEqual(wrapCanvasTextLines('テスト', 10, charCountMeasure, 0), []);
  });

  it('wrapCanvasTextLines は改行正規化・最大行数超過時の省略を正しく行う', () => {
    assert.deepEqual(
      wrapCanvasTextLines('1行目\r\n2行目\r\n3行目', 10, charCountMeasure, 2),
      ['1行目', '2行目…']
    );
    assert.deepEqual(
      wrapCanvasTextLines('あいうえおかきくけこ', 4, charCountMeasure, 2),
      ['あいうえ', 'おかき…']
    );
  });
});
