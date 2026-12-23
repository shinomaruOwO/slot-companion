import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { HallPreset } from '../src/db/types';
import {
  collectHallEventsForDate,
  collectHallEventsForMonth,
  detectStrongMediaKind,
  matchesSpecialDayRule,
  togglePerformerInEventTitle,
} from '../src/features/mylist/hallEvents';

describe('hallEvents', () => {
  it('digit ルールで 5の付く日（5/15/25）と 0の付く日（10/20/30）を正しく判定する', () => {
    assert.equal(matchesSpecialDayRule('2026-12-05', { type: 'digit', digit: 5 }), true);
    assert.equal(matchesSpecialDayRule('2026-12-15', { type: 'digit', digit: 5 }), true);
    assert.equal(matchesSpecialDayRule('2026-12-25', { type: 'digit', digit: 5 }), true);
    assert.equal(matchesSpecialDayRule('2026-12-06', { type: 'digit', digit: 5 }), false);

    assert.equal(matchesSpecialDayRule('2026-12-10', { type: 'digit', digit: 0 }), true);
    assert.equal(matchesSpecialDayRule('2026-12-20', { type: 'digit', digit: 0 }), true);
    assert.equal(matchesSpecialDayRule('2026-12-30', { type: 'digit', digit: 0 }), true);
    assert.equal(matchesSpecialDayRule('2026-12-31', { type: 'digit', digit: 0 }), false);
  });

  it('zorome / weekday / month_day ルールを正しく判定する', () => {
    assert.equal(matchesSpecialDayRule('2026-12-11', { type: 'zorome' }), true);
    assert.equal(matchesSpecialDayRule('2026-12-22', { type: 'zorome' }), true);
    assert.equal(matchesSpecialDayRule('2026-12-12', { type: 'zorome' }), true);
    assert.equal(matchesSpecialDayRule('2026-12-13', { type: 'zorome' }), false);

    // 2026-12-20 は日曜日 (0)
    assert.equal(matchesSpecialDayRule('2026-12-20', { type: 'weekday', weekday: 0 }), true);
    assert.equal(matchesSpecialDayRule('2026-12-20', { type: 'weekday', weekday: 6 }), false);

    assert.equal(matchesSpecialDayRule('2026-12-01', { type: 'month_day', day: 1 }), true);
    assert.equal(matchesSpecialDayRule('2026-12-02', { type: 'month_day', day: 1 }), false);
  });

  it('collectHallEventsForDate / Month が特定日と単発取材予定を統合して返す', () => {
    const halls: HallPreset[] = [
      {
        id: 'h1',
        name: 'Sparkle 5',
        exchangeRateType: 'equal',
        exchangeRateLabel: '等価',
        replayMemo: '',
        specialDayRules: [{ type: 'digit', digit: 5 }],
        scheduledEvents: [{ id: 'e1', dateKey: '2026-12-20', title: 'DMM取材' }],
        createdAt: 1,
        updatedAt: 1,
      },
    ];

    const dec05 = collectHallEventsForDate('2026-12-05', halls);
    assert.equal(dec05.length, 1);
    assert.deepEqual(dec05[0]?.tags, ['5の付く日']);
    assert.deepEqual(dec05[0]?.specialDayLabels, ['5の付く日']);
    assert.deepEqual(dec05[0]?.scheduledEvents, []);
    assert.equal(dec05[0]?.hasScheduledEvent, false);

    const dec20 = collectHallEventsForDate('2026-12-20', halls);
    assert.equal(dec20.length, 1);
    assert.deepEqual(dec20[0]?.tags, ['DMM取材']);
    assert.deepEqual(dec20[0]?.specialDayLabels, []);
    assert.deepEqual(dec20[0]?.scheduledEvents, [{ id: 'e1', title: 'DMM取材' }]);
    assert.equal(dec20[0]?.hasScheduledEvent, true);

    const monthMap = collectHallEventsForMonth(2026, 11, halls); // 12月 (monthIndex=11)
    assert.equal(monthMap.has('2026-12-05'), true);
    assert.equal(monthMap.has('2026-12-15'), true);
    assert.equal(monthMap.has('2026-12-25'), true);
    assert.equal(monthMap.has('2026-12-20'), true);
    assert.equal(monthMap.has('2026-12-21'), false);
  });

  it('detectStrongMediaKind がスロパチ・セブンズTV・演者名・一般取材を正しく判定する', () => {
    assert.equal(detectStrongMediaKind('スロパチステーション来店'), 'slopachi');
    assert.equal(detectStrongMediaKind('スロぱち来店（いそまる）'), 'slopachi');
    assert.equal(detectStrongMediaKind('よしき来店'), 'slopachi');
    assert.equal(detectStrongMediaKind('るいべえ来店'), 'slopachi');
    assert.equal(detectStrongMediaKind('じゅりそん来店'), 'slopachi');
    assert.equal(detectStrongMediaKind('セブンズTV来店（ワロス）'), 'sevens');
    assert.equal(detectStrongMediaKind('ytr収録'), 'sevens');
    assert.equal(detectStrongMediaKind('SEVENSTV来店'), 'sevens');
    assert.equal(detectStrongMediaKind('DMMぱちタウン取材'), null);
    assert.equal(detectStrongMediaKind('  '), null);
  });

  it('togglePerformerInEventTitle が新規設定・複数演者追記・トグル解除・媒体切替を処理する', () => {
    const slopachi = 'スロパチステーション来店';
    const sevens = 'セブンズTV来店';

    assert.equal(togglePerformerInEventTitle('', slopachi, 'いそまる'), 'スロパチステーション来店（いそまる）');
    assert.equal(
      togglePerformerInEventTitle(slopachi, slopachi, 'よしき'),
      'スロパチステーション来店（よしき）'
    );
    assert.equal(
      togglePerformerInEventTitle('スロパチステーション来店（いそまる）', slopachi, 'よしき'),
      'スロパチステーション来店（いそまる・よしき）'
    );
    assert.equal(
      togglePerformerInEventTitle('スロパチステーション来店（いそまる・よしき）', slopachi, 'いそまる'),
      'スロパチステーション来店（よしき）'
    );
    assert.equal(
      togglePerformerInEventTitle('スロパチステーション来店（よしき）', slopachi, 'よしき'),
      slopachi
    );
    assert.equal(
      togglePerformerInEventTitle('スロパチステーション来店（いそまる）', sevens, 'ワロス'),
      'セブンズTV来店（ワロス）'
    );
    assert.equal(
      togglePerformerInEventTitle('DMM取材', sevens, 'ytr'),
      'セブンズTV来店（ytr）'
    );
  });
});
