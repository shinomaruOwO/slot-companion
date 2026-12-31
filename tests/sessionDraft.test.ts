import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUnsetHallSnapshot,
  calcEditableSessionNetProfit,
  calcPooledGroupSettlement,
  computeFinishSessionPreview,
  computeManualSessionPreview,
  hasUnresolvedRecoveryMedals,
  parseExchangeRate,
  parseNonNegativeInt,
  parseOptionalNonNegativeInt,
  resolveDefaultHallIdForDate,
  resolveEditedSessionSettlement,
} from '../src/domain/sessionDraft';
import { SESSION_FORM_POLICY } from '../src/domain/policies';

describe('domain/sessionDraft', () => {
  it('数値パースと交換率フォールバックが正しく動作する', () => {
    assert.equal(parseNonNegativeInt('12,500円'), 12500);
    assert.equal(parseNonNegativeInt(''), 0);
    assert.equal(parseOptionalNonNegativeInt(''), null);
    assert.equal(parseOptionalNonNegativeInt('0'), 0);
    assert.equal(parseOptionalNonNegativeInt('1850枚'), 1850);

    assert.equal(parseExchangeRate('46'), 46);
    assert.equal(parseExchangeRate('52.5'), 52.5);
    assert.equal(parseExchangeRate('0'), SESSION_FORM_POLICY.defaultExchangeMedalsPer1000Yen);
    assert.equal(parseExchangeRate('-10'), SESSION_FORM_POLICY.defaultExchangeMedalsPer1000Yen);
    assert.equal(parseExchangeRate('abc'), SESSION_FORM_POLICY.defaultExchangeMedalsPer1000Yen);
  });

  it('buildUnsetHallSnapshot は店舗未設定の正規スナップショットを返す', () => {
    assert.deepEqual(buildUnsetHallSnapshot(), {
      name: '店舗未設定',
      exchangeRateType: 'none',
      loanMedals: null,
      exchangeMedals: null,
      exchangeRateLabel: '',
      replayMemo: '',
    });
  });

  it('resolveDefaultHallIdForDate は同日の最新有効店舗を優先し、無ければ全体最新→noneを返す', () => {
    const hallIds = new Set(['h1', 'h2']);
    const sessions = [
      { status: 'completed' as const, dateKey: '2026-12-25', startedAt: 100, hallId: 'h1' },
      { status: 'completed' as const, dateKey: '2026-12-26', startedAt: 200, hallId: 'deleted-hall' },
      { status: 'completed' as const, dateKey: '2026-12-26', startedAt: 150, hallId: 'h2' },
      { status: 'active' as const, dateKey: '2026-12-26', startedAt: 300, hallId: 'h1' },
    ];
    assert.equal(resolveDefaultHallIdForDate(sessions, hallIds, '2026-12-26'), 'h2');
    assert.equal(resolveDefaultHallIdForDate(sessions, hallIds, '2026-12-27'), 'h2');
    assert.equal(resolveDefaultHallIdForDate([], hallIds, '2026-12-26'), 'none');
  });

  it('computeManualSessionPreview は収支と枚数換算を算出する', () => {
    const preview = computeManualSessionPreview({
      investmentText: '15000',
      recoveryText: '32000',
      medalsText: '1600',
      ratePer1000Text: '50',
      roundUnit: 500,
    });
    assert.equal(preview.myInvestment, 15000);
    assert.equal(preview.myRecovery, 32000);
    assert.equal(preview.netProfit, 17000);
    assert.equal(preview.exchangeRate, 50);
    assert.equal(preview.convertedMedalYen, 32000);
  });

  it('computeFinishSessionPreview は通常終了と持ちメダル移動候補を正しく計算する', () => {
    const carryOutCandidate = computeFinishSessionPreview({
      cashInvestText: '10000',
      storedInvestMedalsText: '0',
      recoveryText: '',
      storedOutMedalsText: '',
      medalsText: '800',
      ratePer1000Text: '50',
      roundUnit: 500,
      carryInMedals: null,
    });
    assert.equal(carryOutCandidate.isCarryOutCandidate, true);
    assert.equal(carryOutCandidate.normalProfitResult.netProfit, -10000);
    assert.equal(carryOutCandidate.carryOutNetProfit, 6000);
    assert.equal(carryOutCandidate.convertedMedalYen, 16000);

    const cashedOut = computeFinishSessionPreview({
      cashInvestText: '10000',
      storedInvestMedalsText: '0',
      recoveryText: '16000',
      storedOutMedalsText: '',
      medalsText: '800',
      ratePer1000Text: '50',
      roundUnit: 500,
      carryInMedals: null,
    });
    assert.equal(cashedOut.isCarryOutCandidate, false);
    assert.equal(cashedOut.carryOutNetProfit, 6000);

    // 持込457枚のうち200枚投資 → 獲得831枚（カード総持ち玉1,088枚）の内訳・差枚プレビュー
    const withCarryUsed = computeFinishSessionPreview({
      cashInvestText: '0',
      storedInvestMedalsText: '0',
      recoveryText: '20500',
      storedOutMedalsText: '',
      medalsText: '1088',
      ratePer1000Text: '52',
      roundUnit: 500,
      carryInMedals: 457,
      carryInUsedMedals: 200,
      loanMedalsPerPush: 46,
    });
    assert.equal(withCarryUsed.carryInUsedMedals, 200);
    assert.equal(withCarryUsed.unusedCarryInMedals, 257);
    assert.equal(withCarryUsed.machineInvestMedals, 200);
    assert.equal(withCarryUsed.machineWonMedals, 831);
    assert.equal(withCarryUsed.diffMedals, 631);
    assert.equal(withCarryUsed.normalProfitResult.netProfit, 11712);

    // 未反映回収枚数の判定
    assert.equal(
      hasUnresolvedRecoveryMedals({ recoveryMedals: 1088, myRecovery: 0, storedOutMedals: 0, carriedOutToNext: false }),
      true
    );
    assert.equal(
      hasUnresolvedRecoveryMedals({ recoveryMedals: 1088, myRecovery: 20500, storedOutMedals: 0, carriedOutToNext: false }),
      false
    );
    assert.equal(
      hasUnresolvedRecoveryMedals({ recoveryMedals: 1088, myRecovery: 0, storedOutMedals: 1088, carriedOutToNext: false }),
      false
    );
    assert.equal(
      hasUnresolvedRecoveryMedals({ recoveryMedals: 457, myRecovery: 0, storedOutMedals: 0, carriedOutToNext: true }),
      false
    );
  });

  it('resolveEditedSessionSettlement はピン・ノリ打ち3モードを正しく解決する', () => {
    const solo = resolveEditedSessionSettlement({
      playStyle: 'solo',
      groupMode: 'detailed',
      myInvestment: 10000,
      myRecovery: 25000,
      detailedCalc: {
        parsedMembers: [],
        groupTotalProfit: 0,
        perPersonProfit: 0,
        myTransferAmount: 0,
      },
      roughTotalCalc: { groupTotalProfit: 0, headcount: 2, perPersonProfit: 0 },
      roughMineProfit: 0,
    });
    assert.equal(solo.groupSettlement, null);
    assert.equal(solo.finalNetProfit, 15000);
    assert.equal(solo.finalRecovery, 25000);

    const detailed = resolveEditedSessionSettlement({
      playStyle: 'group',
      groupMode: 'detailed',
      myInvestment: 20000,
      myRecovery: 5000,
      detailedCalc: {
        parsedMembers: [{ id: 'm1', name: '友達A', netProfit: 25000 }],
        groupTotalProfit: 10000,
        perPersonProfit: 5000,
        myTransferAmount: 20000,
      },
      roughTotalCalc: { groupTotalProfit: 0, headcount: 2, perPersonProfit: 0 },
      roughMineProfit: 0,
    });
    assert.equal(detailed.groupSettlement?.mode, 'detailed');
    assert.equal(detailed.finalNetProfit, 5000);
    assert.equal(detailed.finalRecovery, 5000);

    const roughTotal = resolveEditedSessionSettlement({
      playStyle: 'group',
      groupMode: 'rough_total',
      myInvestment: 10000,
      myRecovery: 0,
      detailedCalc: {
        parsedMembers: [],
        groupTotalProfit: 0,
        perPersonProfit: 0,
        myTransferAmount: 0,
      },
      roughTotalCalc: { groupTotalProfit: 20000, headcount: 2, perPersonProfit: 10000 },
      roughMineProfit: 0,
    });
    assert.equal(roughTotal.groupSettlement?.mode, 'rough_total');
    assert.equal(roughTotal.finalNetProfit, 10000);
    assert.equal(roughTotal.finalRecovery, 20000);

    const roughMine = resolveEditedSessionSettlement({
      playStyle: 'group',
      groupMode: 'rough_mine',
      myInvestment: 15000,
      myRecovery: 0,
      detailedCalc: {
        parsedMembers: [],
        groupTotalProfit: 0,
        perPersonProfit: 0,
        myTransferAmount: 0,
      },
      roughTotalCalc: { groupTotalProfit: 0, headcount: 2, perPersonProfit: 0 },
      roughMineProfit: -20000,
    });
    assert.equal(roughMine.groupSettlement?.mode, 'rough_mine');
    assert.equal(roughMine.finalNetProfit, -20000);
    assert.equal(roughMine.finalRecovery, 0);

    // 日単位ノリ打ちモード（個別精算なし）では soloNetProfit を保持し groupSettlement は null
    const dayGroupOnly = resolveEditedSessionSettlement({
      playStyle: 'group',
      groupMode: 'detailed',
      myInvestment: 10000,
      myRecovery: 0,
      soloNetProfit: 400,
      useDayGroupSettlementOnly: true,
      detailedCalc: {
        parsedMembers: [],
        groupTotalProfit: 0,
        perPersonProfit: 0,
        myTransferAmount: 0,
      },
      roughTotalCalc: { groupTotalProfit: 0, headcount: 2, perPersonProfit: 0 },
      roughMineProfit: 0,
    });
    assert.equal(dayGroupOnly.groupSettlement, null);
    assert.equal(dayGroupOnly.finalNetProfit, 400);
    assert.equal(dayGroupOnly.finalRecovery, 0);
  });

  it('calcEditableSessionNetProfit と手動登録プレビューは持ち玉移動・貯メダル預入を壊さず計算する', () => {
    // 10,000円投資して520枚持って次台移動（52枚交換）→ ±0円
    assert.equal(
      calcEditableSessionNetProfit({
        myInvestment: 10000,
        myRecovery: 0,
        carryInMedals: 0,
        recoveryMedals: 520,
        carriedOutToNext: true,
        exchangeMedalsPerThousand: 52,
      }),
      0
    );

    // 520枚持込・追加投資0・360枚で次台移動（52枚交換）→ -3,077円
    assert.equal(
      calcEditableSessionNetProfit({
        myInvestment: 0,
        myRecovery: 0,
        carryInMedals: 520,
        recoveryMedals: 360,
        carriedOutToNext: true,
        exchangeMedalsPerThousand: 52,
      }),
      -3077
    );

    // 手動登録プレビューでも持ち込み・移動が反映される
    const manualMove = computeManualSessionPreview({
      investmentText: '10000',
      recoveryText: '0',
      medalsText: '500',
      ratePer1000Text: '50',
      roundUnit: 500,
      carryInMedalsText: '',
      carriedOutToNext: true,
    });
    assert.equal(manualMove.netProfit, 0);
  });

  it('calcPooledGroupSettlement は一括換金ノリ打ちの割り勘と現金やり取りを正確に算出する', () => {
    // 自分投資30,000 + 相方投資20,000 = 50,000、合算回収80,000 → 全体+30,000、1人+15,000
    // 自分が一括換金（手元+50,000）→ 相方へ 35,000円渡す
    const meCollected = calcPooledGroupSettlement({
      myTotalInvestment: 30000,
      myRawProfit: 50000,
      members: [{ id: 'm1', name: 'たかし', investment: 20000 }],
      totalPoolRecovery: 80000,
      collector: 'me',
    });
    assert.equal(meCollected.groupTotalInvestment, 50000);
    assert.equal(meCollected.groupTotalProfit, 30000);
    assert.equal(meCollected.perPersonProfit, 15000);
    assert.equal(meCollected.actualCashTransferAmount, -35000);
    assert.equal(meCollected.canSaveAsDetailed, true);
    assert.equal(meCollected.resolvedMembers[0]?.netProfit, -20000);

    // 相方が一括換金（自分手元-30,000）→ 相方から 45,000円受け取る
    const friendCollected = calcPooledGroupSettlement({
      myTotalInvestment: 30000,
      myRawProfit: -30000,
      members: [{ id: 'm1', name: 'たかし', investment: 20000 }],
      totalPoolRecovery: 80000,
      collector: 'm1',
    });
    assert.equal(friendCollected.perPersonProfit, 15000);
    assert.equal(friendCollected.actualCashTransferAmount, 45000);
    assert.equal(friendCollected.canSaveAsDetailed, true);
    assert.equal(friendCollected.resolvedMembers[0]?.netProfit, 60000);
  });
});
