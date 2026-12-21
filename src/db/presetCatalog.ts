import { normalizeCompareKey, normalizeSearchKey } from './normalize';
import { STORAGE_KEYS } from './storageKeys';
import type {
  CounterIconId,
  CounterRarity,
  MachineCategory,
  MachineCounterDef,
  MachineInfoUrls,
  MachinePreset,
  MachineQuickSpec,
  MachineQuickSpecAimPoint,
  MachineQuickSpecHintGroup,
  MachineQuickSpecHintItem,
  MachineQuickSpecHintTier,
  MachineQuickSpecSection,
  MachineSettingSpecRow,
} from './types';

export type CatalogMachineGroup = 'smart' | 'medal' | 'pachinko';

export type SmartSlotCatalogCategory = 'smart-at' | 'smart-bt' | 'smart-a-art';
export type MedalSlotCatalogCategory = 'juggler' | 'medal-normal' | 'medal-at';
export type PachinkoCatalogCategory = 'pachinko-middle' | 'pachinko-light' | 'pachinko-ama';
export type CanonicalMachineCategory =
  | SmartSlotCatalogCategory
  | MedalSlotCatalogCategory
  | PachinkoCatalogCategory;
export type CatalogMachineCategory = MachineCategory;

export type CatalogEraFilter = 'all' | 'new' | '2027' | '2026' | '2025' | '2024' | '2023-old';

export const CATALOG_GROUP_OPTIONS: readonly { id: 'all' | CatalogMachineGroup; label: string }[] =
  [
    { id: 'all', label: 'すべて' },
    { id: 'smart', label: 'スマスロ' },
    { id: 'medal', label: 'メダル機' },
    { id: 'pachinko', label: 'パチンコ' },
  ] as const;

export const CATALOG_SUBCATEGORY_OPTIONS: Record<
  CatalogMachineGroup,
  readonly { id: 'all' | CanonicalMachineCategory; label: string }[]
> = {
  smart: [
    { id: 'all', label: 'すべて' },
    { id: 'smart-at', label: 'AT' },
    { id: 'smart-bt', label: 'BT' },
    { id: 'smart-a-art', label: 'A+ART・介入' },
  ],
  medal: [
    { id: 'all', label: 'すべて' },
    { id: 'juggler', label: 'ジャグラー' },
    { id: 'medal-normal', label: 'Aタイプ・介入' },
    { id: 'medal-at', label: 'メダルAT' },
  ],
  pachinko: [
    { id: 'all', label: 'すべて' },
    { id: 'pachinko-middle', label: 'ミドル・LT' },
    { id: 'pachinko-light', label: 'ライトミドル' },
    { id: 'pachinko-ama', label: '甘デジ・遊パチ' },
  ],
} as const;

export const CATALOG_ERA_OPTIONS: readonly { id: CatalogEraFilter; label: string }[] = [
  { id: 'all', label: '全年代' },
  { id: 'new', label: '新台' },
  { id: '2027', label: '2027年' },
  { id: '2026', label: '2026年' },
  { id: '2025', label: '2025年' },
  { id: '2024', label: '2024年' },
  { id: '2023-old', label: '2023年以前' },
] as const;

export const NEW_MACHINE_WINDOW_MONTHS = 3;

const VALID_CANONICAL_CATEGORIES = new Set<CanonicalMachineCategory>([
  'smart-at',
  'smart-bt',
  'smart-a-art',
  'juggler',
  'medal-normal',
  'medal-at',
  'pachinko-middle',
  'pachinko-light',
  'pachinko-ama',
]);

const CATEGORY_LABELS: Record<CanonicalMachineCategory, string> = {
  'smart-at': 'スマスロ AT',
  'smart-bt': 'スマスロ BT',
  'smart-a-art': 'スマスロ A+ART・介入',
  juggler: 'ジャグラー',
  'medal-normal': 'メダル Aタイプ・介入',
  'medal-at': 'メダルAT',
  'pachinko-middle': 'ミドル・LT',
  'pachinko-light': 'ライトミドル',
  'pachinko-ama': '甘デジ・遊パチ',
};

/** 旧カテゴリーIDを現行の正規カテゴリーへマップする */
export function normalizeMachineCategory(
  category: string | undefined | null
): CanonicalMachineCategory {
  if (!category) return 'smart-at';
  if (category === 'smart-slot') return 'smart-at';
  if (category === 'normal') return 'medal-normal';
  if (VALID_CANONICAL_CATEGORIES.has(category as CanonicalMachineCategory)) {
    return category as CanonicalMachineCategory;
  }
  return 'smart-at';
}

export function getCatalogCategoryGroup(category: CatalogMachineCategory): CatalogMachineGroup {
  const normalized = normalizeMachineCategory(category);
  if (normalized.startsWith('pachinko-')) return 'pachinko';
  if (normalized.startsWith('smart-')) return 'smart';
  return 'medal';
}

export function getCatalogCategoryLabel(category: CatalogMachineCategory): string {
  const normalized = normalizeMachineCategory(category);
  return CATEGORY_LABELS[normalized] ?? 'スマスロ AT';
}

export function getCatalogGroupLabel(group: CatalogMachineGroup): string {
  switch (group) {
    case 'smart':
      return 'スマスロ';
    case 'medal':
      return 'メダル機';
    case 'pachinko':
      return 'パチンコ';
  }
}

/** 導入月（YYYY-MM）が基準日から直近Nヶ月以内（当月含む・先行導入含む）かを判定 */
export function isRecentNewMachine(
  releaseMonth: string | undefined,
  referenceDate: Date = new Date(),
  windowMonths: number = NEW_MACHINE_WINDOW_MONTHS
): boolean {
  if (!releaseMonth || !/^\d{4}-(0[1-9]|1[0-2])$/.test(releaseMonth)) return false;
  const [yStr, mStr] = releaseMonth.split('-');
  const releaseIndex = Number(yStr) * 12 + (Number(mStr) - 1);
  const refIndex = referenceDate.getFullYear() * 12 + referenceDate.getMonth();
  const diffMonths = refIndex - releaseIndex;
  return diffMonths < windowMonths;
}

export function getCatalogReleaseEra(releaseMonth: string | undefined): Exclude<CatalogEraFilter, 'all' | 'new'> {
  if (!releaseMonth || !/^\d{4}-(0[1-9]|1[0-2])$/.test(releaseMonth)) return '2023-old';
  const year = Number(releaseMonth.slice(0, 4));
  if (year >= 2027) return '2027';
  if (year === 2026) return '2026';
  if (year === 2025) return '2025';
  if (year === 2024) return '2024';
  return '2023-old';
}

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

export interface CatalogAnnouncementMachine {
  catalogId: string;
  name: string;
  category: CanonicalMachineCategory;
  maker?: string;
  releaseMonth?: string;
}

export interface CatalogAnnouncement {
  id: string;
  date: string;
  addedCount: number;
  machines: CatalogAnnouncementMachine[];
}

export type NewsletterCategory = 'new_machine' | 'analysis' | 'topic';

export interface NewsletterItem {
  headline: string;
  detail: string;
  catalogId?: string;
  /** 記事本文の追加段落（任意） */
  paragraphs?: string[];
  /** 記事内の表（任意） */
  table?: NewsletterTable;
  /** 元記事などの参照リンク（任意・http/https のみ） */
  sourceUrl?: string;
  sourceLabel?: string;
}

export interface NewsletterTable {
  caption?: string;
  headers: string[];
  rows: string[][];
}

export interface NewsletterSection {
  category: NewsletterCategory;
  title: string;
  items: NewsletterItem[];
}

export interface NewsletterIssue {
  id: string;
  date: string;
  title: string;
  summary: string;
  sections: NewsletterSection[];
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

const FETCH_TIMEOUT_MS = 10000;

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

export function filterCatalogMachines(
  machines: readonly CatalogMachineEntry[],
  query: string,
  group: 'all' | CatalogMachineGroup = 'all',
  category: 'all' | CatalogMachineCategory = 'all',
  era: CatalogEraFilter = 'all',
  maker: string = 'all',
  referenceDate: Date = new Date()
): CatalogMachineEntry[] {
  const qKey = normalizeSearchKey(query.trim());
  const normalizedTargetCategory =
    category === 'all' ? 'all' : normalizeMachineCategory(category);
  return machines.filter((m) => {
    if (group !== 'all' && getCatalogCategoryGroup(m.category) !== group) return false;
    if (
      normalizedTargetCategory !== 'all' &&
      normalizeMachineCategory(m.category) !== normalizedTargetCategory
    ) {
      return false;
    }
    if (era === 'new') {
      if (!isRecentNewMachine(m.releaseMonth, referenceDate)) return false;
    } else if (era !== 'all') {
      if (getCatalogReleaseEra(m.releaseMonth) !== era) return false;
    }
    if (maker !== 'all' && (m.maker ?? 'その他') !== maker) return false;
    if (!qKey) return true;
    if (normalizeSearchKey(m.name).includes(qKey)) return true;
    if (m.maker && normalizeSearchKey(m.maker).includes(qKey)) return true;
    if (m.aliases.some((alias) => normalizeSearchKey(alias).includes(qKey))) return true;
    return (m.tags ?? []).some((tag) => normalizeSearchKey(tag).includes(qKey));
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

export async function fetchMachineCatalog(forceReload = false): Promise<MachineCatalogPayload> {
  if (cachedCatalog && !forceReload) {
    return cachedCatalog;
  }

  const base =
    typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const url = forceReload
    ? `${normalizedBase}presets/machines.json?t=${Date.now()}`
    : `${normalizedBase}presets/machines.json`;

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      cache: forceReload ? 'no-cache' : 'default',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`カタログの読み込みに失敗しました（HTTP ${res.status}）`);
    }
    const json: unknown = await res.json();
    const validated = validateMachineCatalog(json);
    cachedCatalog = validated;
    return validated;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('カタログの読み込みがタイムアウトしました');
    }
    throw err instanceof Error ? err : new Error('カタログの読み込みに失敗しました');
  } finally {
    globalThis.clearTimeout(timer);
  }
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

export function sanitizeCatalogAnnouncements(raw: unknown): CatalogAnnouncement[] {
  if (!Array.isArray(raw)) return [];
  const list: CatalogAnnouncement[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const date = typeof obj.date === 'string' ? obj.date.trim() : '';
    if (!id || !date) continue;

    const machines: CatalogAnnouncementMachine[] = [];
    if (Array.isArray(obj.machines)) {
      for (const m of obj.machines) {
        if (!m || typeof m !== 'object' || Array.isArray(m)) continue;
        const mo = m as Record<string, unknown>;
        const name = typeof mo.name === 'string' ? mo.name.trim() : '';
        if (!name) continue;
        machines.push({
          catalogId: typeof mo.catalogId === 'string' ? mo.catalogId.trim() : '',
          name,
          category: normalizeMachineCategory(typeof mo.category === 'string' ? mo.category : ''),
          ...(typeof mo.maker === 'string' && mo.maker.trim() ? { maker: mo.maker.trim() } : {}),
          ...(typeof mo.releaseMonth === 'string' && mo.releaseMonth.trim()
            ? { releaseMonth: mo.releaseMonth.trim() }
            : {}),
        });
      }
    }

    const addedCount =
      typeof obj.addedCount === 'number' && obj.addedCount > 0 ? obj.addedCount : machines.length;
    if (addedCount <= 0) continue;

    list.push({ id, date, addedCount, machines });
  }
  return list;
}

export async function fetchCatalogAnnouncements(): Promise<CatalogAnnouncement[]> {
  const base =
    typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const url = `${normalizedBase}presets/index.json?t=${Date.now()}`;

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      cache: 'no-cache',
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const json: unknown = await res.json();
    if (!json || typeof json !== 'object' || Array.isArray(json)) return [];
    return sanitizeCatalogAnnouncements((json as Record<string, unknown>).announcements);
  } catch {
    return [];
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export function getLastSeenCatalogAnnouncementId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.LAST_SEEN_CATALOG_ANNOUNCEMENT_ID);
  } catch {
    return null;
  }
}

export function markCatalogAnnouncementSeen(id: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.LAST_SEEN_CATALOG_ANNOUNCEMENT_ID, id);
  } catch {
    // 無視
  }
}

export function hasUnreadCatalogAnnouncement(announcements: readonly CatalogAnnouncement[]): boolean {
  const latest = announcements[0];
  if (!latest) return false;
  return getLastSeenCatalogAnnouncementId() !== latest.id;
}

export function sanitizeNewsletters(raw: unknown): NewsletterIssue[] {
  if (!Array.isArray(raw)) return [];
  const validCategories = new Set<NewsletterCategory>(['new_machine', 'analysis', 'topic']);
  const issues: NewsletterIssue[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const date = typeof obj.date === 'string' ? obj.date.trim() : '';
    const title = typeof obj.title === 'string' ? obj.title.trim() : '';
    const summary = typeof obj.summary === 'string' ? obj.summary.trim() : '';
    if (!id || !date || !title) continue;

    const sections: NewsletterSection[] = [];
    if (Array.isArray(obj.sections)) {
      for (const sec of obj.sections) {
        if (!sec || typeof sec !== 'object' || Array.isArray(sec)) continue;
        const so = sec as Record<string, unknown>;
        const secTitle = typeof so.title === 'string' ? so.title.trim() : '';
        const rawCat = typeof so.category === 'string' ? so.category.trim() : 'topic';
        const category = validCategories.has(rawCat as NewsletterCategory)
          ? (rawCat as NewsletterCategory)
          : 'topic';
        if (!secTitle || !Array.isArray(so.items)) continue;
        const items: NewsletterItem[] = [];
        for (const it of so.items) {
          if (!it || typeof it !== 'object' || Array.isArray(it)) continue;
          const io = it as Record<string, unknown>;
          const headline = typeof io.headline === 'string' ? io.headline.trim() : '';
          const detail = typeof io.detail === 'string' ? io.detail.trim() : '';
          if (!headline || !detail) continue;
          const catalogId =
            typeof io.catalogId === 'string' && io.catalogId.trim()
              ? io.catalogId.trim()
              : undefined;
          const paragraphs = Array.isArray(io.paragraphs)
            ? io.paragraphs
                .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
                .map((p) => p.trim())
            : [];
          let table: NewsletterTable | undefined;
          if (io.table && typeof io.table === 'object' && !Array.isArray(io.table)) {
            const t = io.table as Record<string, unknown>;
            const headers = Array.isArray(t.headers)
              ? t.headers.filter((h): h is string => typeof h === 'string')
              : [];
            const rows = Array.isArray(t.rows)
              ? t.rows
                  .filter((r): r is unknown[] => Array.isArray(r))
                  .map((r) => r.map((c) => (typeof c === 'string' ? c : String(c ?? ''))))
              : [];
            if (headers.length > 0 && rows.length > 0) {
              const caption =
                typeof t.caption === 'string' && t.caption.trim() ? t.caption.trim() : undefined;
              table = { headers, rows, ...(caption ? { caption } : {}) };
            }
          }
          const sourceUrl =
            typeof io.sourceUrl === 'string' && /^https?:\/\//i.test(io.sourceUrl.trim())
              ? io.sourceUrl.trim()
              : undefined;
          const sourceLabel =
            typeof io.sourceLabel === 'string' && io.sourceLabel.trim()
              ? io.sourceLabel.trim()
              : undefined;
          items.push({
            headline,
            detail,
            ...(catalogId ? { catalogId } : {}),
            ...(paragraphs.length > 0 ? { paragraphs } : {}),
            ...(table ? { table } : {}),
            ...(sourceUrl ? { sourceUrl, ...(sourceLabel ? { sourceLabel } : {}) } : {}),
          });
        }
        if (items.length > 0) {
          sections.push({ category, title: secTitle, items });
        }
      }
    }
    issues.push({ id, date, title, summary, sections });
  }
  return issues;
}

export async function fetchNewsletters(): Promise<NewsletterIssue[]> {
  const base =
    typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const url = `${normalizedBase}presets/news.json?t=${Date.now()}`;

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      cache: 'no-cache',
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const json: unknown = await res.json();
    if (!json || typeof json !== 'object' || Array.isArray(json)) return [];
    return sanitizeNewsletters((json as Record<string, unknown>).issues);
  } catch {
    return [];
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export function getLastSeenNewsletterId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.LAST_SEEN_NEWSLETTER_ID);
  } catch {
    return null;
  }
}

export function markNewsletterSeen(id: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.LAST_SEEN_NEWSLETTER_ID, id);
  } catch {
    // 無視
  }
}

export function hasUnreadNewsletter(issues: readonly NewsletterIssue[]): boolean {
  const latest = issues[0];
  if (!latest) return false;
  return getLastSeenNewsletterId() !== latest.id;
}
