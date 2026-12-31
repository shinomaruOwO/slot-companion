import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldAutoOpenFinishDetailsSection,
  shouldAutoOpenFinishStoredSection,
  shouldShowAnalyticsGroupControls,
  shouldShowAnalyticsMediaFilter,
  shouldShowAppAnnouncementBanner,
  shouldShowFinishGroupSettleCta,
  shouldShowGroupSettlementButton,
  shouldShowStoredMedalKeypadToggle,
} from '../src/domain/uxVisibility';

describe('domain/uxVisibility', () => {
  it('shouldShowAppAnnouncementBanner は実戦1件以上のときのみ true', () => {
    assert.equal(shouldShowAppAnnouncementBanner(0), false);
    assert.equal(shouldShowAppAnnouncementBanner(1), true);
  });

  it('shouldShowGroupSettlementButton はノリ関連データ・メンバーがあるときのみ true', () => {
    assert.equal(
      shouldShowGroupSettlementButton({
        hasDaySettlement: false,
        hasDayGroupSession: false,
        hasAnyGroupSession: false,
        memberCount: 0,
      }),
      false
    );
    assert.equal(
      shouldShowGroupSettlementButton({
        hasDaySettlement: false,
        hasDayGroupSession: false,
        hasAnyGroupSession: true,
        memberCount: 0,
      }),
      true
    );
    assert.equal(
      shouldShowGroupSettlementButton({
        hasDaySettlement: false,
        hasDayGroupSession: false,
        hasAnyGroupSession: false,
        memberCount: 2,
      }),
      true
    );
  });

  it('shouldShowFinishGroupSettleCta はノリ日のときのみ true', () => {
    assert.equal(shouldShowFinishGroupSettleCta(false), false);
    assert.equal(shouldShowFinishGroupSettleCta(true), true);
  });

  it('shouldShowStoredMedalKeypadToggle は貯メダル残高・投資または選択中のみ true', () => {
    assert.equal(
      shouldShowStoredMedalKeypadToggle({
        source: 'cash',
        hallStoredMedals: null,
        sessionStoredInvestment: 0,
      }),
      false
    );
    assert.equal(
      shouldShowStoredMedalKeypadToggle({
        source: 'cash',
        hallStoredMedals: 500,
        sessionStoredInvestment: 0,
      }),
      true
    );
    assert.equal(
      shouldShowStoredMedalKeypadToggle({
        source: 'stored',
        hallStoredMedals: 0,
        sessionStoredInvestment: 0,
      }),
      true
    );
    assert.equal(
      shouldShowStoredMedalKeypadToggle({
        source: 'cash',
        hallStoredMedals: 0,
        sessionStoredInvestment: 0,
        carryInMedals: 457,
      }),
      true
    );
  });

  it('shouldAutoOpenFinishStoredSection は貯メダルや持込・獲得枚数があるとき true', () => {
    assert.equal(
      shouldAutoOpenFinishStoredSection({
        storedMedalInvestment: 0,
        parsedMedals: null,
        carryInMedals: null,
        hallStoredMedals: null,
      }),
      false
    );
    assert.equal(
      shouldAutoOpenFinishStoredSection({
        storedMedalInvestment: 0,
        parsedMedals: 450,
        carryInMedals: null,
        hallStoredMedals: null,
      }),
      true
    );
  });

  it('shouldAutoOpenFinishDetailsSection は既存入力または過去利用記憶があるとき true', () => {
    assert.equal(
      shouldAutoOpenFinishDetailsSection({ hasExistingDetail: false, rememberedUsed: false }),
      false
    );
    assert.equal(
      shouldAutoOpenFinishDetailsSection({ hasExistingDetail: false, rememberedUsed: true }),
      true
    );
    assert.equal(
      shouldAutoOpenFinishDetailsSection({ hasExistingDetail: true, rememberedUsed: false }),
      true
    );
  });

  it('shouldShowAnalyticsMediaFilter はパチンコ稼働ありまたは絞り込み中のみ true', () => {
    assert.equal(shouldShowAnalyticsMediaFilter(false, 'all'), false);
    assert.equal(shouldShowAnalyticsMediaFilter(true, 'all'), true);
    assert.equal(shouldShowAnalyticsMediaFilter(false, 'pachinko'), true);
  });

  it('shouldShowAnalyticsGroupControls はノリ履歴やメンバーあり、または切替中のみ true', () => {
    assert.equal(
      shouldShowAnalyticsGroupControls({
        hasGroupData: false,
        memberCount: 0,
        profitBasis: 'settled',
        styleFilter: 'all',
      }),
      false
    );
    assert.equal(
      shouldShowAnalyticsGroupControls({
        hasGroupData: true,
        memberCount: 0,
        profitBasis: 'settled',
        styleFilter: 'all',
      }),
      true
    );
    assert.equal(
      shouldShowAnalyticsGroupControls({
        hasGroupData: false,
        memberCount: 0,
        profitBasis: 'personal',
        styleFilter: 'all',
      }),
      true
    );
  });
});
