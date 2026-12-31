import type {
  DayGroupSettlement,
  GroupMemberResult,
  HallSnapshot,
  SessionRecord,
} from '../db/types';

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthPrefix(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

export function formatYen(amount: number, options?: { showSign?: boolean }): string {
  const rounded = Math.round(amount);
  const absFormatted = Math.abs(rounded).toLocaleString('ja-JP');
  if (rounded > 0) {
    return options?.showSign ? `+¥${absFormatted}` : `¥${absFormatted}`;
  }
  if (rounded < 0) {
    return `-¥${absFormatted}`;
  }
  return '¥0';
}

export function formatMedals(medals: number): string {
  return `${Math.max(0, Math.round(medals)).toLocaleString('ja-JP')}枚`;
}

export function formatSignedMedals(medals: number): string {
  const rounded = Math.round(medals);
  const abs = Math.abs(rounded).toLocaleString('ja-JP');
  if (rounded > 0) return `+${abs}枚`;
  if (rounded < 0) return `-${abs}枚`;
  return '±0枚';
}

export interface SessionEffectiveMetrics {
  /** 新規投資（円：現金 + 貯メダル換算） */
  newInvestment: number;
  /** 前の台からの持込メダル（枚） */
  carryInMedals: number;
  /** 持込メダルのうち、この台へ実際に移して投資した枚数（未記録・持込なし・パチンコ時は null） */
  carryInUsedMedals: number | null;
  /** カード上に残った未使用の持込メダル（枚） */
  unusedCarryInMedals: number;
  /** 持込メダルの円換算 */
  carryInYen: number;
  /** 台単体の実質投資（円：新規投資 + 使用持込換算） */
  effectiveInvestment: number;
  /** 台単体の実質回収（円：常に0以上） */
  effectiveRecovery: number;
  /** 台単体の回収率（%） */
  returnRate: number | null;
  /** 新規投資の投入枚数目安（パチンコ時は null） */
  newInputMedals: number | null;
  /** この台の総投入枚数（持込 + 新規投入枚数。パチンコ時は null） */
  totalInMedals: number | null;
  /** この台へ実際に投入した投資枚数（持込使用分 + 新規投入。未記録時は totalInMedals。パチンコ時は null） */
  machineInvestMedals: number | null;
  /** この台の回収／終了持ち玉枚数（枚数未記録・パチンコ時は null） */
  outMedals: number | null;
  /** この台で獲得した出玉枚数（終了持ち玉 - 未使用持込。枚数未記録・パチンコ時は null） */
  machineWonMedals: number | null;
  /** この台の差枚（outMedals - totalInMedals = machineWonMedals - machineInvestMedals。枚数未記録・パチンコ時は null） */
  diffMedals: number | null;
}

/**
 * 台単体の実質投資（新規投資＋持込メダル換算）・実質回収・投資/獲得内訳・差枚を算出する
 * - 1日／月／年の財布ベース総投資には使わず、機種別・1台ランキング・台詳細向けに使用する
 * - carryInUsedMedals がある場合は「持ち玉から台へ移した投資枚数」と「この台の獲得出玉」を分離算出する
 * - 持込や枚数が未入力の過去データでは従来の myInvestment / 回収と完全一致し、diffMedals は null となる
 */
export function calcSessionEffectiveMetrics(
  s: SessionRecord,
  overrideProfit?: number
): SessionEffectiveMetrics {
  const exchangeRate = resolveExchangeMedalsPerThousandValue(s.hallSnapshot);
  const carryInMedals = Math.max(0, Math.round(s.carryInMedals ?? 0));
  const carryInYen = carryInMedals > 0 ? calcMedalsExactYen(carryInMedals, exchangeRate) : 0;
  const newInvestment = Math.max(0, Math.round(s.myInvestment));
  const profit =
    overrideProfit !== undefined
      ? overrideProfit
      : s.groupSettlement
        ? s.myRecovery - s.myInvestment
        : s.netProfit;

  const isPachinko = Boolean(s.machineCategory?.startsWith('pachinko-'));
  if (isPachinko) {
    const effectiveInvestment = newInvestment + carryInYen;
    const effectiveRecovery = Math.max(0, effectiveInvestment + profit);
    const returnRate =
      effectiveInvestment > 0
        ? Math.round((effectiveRecovery / effectiveInvestment) * 1000) / 10
        : null;
    return {
      newInvestment,
      carryInMedals,
      carryInUsedMedals: null,
      unusedCarryInMedals: 0,
      carryInYen,
      effectiveInvestment,
      effectiveRecovery,
      returnRate,
      newInputMedals: null,
      totalInMedals: null,
      machineInvestMedals: null,
      outMedals: null,
      machineWonMedals: null,
      diffMedals: null,
    };
  }

  const loanMedals = resolveLoanMedalsPerPush(s.hallSnapshot);
  const storedInMedals = Math.max(0, Math.round(s.storedMedalInvestment ?? 0));
  const storedInYen = calcMedalsExactYen(storedInMedals, exchangeRate);
  const cashInv =
    typeof s.cashInvestment === 'number' && Number.isFinite(s.cashInvestment)
      ? Math.max(0, Math.round(s.cashInvestment))
      : Math.max(0, newInvestment - storedInYen);
  const cashInMedals = cashInv > 0 ? Math.round((cashInv / 1000) * loanMedals) : 0;
  const newInputMedals = cashInMedals + storedInMedals;
  const totalInMedals = carryInMedals + newInputMedals;

  const hasRecoveryMedals = s.recoveryMedals !== null && s.recoveryMedals !== undefined;
  const storedOutMedals = Math.max(0, Math.round(s.storedOutMedals ?? 0));
  const outMedals = hasRecoveryMedals
    ? Math.max(0, Math.round(s.recoveryMedals as number))
    : storedOutMedals > 0
      ? storedOutMedals
      : null;
  const diffMedals = outMedals !== null ? outMedals - totalInMedals : null;

  const hasCarryUsed =
    carryInMedals > 0 &&
    s.carryInUsedMedals !== null &&
    s.carryInUsedMedals !== undefined &&
    Number.isFinite(s.carryInUsedMedals);
  let carryInUsedMedals: number | null = hasCarryUsed
    ? Math.min(carryInMedals, Math.max(0, Math.round(s.carryInUsedMedals as number)))
    : null;
  // 終了持ち玉が「カード残（持込 − 記録使用分）」を下回っている場合は実消費分へ自動補正
  if (carryInUsedMedals !== null && outMedals !== null) {
    const minUsedFromOut = Math.max(0, carryInMedals - outMedals);
    if (minUsedFromOut > carryInUsedMedals) {
      carryInUsedMedals = Math.min(carryInMedals, minUsedFromOut);
    }
  }
  const unusedCarryInMedals =
    carryInUsedMedals !== null ? Math.max(0, carryInMedals - carryInUsedMedals) : 0;
  const machineInvestMedals =
    carryInUsedMedals !== null ? carryInUsedMedals + newInputMedals : totalInMedals;
  const machineWonMedals =
    outMedals !== null
      ? carryInUsedMedals !== null
        ? Math.max(0, outMedals - unusedCarryInMedals)
        : outMedals
      : null;

  const effectiveCarryInYen =
    carryInUsedMedals !== null ? calcMedalsExactYen(carryInUsedMedals, exchangeRate) : carryInYen;
  const effectiveInvestment = newInvestment + effectiveCarryInYen;
  const effectiveRecovery = Math.max(0, effectiveInvestment + profit);
  const returnRate =
    effectiveInvestment > 0
      ? Math.round((effectiveRecovery / effectiveInvestment) * 1000) / 10
      : null;

  return {
    newInvestment,
    carryInMedals,
    carryInUsedMedals,
    unusedCarryInMedals,
    carryInYen,
    effectiveInvestment,
    effectiveRecovery,
    returnRate,
    newInputMedals,
    totalInMedals,
    machineInvestMedals,
    outMedals,
    machineWonMedals,
    diffMedals,
  };
}

export interface SameDayInvestmentSummary {
  otherInvestment: number;
  totalInvestment: number;
  otherMachineCount: number;
  currentMachineIndex: number;
}

export interface SameDayPlaySummary extends SameDayInvestmentSummary {
  completedSessions: SessionRecord[];
  activeSession: SessionRecord | null;
  machineCount: number;
  cashInvestment: number;
  storedMedalInvestment: number;
  storedInvestmentYen: number;
  otherCashInvestment: number;
  otherStoredMedalInvestment: number;
  confirmedCashRecovery: number;
  confirmedStoredOutMedals: number;
  confirmedStoredOutYen: number;
  confirmedRecoveryTotalYen: number;
  currentHoldingMedals: number | null;
  currentHoldingExactYen: number;
  currentHoldingRoundedYen: number;
  estimatedDayProfit: number;
  pendingCarryOutSession: SessionRecord | null;
  isGroupDay: boolean;
}

function resolveSessionInvestmentBreakdown(s: SessionRecord): {
  cashInvestment: number;
  storedMedalInvestment: number;
  storedInvestmentYen: number;
  totalInvestment: number;
} {
  const storedMedalInvestment = Math.max(0, Math.round(s.storedMedalInvestment ?? 0));
  const exchangeRate = resolveExchangeMedalsPerThousandValue(s.hallSnapshot);
  const storedInvestmentYen = calcMedalsExactYen(storedMedalInvestment, exchangeRate);
  const cashInvestment =
    typeof s.cashInvestment === 'number' && Number.isFinite(s.cashInvestment)
      ? Math.max(0, Math.round(s.cashInvestment))
      : Math.max(0, s.myInvestment - storedInvestmentYen);
  return {
    cashInvestment,
    storedMedalInvestment,
    storedInvestmentYen,
    totalInvestment: s.myInvestment,
  };
}

/**
 * 指定日において「持ちメダル移動（carriedOutToNext）」のまま次の台へ引き継がれていない
 * キープ中のセッションがあれば返す（進行中の台がある場合は null）
 */
export function findPendingCarryOutSession(
  dateKey: string,
  allSessions: SessionRecord[],
  activeSession?: SessionRecord | null
): SessionRecord | null {
  const hasActiveSameDay =
    (activeSession && activeSession.status === 'active' && activeSession.dateKey === dateKey) ||
    allSessions.some((s) => s.status === 'active' && s.dateKey === dateKey);
  if (hasActiveSameDay) return null;

  const completed = allSessions
    .filter(
      (s) =>
        s.status === 'completed' &&
        s.dateKey === dateKey &&
        !isLegacyGroupAdjustmentName(s)
    )
    .sort((a, b) => a.startedAt - b.startedAt);

  const last = completed[completed.length - 1];
  if (last?.carriedOutToNext && (last.recoveryMedals ?? 0) > 0) {
    return last;
  }
  return null;
}

/**
 * 同日・同店舗において、次の台へ持ち玉移動元になり得る直前の完了済みスロット台を返す
 * （台移動済み、または回収枚数があるのに換金・貯メダル未反映の台）
 */
export function findPreviousCarryCandidateSession(
  dateKey: string,
  hallId: string | null,
  hallName: string | null,
  allSessions: SessionRecord[],
  excludeSessionId?: string | null,
  beforeStartedAt?: number | null
): SessionRecord | null {
  const candidates = allSessions
    .filter((s) => {
      if (s.status !== 'completed' || s.dateKey !== dateKey) return false;
      if (isLegacyGroupAdjustmentName(s)) return false;
      if (s.machineCategory?.startsWith('pachinko-')) return false;
      if (excludeSessionId && s.id === excludeSessionId) return false;
      if (beforeStartedAt !== null && beforeStartedAt !== undefined && s.startedAt > beforeStartedAt) {
        return false;
      }
      if (hallId && s.hallId) {
        if (s.hallId !== hallId) return false;
      } else if (hallName && s.hallSnapshot.name && s.hallSnapshot.name !== hallName) {
        return false;
      }
      return true;
    })
    .sort((a, b) => a.startedAt - b.startedAt);

  const prev = candidates[candidates.length - 1];
  if (!prev) return null;
  const isCarryOut = Boolean(prev.carriedOutToNext);
  const isUnsettled =
    (prev.recoveryMedals ?? 0) > 0 &&
    Math.max(0, Math.round(prev.myRecovery)) === 0 &&
    Math.max(0, Math.round(prev.storedOutMedals ?? 0)) === 0;
  return isCarryOut || isUnsettled ? prev : null;
}

/**
 * 指定日（dateKey）における他台（完了済み）と現在進行中の台を合算した
 * 本日全体の投資・回収・現在保持メダル・持ち玉キープ状態を算出する
 */
export function calcSameDayPlaySummary(
  dateKey: string,
  allSessions: SessionRecord[],
  activeSession?: SessionRecord | null
): SameDayPlaySummary {
  const effectiveActive =
    activeSession && activeSession.dateKey === dateKey
      ? activeSession
      : (allSessions.find((s) => s.status === 'active' && s.dateKey === dateKey) ?? null);

  const completedSessions = allSessions
    .filter(
      (s) =>
        s.status === 'completed' &&
        s.dateKey === dateKey &&
        s.id !== effectiveActive?.id &&
        !isLegacyGroupAdjustmentName(s)
    )
    .sort((a, b) => a.startedAt - b.startedAt);

  let otherInvestment = 0;
  let otherCashInvestment = 0;
  let otherStoredMedalInvestment = 0;
  let otherStoredInvestmentYen = 0;
  let confirmedCashRecovery = 0;
  let confirmedStoredOutMedals = 0;
  let confirmedStoredOutYen = 0;

  for (const s of completedSessions) {
    const inv = resolveSessionInvestmentBreakdown(s);
    otherInvestment += inv.totalInvestment;
    otherCashInvestment += inv.cashInvestment;
    otherStoredMedalInvestment += inv.storedMedalInvestment;
    otherStoredInvestmentYen += inv.storedInvestmentYen;

    confirmedCashRecovery += Math.max(0, Math.round(s.myRecovery));
    const storedOut = Math.max(0, Math.round(s.storedOutMedals ?? 0));
    if (storedOut > 0) {
      confirmedStoredOutMedals += storedOut;
      const rate = resolveExchangeMedalsPerThousandValue(s.hallSnapshot);
      confirmedStoredOutYen += calcMedalsExactYen(storedOut, rate);
    }
  }

  const activeInv = effectiveActive
    ? resolveSessionInvestmentBreakdown(effectiveActive)
    : { cashInvestment: 0, storedMedalInvestment: 0, storedInvestmentYen: 0, totalInvestment: 0 };

  const totalInvestment = otherInvestment + activeInv.totalInvestment;
  const cashInvestment = otherCashInvestment + activeInv.cashInvestment;
  const storedMedalInvestment = otherStoredMedalInvestment + activeInv.storedMedalInvestment;
  const storedInvestmentYen = otherStoredInvestmentYen + activeInv.storedInvestmentYen;
  const confirmedRecoveryTotalYen = confirmedCashRecovery + confirmedStoredOutYen;

  const pendingCarryOutSession = findPendingCarryOutSession(
    dateKey,
    allSessions,
    effectiveActive
  );

  let currentHoldingMedals: number | null = null;
  let holdingRate = 50;
  if (effectiveActive) {
    if (
      effectiveActive.recoveryMedals !== null &&
      effectiveActive.recoveryMedals !== undefined
    ) {
      currentHoldingMedals = effectiveActive.recoveryMedals;
    } else if (effectiveActive.carryInMedals && effectiveActive.carryInMedals > 0) {
      currentHoldingMedals = effectiveActive.carryInMedals;
    }
    holdingRate = resolveExchangeMedalsPerThousandValue(effectiveActive.hallSnapshot);
  } else if (pendingCarryOutSession) {
    currentHoldingMedals = pendingCarryOutSession.recoveryMedals ?? null;
    holdingRate = resolveExchangeMedalsPerThousandValue(pendingCarryOutSession.hallSnapshot);
  }

  const holdingCount = currentHoldingMedals && currentHoldingMedals > 0 ? currentHoldingMedals : 0;
  const currentHoldingExactYen = calcMedalsExactYen(holdingCount, holdingRate);
  const currentHoldingRoundedYen = convertMedalsToYen(holdingCount, holdingRate, 500);
  const estimatedDayProfit = confirmedRecoveryTotalYen + currentHoldingExactYen - totalInvestment;

  const isGroupDay =
    completedSessions.some((s) => s.playStyle === 'group') ||
    effectiveActive?.playStyle === 'group';

  return {
    completedSessions,
    activeSession: effectiveActive,
    machineCount: completedSessions.length + (effectiveActive ? 1 : 0),
    otherMachineCount: completedSessions.length,
    currentMachineIndex: completedSessions.length + (effectiveActive ? 1 : 0),
    otherInvestment,
    otherCashInvestment,
    otherStoredMedalInvestment,
    totalInvestment,
    cashInvestment,
    storedMedalInvestment,
    storedInvestmentYen,
    confirmedCashRecovery,
    confirmedStoredOutMedals,
    confirmedStoredOutYen,
    confirmedRecoveryTotalYen,
    currentHoldingMedals,
    currentHoldingExactYen,
    currentHoldingRoundedYen,
    estimatedDayProfit,
    pendingCarryOutSession,
    isGroupDay,
  };
}

/**
 * 指定日（dateKey）における他台（完了済み）と現在進行中の台を合算した総投資額・台数を算出する
 */
export function calcSameDayInvestmentSummary(
  dateKey: string,
  allSessions: SessionRecord[],
  activeSession?: SessionRecord | null
): SameDayInvestmentSummary {
  const full = calcSameDayPlaySummary(dateKey, allSessions, activeSession);
  return {
    otherInvestment: full.otherInvestment,
    totalInvestment: full.totalInvestment,
    otherMachineCount: full.otherMachineCount,
    currentMachineIndex: full.currentMachineIndex,
  };
}

/**
 * ノリ打ち仲間への途中経過共有用テキストを生成する
 */
export function formatSameDayShareText(summary: SameDayPlaySummary): string {
  const lines: string[] = [];
  const headerStatus = summary.activeSession
    ? `本日 ${summary.currentMachineIndex}台目 稼働中`
    : summary.pendingCarryOutSession
      ? `本日 ${summary.machineCount}台（持ち玉キープ中）`
      : `本日 ${summary.machineCount}台`;
  lines.push(`【実戦経過】${headerStatus}`);

  const invParts: string[] = [];
  if (summary.cashInvestment > 0 || summary.storedMedalInvestment === 0) {
    invParts.push(`現金${formatYen(summary.cashInvestment)}`);
  }
  if (summary.storedMedalInvestment > 0) {
    invParts.push(`貯${formatMedals(summary.storedMedalInvestment)}`);
  }
  lines.push(
    `総投資：${formatYen(summary.totalInvestment)}${invParts.length > 0 ? `（${invParts.join('＋')}）` : ''}`
  );

  if (summary.confirmedRecoveryTotalYen > 0) {
    const recParts: string[] = [];
    if (summary.confirmedCashRecovery > 0) {
      recParts.push(`換金${formatYen(summary.confirmedCashRecovery)}`);
    }
    if (summary.confirmedStoredOutMedals > 0) {
      recParts.push(`貯預入${formatMedals(summary.confirmedStoredOutMedals)}`);
    }
    lines.push(
      `確定回収：${formatYen(summary.confirmedRecoveryTotalYen)}${recParts.length > 0 ? `（${recParts.join('＋')}）` : ''}`
    );
  }

  if (summary.currentHoldingMedals !== null) {
    lines.push(
      `現在持ち玉：${formatMedals(summary.currentHoldingMedals)}${
        summary.currentHoldingRoundedYen > 0
          ? `（換金目安 ${formatYen(summary.currentHoldingRoundedYen)}）`
          : ''
      }`
    );
  }

  lines.push(`見込み収支：${formatYen(summary.estimatedDayProfit, { showSign: true })}`);

  const allOrdered = [
    ...summary.completedSessions,
    ...(summary.activeSession ? [summary.activeSession] : []),
  ];
  if (allOrdered.length > 0) {
    lines.push('---');
    allOrdered.forEach((s, idx) => {
      const isCurrent = s.id === summary.activeSession?.id;
      const parts: string[] = [];
      if (s.carryInMedals && s.carryInMedals > 0) {
        parts.push(`持込${formatMedals(s.carryInMedals)}`);
      }
      if (s.myInvestment > 0) {
        parts.push(`投資${formatYen(s.myInvestment)}`);
      }
      if (isCurrent) {
        const curMedals = s.recoveryMedals ?? s.carryInMedals ?? null;
        if (curMedals !== null) parts.push(`持ち玉${formatMedals(curMedals)}`);
        lines.push(`${idx + 1}. ${s.machineName}（稼働中）: ${parts.join(' / ') || '投資¥0'}`);
      } else if (s.carriedOutToNext && (s.recoveryMedals ?? 0) > 0) {
        parts.push(`→ ${formatMedals(s.recoveryMedals ?? 0)}移動`);
        lines.push(`${idx + 1}. ${s.machineName}: ${parts.join(' ')}`);
      } else {
        if (s.myRecovery > 0) parts.push(`換金${formatYen(s.myRecovery)}`);
        if ((s.storedOutMedals ?? 0) > 0) {
          parts.push(`貯預入${formatMedals(s.storedOutMedals ?? 0)}`);
        }
        if (s.myRecovery === 0 && (s.storedOutMedals ?? 0) === 0) {
          parts.push('回収¥0');
        }
        lines.push(`${idx + 1}. ${s.machineName}: ${parts.join(' / ')}`);
      }
    });
  }

  return lines.join('\n');
}

export function formatCompactCalendarYen(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded === 0) return '±0';
  const sign = rounded > 0 ? '+' : '-';
  const abs = Math.abs(rounded);
  if (abs >= 1000) {
    const k = abs / 1000;
    const label = Number.isInteger(k) ? String(k) : k.toFixed(1).replace(/\.0$/, '');
    return `${sign}${label}k`;
  }
  return `${sign}${abs}`;
}

export function formatTimeHM(timestamp: number): string {
  const d = new Date(timestamp);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatElapsed(startedAt: number, nowMs: number): string {
  const diffMin = Math.max(0, Math.floor((nowMs - startedAt) / 60000));
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  if (h === 0) return `${m}分`;
  return `${h}時間${String(m).padStart(2, '0')}分`;
}

export function calcDetailedGroupSettlement(
  myInvestment: number,
  myRecovery: number,
  members: GroupMemberResult[]
) {
  const myRawProfit = myRecovery - myInvestment;
  const membersTotal = members.reduce((sum, m) => sum + m.netProfit, 0);
  const groupTotalProfit = myRawProfit + membersTotal;
  const headcount = 1 + members.length;
  const perPersonProfit = Math.round(groupTotalProfit / headcount);
  const myTransferAmount = perPersonProfit - myRawProfit;

  return {
    myRawProfit,
    groupTotalProfit,
    headcount,
    perPersonProfit,
    myTransferAmount,
  };
}

export function calcRoughTotalSettlement(groupTotalProfit: number, headcount: number) {
  const safeCount = Math.max(2, Math.floor(headcount || 2));
  const perPersonProfit = Math.round(groupTotalProfit / safeCount);
  return {
    headcount: safeCount,
    groupTotalProfit,
    perPersonProfit,
  };
}

export function parseMedalsPerThousandYen(exchangeRateLabel: string): number | null {
  const label = exchangeRateLabel.trim();
  if (!label) return null;
  if (label.includes('等価') && !label.includes('非等価')) {
    const eqLoan = label.match(/(\d+(?:\.\d+)?)\s*枚?\s*貸/);
    if (eqLoan?.[1] !== undefined) {
      const val = Number.parseFloat(eqLoan[1]);
      if (Number.isFinite(val) && val > 0) return val < 20 ? val * 10 : val;
    }
    return 50;
  }

  // 「46枚貸し52枚回収」「46枚貸し 5.2枚交換」「非等価（52枚回収）」など明示的な回収・交換指定を優先
  const explicitExchange =
    label.match(/(\d+(?:\.\d+)?)\s*枚?\s*(?:回収|交換|交)/) ??
    label.match(/(?:回収|交換)\s*[:：]?\s*(\d+(?:\.\d+)?)/);
  if (explicitExchange?.[1] !== undefined) {
    const val = Number.parseFloat(explicitExchange[1]);
    if (Number.isFinite(val) && val > 0) {
      return val < 20 ? val * 10 : val;
    }
  }

  // 100円・1000円などの金額表記を除き、複数数値があれば後側の値（貸し→回収の順を想定）を採用
  const matches = Array.from(label.matchAll(/(\d+(?:\.\d+)?)/g))
    .map((m) => Number.parseFloat(m[1] ?? ''))
    .filter((v) => Number.isFinite(v) && v > 0 && v < 100);
  const val = matches[matches.length - 1];
  if (val === undefined) return null;
  // 5.6枚（100円あたり）や 5.2枚 → 1000円あたり 56枚 / 52枚。46枚 / 50枚 / 52枚 ならそのまま
  return val < 20 ? val * 10 : val;
}

export function convertMedalsToYen(
  medals: number,
  medalsPerThousandYen: number,
  roundUnit: 100 | 500 = 500
): number {
  if (medals <= 0 || medalsPerThousandYen <= 0) return 0;
  const raw = (medals / medalsPerThousandYen) * 1000;
  return Math.floor(raw / roundUnit) * roundUnit;
}

/**
 * 1プッシュ（1,000円相当）あたりの貸出枚数を返す（未設定時は50枚）
 */
export function resolveLoanMedalsPerPush(hallSnapshot: HallSnapshot): number {
  if (
    typeof hallSnapshot.loanMedals === 'number' &&
    Number.isFinite(hallSnapshot.loanMedals) &&
    hallSnapshot.loanMedals > 0
  ) {
    return hallSnapshot.loanMedals;
  }
  return 50;
}

/**
 * 1,000円あたりの交換枚数を返す（未設定時はラベル解析または貸出枚数へフォールバック）
 */
export function resolveExchangeMedalsPerThousandValue(hallSnapshot: HallSnapshot): number {
  if (
    typeof hallSnapshot.exchangeMedals === 'number' &&
    Number.isFinite(hallSnapshot.exchangeMedals) &&
    hallSnapshot.exchangeMedals > 0
  ) {
    return hallSnapshot.exchangeMedals;
  }
  const parsed = parseMedalsPerThousandYen(hallSnapshot.exchangeRateLabel);
  if (parsed !== null && Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }
  return resolveLoanMedalsPerPush(hallSnapshot);
}

/**
 * メダル枚数を交換レートで正確な円換算値（四捨五入）に変換する
 */
export function calcMedalsExactYen(medals: number, exchangeMedalsPerThousand: number): number {
  if (medals <= 0 || exchangeMedalsPerThousand <= 0) return 0;
  return Math.round((medals / exchangeMedalsPerThousand) * 1000);
}

export interface SessionProfitWithMedalsResult {
  newInvestmentYen: number;
  storedInYen: number;
  carryInYen: number;
  storedOutYen: number;
  carryOutYen: number;
  netProfit: number;
}

/**
 * 現金・貯メダル・引き継ぎメダルを分離して台単位の収支（円）と新規投資額（円）を算出する
 * - 新規投資額 = 現金投資 + 貯メダル投資（引き継ぎメダルは含めない）
 * - 台収支 = (現金回収 + 貯メダル預入換算 + 引き継ぎ出換算) - (現金投資 + 貯メダル投資換算 + 引き継ぎ入換算)
 */
export function calcSessionProfitWithMedals(params: {
  cashInvestment: number;
  storedMedalInvestment: number;
  carryInMedals: number;
  cashRecovery: number;
  storedOutMedals: number;
  carryOutMedals: number;
  exchangeMedalsPerThousand: number;
}): SessionProfitWithMedalsResult {
  const cashInvestment = Math.max(0, Math.round(params.cashInvestment));
  const storedMedalInvestment = Math.max(0, Math.round(params.storedMedalInvestment));
  const carryInMedals = Math.max(0, Math.round(params.carryInMedals));
  const cashRecovery = Math.max(0, Math.round(params.cashRecovery));
  const storedOutMedals = Math.max(0, Math.round(params.storedOutMedals));
  const carryOutMedals = Math.max(0, Math.round(params.carryOutMedals));

  const storedInYen = calcMedalsExactYen(storedMedalInvestment, params.exchangeMedalsPerThousand);
  const carryInYen = calcMedalsExactYen(carryInMedals, params.exchangeMedalsPerThousand);
  const storedOutYen = calcMedalsExactYen(storedOutMedals, params.exchangeMedalsPerThousand);
  const carryOutYen = calcMedalsExactYen(carryOutMedals, params.exchangeMedalsPerThousand);

  const newInvestmentYen = cashInvestment + storedInYen;
  const totalInYen = newInvestmentYen + carryInYen;
  const totalOutYen = cashRecovery + storedOutYen + carryOutYen;

  return {
    newInvestmentYen,
    storedInYen,
    carryInYen,
    storedOutYen,
    carryOutYen,
    netProfit: totalOutYen - totalInYen,
  };
}

export interface DayCashflowSummary {
  cashInvestment: number;
  storedMedalInvestment: number;
  storedInvestmentYen: number;
  totalNewInvestment: number;
  maxDrawdown: number;
}

/**
 * 1日の完了済み実戦推移から、現金投資・貯メダル投資・最大ドローダウン（0以下の負数）を算出する
 */
export function calcDayCashflowSummary(sessions: SessionRecord[]): DayCashflowSummary {
  const completed = sessions
    .filter((s) => s.status === 'completed' && !isLegacyGroupAdjustmentName(s))
    .sort((a, b) => a.startedAt - b.startedAt);

  let cashInvestment = 0;
  let storedMedalInvestment = 0;
  let storedInvestmentYen = 0;
  let totalNewInvestment = 0;

  let running = 0;
  let minRunning = 0;

  for (const s of completed) {
    const storedMedals = Math.max(0, Math.round(s.storedMedalInvestment ?? 0));
    const exchangeRate = resolveExchangeMedalsPerThousandValue(s.hallSnapshot);
    const storedYen = calcMedalsExactYen(storedMedals, exchangeRate);
    const cashInv =
      typeof s.cashInvestment === 'number' && Number.isFinite(s.cashInvestment)
        ? Math.max(0, Math.round(s.cashInvestment))
        : Math.max(0, s.myInvestment - storedYen);

    cashInvestment += cashInv;
    storedMedalInvestment += storedMedals;
    storedInvestmentYen += storedYen;
    totalNewInvestment += s.myInvestment;

    // この台で新規投資した時点での最大持ち出しを評価してから、台終了時の収支を加算する
    minRunning = Math.min(minRunning, running - s.myInvestment);
    running += s.netProfit;
    minRunning = Math.min(minRunning, running);
  }

  return {
    cashInvestment,
    storedMedalInvestment,
    storedInvestmentYen,
    totalNewInvestment,
    maxDrawdown: Math.max(-totalNewInvestment, minRunning),
  };
}

export type DayMedalFlowIssueKind =
  | 'missing_carry_out'
  | 'unsettled_recovery_medals'
  | 'carry_chain_mismatch';

export interface DayMedalFlowIssue {
  kind: DayMedalFlowIssueKind;
  sessionId: string;
  machineName: string;
  medals: number;
  nextSessionId?: string;
  nextMachineName?: string;
  nextCarryInMedals?: number;
}

/**
 * 同日の完了済み実戦から、持ち玉移動フラグ抜け・換金／貯メダル未反映・枚数チェーン不整合を検知する
 */
export function detectDayMedalFlowIssues(
  completedDaySessions: SessionRecord[]
): DayMedalFlowIssue[] {
  const ordered = completedDaySessions
    .filter((s) => s.status === 'completed' && !isLegacyGroupAdjustmentName(s))
    .sort((a, b) => a.startedAt - b.startedAt);

  const issues: DayMedalFlowIssue[] = [];
  for (let i = 0; i < ordered.length; i += 1) {
    const s = ordered[i];
    if (!s || s.machineCategory?.startsWith('pachinko-') || s.groupSettlement) continue;
    const next = ordered[i + 1];
    const recMedals = Math.max(0, Math.round(s.recoveryMedals ?? 0));
    const storedOut = Math.max(0, Math.round(s.storedOutMedals ?? 0));
    const cashRec = Math.max(0, Math.round(s.myRecovery));
    const nextCarryIn = next ? Math.max(0, Math.round(next.carryInMedals ?? 0)) : 0;
    const sameHallAsNext = Boolean(
      next &&
        ((s.hallId && next.hallId && s.hallId === next.hallId) ||
          (!s.hallId && !next.hallId && s.hallSnapshot.name === next.hallSnapshot.name))
    );

    if (recMedals > 0 && cashRec === 0 && storedOut === 0 && !s.carriedOutToNext) {
      if (next && nextCarryIn > 0 && (nextCarryIn === recMedals || sameHallAsNext)) {
        issues.push({
          kind: 'missing_carry_out',
          sessionId: s.id,
          machineName: s.machineName,
          medals: recMedals,
          nextSessionId: next.id,
          nextMachineName: next.machineName,
          nextCarryInMedals: nextCarryIn,
        });
      } else {
        issues.push({
          kind: 'unsettled_recovery_medals',
          sessionId: s.id,
          machineName: s.machineName,
          medals: recMedals,
        });
      }
      continue;
    }

    if (
      s.carriedOutToNext &&
      recMedals > 0 &&
      next &&
      nextCarryIn > 0 &&
      nextCarryIn !== recMedals &&
      sameHallAsNext
    ) {
      issues.push({
        kind: 'carry_chain_mismatch',
        sessionId: s.id,
        machineName: s.machineName,
        medals: recMedals,
        nextSessionId: next.id,
        nextMachineName: next.machineName,
        nextCarryInMedals: nextCarryIn,
      });
    }
  }

  return issues;
}

function calcDayTotalDiffMedals(sessions: SessionRecord[]): number | null {
  const regular = sessions.filter((s) => !isLegacyGroupAdjustmentName(s));
  if (regular.length === 0) return null;
  let total = 0;
  for (const s of regular) {
    const m = calcSessionEffectiveMetrics(s);
    if (m.diffMedals === null) return null;
    total += m.diffMedals;
  }
  return total;
}

export interface EffectiveDayResult {
  dateKey: string;
  playSessions: SessionRecord[];
  legacyAdjustmentSessions: SessionRecord[];
  daySettlement: DayGroupSettlement | null;
  isGroupDay: boolean;
  rawProfit: number;
  transferAmount: number;
  finalProfit: number;
  totalInvestment: number;
  finalRecovery: number;
  totalDiffMedals: number | null;
  medalFlowIssues: DayMedalFlowIssue[];
  playCount: number;
}

export function isLegacyGroupAdjustmentName(s: SessionRecord): boolean {
  return s.playStyle === 'group' && s.machineName.trim() === 'ノリ打ち精算';
}

export function calcEffectiveDayResult(
  dateKey: string,
  completedDaySessions: SessionRecord[],
  daySettlement: DayGroupSettlement | null | undefined
): EffectiveDayResult {
  const settlement = daySettlement ?? null;

  if (settlement) {
    // 旧台単位ノリ精算が混在していても二重精算にならないよう手元台収支ベースで合算する
    const rawProfit = completedDaySessions.reduce(
      (sum, s) => sum + (s.groupSettlement ? s.myRecovery - s.myInvestment : s.netProfit),
      0
    );
    const totalInvestment = completedDaySessions.reduce((sum, s) => sum + s.myInvestment, 0);

    let finalProfit = settlement.perPersonProfit;
    if (settlement.mode === 'detailed') {
      const membersTotal = settlement.members.reduce((sum, m) => sum + m.netProfit, 0);
      const headcount = 1 + settlement.members.length;
      finalProfit = Math.round((rawProfit + membersTotal) / headcount);
    }
    const transferAmount = finalProfit - rawProfit;

    return {
      dateKey,
      playSessions: completedDaySessions,
      legacyAdjustmentSessions: [],
      daySettlement: settlement,
      isGroupDay: true,
      rawProfit,
      transferAmount,
      finalProfit,
      totalInvestment,
      finalRecovery: Math.max(0, totalInvestment + finalProfit),
      totalDiffMedals: calcDayTotalDiffMedals(completedDaySessions),
      medalFlowIssues: detectDayMedalFlowIssues(completedDaySessions),
      playCount: completedDaySessions.length,
    };
  }

  const legacyAdjustments = completedDaySessions.filter(isLegacyGroupAdjustmentName);
  const regularPlays = completedDaySessions.filter((s) => !isLegacyGroupAdjustmentName(s));

  if (regularPlays.length > 0 && legacyAdjustments.length > 0) {
    const rawProfit = regularPlays.reduce((sum, s) => sum + s.netProfit, 0);
    const transferAmount = legacyAdjustments.reduce((sum, s) => sum + s.netProfit, 0);
    const finalProfit = rawProfit + transferAmount;
    const totalInvestment = regularPlays.reduce((sum, s) => sum + s.myInvestment, 0);

    return {
      dateKey,
      playSessions: regularPlays,
      legacyAdjustmentSessions: legacyAdjustments,
      daySettlement: null,
      isGroupDay: true,
      rawProfit,
      transferAmount,
      finalProfit,
      totalInvestment,
      finalRecovery: Math.max(0, totalInvestment + finalProfit),
      totalDiffMedals: calcDayTotalDiffMedals(regularPlays),
      medalFlowIssues: detectDayMedalFlowIssues(regularPlays),
      playCount: regularPlays.length,
    };
  }

  const rawProfit = completedDaySessions.reduce((sum, s) => sum + s.netProfit, 0);
  const totalInvestment = completedDaySessions.reduce((sum, s) => sum + s.myInvestment, 0);
  const isGroupDay = completedDaySessions.some((s) => s.playStyle === 'group');

  return {
    dateKey,
    playSessions: completedDaySessions,
    legacyAdjustmentSessions: [],
    daySettlement: null,
    isGroupDay,
    rawProfit,
    transferAmount: 0,
    finalProfit: rawProfit,
    totalInvestment,
    finalRecovery: Math.max(0, totalInvestment + rawProfit),
    totalDiffMedals: calcDayTotalDiffMedals(completedDaySessions),
    medalFlowIssues: detectDayMedalFlowIssues(completedDaySessions),
    playCount: completedDaySessions.length,
  };
}

export function groupSessionsByEffectiveDay(
  sessions: SessionRecord[],
  settlements: DayGroupSettlement[] = []
): EffectiveDayResult[] {
  const byDate = new Map<string, SessionRecord[]>();
  for (const s of sessions) {
    if (s.status !== 'completed') continue;
    const list = byDate.get(s.dateKey);
    if (list) list.push(s);
    else byDate.set(s.dateKey, [s]);
  }

  const settlementByDate = new Map<string, DayGroupSettlement>();
  for (const st of settlements) {
    settlementByDate.set(st.dateKey, st);
  }

  const allDates = new Set<string>([...byDate.keys(), ...settlementByDate.keys()]);
  const results: EffectiveDayResult[] = [];
  for (const dateKey of allDates) {
    const daySessions = byDate.get(dateKey) ?? [];
    const st = settlementByDate.get(dateKey) ?? null;
    if (daySessions.length === 0 && !st) continue;
    results.push(calcEffectiveDayResult(dateKey, daySessions, st));
  }
  return results.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}

export interface MonthSummary {
  totalProfit: number;
  totalInvestment: number;
  totalRecovery: number;
  wins: number;
  losses: number;
  draws: number;
  count: number;
  winRate: number;
  dayWins: number;
  dayLosses: number;
  dayDraws: number;
  activeDays: number;
  dayWinRate: number;
  totalTransferAmount: number;
}

export function calcMonthSummary(
  sessions: SessionRecord[],
  settlements: DayGroupSettlement[] = []
): MonthSummary {
  const days = groupSessionsByEffectiveDay(sessions, settlements);
  let totalProfit = 0;
  let totalInvestment = 0;
  let totalRecovery = 0;
  let totalTransferAmount = 0;
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let count = 0;
  let dayWins = 0;
  let dayLosses = 0;
  let dayDraws = 0;

  for (const d of days) {
    totalProfit += d.finalProfit;
    totalInvestment += d.totalInvestment;
    totalRecovery += d.finalRecovery;
    totalTransferAmount += d.transferAmount;

    if (d.finalProfit > 0) dayWins += 1;
    else if (d.finalProfit < 0) dayLosses += 1;
    else dayDraws += 1;

    for (const s of d.playSessions) {
      count += 1;
      if (s.netProfit > 0) wins += 1;
      else if (s.netProfit < 0) losses += 1;
      else draws += 1;
    }
  }

  const activeDays = days.length;
  const winRate = count > 0 ? Math.round((wins / count) * 100) : 0;
  const dayWinRate = activeDays > 0 ? Math.round((dayWins / activeDays) * 100) : 0;

  return {
    totalProfit,
    totalInvestment,
    totalRecovery,
    wins,
    losses,
    draws,
    count,
    winRate,
    dayWins,
    dayLosses,
    dayDraws,
    activeDays,
    dayWinRate,
    totalTransferAmount,
  };
}
