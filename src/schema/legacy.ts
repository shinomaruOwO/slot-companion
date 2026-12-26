/**
 * 旧スキーマ互換値の正規化・判定を集約するレガシー変換モジュール
 *
 * アプリ内部のビジネスロジックや UI に旧値（'smart-slot', 'normal', '5.6', 'custom'）を
 * 漏れ出させないよう、境界での正規化をここへ隔離する。
 */

import type { ExchangeRateType, LegacyExchangeRateType, MachineCategory } from '../db/types';

export type CanonicalMachineCategory = Exclude<MachineCategory, 'smart-slot' | 'normal'>;

/**
 * 旧機種カテゴリ（'smart-slot' | 'normal'）を現行カテゴリへ正規化する。
 */
export function normalizeLegacyMachineCategory(
  category: MachineCategory | string | undefined
): CanonicalMachineCategory {
  switch (category) {
    case 'smart-at':
    case 'smart-bt':
    case 'smart-a-art':
    case 'juggler':
    case 'medal-normal':
    case 'medal-at':
    case 'pachinko-middle':
    case 'pachinko-light':
    case 'pachinko-ama':
      return category;
    case 'smart-slot':
      return 'smart-at';
    case 'normal':
      return 'medal-normal';
    default:
      return 'smart-at';
  }
}

/**
 * 旧交換率タイプ（'5.6' | 'custom'）を現行の ExchangeRateType へ正規化する。
 */
export function normalizeLegacyExchangeRateType(
  raw: LegacyExchangeRateType | string | undefined
): ExchangeRateType {
  if (raw === 'none' || raw === 'equal' || raw === 'non_equal') {
    return raw;
  }
  if (raw === '5.6' || raw === 'custom') {
    return 'non_equal';
  }
  return 'none';
}

/**
 * 旧交換率タイプ（'5.6'）のデフォルト交換枚数（1,000円あたり）を返す。
 */
export function resolveLegacyDefaultExchangeMedals(
  raw: LegacyExchangeRateType | string | undefined
): number | null {
  if (raw === '5.6') return 56;
  return null;
}
