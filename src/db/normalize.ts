import type {
  BackupPayload,
  DayGroupSettlement,
  ExchangeRateType,
  HallPreset,
  HallSnapshot,
  LegacyExchangeRateType,
  MachineCounterDef,
  MachinePreset,
  MachineRankingList,
  MediaAssetMeta,
  SessionRecord,
  SyncEntityType,
  SyncTombstone,
} from './types';

/**
 * 全角半角・ローマ数字・スペース・記号の差異を吸収した比較用キーを生成
 */
export function normalizeCompareKey(name: string): string {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s　・･:：.．\-－〜~()（）【】『』「」☆★!！?？/／]/g, '');
}

/**
 * 検索用の正規化キーを生成（全角半角・大文字小文字・カタカナ/ひらがな・記号空白の差異を吸収）
 */
export function normalizeSearchKey(text: string): string {
  return normalizeCompareKey(text).replace(/[\u30a1-\u30f6]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60)
  );
}

/**
 * 店舗名の前後空白を除去する（特定店舗向けのハードコード辞書は廃止）
 */
export function canonicalizeHallName(name: string): string {
  return name.trim();
}

/**
 * 機種名の前後空白を除去する（特定機種向けのハードコード辞書は廃止）
 */
export function canonicalizeMachineName(name: string): string {
  return name.trim();
}

/**
 * 外部リンクURLを http/https のみ許可して正規化する
 */
export function sanitizeExternalHttpUrl(raw?: string | null): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return undefined;
  return trimmed;
}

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

export function sortPresetsByOrder<T extends { sortOrder?: number; updatedAt: number }>(
  items: readonly T[]
): T[] {
  return [...items].sort((a, b) => {
    const aHas = typeof a.sortOrder === 'number' && Number.isFinite(a.sortOrder);
    const bHas = typeof b.sortOrder === 'number' && Number.isFinite(b.sortOrder);
    if (aHas && bHas && a.sortOrder !== b.sortOrder) {
      return (a.sortOrder as number) - (b.sortOrder as number);
    }
    if (aHas && !bHas) return -1;
    if (!aHas && bHas) return 1;
    return b.updatedAt - a.updatedAt;
  });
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

function hallRichnessScore(h: HallPreset): number {
  let score = 0;
  if (h.exchangeRateType && h.exchangeRateType !== 'none') score += 10;
  if (h.loanMedals || h.exchangeMedals) score += 15;
  if (h.exchangeRateLabel.trim()) score += 5;
  if (h.replayMemo.trim()) score += 10;
  if (h.id.startsWith('seed-hall-')) score += 3;
  return score;
}

function machineRichnessScore(m: MachinePreset): number {
  let score = (m.counterDefs?.length ?? 0) * 10;
  if (m.memo.trim()) score += 5;
  if (m.id.startsWith('seed-machine-')) score += 3;
  return score;
}

export function mergeCounterDefLists(
  base: MachineCounterDef[],
  extra: MachineCounterDef[]
): MachineCounterDef[] {
  const result = base.map((d) => ({ ...d }));
  const seenIds = new Set(result.map((d) => d.id));
  const seenLabels = new Set(result.map((d) => normalizeCompareKey(d.label)));
  for (const d of extra) {
    const labelKey = normalizeCompareKey(d.label);
    if (seenIds.has(d.id) || (labelKey && seenLabels.has(labelKey))) continue;
    seenIds.add(d.id);
    if (labelKey) seenLabels.add(labelKey);
    result.push({ ...d });
  }
  return result;
}

function shallowStableEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export interface NormalizePayloadResult {
  payload: BackupPayload;
  changed: boolean;
  removedHalls: number;
  removedMachines: number;
  updatedSessions: number;
}

/**
 * BackupPayload（JSONデータ全体）を v5 正規スキーマへマイグレーション・重複統合する純粋関数。
 * - 店舗・機種の正式名称統一と重複ID統合（固定シードIDがある場合は固定シードIDへ決定的に集約）
 * - 交換率の構造化（equal / non_equal + loanMedals / exchangeMedals）
 * - 全実戦レコードへの hallId / machineId 紐付けと hallSnapshot / machineName のマスタ同期
 * - 旧「ノリ打ち精算」ダミー実戦レコードの DayGroupSettlement への正式変換
 * 冪等（2回実行すると2回目は changed: false）であるため同期ループを起こさない。
 */
export function normalizeBackupPayload(
  input: BackupPayload,
  nowMs = Date.now()
): NormalizePayloadResult {
  let changed = input.schemaVersion !== 6;
  let removedHalls = 0;
  let removedMachines = 0;
  let updatedSessions = 0;

  const tombstoneMap = new Map<string, number>();
  for (const t of input.data.tombstones ?? []) {
    const k = `${t.entity}:${t.key}`;
    const prev = tombstoneMap.get(k);
    if (prev === undefined || t.deletedAt > prev) {
      tombstoneMap.set(k, t.deletedAt);
    }
  }

  const recordDeleteTombstone = (entity: SyncEntityType, key: string, minTs: number) => {
    const k = `${entity}:${key}`;
    const nextTs = Math.max(nowMs, minTs + 1);
    const prev = tombstoneMap.get(k);
    if (prev === undefined || nextTs > prev) {
      tombstoneMap.set(k, nextTs);
    }
  };

  // 1. 店舗プリセットの正規化＆重複統合
  const hallGroups = new Map<string, HallPreset[]>();
  for (const h of input.data.halls) {
    const canonicalName = canonicalizeHallName(h.name);
    const compareKey = normalizeCompareKey(canonicalName || h.name);
    const list = hallGroups.get(compareKey);
    if (list) list.push(h);
    else hallGroups.set(compareKey, [h]);
  }

  const normalizedHalls: HallPreset[] = [];
  const hallRedirectById = new Map<string, HallPreset>();
  const hallByCompareKey = new Map<string, HallPreset>();

  for (const [compareKey, group] of hallGroups.entries()) {
    const sorted = [...group].sort(
      (a, b) => hallRichnessScore(b) - hallRichnessScore(a) || b.updatedAt - a.updatedAt
    );
    const richest = sorted[0];
    if (!richest) continue;
    const canonicalName = canonicalizeHallName(richest.name) || richest.name.trim();
    const targetId = richest.id;

    let mergedRate = normalizeExchangeRateFields(richest);
    let mergedMemo = richest.replayMemo?.trim() ?? '';
    let earliestCreatedAt = richest.createdAt;
    let maxUpdatedAt = richest.updatedAt;

    for (let i = 1; i < sorted.length; i += 1) {
      const dup = sorted[i];
      if (!dup) continue;
      const dupRate = normalizeExchangeRateFields(dup);
      if (mergedRate.exchangeRateType === 'none' && dupRate.exchangeRateType !== 'none') {
        mergedRate = dupRate;
      } else if (
        mergedRate.exchangeRateType === dupRate.exchangeRateType &&
        !mergedRate.loanMedals &&
        !mergedRate.exchangeMedals &&
        (dupRate.loanMedals || dupRate.exchangeMedals)
      ) {
        mergedRate = dupRate;
      }
      if (!mergedMemo && dup.replayMemo?.trim()) {
        mergedMemo = dup.replayMemo.trim();
      }
      if (dup.createdAt < earliestCreatedAt) earliestCreatedAt = dup.createdAt;
      if (dup.updatedAt > maxUpdatedAt) maxUpdatedAt = dup.updatedAt;
    }

    const existingTargetRecord = group.find((g) => g.id === targetId);
    const mergedHallSortOrder =
      sorted.find((item) => typeof item.sortOrder === 'number')?.sortOrder;
    const rawStoredMedals = sorted.find(
      (item) => typeof item.storedMedals === 'number' && Number.isFinite(item.storedMedals)
    )?.storedMedals;
    const mergedStoredMedals =
      rawStoredMedals !== undefined ? Math.max(0, Math.round(rawStoredMedals)) : undefined;
    const mergedSpecialDayRules = sorted.find(
      (item) => Array.isArray(item.specialDayRules) && item.specialDayRules.length > 0
    )?.specialDayRules;
    const mergedTendencyMemo =
      sorted.find((item) => typeof item.tendencyMemo === 'string' && item.tendencyMemo.trim())
        ?.tendencyMemo?.trim() ?? undefined;
    const eventMap = new Map<string, NonNullable<HallPreset['scheduledEvents']>[number]>();
    for (const item of sorted) {
      for (const ev of item.scheduledEvents ?? []) {
        if (ev && typeof ev.id === 'string' && typeof ev.dateKey === 'string' && typeof ev.title === 'string') {
          if (!eventMap.has(ev.id)) eventMap.set(ev.id, ev);
        }
      }
    }
    const mergedScheduledEvents =
      eventMap.size > 0
        ? Array.from(eventMap.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey))
        : undefined;

    const candidateHall: HallPreset = {
      id: targetId,
      name: canonicalName,
      exchangeRateType: mergedRate.exchangeRateType,
      loanMedals: mergedRate.loanMedals,
      exchangeMedals: mergedRate.exchangeMedals,
      exchangeRateLabel: mergedRate.exchangeRateLabel,
      replayMemo: mergedMemo,
      ...(mergedStoredMedals !== undefined ? { storedMedals: mergedStoredMedals } : {}),
      ...(mergedSpecialDayRules ? { specialDayRules: mergedSpecialDayRules } : {}),
      ...(mergedTendencyMemo ? { tendencyMemo: mergedTendencyMemo } : {}),
      ...(mergedScheduledEvents ? { scheduledEvents: mergedScheduledEvents } : {}),
      ...(mergedHallSortOrder !== undefined ? { sortOrder: mergedHallSortOrder } : {}),
      createdAt: earliestCreatedAt,
      updatedAt: maxUpdatedAt,
    };

    const isSameAsExisting =
      group.length === 1 &&
      existingTargetRecord !== undefined &&
      existingTargetRecord.name === candidateHall.name &&
      existingTargetRecord.exchangeRateType === candidateHall.exchangeRateType &&
      existingTargetRecord.loanMedals === candidateHall.loanMedals &&
      existingTargetRecord.exchangeMedals === candidateHall.exchangeMedals &&
      existingTargetRecord.exchangeRateLabel === candidateHall.exchangeRateLabel &&
      existingTargetRecord.replayMemo === candidateHall.replayMemo &&
      existingTargetRecord.storedMedals === candidateHall.storedMedals &&
      existingTargetRecord.tendencyMemo === candidateHall.tendencyMemo &&
      (existingTargetRecord.specialDayRules?.length ?? 0) ===
        (candidateHall.specialDayRules?.length ?? 0) &&
      (existingTargetRecord.scheduledEvents?.length ?? 0) ===
        (candidateHall.scheduledEvents?.length ?? 0) &&
      existingTargetRecord.sortOrder === candidateHall.sortOrder;

    if (!isSameAsExisting) {
      candidateHall.updatedAt = Math.max(nowMs, maxUpdatedAt + 1);
      changed = true;
    }

    // 集約先IDが過去にトゥームストーン入りしていた場合は生存させるため解除
    if (tombstoneMap.has(`halls:${targetId}`)) {
      tombstoneMap.delete(`halls:${targetId}`);
      changed = true;
    }

    for (const item of group) {
      hallRedirectById.set(item.id, candidateHall);
      if (item.id !== targetId) {
        recordDeleteTombstone('halls', item.id, item.updatedAt);
        removedHalls += 1;
        changed = true;
      }
    }

    normalizedHalls.push(candidateHall);
    hallByCompareKey.set(compareKey, candidateHall);
  }

  // 2. 機種プリセットの正規化＆重複統合
  const machineGroups = new Map<string, MachinePreset[]>();
  for (const m of input.data.machines ?? []) {
    const canonicalName = canonicalizeMachineName(m.name);
    const compareKey = normalizeCompareKey(canonicalName || m.name);
    const list = machineGroups.get(compareKey);
    if (list) list.push(m);
    else machineGroups.set(compareKey, [m]);
  }

  const normalizedMachines: MachinePreset[] = [];
  const machineRedirectById = new Map<string, MachinePreset>();
  const machineByCompareKey = new Map<string, MachinePreset>();

  for (const [compareKey, group] of machineGroups.entries()) {
    const sorted = [...group].sort(
      (a, b) => machineRichnessScore(b) - machineRichnessScore(a) || b.updatedAt - a.updatedAt
    );
    const richest = sorted[0];
    if (!richest) continue;
    const canonicalName = canonicalizeMachineName(richest.name) || richest.name.trim();
    const targetId = richest.id;

    let mergedDefs = [...(richest.counterDefs ?? [])];
    let mergedMemo = richest.memo?.trim() ?? '';
    let earliestCreatedAt = richest.createdAt;
    let maxUpdatedAt = richest.updatedAt;

    for (let i = 1; i < sorted.length; i += 1) {
      const dup = sorted[i];
      if (!dup) continue;
      mergedDefs = mergeCounterDefLists(mergedDefs, dup.counterDefs ?? []);
      if (!mergedMemo && dup.memo?.trim()) {
        mergedMemo = dup.memo.trim();
      }
      if (dup.createdAt < earliestCreatedAt) earliestCreatedAt = dup.createdAt;
      if (dup.updatedAt > maxUpdatedAt) maxUpdatedAt = dup.updatedAt;
    }

    const existingTargetRecord = group.find((g) => g.id === targetId);
    const mergedCatalogId = sorted.find((item) => Boolean(item.catalogId))?.catalogId;
    const mergedCategory = sorted.find((item) => Boolean(item.category))?.category;
    const mergedMachineSortOrder =
      sorted.find((item) => typeof item.sortOrder === 'number')?.sortOrder;
    const mergedCatalogCustomized = sorted.some((item) => item.catalogCustomized === true)
      ? true
      : sorted.find((item) => item.catalogCustomized !== undefined)?.catalogCustomized;
    const mergedIsFavorite = sorted.some((item) => item.isFavorite === true) ? true : undefined;
    const candidateMachine: MachinePreset = {
      id: targetId,
      ...(mergedCatalogId ? { catalogId: mergedCatalogId } : {}),
      name: canonicalName,
      ...(mergedCategory ? { category: mergedCategory } : {}),
      memo: mergedMemo,
      counterDefs: mergedDefs,
      ...(mergedMachineSortOrder !== undefined ? { sortOrder: mergedMachineSortOrder } : {}),
      ...(mergedIsFavorite ? { isFavorite: true } : {}),
      ...(mergedCatalogCustomized !== undefined
        ? { catalogCustomized: mergedCatalogCustomized }
        : {}),
      createdAt: earliestCreatedAt,
      updatedAt: maxUpdatedAt,
    };

    const isSameAsExisting =
      group.length === 1 &&
      existingTargetRecord !== undefined &&
      existingTargetRecord.catalogId === candidateMachine.catalogId &&
      existingTargetRecord.name === candidateMachine.name &&
      existingTargetRecord.category === candidateMachine.category &&
      existingTargetRecord.memo === candidateMachine.memo &&
      existingTargetRecord.sortOrder === candidateMachine.sortOrder &&
      Boolean(existingTargetRecord.isFavorite) === Boolean(candidateMachine.isFavorite) &&
      existingTargetRecord.catalogCustomized === candidateMachine.catalogCustomized &&
      shallowStableEqual(existingTargetRecord.counterDefs ?? [], candidateMachine.counterDefs ?? []);

    if (!isSameAsExisting) {
      candidateMachine.updatedAt = Math.max(nowMs, maxUpdatedAt + 1);
      changed = true;
    }

    if (tombstoneMap.has(`machines:${targetId}`)) {
      tombstoneMap.delete(`machines:${targetId}`);
      changed = true;
    }

    for (const item of group) {
      machineRedirectById.set(item.id, candidateMachine);
      if (item.id !== targetId) {
        recordDeleteTombstone('machines', item.id, item.updatedAt);
        removedMachines += 1;
        changed = true;
      }
    }

    normalizedMachines.push(candidateMachine);
    machineByCompareKey.set(compareKey, candidateMachine);
  }

  // 3. 旧レガシー「ノリ打ち精算」ダミー実戦レコードがあれば DayGroupSettlement へ正式昇格
  const settlementsByDate = new Map<string, DayGroupSettlement>();
  for (const st of input.data.dayGroupSettlements ?? []) {
    settlementsByDate.set(st.dateKey, st);
  }

  const legacyDummySessions = input.data.sessions.filter(
    (s) => s.status === 'completed' && s.playStyle === 'group' && s.machineName.trim() === 'ノリ打ち精算'
  );
  const regularSessions = input.data.sessions.filter(
    (s) => !(s.status === 'completed' && s.playStyle === 'group' && s.machineName.trim() === 'ノリ打ち精算')
  );

  if (legacyDummySessions.length > 0) {
    const dummiesByDate = new Map<string, SessionRecord[]>();
    for (const d of legacyDummySessions) {
      const list = dummiesByDate.get(d.dateKey);
      if (list) list.push(d);
      else dummiesByDate.set(d.dateKey, [d]);
      recordDeleteTombstone('sessions', d.id, d.updatedAt);
    }

    for (const [dateKey, dummies] of dummiesByDate.entries()) {
      if (!settlementsByDate.has(dateKey)) {
        const dayRegulars = regularSessions.filter(
          (s) => s.status === 'completed' && s.dateKey === dateKey
        );
        const rawProfit = dayRegulars.reduce((sum, s) => sum + s.netProfit, 0);
        const transferSum = dummies.reduce((sum, d) => sum + d.netProfit, 0);
        const finalProfit = rawProfit + transferSum;
        const latestDummy = [...dummies].sort((a, b) => b.updatedAt - a.updatedAt)[0];
        if (!latestDummy) continue;
        const ts = Math.max(nowMs, latestDummy.updatedAt + 1);

        settlementsByDate.set(dateKey, {
          id: `migrated-settlement-${dateKey}`,
          dateKey,
          mode: 'rough_mine',
          members: [],
          myRawProfit: rawProfit,
          groupTotalProfit: finalProfit,
          headcount: 2,
          perPersonProfit: finalProfit,
          myTransferAmount: transferSum,
          memo: dummies.map((d) => d.memo.trim()).filter(Boolean).join(' / '),
          createdAt: latestDummy.createdAt,
          updatedAt: ts,
        });
      }
    }
    changed = true;
  }

  // 4. 全実戦レコード（sessions）の店舗・機種マスタ紐付け＆正式名称・交換率構造の同期
  const normalizedSessions: SessionRecord[] = regularSessions.map((s) => {
    const rawSnapName = s.hallSnapshot?.name?.trim() ?? '';
    const isUnsetHall = !rawSnapName || rawSnapName === '店舗未設定';
    const canonicalSnapHall = isUnsetHall ? rawSnapName : canonicalizeHallName(rawSnapName);

    const matchedHall =
      (s.hallId ? hallRedirectById.get(s.hallId) : undefined) ??
      (!isUnsetHall
        ? hallByCompareKey.get(normalizeCompareKey(canonicalSnapHall))
        : undefined);

    let nextHallId: string | null = s.hallId;
    let nextSnapshot: HallSnapshot;

    if (matchedHall) {
      nextHallId = matchedHall.id;
      nextSnapshot = buildHallSnapshotFromPreset(matchedHall);
    } else if (isUnsetHall) {
      nextHallId = null;
      nextSnapshot = {
        name: rawSnapName || '店舗未設定',
        exchangeRateType: 'none',
        loanMedals: null,
        exchangeMedals: null,
        exchangeRateLabel: '',
        replayMemo: '',
      };
    } else {
      nextHallId = null;
      const snapRate = normalizeExchangeRateFields(s.hallSnapshot);
      nextSnapshot = {
        name: canonicalSnapHall,
        exchangeRateType: snapRate.exchangeRateType,
        loanMedals: snapRate.loanMedals,
        exchangeMedals: snapRate.exchangeMedals,
        exchangeRateLabel: snapRate.exchangeRateLabel,
        replayMemo: s.hallSnapshot.replayMemo?.trim() ?? '',
      };
    }

    const canonicalMachine = canonicalizeMachineName(s.machineName) || s.machineName.trim();
    const matchedMachine =
      (s.machineId ? machineRedirectById.get(s.machineId) : undefined) ??
      (canonicalMachine
        ? machineByCompareKey.get(normalizeCompareKey(canonicalMachine))
        : undefined);

    const nextMachineId: string | null = matchedMachine ? matchedMachine.id : null;
    const nextMachineName = matchedMachine ? matchedMachine.name : canonicalMachine;
    const nextMachineCategory = matchedMachine?.category ?? s.machineCategory;

    const prevSnap = s.hallSnapshot;
    const snapChanged =
      prevSnap.name !== nextSnapshot.name ||
      prevSnap.exchangeRateType !== nextSnapshot.exchangeRateType ||
      prevSnap.loanMedals !== nextSnapshot.loanMedals ||
      prevSnap.exchangeMedals !== nextSnapshot.exchangeMedals ||
      prevSnap.exchangeRateLabel !== nextSnapshot.exchangeRateLabel ||
      prevSnap.replayMemo !== nextSnapshot.replayMemo;

    const sessionDirty =
      s.hallId !== nextHallId ||
      snapChanged ||
      s.machineId !== nextMachineId ||
      s.machineName !== nextMachineName ||
      s.machineCategory !== nextMachineCategory;

    if (!sessionDirty) {
      return s;
    }

    updatedSessions += 1;
    changed = true;
    return {
      ...s,
      hallId: nextHallId,
      hallSnapshot: nextSnapshot,
      machineId: nextMachineId,
      machineName: nextMachineName,
      ...(nextMachineCategory ? { machineCategory: nextMachineCategory } : {}),
      updatedAt: s.status === 'active' ? s.updatedAt : Math.max(nowMs, s.updatedAt + 1),
    };
  });

  normalizedHalls.sort((a, b) => a.id.localeCompare(b.id));
  normalizedMachines.sort((a, b) => a.id.localeCompare(b.id));
  normalizedSessions.sort((a, b) => a.id.localeCompare(b.id));
  const normalizedSettlements = Array.from(settlementsByDate.values()).sort((a, b) =>
    a.dateKey.localeCompare(b.dateKey)
  );
  const normalizedMembers = [...(input.data.members ?? [])].sort((a, b) =>
    a.id.localeCompare(b.id)
  );
  const normalizedRankings: MachineRankingList[] = [...(input.data.machineRankings ?? [])]
    .filter(
      (r): r is MachineRankingList =>
        Boolean(r) &&
        typeof r.id === 'string' &&
        (r.mediaKind === 'slot' || r.mediaKind === 'pachinko') &&
        Array.isArray(r.items)
    )
    .map((r) => ({
      ...r,
      items: r.items.slice(0, 5).map((item) => ({
        ...item,
        machineName: item.machineName.trim(),
        comment: (item.comment ?? '').trim(),
      })),
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const activeOrValidSessionIds = new Set(normalizedSessions.map((s) => s.id));
  const normalizedCounters = input.data.counterRecords
    .filter((c) => activeOrValidSessionIds.has(c.sessionId))
    .sort((a, b) => a.id.localeCompare(b.id));
  if (normalizedCounters.length !== input.data.counterRecords.length) {
    changed = true;
  }

  let normalizedMediaAssets: MediaAssetMeta[] | undefined;
  if (input.data.mediaAssets !== undefined) {
    const rawMedia = input.data.mediaAssets;
    const validMedia: MediaAssetMeta[] = [];
    for (const item of rawMedia) {
      if (
        !item ||
        typeof item.id !== 'string' ||
        !item.id.trim() ||
        typeof item.ownerKey !== 'string' ||
        !item.ownerKey.trim() ||
        item.kind !== 'session_photo' ||
        typeof item.mimeType !== 'string' ||
        !item.mimeType.trim() ||
        !Number.isFinite(item.createdAt) ||
        !Number.isFinite(item.updatedAt)
      ) {
        changed = true;
        continue;
      }
      if (item.ownerKey.startsWith('session:')) {
        const sid = item.ownerKey.slice('session:'.length).trim();
        if (sid && sid !== 'unknown' && !activeOrValidSessionIds.has(sid)) {
          changed = true;
          continue;
        }
      }
      const nextLabel = (typeof item.label === 'string' ? item.label.trim() : '') || '実戦写真';
      const nextRemotePath =
        typeof item.remotePath === 'string' && item.remotePath.trim()
          ? item.remotePath.trim()
          : undefined;
      const nextRemoteSha =
        typeof item.remoteSha === 'string' && item.remoteSha.trim()
          ? item.remoteSha.trim()
          : undefined;
      const normalizedItem: MediaAssetMeta = {
        id: item.id,
        ownerKey: item.ownerKey,
        kind: 'session_photo',
        label: nextLabel,
        mimeType: item.mimeType,
        width: Number.isFinite(item.width) ? item.width : 0,
        height: Number.isFinite(item.height) ? item.height : 0,
        sizeBytes: Number.isFinite(item.sizeBytes) ? item.sizeBytes : 0,
        sortOrder: Number.isFinite(item.sortOrder) ? item.sortOrder : 0,
        ...(nextRemotePath ? { remotePath: nextRemotePath } : {}),
        ...(nextRemoteSha ? { remoteSha: nextRemoteSha } : {}),
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      };
      if (
        normalizedItem.label !== item.label ||
        normalizedItem.remotePath !== item.remotePath ||
        normalizedItem.remoteSha !== item.remoteSha
      ) {
        changed = true;
      }
      validMedia.push(normalizedItem);
    }
    validMedia.sort((a, b) => a.id.localeCompare(b.id));
    normalizedMediaAssets = validMedia;
  }

  const normalizedTombstones: SyncTombstone[] = Array.from(tombstoneMap.entries())
    .map(([composite, deletedAt]) => {
      const idx = composite.indexOf(':');
      return {
        entity: composite.slice(0, idx) as SyncEntityType,
        key: composite.slice(idx + 1),
        deletedAt,
      };
    })
    .sort((a, b) => b.deletedAt - a.deletedAt)
    .slice(0, 1000)
    .sort((a, b) => a.entity.localeCompare(b.entity) || a.key.localeCompare(b.key));

  return {
    payload: {
      app: 'slot-companion',
      schemaVersion: 6,
      exportedAt: input.exportedAt,
      data: {
        halls: normalizedHalls,
        machines: normalizedMachines,
        members: normalizedMembers,
        sessions: normalizedSessions,
        counterRecords: normalizedCounters,
        dayGroupSettlements: normalizedSettlements,
        machineRankings: normalizedRankings,
        ...(normalizedMediaAssets !== undefined ? { mediaAssets: normalizedMediaAssets } : {}),
        tombstones: normalizedTombstones,
      },
    },
    changed,
    removedHalls,
    removedMachines,
    updatedSessions,
  };
}
