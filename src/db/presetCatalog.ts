import { fetchStaticJson } from './fetchStaticJson';
import { isMachineNameSet, normalizeCompareKey } from './normalize';
import {
  normalizeMachineCategory,
  type CanonicalMachineCategory,
} from './catalogCategories';
import type {
  CounterIconId,
  CounterRarity,
  MachineCounterDef,
  MachineInfoUrls,
  MachinePreset,
  MachineQuickSpec,
  MachineQuickSpecAimPoint,
  MachineQuickSpecHintGroup,
  MachineQuickSpecHintItem,
  MachineQuickSpecHintTier,
  MachineQuickSpecSection,
  MachineRankingList,
  MachineSettingSpecRow,
  SessionRecord,
} from './types';

export * from './catalogCategories';
export * from './catalogNews';

export interface CatalogMachineEntry {
  catalogId: string;
  category: CanonicalMachineCategory;
  name: string;
  aliases: string[];
  maker?: string;
  releaseMonth?: string;
  tags?: string[];
  infoUrls?: MachineInfoUrls;
  quickSpec?: MachineQuickSpec;
  memo: string;
  counterDefs: MachineCounterDef[];
}

export interface MachineCatalogPayload {
  version: number;
  updatedAt: string;
  machines: CatalogMachineEntry[];
}

export interface CounterTemplateDef {
  id: string;
  label: string;
  description: string;
  createDefs: (makeId: () => string) => MachineCounterDef[];
}

export const MACHINE_COUNTER_TEMPLATES: readonly CounterTemplateDef[] = [
  {
    id: 'smart-slot-standard',
    label: 'スマスロ定番',
    description: '弱チェリー・スイカ・CZ当選率・AT直撃',
    createDefs: (makeId) => [
      {
        id: makeId(),
        label: '弱チェリー',
        kind: 'count',
        icon: 'cherry',
        rarity: 'normal',
        showPerGame: true,
        referenceText: '総G数入力で出現率を表示',
      },
      {
        id: makeId(),
        label: 'スイカ → CZ当選',
        kind: 'rate',
        icon: 'watermelon',
        rarity: 'normal',
        denomLabel: 'スイカ',
        numerLabel: '当選',
        referenceText: '設定差のあるレア役当選率メモ',
      },
      {
        id: makeId(),
        label: 'AT直撃',
        kind: 'count',
        icon: 'star',
        rarity: 'strong',
        showPerGame: false,
        referenceText: '高設定優遇の直撃回数メモ',
      },
    ],
  },
  {
    id: 'zone-and-cz-rate',
    label: 'ゾーン・CZ当選率',
    description: '規定ゾーン当選率・レア役からのCZ当選率',
    createDefs: (makeId) => [
      {
        id: makeId(),
        label: '規定ゾーン → 当選',
        kind: 'rate',
        icon: 'star',
        rarity: 'normal',
        denomLabel: 'ゾーン到達',
        numerLabel: '当選',
        referenceText: '特定G数・周期ゾーンからの当選率を記録',
      },
      {
        id: makeId(),
        label: 'レア役 → CZ当選',
        kind: 'rate',
        icon: 'trophy',
        rarity: 'strong',
        denomLabel: 'レア役',
        numerLabel: 'CZ当選',
        referenceText: '設定差のあるレア役からのCZ当選率を記録',
      },
    ],
  },
  {
    id: 'normal-a-type',
    label: 'Aタイプ定番',
    description: 'ベル/ブドウ・チェリー・REG回数',
    createDefs: (makeId) => [
      {
        id: makeId(),
        label: 'ベル / ブドウ',
        kind: 'count',
        icon: 'grape',
        rarity: 'normal',
        showPerGame: true,
        referenceText: '通常時のメイン小役カウント',
      },
      {
        id: makeId(),
        label: 'チェリー',
        kind: 'count',
        icon: 'cherry',
        rarity: 'normal',
        showPerGame: true,
        referenceText: 'レア役出現率確認用',
      },
      {
        id: makeId(),
        label: 'REG',
        kind: 'count',
        icon: 'star',
        rarity: 'strong',
        showPerGame: true,
        referenceText: '設定差の大きいREG出現率を確認',
      },
    ],
  },
  {
    id: 'pachinko-standard',
    label: 'パチンコ定番',
    description: 'RUSH/LT突入率・カスタム信頼度',
    createDefs: (makeId) => [
      {
        id: makeId(),
        label: 'RUSH / LT突入',
        kind: 'rate',
        icon: 'trophy',
        rarity: 'strong',
        denomLabel: '初当り',
        numerLabel: '突入',
        referenceText: 'RUSH・ラッキートリガー突入率メモ',
      },
      {
        id: makeId(),
        label: '先バレ / カスタム → 当選',
        kind: 'rate',
        icon: 'star',
        rarity: 'normal',
        denomLabel: '発生',
        numerLabel: '大当り',
        referenceText: '先バレや先読みカスタム発生時の大当り率メモ',
      },
    ],
  },
] as const;

const VALID_ICONS = new Set<CounterIconId>([
  'cherry',
  'watermelon',
  'bell',
  'grape',
  'replay',
  'chance',
  'seven',
  'bar',
  'cz',
  'screen',
  'star',
  'trophy',
  'miss',
  'medal',
]);

let cachedCatalog: MachineCatalogPayload | null = null;

function sanitizeCounterDefs(raw: unknown): MachineCounterDef[] {
  if (!Array.isArray(raw)) return [];
  const defs: MachineCounterDef[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const d = item as Record<string, unknown>;
    const id = typeof d.id === 'string' && d.id.trim() ? d.id.trim() : `cat-def-${i}`;
    const label = typeof d.label === 'string' ? d.label.trim() : '';
    if (!label) continue;

    const kind = d.kind === 'rate' ? 'rate' : 'count';
    const rawIcon = typeof d.icon === 'string' ? (d.icon.trim() as CounterIconId) : undefined;
    const icon = rawIcon && VALID_ICONS.has(rawIcon) ? rawIcon : undefined;
    const rarity: CounterRarity = d.rarity === 'strong' ? 'strong' : 'normal';
    const combineGroup =
      typeof d.combineGroup === 'string' && d.combineGroup.trim()
        ? d.combineGroup.trim()
        : undefined;
    const referenceText = typeof d.referenceText === 'string' ? d.referenceText.trim() : '';

    if (kind === 'rate') {
      defs.push({
        id,
        label,
        kind: 'rate',
        icon,
        rarity,
        ...(combineGroup ? { combineGroup } : {}),
        denomLabel:
          typeof d.denomLabel === 'string' && d.denomLabel.trim() ? d.denomLabel.trim() : '試行',
        numerLabel:
          typeof d.numerLabel === 'string' && d.numerLabel.trim() ? d.numerLabel.trim() : '当選',
        referenceText,
      });
    } else {
      defs.push({
        id,
        label,
        kind: 'count',
        icon,
        rarity,
        ...(combineGroup ? { combineGroup } : {}),
        showPerGame: typeof d.showPerGame === 'boolean' ? d.showPerGame : true,
        referenceText,
      });
    }
  }
  return defs;
}

export function validateMachineCatalog(raw: unknown): MachineCatalogPayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('カタログJSONの形式が不正です');
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.machines)) {
    throw new Error('カタログJSONに machines 配列がありません');
  }

  const machines: CatalogMachineEntry[] = [];
  for (let i = 0; i < obj.machines.length; i += 1) {
    const entry = obj.machines[i];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const m = entry as Record<string, unknown>;
    const name = typeof m.name === 'string' ? m.name.trim() : '';
    if (!name) continue;
    const catalogId =
      typeof m.catalogId === 'string' && m.catalogId.trim()
        ? m.catalogId.trim()
        : `catalog-${i}`;
    const rawCategory = typeof m.category === 'string' ? m.category.trim() : '';
    const category = normalizeMachineCategory(rawCategory);
    const aliases = Array.isArray(m.aliases)
      ? m.aliases.filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
      : [];
    const maker = typeof m.maker === 'string' && m.maker.trim() ? m.maker.trim() : undefined;
    const rawReleaseMonth =
      typeof m.releaseMonth === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m.releaseMonth.trim())
        ? m.releaseMonth.trim()
        : undefined;
    const tags = Array.isArray(m.tags)
      ? m.tags
          .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
          .map((t) => t.trim())
      : [];
    const memo = typeof m.memo === 'string' ? m.memo.trim() : '';
    const counterDefs = sanitizeCounterDefs(m.counterDefs);
    let infoUrls: MachineInfoUrls | undefined;
    if (m.infoUrls && typeof m.infoUrls === 'object' && !Array.isArray(m.infoUrls)) {
      const rawUrls = m.infoUrls as Record<string, unknown>;
      const chonborista =
        typeof rawUrls.chonborista === 'string' && rawUrls.chonborista.trim().startsWith('https://')
          ? rawUrls.chonborista.trim()
          : undefined;
      const dmm =
        typeof rawUrls.dmm === 'string' && rawUrls.dmm.trim().startsWith('https://')
          ? rawUrls.dmm.trim()
          : undefined;
      if (chonborista || dmm) {
        infoUrls = {
          ...(chonborista ? { chonborista } : {}),
          ...(dmm ? { dmm } : {}),
        };
      }
    }

    let quickSpec: MachineQuickSpec | undefined;
    if (m.quickSpec && typeof m.quickSpec === 'object' && !Array.isArray(m.quickSpec)) {
      const qs = m.quickSpec as Record<string, unknown>;
      const pickStr = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
      const specType = pickStr(qs.specType);
      const coinPrice = pickStr(qs.coinPrice);
      const firstHit = pickStr(qs.firstHit);
      const payoutOrBorder = pickStr(qs.payoutOrBorder);
      const ceilingAndQuit = pickStr(qs.ceilingAndQuit);
      const keyMetrics = Array.isArray(qs.keyMetrics)
        ? qs.keyMetrics
            .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
            .map((k) => k.trim())
            .slice(0, 12)
        : [];
      const tags = Array.isArray(qs.tags)
        ? qs.tags
            .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
            .map((t) => t.trim())
            .slice(0, 10)
        : [];
      const updatedAt = pickStr(qs.updatedAt);
      const aimPoints: MachineQuickSpecAimPoint[] = Array.isArray(qs.aimPoints)
        ? qs.aimPoints
            .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
            .map((row): MachineQuickSpecAimPoint | null => {
              const label = pickStr(row.label);
              const value = pickStr(row.value);
              const note = pickStr(row.note);
              if (!label || !value) return null;
              return { label, value, ...(note ? { note } : {}) };
            })
            .filter((row): row is MachineQuickSpecAimPoint => row !== null)
        : [];
      const validHintTiers = new Set<MachineQuickSpecHintTier>(['confirm', 'high', 'mode', 'default']);
      const settingHints: MachineQuickSpecHintGroup[] = Array.isArray(qs.settingHints)
        ? qs.settingHints
            .filter((grp): grp is Record<string, unknown> => Boolean(grp) && typeof grp === 'object')
            .map((grp): MachineQuickSpecHintGroup | null => {
              const category = pickStr(grp.category);
              if (!category || !Array.isArray(grp.items)) return null;
              const items: MachineQuickSpecHintItem[] = grp.items
                .filter(
                  (item): item is Record<string, unknown> =>
                    Boolean(item) && typeof item === 'object'
                )
                .map((item): MachineQuickSpecHintItem | null => {
                  const trigger = pickStr(item.trigger);
                  const meaning = pickStr(item.meaning);
                  if (!trigger || !meaning) return null;
                  const rawTier = pickStr(item.tier);
                  const tier =
                    rawTier && validHintTiers.has(rawTier as MachineQuickSpecHintTier)
                      ? (rawTier as MachineQuickSpecHintTier)
                      : undefined;
                  return { trigger, meaning, ...(tier ? { tier } : {}) };
                })
                .filter((item): item is MachineQuickSpecHintItem => item !== null);
              if (items.length === 0) return null;
              return { category, items };
            })
            .filter((grp): grp is MachineQuickSpecHintGroup => grp !== null)
        : [];
      const detailSections: MachineQuickSpecSection[] = Array.isArray(qs.detailSections)
        ? qs.detailSections
            .filter((sec): sec is Record<string, unknown> => Boolean(sec) && typeof sec === 'object')
            .map((sec): MachineQuickSpecSection | null => {
              const title = pickStr(sec.title);
              if (!title || !Array.isArray(sec.items)) return null;
              const items = sec.items
                .filter(
                  (item): item is Record<string, unknown> =>
                    Boolean(item) && typeof item === 'object'
                )
                .map((item): { label?: string; text: string } | null => {
                  const text = pickStr(item.text);
                  if (!text) return null;
                  const label = pickStr(item.label);
                  return { ...(label ? { label } : {}), text };
                })
                .filter((item): item is { label?: string; text: string } => item !== null);
              if (items.length === 0) return null;
              return { title, items };
            })
            .filter((sec): sec is MachineQuickSpecSection => sec !== null)
        : [];
      let settingTableLabels: MachineQuickSpec['settingTableLabels'];
      if (
        qs.settingTableLabels &&
        typeof qs.settingTableLabels === 'object' &&
        !Array.isArray(qs.settingTableLabels)
      ) {
        const lbl = qs.settingTableLabels as Record<string, unknown>;
        const fh = pickStr(lbl.firstHit);
        const sp = pickStr(lbl.subProb);
        const po = pickStr(lbl.payout);
        if (fh || sp || po) {
          settingTableLabels = {
            ...(fh ? { firstHit: fh } : {}),
            ...(sp ? { subProb: sp } : {}),
            ...(po ? { payout: po } : {}),
          };
        }
      }
      const settingTable: MachineSettingSpecRow[] = Array.isArray(qs.settingTable)
        ? qs.settingTable
            .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
            .map((row): MachineSettingSpecRow | null => {
              const s = row.setting;
              if (s !== 1 && s !== 2 && s !== 3 && s !== 4 && s !== 5 && s !== 6) return null;
              const firstHitVal = pickStr(row.firstHit);
              const subProbVal = pickStr(row.subProb);
              const payoutVal = pickStr(row.payout);
              if (!firstHitVal && !subProbVal && !payoutVal) return null;
              return {
                setting: s,
                ...(firstHitVal ? { firstHit: firstHitVal } : {}),
                ...(subProbVal ? { subProb: subProbVal } : {}),
                ...(payoutVal ? { payout: payoutVal } : {}),
              };
            })
            .filter((row): row is MachineSettingSpecRow => row !== null)
        : [];
      if (
        specType ||
        coinPrice ||
        firstHit ||
        payoutOrBorder ||
        ceilingAndQuit ||
        keyMetrics.length > 0 ||
        settingTable.length > 0 ||
        tags.length > 0 ||
        aimPoints.length > 0 ||
        settingHints.length > 0 ||
        detailSections.length > 0 ||
        updatedAt
      ) {
        quickSpec = {
          ...(specType ? { specType } : {}),
          ...(coinPrice ? { coinPrice } : {}),
          ...(firstHit ? { firstHit } : {}),
          ...(payoutOrBorder ? { payoutOrBorder } : {}),
          ...(ceilingAndQuit ? { ceilingAndQuit } : {}),
          ...(keyMetrics.length > 0 ? { keyMetrics } : {}),
          ...(settingTableLabels ? { settingTableLabels } : {}),
          ...(settingTable.length > 0 ? { settingTable } : {}),
          ...(tags.length > 0 ? { tags } : {}),
          ...(aimPoints.length > 0 ? { aimPoints } : {}),
          ...(settingHints.length > 0 ? { settingHints } : {}),
          ...(detailSections.length > 0 ? { detailSections } : {}),
          ...(updatedAt ? { updatedAt } : {}),
        };
      }
    }

    machines.push({
      catalogId,
      category,
      name,
      aliases,
      ...(maker ? { maker } : {}),
      ...(rawReleaseMonth ? { releaseMonth: rawReleaseMonth } : {}),
      ...(tags.length > 0 ? { tags } : {}),
      ...(infoUrls ? { infoUrls } : {}),
      ...(quickSpec ? { quickSpec } : {}),
      memo,
      counterDefs,
    });
  }

  return {
    version: typeof obj.version === 'number' ? obj.version : 1,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : '',
    machines,
  };
}

export function extractCatalogMakers(machines: readonly CatalogMachineEntry[]): string[] {
  const set = new Set<string>();
  for (const m of machines) {
    if (m.maker) set.add(m.maker);
  }
  return Array.from(set).sort((a, b) => {
    if (a === 'その他') return 1;
    if (b === 'その他') return -1;
    return a.localeCompare(b, 'ja');
  });
}

export function getCachedMachineCatalog(): MachineCatalogPayload | null {
  return cachedCatalog;
}

export function resolveCatalogEntry(
  machineName: string,
  catalogId?: string
): CatalogMachineEntry | undefined {
  if (!cachedCatalog) return undefined;
  return (
    findMatchingCatalogEntry({ name: machineName, catalogId }, cachedCatalog.machines) ?? undefined
  );
}

export function resolveCatalogInfoUrls(
  machineName: string,
  catalogId?: string
): MachineInfoUrls | undefined {
  return resolveCatalogEntry(machineName, catalogId)?.infoUrls;
}

let inflightCatalogPromise: Promise<MachineCatalogPayload> | null = null;

export async function fetchMachineCatalog(forceReload = false): Promise<MachineCatalogPayload> {
  if (cachedCatalog && !forceReload) {
    return cachedCatalog;
  }
  if (inflightCatalogPromise && !forceReload) {
    return inflightCatalogPromise;
  }

  const req = (async () => {
    const json = await fetchStaticJson('presets/machines.json', {
      bustCache: forceReload,
      cacheMode: forceReload ? 'no-cache' : 'default',
      errorLabel: 'カタログ',
    });
    const validated = validateMachineCatalog(json);
    cachedCatalog = validated;
    return validated;
  })();

  if (!forceReload) {
    inflightCatalogPromise = req;
    try {
      return await req;
    } finally {
      if (inflightCatalogPromise === req) {
        inflightCatalogPromise = null;
      }
    }
  }
  return req;
}

export type CatalogDiffKind = 'name' | 'category' | 'memo' | 'counterDefs';

export interface CatalogSyncCandidate {
  machine: MachinePreset;
  catalogEntry: CatalogMachineEntry;
  changes: CatalogDiffKind[];
  needsConfirmation: boolean;
  confirmationReason: 'customized' | 'legacy' | null;
  summaryLabels: string[];
}

export interface CatalogSyncPlan {
  autoUpdate: CatalogSyncCandidate[];
  needsConfirm: CatalogSyncCandidate[];
  upToDateCount: number;
  unmatchedCount: number;
}

function normalizeCounterDefForCompare(d: MachineCounterDef) {
  const kind = d.kind === 'rate' ? 'rate' : 'count';
  return {
    id: (d.id ?? '').trim(),
    label: (d.label ?? '').trim(),
    kind,
    icon: d.icon ?? '',
    rarity: d.rarity ?? 'normal',
    combineGroup: (d.combineGroup ?? '').trim(),
    denomLabel: kind === 'rate' ? (d.denomLabel ?? '').trim() || '試行' : '',
    numerLabel: kind === 'rate' ? (d.numerLabel ?? '').trim() || '当選' : '',
    showPerGame: kind === 'count' ? d.showPerGame !== false : false,
    referenceText: (d.referenceText ?? '').trim(),
  };
}

function areCounterDefsEqual(
  a: readonly MachineCounterDef[] | undefined,
  b: readonly MachineCounterDef[] | undefined
): boolean {
  const listA = a ?? [];
  const listB = b ?? [];
  if (listA.length !== listB.length) return false;
  for (let i = 0; i < listA.length; i += 1) {
    const itemA = listA[i];
    const itemB = listB[i];
    if (!itemA || !itemB) return false;
    const na = normalizeCounterDefForCompare(itemA);
    const nb = normalizeCounterDefForCompare(itemB);
    if (
      na.id !== nb.id ||
      na.label !== nb.label ||
      na.kind !== nb.kind ||
      na.icon !== nb.icon ||
      na.rarity !== nb.rarity ||
      na.combineGroup !== nb.combineGroup ||
      na.denomLabel !== nb.denomLabel ||
      na.numerLabel !== nb.numerLabel ||
      na.showPerGame !== nb.showPerGame ||
      na.referenceText !== nb.referenceText
    ) {
      return false;
    }
  }
  return true;
}

/**
 * マイリスト機種に対応する共通カタログエントリを検索する
 * 1) catalogId 一致を最優先
 * 2) 機種名の正規化キー一致（カタログの正式名または略称）
 */
export function findMatchingCatalogEntry(
  machine: Pick<MachinePreset, 'catalogId' | 'name'>,
  catalogMachines: readonly CatalogMachineEntry[]
): CatalogMachineEntry | null {
  if (machine.catalogId) {
    const byId = catalogMachines.find((c) => c.catalogId === machine.catalogId);
    if (byId) return byId;
  }
  const key = normalizeCompareKey(machine.name);
  if (!key) return null;
  const byName = catalogMachines.find((c) => normalizeCompareKey(c.name) === key);
  if (byName) return byName;
  const byAlias = catalogMachines.find((c) =>
    c.aliases.some((alias) => normalizeCompareKey(alias) === key)
  );
  return byAlias ?? null;
}

/**
 * マイリスト機種と共通カタログエントリの差分を抽出する
 */
export function diffMachineWithCatalogEntry(
  machine: Pick<MachinePreset, 'name' | 'category' | 'memo' | 'counterDefs'>,
  entry: CatalogMachineEntry
): { changes: CatalogDiffKind[]; summaryLabels: string[] } {
  const changes: CatalogDiffKind[] = [];
  const summaryLabels: string[] = [];

  if (machine.name.trim() !== entry.name.trim()) {
    changes.push('name');
    summaryLabels.push('機種名');
  }

  const prevCat = machine.category ? normalizeMachineCategory(machine.category) : null;
  const nextCat = normalizeMachineCategory(entry.category);
  if (prevCat !== nextCat) {
    changes.push('category');
    summaryLabels.push('カテゴリー');
  }

  if ((machine.memo ?? '').trim() !== (entry.memo ?? '').trim()) {
    changes.push('memo');
    summaryLabels.push('解析メモ');
  }

  if (!areCounterDefsEqual(machine.counterDefs, entry.counterDefs)) {
    changes.push('counterDefs');
    const prevLen = machine.counterDefs?.length ?? 0;
    const nextLen = entry.counterDefs.length;
    if (prevLen !== nextLen) {
      summaryLabels.push(`判別項目 (${prevLen}→${nextLen}件)`);
    } else {
      summaryLabels.push('判別項目');
    }
  }

  return { changes, summaryLabels };
}

/**
 * マイリスト全機種と共通カタログを比較し、自動反映対象と要確認対象に分類する
 */
export function planCatalogSync(
  machines: readonly MachinePreset[],
  catalogMachines: readonly CatalogMachineEntry[]
): CatalogSyncPlan {
  const autoUpdate: CatalogSyncCandidate[] = [];
  const needsConfirm: CatalogSyncCandidate[] = [];
  let upToDateCount = 0;
  let unmatchedCount = 0;

  for (const machine of machines) {
    const entry = findMatchingCatalogEntry(machine, catalogMachines);
    if (!entry) {
      unmatchedCount += 1;
      continue;
    }

    const { changes, summaryLabels } = diffMachineWithCatalogEntry(machine, entry);
    if (changes.length === 0) {
      upToDateCount += 1;
      continue;
    }

    const needsConfirmation = machine.catalogCustomized !== false;
    const confirmationReason = needsConfirmation
      ? machine.catalogCustomized === true
        ? 'customized'
        : 'legacy'
      : null;

    const candidate: CatalogSyncCandidate = {
      machine,
      catalogEntry: entry,
      changes,
      needsConfirmation,
      confirmationReason,
      summaryLabels,
    };

    if (needsConfirmation) {
      needsConfirm.push(candidate);
    } else {
      autoUpdate.push(candidate);
    }
  }

  return {
    autoUpdate,
    needsConfirm,
    upToDateCount,
    unmatchedCount,
  };
}

export interface UnlinkedMachineGroup {
  key: string;
  displayName: string;
  machineNames: string[];
  preset: MachinePreset | null;
  sessionCount: number;
  latestDateKey: string | null;
  rankingItemCount: number;
}

/**
 * 機種名が共通カタログに未連携（自由記載）かどうかを判定する。
 * カタログ未読込時、および空欄・「機種名未登録」・精算ダミー等は false を返す。
 */
export function isMachineNameUnlinked(
  machineName: string | null | undefined,
  catalogMachines: readonly CatalogMachineEntry[],
  machinePreset?: Pick<MachinePreset, 'catalogId' | 'name'> | null
): boolean {
  if (catalogMachines.length === 0) return false;
  if (!isMachineNameSet(machineName)) return false;
  if (machinePreset && findMatchingCatalogEntry(machinePreset, catalogMachines)) {
    return false;
  }
  if (findMatchingCatalogEntry({ name: machineName ?? '' }, catalogMachines)) {
    return false;
  }
  return true;
}

/**
 * マイリスト機種・実戦記録・ランキングから、共通カタログに未連携の自由記載機種を抽出・集約する。
 * カタログ未読込時、および空欄・「機種名未登録」等は除外する。
 */
export function findUnlinkedMachines(params: {
  machines: readonly MachinePreset[];
  sessions: readonly SessionRecord[];
  rankings?: readonly MachineRankingList[];
  catalogMachines: readonly CatalogMachineEntry[];
}): UnlinkedMachineGroup[] {
  const { machines, sessions, rankings = [], catalogMachines } = params;
  if (catalogMachines.length === 0) return [];

  const presetById = new Map<string, MachinePreset>();
  const matchedPresetIds = new Set<string>();
  const groups = new Map<
    string,
    {
      displayName: string;
      machineNames: Set<string>;
      preset: MachinePreset | null;
      sessionCount: number;
      latestDateKey: string | null;
      rankingItemCount: number;
    }
  >();

  const getOrCreateGroup = (rawName: string) => {
    const trimmed = rawName.trim();
    const key = normalizeCompareKey(trimmed);
    let entry = groups.get(key);
    if (!entry) {
      entry = {
        displayName: trimmed,
        machineNames: new Set<string>(),
        preset: null,
        sessionCount: 0,
        latestDateKey: null,
        rankingItemCount: 0,
      };
      groups.set(key, entry);
    }
    entry.machineNames.add(trimmed);
    return entry;
  };

  for (const m of machines) {
    presetById.set(m.id, m);
    if (findMatchingCatalogEntry(m, catalogMachines)) {
      matchedPresetIds.add(m.id);
      continue;
    }
    if (!isMachineNameSet(m.name)) continue;
    const g = getOrCreateGroup(m.name);
    if (!g.preset) {
      g.preset = m;
      g.displayName = m.name.trim();
    }
  }

  for (const s of sessions) {
    if (s.machineId && matchedPresetIds.has(s.machineId)) continue;
    if (!isMachineNameSet(s.machineName)) continue;
    const linkedPreset = s.machineId ? presetById.get(s.machineId) ?? null : null;
    if (linkedPreset && findMatchingCatalogEntry(linkedPreset, catalogMachines)) {
      continue;
    }
    if (findMatchingCatalogEntry({ name: s.machineName }, catalogMachines)) {
      continue;
    }
    const g = getOrCreateGroup(linkedPreset?.name ?? s.machineName);
    g.machineNames.add(s.machineName.trim());
    g.sessionCount += 1;
    if (!g.latestDateKey || s.dateKey > g.latestDateKey) {
      g.latestDateKey = s.dateKey;
    }
  }

  for (const rk of rankings) {
    for (const item of rk.items) {
      if (item.machineId && matchedPresetIds.has(item.machineId)) continue;
      if (item.catalogId && catalogMachines.some((c) => c.catalogId === item.catalogId)) {
        continue;
      }
      if (!isMachineNameSet(item.machineName)) continue;
      const linkedPreset = item.machineId ? presetById.get(item.machineId) ?? null : null;
      if (linkedPreset && findMatchingCatalogEntry(linkedPreset, catalogMachines)) {
        continue;
      }
      if (findMatchingCatalogEntry({ name: item.machineName }, catalogMachines)) {
        continue;
      }
      const g = getOrCreateGroup(linkedPreset?.name ?? item.machineName);
      g.machineNames.add(item.machineName.trim());
      g.rankingItemCount += 1;
    }
  }

  return Array.from(groups.entries())
    .map(([key, g]) => ({
      key,
      displayName: g.displayName,
      machineNames: Array.from(g.machineNames),
      preset: g.preset,
      sessionCount: g.sessionCount,
      latestDateKey: g.latestDateKey,
      rankingItemCount: g.rankingItemCount,
    }))
    .sort((a, b) => {
      const presetDiff = Number(Boolean(b.preset)) - Number(Boolean(a.preset));
      if (presetDiff !== 0) return presetDiff;
      if (b.sessionCount !== a.sessionCount) return b.sessionCount - a.sessionCount;
      const dateA = a.latestDateKey ?? '';
      const dateB = b.latestDateKey ?? '';
      if (dateA !== dateB) return dateB.localeCompare(dateA);
      return a.displayName.localeCompare(b.displayName, 'ja');
    });
}
