import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { DayGroupSettlement, SessionRecord } from '../src/db/types';
import {
  calcDayCashflowSummary,
  calcDetailedGroupSettlement,
  calcEffectiveDayResult,
  calcMonthSummary,
  calcRoughTotalSettlement,
  calcSameDayInvestmentSummary,
  calcSameDayPlaySummary,
  calcSessionEffectiveMetrics,
  calcSessionProfitWithMedals,
  convertMedalsToYen,
  detectDayMedalFlowIssues,
  findPendingCarryOutSession,
  findPreviousCarryCandidateSession,
  formatMedals,
  formatSameDayShareText,
  formatSignedMedals,
  parseMedalsPerThousandYen,
} from '../src/features/session/calculations';
import {
  matchesSettingSearchQuery,
  pickBestDaySettingBadge,
} from '../src/features/session/settingTags';
import {
  canonicalizeHallName,
  canonicalizeMachineName,
} from '../src/db/seed';
import {
  formatStructuredExchangeRateLabel,
  normalizeExchangeRateFields,
  resolveExchangeMedalsPerThousand,
} from '../src/db/normalize';
import { getHitSuggestionsForMachine } from '../src/features/counter/counterHelpers';
import {
  MACHINE_COUNTER_TEMPLATES,
  validateMachineCatalog,
} from '../src/db/presetCatalog';
import { filterAndSortCatalogMachines } from '../src/db/catalogSearch';

function makeSession(overrides: Partial<SessionRecord>): SessionRecord {
  const myInvestment = overrides.myInvestment ?? 10000;
  const myRecovery = overrides.myRecovery ?? 20000;
  return {
    id: overrides.id ?? 's1',
    status: 'completed',
    dateKey: overrides.dateKey ?? '2026-04-10',
    startedAt: 1000,
    endedAt: 2000,
    hallId: 'h1',
    hallSnapshot: { name: 'テストホール', exchangeRateLabel: '等価', replayMemo: '' },
    machineName: overrides.machineName ?? 'モンキーターンV',
    playStyle: overrides.playStyle ?? 'solo',
    myInvestment,
    investmentLogs: [],
    myRecovery,
    groupSettlement: overrides.groupSettlement ?? null,
    netProfit: overrides.netProfit ?? myRecovery - myInvestment,
    memo: '',
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

describe('calculations', () => {
  it('交換率パース・構造化フォーマットと枚数→円換算が正しく計算される', () => {
    assert.equal(parseMedalsPerThousandYen('等価'), 50);
    assert.equal(parseMedalsPerThousandYen('等価（46枚貸し）'), 46);
    assert.equal(parseMedalsPerThousandYen('46枚貸し52枚回収'), 52);
    assert.equal(parseMedalsPerThousandYen('非等価（52枚回収）'), 52);
    assert.equal(parseMedalsPerThousandYen('46枚貸し'), 46);
    assert.equal(parseMedalsPerThousandYen('46枚貸し 5.2枚交換'), 52);
    assert.equal(parseMedalsPerThousandYen('50枚/1000円'), 50);
    assert.equal(parseMedalsPerThousandYen(''), null);

    // 新構造ラベル生成と旧 '5.6' / 'custom' マイグレーション
    assert.equal(formatStructuredExchangeRateLabel('equal', null, null), '等価');
    assert.equal(formatStructuredExchangeRateLabel('equal', 46, 46), '等価（46枚貸し）');
    assert.equal(formatStructuredExchangeRateLabel('non_equal', 46, 52), '46枚貸し52枚回収');
    assert.equal(formatStructuredExchangeRateLabel('non_equal', null, null), '非等価');

    const migrated56 = normalizeExchangeRateFields({
      exchangeRateType: '5.6',
      exchangeRateLabel: '5.6枚',
    });
    assert.equal(migrated56.exchangeRateType, 'non_equal');
    assert.equal(migrated56.exchangeRateLabel, '非等価');

    const migratedCustom = normalizeExchangeRateFields({
      exchangeRateType: 'custom',
      exchangeRateLabel: '46枚貸し 52枚交換',
    });
    assert.equal(migratedCustom.exchangeRateType, 'non_equal');
    assert.equal(migratedCustom.loanMedals, 46);
    assert.equal(migratedCustom.exchangeMedals, 52);
    assert.equal(migratedCustom.exchangeRateLabel, '46枚貸し52枚回収');
    assert.equal(resolveExchangeMedalsPerThousand(migratedCustom), 52);

    // 500枚 / 50枚 * 1000 = 10,000円
    assert.equal(convertMedalsToYen(500, 50, 500), 10000);
    // 520枚 / 52枚 * 1000 = 10,000円
    assert.equal(convertMedalsToYen(520, 52, 500), 10000);
    // 500円単位切り捨て
    assert.equal(convertMedalsToYen(520, 50, 500), 10000);
    assert.equal(convertMedalsToYen(520, 50, 100), 10400);
  });

  it('ノリ打ち詳細精算・ざっくり精算が正しく割り勘される', () => {
    const detailed = calcDetailedGroupSettlement(20000, 70000, [
      { id: 'm1', name: '友達A', netProfit: -10000 },
    ]);
    assert.equal(detailed.myRawProfit, 50000);
    assert.equal(detailed.groupTotalProfit, 40000);
    assert.equal(detailed.perPersonProfit, 20000);
    assert.equal(detailed.myTransferAmount, -30000);

    const rough = calcRoughTotalSettlement(45000, 3);
    assert.equal(rough.perPersonProfit, 15000);
    assert.equal(rough.headcount, 3);
  });

  it('日単位ノリ打ち精算がある場合、rawProfitとfinalProfitを正確に分離する', () => {
    const daySessions = [
      makeSession({ id: 's1', myInvestment: 15000, myRecovery: 45000, netProfit: 30000 }),
      makeSession({ id: 's2', myInvestment: 10000, myRecovery: 0, netProfit: -10000 }),
    ];
    const settlement: DayGroupSettlement = {
      id: 'st1',
      dateKey: '2026-04-10',
      mode: 'detailed',
      members: [{ id: 'm1', name: '友達A', netProfit: -40000 }],
      myRawProfit: 20000,
      groupTotalProfit: -20000,
      headcount: 2,
      perPersonProfit: -10000,
      myTransferAmount: -30000,
      memo: '',
      createdAt: 1000,
      updatedAt: 1000,
    };

    const res = calcEffectiveDayResult('2026-04-10', daySessions, settlement);
    assert.equal(res.isGroupDay, true);
    assert.equal(res.rawProfit, 20000);
    assert.equal(res.finalProfit, -10000);
    assert.equal(res.transferAmount, -30000);
    assert.equal(res.totalInvestment, 25000);
    assert.equal(res.finalRecovery, 15000);

    const monthSummary = calcMonthSummary(daySessions, [settlement]);
    assert.equal(monthSummary.totalProfit, -10000);
    assert.equal(monthSummary.totalTransferAmount, -30000);
    assert.equal(monthSummary.activeDays, 1);
    assert.equal(monthSummary.count, 2);
  });

  it('確定設定・推定設定バッジ選出と検索マッチが正しく動作する', () => {
    const s1 = makeSession({ id: 's1', confirmedSetting: 'over4', estimatedSetting: 5 });
    const s2 = makeSession({ id: 's2', confirmedSetting: 'over6', estimatedSetting: 6 });
    const s3 = makeSession({ id: 's3', estimatedSetting: 3 });

    assert.equal(pickBestDaySettingBadge([s1, s2])?.compactLabel, '6確');
    assert.equal(pickBestDaySettingBadge([s3])?.compactLabel, '推3');
    assert.equal(pickBestDaySettingBadge([makeSession({ id: 's4' })]), null);

    assert.equal(matchesSettingSearchQuery(s1, '4以上'), true);
    assert.equal(matchesSettingSearchQuery(s1, '推定5'), true);
    assert.equal(matchesSettingSearchQuery(s2, '6確'), true);
    assert.equal(matchesSettingSearchQuery(s3, '4以上'), false);
  });

  it('店舗名・機種名の前後空白除去とSAOⅡの当たり履歴サジェストが動作する', () => {
    assert.equal(canonicalizeHallName('  スパークルV  '), 'スパークルV');
    assert.equal(canonicalizeMachineName('  スマスロモンキーターンV  '), 'スマスロモンキーターンV');

    const saoSug = getHitSuggestionsForMachine('スロット ソードアート・オンラインII');
    assert.equal(saoSug.hitTypes.includes('確定CZ'), true);
    assert.equal(saoSug.triggers.includes('CZ逆転'), true);
  });

  it('共有機種カタログJSONが正しく検証でき、別名検索・カテゴリ絞り込み・テンプレート生成が動作する', () => {
    const raw = JSON.parse(
      readFileSync(resolve(process.cwd(), 'public/presets/machines.json'), 'utf8')
    );
    const catalog = validateMachineCatalog(raw);
    assert.equal(catalog.machines.length >= 15, true);
    assert.equal(
      catalog.machines.every((m) => m.name.length > 0 && Array.isArray(m.counterDefs)),
      true
    );
    assert.equal(catalog.machines.filter((m) => m.counterDefs.length > 0).length >= 140, true);

    const byAliasAll = filterAndSortCatalogMachines(catalog.machines, { query: 'リコリコ' });
    assert.equal(byAliasAll.length, 2);
    const byAliasSmart = filterAndSortCatalogMachines(catalog.machines, {
      query: 'リコリコ',
      group: 'smart',
    });
    assert.equal(byAliasSmart.length, 1);
    assert.equal(byAliasSmart[0].name, 'スマスロ リコリス・リコイル');

    const medalNormalOnly = filterAndSortCatalogMachines(catalog.machines, {
      group: 'medal',
      category: 'medal-normal',
    });
    assert.equal(medalNormalOnly.length >= 3, true);
    assert.equal(medalNormalOnly.every((m) => m.category === 'medal-normal'), true);

    assert.equal(MACHINE_COUNTER_TEMPLATES.length, 4);
    let seq = 0;
    const defs = MACHINE_COUNTER_TEMPLATES[0].createDefs(() => `tpl-${++seq}`);
    assert.equal(defs.length, 3);
    assert.equal(defs[0].id, 'tpl-1');
  });

  it('枚数フォーマット・同日総投資サマリー・持ちメダル台移動時の日収支が正しく算出される', () => {
    assert.equal(formatMedals(1850), '1,850枚');
    assert.equal(formatMedals(-10), '0枚');

    const firstMachine = makeSession({
      id: 'm1',
      dateKey: '2026-12-19',
      myInvestment: 10000,
      myRecovery: 0,
      netProfit: -10000,
      recoveryMedals: 1200,
      carriedOutToNext: true,
    });
    const otherDayMachine = makeSession({
      id: 'm0',
      dateKey: '2026-12-18',
      myInvestment: 20000,
      myRecovery: 0,
      netProfit: -20000,
    });
    const activeSecond = makeSession({
      id: 'm2',
      status: 'active',
      dateKey: '2026-12-19',
      myInvestment: 5000,
      myRecovery: 0,
      netProfit: -5000,
      carryInMedals: 1200,
      recoveryMedals: 1200,
    });

    const summary = calcSameDayInvestmentSummary(
      '2026-12-19',
      [otherDayMachine, firstMachine, activeSecond],
      activeSecond
    );
    assert.equal(summary.otherInvestment, 10000);
    assert.equal(summary.totalInvestment, 15000);
    assert.equal(summary.otherMachineCount, 1);
    assert.equal(summary.currentMachineIndex, 2);

    // 2台目を換金終了（2,000枚 = 40,000円）したときの日収支に二重計上が起きないこと
    const completedSecond = makeSession({
      ...activeSecond,
      status: 'completed',
      myRecovery: 40000,
      recoveryMedals: 2000,
      carriedOutToNext: false,
      netProfit: 35000,
    });
    const dayResult = calcEffectiveDayResult('2026-12-19', [firstMachine, completedSecond], null);
    assert.equal(dayResult.totalInvestment, 15000);
    assert.equal(dayResult.finalRecovery, 40000);
    assert.equal(dayResult.finalProfit, 25000);
  });
});

describe('calcSessionProfitWithMedals / calcDayCashflowSummary', () => {
  it('引き継ぎメダル500枚で追加投資0・回収0なら新規投資0円かつ台収支-10,000円になる', () => {
    const res = calcSessionProfitWithMedals({
      cashInvestment: 0,
      storedMedalInvestment: 0,
      carryInMedals: 500,
      cashRecovery: 0,
      storedOutMedals: 0,
      carryOutMedals: 0,
      exchangeMedalsPerThousand: 50,
    });
    assert.equal(res.newInvestmentYen, 0);
    assert.equal(res.netProfit, -10000);
  });

  it('1台目の持ちメダル移動と2台目の引き継ぎメダルが1日合計で二重計上されない', () => {
    const first = calcSessionProfitWithMedals({
      cashInvestment: 10000,
      storedMedalInvestment: 0,
      carryInMedals: 0,
      cashRecovery: 0,
      storedOutMedals: 0,
      carryOutMedals: 500,
      exchangeMedalsPerThousand: 50,
    });
    const second = calcSessionProfitWithMedals({
      cashInvestment: 0,
      storedMedalInvestment: 0,
      carryInMedals: 500,
      cashRecovery: 15000,
      storedOutMedals: 0,
      carryOutMedals: 0,
      exchangeMedalsPerThousand: 50,
    });
    assert.equal(first.netProfit, 0);
    assert.equal(second.netProfit, 5000);
    assert.equal(first.netProfit + second.netProfit, 5000);
    assert.equal(first.newInvestmentYen + second.newInvestmentYen, 10000);
  });

  it('貯メダル投資と同枚数の貯メダル預入なら収支±0円になる', () => {
    const res = calcSessionProfitWithMedals({
      cashInvestment: 0,
      storedMedalInvestment: 460,
      carryInMedals: 0,
      cashRecovery: 0,
      storedOutMedals: 460,
      carryOutMedals: 0,
      exchangeMedalsPerThousand: 52,
    });
    assert.equal(res.netProfit, 0);
  });

  it('1台目-20,000円→2台目投資10,000円・回収50,000円で最大ドローダウン-30,000円になる', () => {
    const makeSession = (
      id: string,
      startedAt: number,
      myInvestment: number,
      myRecovery: number,
      netProfit: number,
      cashInvestment?: number,
      storedMedalInvestment?: number
    ): SessionRecord => ({
      id,
      status: 'completed',
      dateKey: '2026-12-20',
      startedAt,
      endedAt: startedAt + 3600000,
      hallId: 'hall-1',
      hallSnapshot: {
        name: 'テスト店',
        exchangeRateType: 'equal',
        loanMedals: 50,
        exchangeMedals: 50,
        exchangeRateLabel: '等価',
        replayMemo: '',
      },
      machineName: 'テスト機種',
      playStyle: 'solo',
      myInvestment,
      cashInvestment,
      storedMedalInvestment,
      investmentLogs: [],
      myRecovery,
      groupSettlement: null,
      netProfit,
      memo: '',
      createdAt: startedAt,
      updatedAt: startedAt,
    });

    const summary = calcDayCashflowSummary([
      makeSession('s2', 2000, 10000, 50000, 40000, 10000, 0),
      makeSession('s1', 1000, 20000, 0, -20000, 10000, 500),
    ]);

    assert.equal(summary.totalNewInvestment, 30000);
    assert.equal(summary.cashInvestment, 20000);
    assert.equal(summary.storedMedalInvestment, 500);
    assert.equal(summary.maxDrawdown, -30000);
  });

  it('3台連続の持ち玉移動（1万→520枚→360枚→+2万→600枚換金）で本日総投資と日収支が1円もズレない', () => {
    const hall = {
      name: '非等価テスト店',
      exchangeRateType: 'non_equal' as const,
      loanMedals: 46,
      exchangeMedals: 52,
      exchangeRateLabel: '46枚貸し52枚回収',
      replayMemo: '',
    };

    // 1台目: 10,000円投資 → 520枚持ち玉移動
    const p1 = calcSessionProfitWithMedals({
      cashInvestment: 10000,
      storedMedalInvestment: 0,
      carryInMedals: 0,
      cashRecovery: 0,
      storedOutMedals: 0,
      carryOutMedals: 520,
      exchangeMedalsPerThousand: 52,
    });
    const s1 = makeSession({
      id: 'chain-1',
      dateKey: '2026-12-27',
      startedAt: 1000,
      hallSnapshot: hall,
      machineName: 'モンキーターンV',
      playStyle: 'group',
      myInvestment: p1.newInvestmentYen,
      cashInvestment: 10000,
      myRecovery: 0,
      recoveryMedals: 520,
      carriedOutToNext: true,
      netProfit: p1.netProfit,
    });

    // 1台目移動待ち（空き台探しキープ中）の検出
    assert.equal(findPendingCarryOutSession('2026-12-27', [s1])?.id, 'chain-1');

    // 2台目: 520枚持込 → 追加投資0 → 360枚持ち玉移動
    const p2 = calcSessionProfitWithMedals({
      cashInvestment: 0,
      storedMedalInvestment: 0,
      carryInMedals: 520,
      cashRecovery: 0,
      storedOutMedals: 0,
      carryOutMedals: 360,
      exchangeMedalsPerThousand: 52,
    });
    const s2 = makeSession({
      id: 'chain-2',
      dateKey: '2026-12-27',
      startedAt: 2000,
      hallSnapshot: hall,
      machineName: 'スマスロ北斗の拳',
      playStyle: 'group',
      myInvestment: p2.newInvestmentYen,
      cashInvestment: 0,
      myRecovery: 0,
      carryInMedals: 520,
      recoveryMedals: 360,
      carriedOutToNext: true,
      netProfit: p2.netProfit,
    });

    // 3台目稼働中: 360枚持込 → 全飲まれ後 20,000円追加 → 現在持ち玉600枚
    const s3Active = makeSession({
      id: 'chain-3',
      status: 'active',
      dateKey: '2026-12-27',
      startedAt: 3000,
      hallSnapshot: hall,
      machineName: 'ヴァルヴレイヴ',
      playStyle: 'group',
      myInvestment: 20000,
      cashInvestment: 20000,
      myRecovery: 0,
      carryInMedals: 360,
      recoveryMedals: 600,
      netProfit: -20000,
    });

    // 稼働中の本日サマリー検証
    const liveSummary = calcSameDayPlaySummary('2026-12-27', [s1, s2, s3Active], s3Active);
    assert.equal(liveSummary.totalInvestment, 30000);
    assert.equal(liveSummary.cashInvestment, 30000);
    assert.equal(liveSummary.otherInvestment, 10000);
    assert.equal(liveSummary.currentMachineIndex, 3);
    assert.equal(liveSummary.currentHoldingMedals, 600);
    assert.equal(liveSummary.pendingCarryOutSession, null);
    assert.equal(liveSummary.isGroupDay, true);

    const shareText = formatSameDayShareText(liveSummary);
    assert.equal(shareText.includes('総投資：¥30,000'), true);
    assert.equal(shareText.includes('現在持ち玉：600枚'), true);
    assert.equal(shareText.includes('モンキーターンV'), true);

    // 3台目終了: 600枚を 52枚交換・500円丸め = 11,500円 で換金確定
    const cashOutYen = convertMedalsToYen(600, 52, 500);
    assert.equal(cashOutYen, 11500);
    const p3 = calcSessionProfitWithMedals({
      cashInvestment: 20000,
      storedMedalInvestment: 0,
      carryInMedals: 360,
      cashRecovery: cashOutYen,
      storedOutMedals: 0,
      carryOutMedals: 0,
      exchangeMedalsPerThousand: 52,
    });
    const s3Done = makeSession({
      ...s3Active,
      status: 'completed',
      myRecovery: cashOutYen,
      carriedOutToNext: false,
      netProfit: p3.netProfit,
    });

    // 最終換金後はキープ中なし、かつ3台の合計収支が 11,500 - 30,000 = -18,500 に完全一致
    assert.equal(findPendingCarryOutSession('2026-12-27', [s1, s2, s3Done]), null);
    const dayResult = calcEffectiveDayResult('2026-12-27', [s1, s2, s3Done], null);
    assert.equal(dayResult.totalInvestment, 30000);
    assert.equal(dayResult.finalProfit, -18500);
    assert.equal(dayResult.finalRecovery, 11500);
    assert.equal(dayResult.isGroupDay, true);

    // 3台それぞれの差枚合計が 1日全体の投入(1,380枚) → 最終(600枚) = -780枚 と一致する
    const m1 = calcSessionEffectiveMetrics(s1);
    const m2 = calcSessionEffectiveMetrics(s2);
    const m3 = calcSessionEffectiveMetrics(s3Done);
    assert.equal(m1.diffMedals, 60); // 460 -> 520
    assert.equal(m2.diffMedals, -160); // 520 -> 360
    assert.equal(m3.diffMedals, -680); // 360 + 920 = 1280 -> 600
    assert.equal((m1.diffMedals ?? 0) + (m2.diffMedals ?? 0) + (m3.diffMedals ?? 0), -780);
    assert.equal(m2.effectiveInvestment, 10000);
    assert.equal(m2.effectiveRecovery, 6923);
  });

  it('calcSessionEffectiveMetrics は持込100枚＋5,000円→2,100枚回収を実質投資7,000円・差枚+1,750枚で算出し、過去データ互換を保つ', () => {
    const s = makeSession({
      id: 'carry-100',
      myInvestment: 5000,
      cashInvestment: 5000,
      carryInMedals: 100,
      myRecovery: 42000,
      recoveryMedals: 2100,
      netProfit: 35000,
    });
    const m = calcSessionEffectiveMetrics(s);
    assert.equal(m.effectiveInvestment, 7000);
    assert.equal(m.effectiveRecovery, 42000);
    assert.equal(m.returnRate, 600);
    assert.equal(m.totalInMedals, 350);
    assert.equal(m.outMedals, 2100);
    assert.equal(m.diffMedals, 1750);
    assert.equal(formatSignedMedals(1750), '+1,750枚');

    // 枚数未記録の過去データは従来値と完全一致し、diffMedals は null
    const legacy = makeSession({
      id: 'legacy-1',
      myInvestment: 15000,
      myRecovery: 25000,
      netProfit: 10000,
    });
    const lm = calcSessionEffectiveMetrics(legacy);
    assert.equal(lm.effectiveInvestment, 15000);
    assert.equal(lm.effectiveRecovery, 25000);
    assert.equal(lm.diffMedals, null);

    // パチンコ機種では差枚（枚数）を出さない
    const pachi = makeSession({
      id: 'pachi-1',
      machineCategory: 'pachinko-middle',
      myInvestment: 10000,
      myRecovery: 20000,
      recoveryMedals: 5000,
      netProfit: 10000,
    });
    assert.equal(calcSessionEffectiveMetrics(pachi).diffMedals, null);
  });

  it('carryInUsedMedals で持ち玉からの台投資・獲得出玉・カード未使用残を正確に分離算出する', () => {
    const hall = {
      name: 'スパークルV',
      exchangeRateType: 'non_equal' as const,
      loanMedals: 46,
      exchangeMedals: 52,
      exchangeRateLabel: '46枚貸し52枚回収',
      replayMemo: '',
    };

    // 持込457枚のうち200枚を台に移して使い、831枚獲得 → カード残257 + 831 = 1,088枚（差枚+631枚）
    const s = makeSession({
      id: 'used-breakdown',
      hallSnapshot: hall,
      myInvestment: 0,
      cashInvestment: 0,
      carryInMedals: 457,
      carryInUsedMedals: 200,
      myRecovery: 20500,
      recoveryMedals: 1088,
      netProfit: 20500 - 8788,
    });
    const m = calcSessionEffectiveMetrics(s);
    assert.equal(m.carryInUsedMedals, 200);
    assert.equal(m.unusedCarryInMedals, 257);
    assert.equal(m.machineInvestMedals, 200);
    assert.equal(m.machineWonMedals, 831);
    assert.equal(m.diffMedals, 631);
    assert.equal((m.machineWonMedals ?? 0) - (m.machineInvestMedals ?? 0), m.diffMedals);
    assert.equal(m.effectiveInvestment, 3846); // 200 / 52 * 1000

    // 終了持ち玉がカード残(257枚)を下回った場合は実消費分へ自動補正し獲得が負数にならない
    const lostMore = makeSession({
      ...s,
      id: 'used-overrun',
      recoveryMedals: 100,
    });
    const lm = calcSessionEffectiveMetrics(lostMore);
    assert.equal(lm.carryInUsedMedals, 357);
    assert.equal(lm.unusedCarryInMedals, 100);
    assert.equal(lm.machineInvestMedals, 357);
    assert.equal(lm.machineWonMedals, 0);
    assert.equal(lm.diffMedals, -357);
  });

  it('12/31相当の4台チェーン不整合を検知し、総回収がマイナスにならず、修復後は1円・1枚もズレない', () => {
    const hall = {
      name: 'スパークルV',
      exchangeRateType: 'non_equal' as const,
      loanMedals: 46,
      exchangeMedals: 52,
      exchangeRateLabel: '46枚貸し52枚回収',
      replayMemo: '',
    };

    const m1 = makeSession({
      id: 'd1',
      dateKey: '2026-12-31',
      startedAt: 1000,
      hallId: 'h-sp',
      hallSnapshot: hall,
      machineName: 'L戦国乙女5',
      myInvestment: 43000,
      cashInvestment: 43000,
      myRecovery: 0,
      recoveryMedals: 738,
      carriedOutToNext: true,
      netProfit: -28808,
    });
    const m2 = makeSession({
      id: 'd2',
      dateKey: '2026-12-31',
      startedAt: 2000,
      hallId: 'h-sp',
      hallSnapshot: hall,
      machineName: 'マイジャグラーVI',
      myInvestment: 0,
      cashInvestment: 0,
      carryInMedals: 738,
      myRecovery: 0,
      recoveryMedals: 692,
      carriedOutToNext: true,
      netProfit: -884,
    });
    const m3Broken = makeSession({
      id: 'd3',
      dateKey: '2026-12-31',
      startedAt: 3000,
      hallId: 'h-sp',
      hallSnapshot: hall,
      machineName: 'スロット ソードアート・オンライン',
      myInvestment: 33000,
      cashInvestment: 33000,
      carryInMedals: 692,
      myRecovery: 0,
      recoveryMedals: 457,
      carriedOutToNext: false,
      netProfit: -46308,
    });
    const m4Broken = makeSession({
      id: 'd4',
      dateKey: '2026-12-31',
      startedAt: 4000,
      hallId: 'h-sp',
      hallSnapshot: hall,
      machineName: 'L戦国乙女5',
      myInvestment: 0,
      cashInvestment: 0,
      carryInMedals: 457,
      myRecovery: 0,
      recoveryMedals: 1088,
      carriedOutToNext: false,
      netProfit: -8788,
    });

    // 壊れた状態でも不整合2件を正確に検出し、総回収はマイナスにならない・ドローダウンは実投資を超えない
    const brokenDay = calcEffectiveDayResult('2026-12-31', [m1, m2, m3Broken, m4Broken], null);
    assert.equal(brokenDay.finalRecovery, 0);
    assert.equal(brokenDay.medalFlowIssues.length, 2);
    assert.equal(brokenDay.medalFlowIssues[0]?.kind, 'missing_carry_out');
    assert.equal(brokenDay.medalFlowIssues[0]?.sessionId, 'd3');
    assert.equal(brokenDay.medalFlowIssues[1]?.kind, 'unsettled_recovery_medals');
    assert.equal(brokenDay.medalFlowIssues[1]?.sessionId, 'd4');
    assert.equal(calcDayCashflowSummary([m1, m2, m3Broken, m4Broken]).maxDrawdown, -76000);

    // 直前候補の検出（m3Broken は未確定なので次台開始時の連動候補になる）
    assert.equal(
      findPreviousCarryCandidateSession('2026-12-31', 'h-sp', 'スパークルV', [m1, m2, m3Broken])?.id,
      'd3'
    );

    // 修復後（3台目＝457枚台移動、4台目＝1,088枚→20,500円換金）
    const m3Fixed = makeSession({
      ...m3Broken,
      carriedOutToNext: true,
      netProfit: -37520,
    });
    const m4Fixed = makeSession({
      ...m4Broken,
      carryInUsedMedals: 200,
      myRecovery: 20500,
      netProfit: 11712,
    });
    const fixedDay = calcEffectiveDayResult('2026-12-31', [m1, m2, m3Fixed, m4Fixed], null);
    assert.equal(fixedDay.medalFlowIssues.length, 0);
    assert.equal(fixedDay.totalInvestment, 76000);
    assert.equal(fixedDay.finalRecovery, 20500);
    assert.equal(fixedDay.finalProfit, -55500);
    assert.equal(fixedDay.totalDiffMedals, -2408);
    assert.equal(detectDayMedalFlowIssues([m1, m2, m3Fixed, m4Fixed]).length, 0);
  });
});
