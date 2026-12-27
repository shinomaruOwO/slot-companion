import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { scrollElementToTop } from '../src/utils/scrollHelpers';

describe('utils/scrollHelpers', () => {
  it('scrollElementToTop は scrollTop <= 12 のとき false を返し scrollTo を呼ばない', () => {
    let called = false;
    const mockEl = {
      scrollTop: 12,
      scrollTo: () => {
        called = true;
      },
    } as unknown as HTMLElement;

    assert.equal(scrollElementToTop(mockEl), false);
    assert.equal(called, false);
    assert.equal(scrollElementToTop(null), false);
  });

  it('scrollElementToTop は scrollTop > 12 のとき scrollTo({ top: 0 }) を呼び true を返す', () => {
    let received: ScrollToOptions | undefined;
    const mockEl = {
      scrollTop: 180,
      scrollTo: (opts: ScrollToOptions) => {
        received = opts;
      },
    } as unknown as HTMLElement;

    assert.equal(scrollElementToTop(mockEl), true);
    assert.equal(received?.top, 0);
  });
});
