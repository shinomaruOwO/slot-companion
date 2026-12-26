import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { HallPreset } from '../src/db/types';
import {
  collectHallEventsForDate,
  collectHallEventsForMonth,
  collectScheduledEventsForDate,
  collectScheduledEventsForMonth,
  detectStrongMediaKind,
  findMatchingSpecialDayScheduledEvent,
  findNextHallHighlight,
  formatSpecialDayEventTitle,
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

  it('collectScheduledEventsForDate / Month が特定日のみを除外し予定登録済みだけ返す', () => {
    const halls: HallPreset[] = [
      {
        id: 'h1',
        name: 'Aホール',
        exchangeRateType: 'equal',
        replayMemo: '',
        specialDayRules: [{ type: 'digit', digit: 5 }],
        scheduledEvents: [
          { id: 'e1', dateKey: '2026-12-20', title: 'DMM取材', memo: '朝一並び' },
          { id: 'e2', dateKey: '2026-12-20', title: 'スロパチ来店' },
          { id: 'e3', dateKey: '2027-01-05', title: '翌月予定' },
        ],
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: 'h2',
        name: 'Bホール',
        exchangeRateType: 'none',
        replayMemo: '',
        specialDayRules: [{ type: 'zorome' }],
        createdAt: 1,
        updatedAt: 1,
      },
    ];

    // 特定日だけの日は空配列
    assert.deepEqual(collectScheduledEventsForDate('2026-12-05', halls), []);
    assert.deepEqual(collectScheduledEventsForDate('2026-12-11', halls), []);

    // 予定登録がある日のみ返す
    const dec20 = collectScheduledEventsForDate('2026-12-20', halls);
    assert.equal(dec20.length, 1);
    assert.equal(dec20[0]?.hallId, 'h1');
    assert.deepEqual(dec20[0]?.specialDayLabels, []);
    assert.deepEqual(dec20[0]?.tags, ['DMM取材', 'スロパチ来店']);
    assert.equal(dec20[0]?.scheduledEvents[0]?.memo, '朝一並び');

    const monthMap = collectScheduledEventsForMonth(2026, 11, halls);
    assert.equal(monthMap.size, 1);
    assert.equal(monthMap.has('2026-12-05'), false);
    assert.equal(monthMap.has('2026-12-11'), false);
    assert.equal(monthMap.has('2026-12-20'), true);
    assert.equal(monthMap.has('2027-01-05'), false);
  });

  it('formatSpecialDayEventTitle と findMatchingSpecialDayScheduledEvent が一致・不一致を判定する', () => {
    assert.equal(formatSpecialDayEventTitle([' 5の付く日 ', '', 'ゾロ目']), '5の付く日・ゾロ目');

    const hall: HallPreset = {
      id: 'h1',
      name: 'テスト店',
      exchangeRateType: 'equal',
      replayMemo: '',
      scheduledEvents: [
        { id: 'ev1', dateKey: '2026-12-25', title: '5の付く日・毎週金曜' },
      ],
      createdAt: 1,
      updatedAt: 1,
    };

    assert.deepEqual(
      findMatchingSpecialDayScheduledEvent(hall, '2026-12-25', ['5の付く日', '毎週金曜']),
      { hallId: 'h1', eventId: 'ev1' }
    );
    // 記号差異（・なし／空白あり）でも一致
    assert.deepEqual(
      findMatchingSpecialDayScheduledEvent(hall, '2026-12-25', ['5の付く日', ' 毎週金曜']),
      { hallId: 'h1', eventId: 'ev1' }
    );
    // 別日・別ラベル・店舗undefinedは不一致
    assert.equal(
      findMatchingSpecialDayScheduledEvent(hall, '2026-12-15', ['5の付く日', '毎週金曜']),
      null
    );
    assert.equal(
      findMatchingSpecialDayScheduledEvent(hall, '2026-12-25', ['5の付く日']),
      null
    );
    assert.equal(
      findMatchingSpecialDayScheduledEvent(undefined, '2026-12-25', ['5の付く日']),
      null
    );
  });

  it('findNextHallHighlight は本日・近日・該当なしを正しく判定する', () => {
    const hall: HallPreset = {
      id: 'h1',
      name: 'テスト店',
      exchangeRateType: 'equal',
      replayMemo: '',
      specialDayRules: [{ type: 'digit', digit: 5 }],
      scheduledEvents: [{ id: 'ev1', dateKey: '2026-12-25', title: '周年イベント' }],
      createdAt: 1,
      updatedAt: 1,
    };

    const todayHit = findNextHallHighlight(hall, '2026-12-25', 7);
    assert.deepEqual(todayHit, {
      dateKey: '2026-12-25',
      shortDateLabel: '12/25',
      daysUntil: 0,
      primaryLabel: '周年イベント',
      extraCount: 1,
      hasScheduledEvent: true,
    });

    const futureHit = findNextHallHighlight(hall, '2026-12-23', 7);
    assert.deepEqual(futureHit, {
      dateKey: '2026-12-25',
      shortDateLabel: '12/25',
      daysUntil: 2,
      primaryLabel: '周年イベント',
      extraCount: 1,
      hasScheduledEvent: true,
    });

    const noHit = findNextHallHighlight(hall, '2026-12-26', 7);
    assert.equal(noHit, null);
  });
});
