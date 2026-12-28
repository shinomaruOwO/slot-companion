import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  hasActiveOverlay,
  isTopOverlay,
  pushOverlay,
  removeOverlay,
  subscribeOverlayStack,
} from '../src/components/overlayStack.ts';
import { formatAxisYen } from '../src/features/analytics/logic/dateScope.ts';
import { formatHallEventDisplayTitle } from '../src/features/home/homeEventsHelpers.ts';

describe('overlayStack', () => {
  it('push/remove に連動して hasActiveOverlay と subscribeOverlayStack が通知される', () => {
    const a = Symbol('sheet-a');
    const b = Symbol('sheet-b');
    let notifications = 0;
    const unsubscribe = subscribeOverlayStack(() => {
      notifications += 1;
    });

    try {
      assert.equal(hasActiveOverlay(), false);

      pushOverlay(a);
      assert.equal(hasActiveOverlay(), true);
      assert.equal(isTopOverlay(a), true);
      assert.equal(notifications, 1);

      pushOverlay(b);
      assert.equal(isTopOverlay(b), true);
      assert.equal(isTopOverlay(a), false);
      assert.equal(notifications, 2);

      // 存在しないトークン削除時は通知されない
      removeOverlay(Symbol('missing'));
      assert.equal(notifications, 2);

      removeOverlay(b);
      assert.equal(hasActiveOverlay(), true);
      assert.equal(isTopOverlay(a), true);
      assert.equal(notifications, 3);

      removeOverlay(a);
      assert.equal(hasActiveOverlay(), false);
      assert.equal(notifications, 4);
    } finally {
      unsubscribe();
      removeOverlay(a);
      removeOverlay(b);
    }
  });
});

describe('formatAxisYen', () => {
  it('k単位と全角マイナス符号に統一してフォーマットする', () => {
    assert.equal(formatAxisYen(0), '0');
    assert.equal(formatAxisYen(20000), '+20k');
    assert.equal(formatAxisYen(-2000), '−2k');
    assert.equal(formatAxisYen(1500), '+1.5k');
    assert.equal(formatAxisYen(-12500), '−12.5k');
    assert.equal(formatAxisYen(500), '+500');
    assert.equal(formatAxisYen(-500), '−500');
  });
});

describe('formatHallEventDisplayTitle', () => {
  it('媒体名とイベントタイトルの完全一致・部分重複プレフィックスを抑止する', () => {
    assert.equal(formatHallEventDisplayTitle(undefined, '20周年記念日'), '20周年記念日');
    assert.equal(formatHallEventDisplayTitle('P-WORLD', '20周年記念日'), 'P-WORLD：20周年記念日');
    assert.equal(
      formatHallEventDisplayTitle('スロパチステーション', 'スロパチステーション来店取材（紫）'),
      'スロパチステーション来店取材（紫）'
    );
    assert.equal(
      formatHallEventDisplayTitle('スロパチステーション', 'スロパチ来店 for 埼玉'),
      'スロパチ来店 for 埼玉'
    );
    assert.equal(
      formatHallEventDisplayTitle('セブンズTV', 'セブンズTV来店'),
      'セブンズTV来店'
    );
  });
});
