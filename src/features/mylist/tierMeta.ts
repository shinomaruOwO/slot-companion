import type { MachineTierRank } from '../../db/types';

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
