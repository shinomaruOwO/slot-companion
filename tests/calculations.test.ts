import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { DayGroupSettlement, SessionRecord } from '../src/db/types';
import {
  calcDetailedGroupSettlement,
  calcEffectiveDayResult,
  calcMonthSummary,
  calcRoughTotalSettlement,
  convertMedalsToYen,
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
import { parseGeminiMachinePresetText } from '../src/db/geminiPreset';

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

  it('Gemini応答のJSONコードブロックから機種プリセットを安全にパース・正規化できる', () => {
    const raw = [
      '以下が最新解析に基づくプリセットです。',
      '```json',
      JSON.stringify({
        name: 'スマスロ 北斗の拳',
        memo: '中段チェリー・弱スイカのAT当選率とボイスが軸。',
        counterDefs: [
          {
            label: '弱スイカ → AT当選',
            kind: 'rate',
            icon: 'watermelon',
            rarity: 'normal',
            denomLabel: '弱スイカ',
            numerLabel: '当選',
            referenceText: '設定1: 1.2% 〜 設定6: 4.5%',
          },
          {
            label: '謎当たり',
            kind: 'count',
            icon: 'unknown-icon',
            rarity: 'strong',
            showPerGame: false,
            referenceText: '高設定ほど優遇',
          },
        ],
      }),
      '```',
    ].join('\n');

    const parsed = parseGeminiMachinePresetText(raw, '北斗');
    assert.equal(parsed.name, 'スマスロ 北斗の拳');
    assert.equal(parsed.counterDefs.length, 2);
    assert.equal(parsed.counterDefs[0].kind, 'rate');
    assert.equal(parsed.counterDefs[0].icon, 'watermelon');
    assert.equal(parsed.counterDefs[0].denomLabel, '弱スイカ');
    assert.equal(parsed.counterDefs[1].kind, 'count');
    assert.equal(parsed.counterDefs[1].icon, undefined);
    assert.equal(parsed.counterDefs[1].rarity, 'strong');
    assert.equal(parsed.counterDefs[1].showPerGame, false);
  });
});
