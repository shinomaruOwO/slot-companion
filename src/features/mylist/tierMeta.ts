import type { MachineTierRank } from '../../db/types';

export interface TierMeta {
  id: MachineTierRank;
  label: string;
  desc: string;
  badgeStyle: {
    background: string;
    color: string;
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
      background: 'linear-gradient(135deg, #f59e0b 0%, #fbbf24 55%, #fde68a 100%)',
      color: '#1f1600',
    },
    stripeStyle: {
      background: 'linear-gradient(180deg, #f59e0b, #fbbf24)',
    },
  },
  A: {
    id: 'A',
    label: 'A',
    desc: '主力・好き',
    badgeStyle: {
      background: 'linear-gradient(135deg, #e11d48 0%, #fb7185 100%)',
      color: '#ffffff',
    },
    stripeStyle: {
      background: '#e11d48',
    },
  },
  B: {
    id: 'B',
    label: 'B',
    desc: 'よく打つ',
    badgeStyle: {
      background: 'linear-gradient(135deg, #7c3aed 0%, #a78bfa 100%)',
      color: '#ffffff',
    },
    stripeStyle: {
      background: '#7c3aed',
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
      background: '#0284c7',
    },
  },
};

export const TIER_META_LIST: readonly TierMeta[] = [
  TIER_META_BY_RANK.S,
  TIER_META_BY_RANK.A,
  TIER_META_BY_RANK.B,
  TIER_META_BY_RANK.C,
];
