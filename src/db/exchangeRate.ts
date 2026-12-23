import type {
  ExchangeRateType,
  HallPreset,
  HallSnapshot,
  LegacyExchangeRateType,
} from './types';

function sanitizeMedalCount(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  // 5.2 や 5.6 のような旧100円単位表記が入っていた場合は1,000円あたり枚数（52, 56）へ正規化
  const normalized = value < 20 ? value * 10 : value;
  const rounded = Math.round(normalized * 10) / 10;
  return rounded > 0 && rounded <= 500 ? rounded : null;
}

function formatMedalNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '');
}

/**
 * 構造化された交換率フィールドから人間にとって分かりやすい表示ラベルを一貫生成する
 */
export function formatStructuredExchangeRateLabel(
  type: ExchangeRateType,
  loanMedals?: number | null,
  exchangeMedals?: number | null
): string {
  const loan = sanitizeMedalCount(loanMedals);
  const exch = sanitizeMedalCount(exchangeMedals);

  if (type === 'none') return '';
  if (type === 'equal') {
    if (loan !== null) {
      return `等価（${formatMedalNumber(loan)}枚貸し）`;
    }
    return '等価';
  }

  // non_equal（非等価）
  if (loan !== null && exch !== null) {
    return `${formatMedalNumber(loan)}枚貸し${formatMedalNumber(exch)}枚回収`;
  }
  if (exch !== null) {
    return `非等価（${formatMedalNumber(exch)}枚回収）`;
  }
  if (loan !== null) {
    return `非等価（${formatMedalNumber(loan)}枚貸し）`;
  }
  return '非等価';
}

/**
 * 旧ラベル文字列から貸し枚数・回収枚数を抽出する（マイグレーション用）
 */
export function extractMedalsFromLegacyLabel(label: string): {
  loanMedals: number | null;
  exchangeMedals: number | null;
} {
  const trimmed = label.trim();
  if (!trimmed) return { loanMedals: null, exchangeMedals: null };

  const loanMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*枚?\s*貸/);
  const exchMatch =
    trimmed.match(/(\d+(?:\.\d+)?)\s*枚?\s*(?:回収|交換|交|替え)/) ??
    trimmed.match(/(?:回収|交換)\s*[:：]?\s*(\d+(?:\.\d+)?)/);

  const loanMedals =
    loanMatch?.[1] !== undefined ? sanitizeMedalCount(Number.parseFloat(loanMatch[1])) : null;
  let exchangeMedals =
    exchMatch?.[1] !== undefined ? sanitizeMedalCount(Number.parseFloat(exchMatch[1])) : null;

  if (loanMedals !== null || exchangeMedals !== null) {
    // 「46枚貸し 52回収」のように片方のみキーワードが付いて2つの数値がある場合も補完
    if (loanMedals !== null && exchangeMedals === null) {
      const nums = Array.from(trimmed.matchAll(/(\d+(?:\.\d+)?)/g))
        .map((m) => Number.parseFloat(m[1] ?? ''))
        .filter((v) => Number.isFinite(v) && v > 0 && v < 100);
      if (nums.length >= 2) {
        exchangeMedals = sanitizeMedalCount(nums[nums.length - 1]);
      }
    }
    return { loanMedals, exchangeMedals };
  }

  // 「46-52」「46/52」のような2数値表記
  const pairMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*[-/／→〜~]\s*(\d+(?:\.\d+)?)/);
  if (pairMatch?.[1] !== undefined && pairMatch[2] !== undefined) {
    const first = sanitizeMedalCount(Number.parseFloat(pairMatch[1]));
    const second = sanitizeMedalCount(Number.parseFloat(pairMatch[2]));
    if (first !== null && second !== null) {
      return { loanMedals: first, exchangeMedals: second };
    }
  }

  return { loanMedals: null, exchangeMedals: null };
}

export interface NormalizedExchangeRateFields {
  exchangeRateType: ExchangeRateType;
  loanMedals: number | null;
  exchangeMedals: number | null;
  exchangeRateLabel: string;
}

/**
 * 旧・新あらゆる交換率入力を v5 の正規構造へ変換する
 */
export function normalizeExchangeRateFields(input: {
  exchangeRateType?: LegacyExchangeRateType | string | null;
  loanMedals?: number | null;
  exchangeMedals?: number | null;
  exchangeRateLabel?: string | null;
}): NormalizedExchangeRateFields {
  const rawType = input.exchangeRateType ?? 'none';
  const rawLabel = (input.exchangeRateLabel ?? '').trim();
  let loan = sanitizeMedalCount(input.loanMedals);
  let exch = sanitizeMedalCount(input.exchangeMedals);

  if (rawType === 'equal') {
    if (loan === null && rawLabel) {
      const parsed = extractMedalsFromLegacyLabel(rawLabel);
      loan = parsed.loanMedals;
    }
    return {
      exchangeRateType: 'equal',
      loanMedals: loan,
      exchangeMedals: loan,
      exchangeRateLabel: formatStructuredExchangeRateLabel('equal', loan, loan),
    };
  }

  if (rawType === 'non_equal') {
    if (loan === null && exch === null && rawLabel) {
      const parsed = extractMedalsFromLegacyLabel(rawLabel);
      loan = parsed.loanMedals;
      exch = parsed.exchangeMedals;
    }
    return {
      exchangeRateType: 'non_equal',
      loanMedals: loan,
      exchangeMedals: exch,
      exchangeRateLabel: formatStructuredExchangeRateLabel('non_equal', loan, exch),
    };
  }

  // 旧 '5.6' ボタンで保存されていたデータは「何枚貸し何枚回収か不明」のためクリーンな 'non_equal' へ変換
  if (rawType === '5.6') {
    return {
      exchangeRateType: 'non_equal',
      loanMedals: null,
      exchangeMedals: null,
      exchangeRateLabel: '非等価',
    };
  }

  // 旧 'custom' または型不明だがラベルがある場合
  if (rawType === 'custom' || (rawType !== 'none' && rawLabel) || (rawType === 'none' && rawLabel)) {
    if (rawLabel.includes('等価') && !rawLabel.includes('非等価')) {
      const parsed = extractMedalsFromLegacyLabel(rawLabel);
      const eqLoan = loan ?? parsed.loanMedals;
      return {
        exchangeRateType: 'equal',
        loanMedals: eqLoan,
        exchangeMedals: eqLoan,
        exchangeRateLabel: formatStructuredExchangeRateLabel('equal', eqLoan, eqLoan),
      };
    }

    if (rawLabel === '5.6枚' || rawLabel === '5.6') {
      return {
        exchangeRateType: 'non_equal',
        loanMedals: null,
        exchangeMedals: null,
        exchangeRateLabel: '非等価',
      };
    }

    const parsed = extractMedalsFromLegacyLabel(rawLabel);
    const nextLoan = loan ?? parsed.loanMedals;
    const nextExch = exch ?? parsed.exchangeMedals;
    return {
      exchangeRateType: 'non_equal',
      loanMedals: nextLoan,
      exchangeMedals: nextExch,
      exchangeRateLabel: formatStructuredExchangeRateLabel('non_equal', nextLoan, nextExch),
    };
  }

  return {
    exchangeRateType: 'none',
    loanMedals: null,
    exchangeMedals: null,
    exchangeRateLabel: '',
  };
}

export function buildHallSnapshotFromPreset(hall: HallPreset): HallSnapshot {
  const rate = normalizeExchangeRateFields(hall);
  return {
    name: hall.name,
    exchangeRateType: rate.exchangeRateType,
    loanMedals: rate.loanMedals,
    exchangeMedals: rate.exchangeMedals,
    exchangeRateLabel: rate.exchangeRateLabel,
    replayMemo: hall.replayMemo,
  };
}

/**
 * 店舗プリセットまたはスナップショットから、枚数換算で使う「1,000円あたり回収枚数」を取得する
 */
export function resolveExchangeMedalsPerThousand(
  target: Pick<
    HallSnapshot,
    'exchangeRateType' | 'loanMedals' | 'exchangeMedals' | 'exchangeRateLabel'
  > | null | undefined
): number | null {
  if (!target) return null;
  const exch = sanitizeMedalCount(target.exchangeMedals);
  if (exch !== null) return exch;
  const loan = sanitizeMedalCount(target.loanMedals);
  if (target.exchangeRateType === 'equal') {
    return loan ?? 50;
  }
  const parsed = extractMedalsFromLegacyLabel(target.exchangeRateLabel ?? '');
  if (parsed.exchangeMedals !== null) return parsed.exchangeMedals;
  if ((target.exchangeRateLabel ?? '').includes('等価') && !(target.exchangeRateLabel ?? '').includes('非等価')) {
    return parsed.loanMedals ?? 50;
  }
  return null;
}
