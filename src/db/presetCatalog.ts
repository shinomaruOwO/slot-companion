import { normalizeSearchKey } from './normalize';
import type { CounterIconId, CounterRarity, MachineCategory, MachineCounterDef } from './types';

export type CatalogMachineGroup = 'smart' | 'medal' | 'pachinko';

export type SmartSlotCatalogCategory = 'smart-at' | 'smart-bt' | 'smart-a-art';
export type MedalSlotCatalogCategory = 'juggler' | 'medal-normal' | 'medal-at';
export type PachinkoCatalogCategory = 'pachinko-middle' | 'pachinko-light' | 'pachinko-ama';
export type CanonicalMachineCategory =
  | SmartSlotCatalogCategory
  | MedalSlotCatalogCategory
  | PachinkoCatalogCategory;
export type CatalogMachineCategory = MachineCategory;

export type CatalogEraFilter = 'all' | 'new' | '2026' | '2025' | '2024' | '2023-old';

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
  if (year >= 2026) return '2026';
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

    machines.push({
      catalogId,
      category,
      name,
      aliases,
      ...(maker ? { maker } : {}),
      ...(rawReleaseMonth ? { releaseMonth: rawReleaseMonth } : {}),
      ...(tags.length > 0 ? { tags } : {}),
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

export async function fetchMachineCatalog(forceReload = false): Promise<MachineCatalogPayload> {
  if (cachedCatalog && !forceReload) {
    return cachedCatalog;
  }

  const base =
    typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const url = `${normalizedBase}presets/machines.json`;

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
