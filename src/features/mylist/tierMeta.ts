import type { MachinePreset, MachineTierRank } from '../../db/types';

export interface TierMeta {
  id: MachineTierRank;
  label: string;
  desc: string;
  badgeStyle: {
    background: string;
    color: string;
    textShadow?: string;
  };
  stripeStyle: {
    background: string;
  };
}

export const TIER_META_BY_RANK: Readonly<Record<MachineTierRank, TierMeta>> = {
  S: {
    id: 'S',
    label: '神台',
    desc: '最推し・別格',
    badgeStyle: {
      background:
        'linear-gradient(135deg, #fb7185 0%, #fbbf24 28%, #34d399 55%, #38bdf8 78%, #a78bfa 100%)',
      color: '#ffffff',
      textShadow: '0 1px 2px rgba(0, 0, 0, 0.48)',
    },
    stripeStyle: {
      background:
        'linear-gradient(180deg, #fb7185 0%, #fbbf24 28%, #34d399 56%, #38bdf8 80%, #a78bfa 100%)',
    },
  },
  A: {
    id: 'A',
    label: '良台',
    desc: '主力・お気に入り',
    badgeStyle: {
      background: 'linear-gradient(135deg, #dc2626 0%, #f87171 100%)',
      color: '#ffffff',
    },
    stripeStyle: {
      background: '#ef4444',
    },
  },
  B: {
    id: 'B',
    label: '定番',
    desc: 'よく打つ台',
    badgeStyle: {
      background: 'linear-gradient(135deg, #059669 0%, #34d399 100%)',
      color: '#ffffff',
    },
    stripeStyle: {
      background: '#10b981',
    },
  },
};

export const TIER_META_LIST: readonly TierMeta[] = [
  TIER_META_BY_RANK.S,
  TIER_META_BY_RANK.A,
  TIER_META_BY_RANK.B,
];

export function buildMachineTierMapFromMachines(
  machines: readonly MachinePreset[],
  normalizeKey: (value: string) => string
): Map<string, MachineTierRank> {
  const map = new Map<string, MachineTierRank>();
  for (const m of machines) {
    if (!m.tier) continue;
    if (m.catalogId) map.set(m.catalogId, m.tier);
    map.set(m.id, m.tier);
    const nameKey = normalizeKey(m.name);
    if (nameKey) map.set(nameKey, m.tier);
  }
  return map;
}

export function resolveMachineTier(
  tierMap: ReadonlyMap<string, MachineTierRank> | undefined,
  params: {
    catalogId?: string | null;
    machineId?: string | null;
    machineName?: string | null;
    key?: string | null;
  },
  normalizeKey: (value: string) => string
): MachineTierRank | undefined {
  if (!tierMap || tierMap.size === 0) return undefined;
  if (params.catalogId) {
    const byCat = tierMap.get(params.catalogId);
    if (byCat) return byCat;
  }
  if (params.machineId) {
    const byId = tierMap.get(params.machineId);
    if (byId) return byId;
  }
  if (params.key) {
    const byKey = tierMap.get(params.key);
    if (byKey) return byKey;
  }
  if (params.machineName) {
    const nameKey = normalizeKey(params.machineName);
    if (nameKey) return tierMap.get(nameKey);
  }
  return undefined;
}
