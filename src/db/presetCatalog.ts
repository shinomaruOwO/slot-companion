import { normalizeCompareKey } from './normalize';
import type { CounterIconId, CounterRarity, MachineCategory, MachineCounterDef } from './types';

export type CatalogMachineGroup = 'slot' | 'pachinko';

export type SlotCatalogCategory = 'smart-slot' | 'juggler' | 'normal' | 'medal-at';
export type PachinkoCatalogCategory = 'pachinko-middle' | 'pachinko-light' | 'pachinko-ama';
export type CatalogMachineCategory = MachineCategory;

export const CATALOG_GROUP_OPTIONS: readonly { id: 'all' | CatalogMachineGroup; label: string }[] =
  [
    { id: 'all', label: 'すべて' },
    { id: 'slot', label: 'スロット' },
    { id: 'pachinko', label: 'パチンコ' },
  ] as const;

export const CATALOG_SUBCATEGORY_OPTIONS: Record<
  CatalogMachineGroup,
  readonly { id: 'all' | CatalogMachineCategory; label: string }[]
> = {
  slot: [
    { id: 'all', label: 'すべて' },
    { id: 'smart-slot', label: 'スマスロ' },
    { id: 'juggler', label: 'ジャグラー' },
    { id: 'normal', label: 'Aタイプ・BT' },
    { id: 'medal-at', label: 'メダルAT' },
  ],
  pachinko: [
    { id: 'all', label: 'すべて' },
    { id: 'pachinko-middle', label: 'ミドル・LT' },
    { id: 'pachinko-light', label: 'ライトミドル' },
    { id: 'pachinko-ama', label: '甘デジ・遊パチ' },
  ],
} as const;

const VALID_CATEGORIES = new Set<CatalogMachineCategory>([
  'smart-slot',
  'juggler',
  'normal',
  'medal-at',
  'pachinko-middle',
  'pachinko-light',
  'pachinko-ama',
]);

const CATEGORY_LABELS: Record<CatalogMachineCategory, string> = {
  'smart-slot': 'スマスロ',
  juggler: 'ジャグラー',
  normal: 'Aタイプ・BT',
  'medal-at': 'メダルAT',
  'pachinko-middle': 'ミドル・LT',
  'pachinko-light': 'ライトミドル',
  'pachinko-ama': '甘デジ・遊パチ',
};

export function getCatalogCategoryGroup(category: CatalogMachineCategory): CatalogMachineGroup {
  return category.startsWith('pachinko-') ? 'pachinko' : 'slot';
}

export function getCatalogCategoryLabel(category: CatalogMachineCategory): string {
  return CATEGORY_LABELS[category] ?? 'スマスロ';
}

export interface CatalogMachineEntry {
  catalogId: string;
  category: CatalogMachineCategory;
  name: string;
  aliases: string[];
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
  'star',
  'trophy',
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
    const category: CatalogMachineCategory = VALID_CATEGORIES.has(
      rawCategory as CatalogMachineCategory
    )
      ? (rawCategory as CatalogMachineCategory)
      : 'smart-slot';
    const aliases = Array.isArray(m.aliases)
      ? m.aliases.filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
      : [];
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

export function filterCatalogMachines(
  machines: readonly CatalogMachineEntry[],
  query: string,
  group: 'all' | CatalogMachineGroup = 'all',
  category: 'all' | CatalogMachineCategory = 'all'
): CatalogMachineEntry[] {
  const qKey = normalizeCompareKey(query.trim());
  return machines.filter((m) => {
    if (group !== 'all' && getCatalogCategoryGroup(m.category) !== group) return false;
    if (category !== 'all' && m.category !== category) return false;
    if (!qKey) return true;
    if (normalizeCompareKey(m.name).includes(qKey)) return true;
    if (m.aliases.some((alias) => normalizeCompareKey(alias).includes(qKey))) return true;
    return (m.tags ?? []).some((tag) => normalizeCompareKey(tag).includes(qKey));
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
