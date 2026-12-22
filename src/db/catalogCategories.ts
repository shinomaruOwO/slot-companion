import type { MachineCategory } from './types';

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

export function getCatalogReleaseEra(
  releaseMonth: string | undefined
): Exclude<CatalogEraFilter, 'all' | 'new'> {
  if (!releaseMonth || !/^\d{4}-(0[1-9]|1[0-2])$/.test(releaseMonth)) return '2023-old';
  const year = Number(releaseMonth.slice(0, 4));
  if (year >= 2027) return '2027';
  if (year === 2026) return '2026';
  if (year === 2025) return '2025';
  if (year === 2024) return '2024';
  return '2023-old';
}
