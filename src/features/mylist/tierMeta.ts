import type { MachineRankingList, MachineTierRank } from '../../db/types';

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
    label: 'S',
    desc: '神台・最推し',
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
    label: 'A',
    desc: '主力・好き',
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
    label: 'B',
    desc: 'よく打つ',
    badgeStyle: {
      background: 'linear-gradient(135deg, #059669 0%, #34d399 100%)',
      color: '#ffffff',
    },
    stripeStyle: {
      background: '#10b981',
    },
  },
  C: {
    id: 'C',
    label: 'C',
    desc: '気分で打つ',
    badgeStyle: {
      background: 'linear-gradient(135deg, #0284c7 0%, #38bdf8 100%)',
      color: '#ffffff',
    },
    stripeStyle: {
      background: '#0ea5e9',
    },
  },
};

export const TIER_META_LIST: readonly TierMeta[] = [
  TIER_META_BY_RANK.S,
  TIER_META_BY_RANK.A,
  TIER_META_BY_RANK.B,
  TIER_META_BY_RANK.C,
];

export function buildMachineTierMap(
  rankings: readonly MachineRankingList[],
  normalizeKey: (value: string) => string
): Map<string, MachineTierRank> {
  const map = new Map<string, MachineTierRank>();
  for (const r of rankings) {
    if (r.era !== 'tier') continue;
    for (const item of r.items) {
      if (!item.tier) continue;
      if (item.catalogId) map.set(item.catalogId, item.tier);
      if (item.machineId) map.set(item.machineId, item.tier);
      const nameKey = normalizeKey(item.machineName);
      if (nameKey) map.set(nameKey, item.tier);
    }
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
