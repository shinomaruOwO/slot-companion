import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Check,
  Loader2,
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';
import { FavoriteStar } from '../../components/FavoriteStar';
import { createId, db } from '../../db/database';
import {
  createMachinePreset,
  MACHINE_RANKING_MAX_ITEMS,
  makeMachineRankingListId,
  saveMachineRankingList,
} from '../../db/repositories';
import { normalizeCompareKey, normalizeSearchKey } from '../../db/normalize';
import {
  fetchMachineCatalog,
  getCatalogCategoryGroup,
  getCatalogCategoryLabel,
  getCatalogReleaseEra,
  normalizeMachineCategory,
  type CatalogMachineEntry,
} from '../../db/presetCatalog';
import type {
  MachineCategory,
  MachinePreset,
  MachineRankingItem,
  RankingEraKey,
  RankingMediaKind,
} from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';
import { CompactSelect } from '../../components/CompactSelect';
import { AmountText } from '../../components/AmountText';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { RankingShareModal } from './RankingShareModal';
import type { RankingShareEntry } from './rankingShare';

interface MachineRankingViewProps {
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
  onSwipePrevTab?: () => void;
}

const MEDIA_OPTIONS: readonly { id: RankingMediaKind; label: string }[] = [
  { id: 'slot', label: 'スロット' },
  { id: 'pachinko', label: 'パチンコ' },
] as const;

const YEAR_ERA_OPTIONS: readonly {
  id: Exclude<RankingEraKey, 'all'>;
  label: string;
  shortLabel: string;
}[] = [
  { id: '2027', label: '2027年', shortLabel: '2027' },
  { id: '2026', label: '2026年', shortLabel: '2026' },
  { id: '2025', label: '2025年', shortLabel: '2025' },
  { id: '2024', label: '2024年', shortLabel: '2024' },
  { id: '2023-old', label: '2023年以前', shortLabel: '〜2023' },
] as const;

const ERA_OPTIONS: readonly { id: RankingEraKey; label: string; shortLabel: string }[] = [
  { id: 'all', label: '総合（殿堂入り）', shortLabel: '総合' },
  ...YEAR_ERA_OPTIONS,
] as const;

const COMMENT_CHIPS = [
  '演出が神',
  '出玉感◎',
  'BGM最高',
  'ゲーム性が面白い',
  '設定狙い向き',
  '甘い・遊びやすい',
  '思い出の1台',
] as const;

interface MachineStatSummary {
  count: number;
  wins: number;
  totalProfit: number;
}

interface PickerCandidate {
  key: string;
  name: string;
  catalogId?: string;
  machineId?: string;
  category?: MachineCategory;
  maker?: string;
  releaseMonth?: string;
  aliases: string[];
  tags: string[];
  fromPreset: boolean;
  catalogEntry?: CatalogMachineEntry;
}

function isMediaMatch(category: MachineCategory | undefined, mediaKind: RankingMediaKind): boolean {
  if (!category) return mediaKind === 'slot';
  const group = getCatalogCategoryGroup(category);
  return mediaKind === 'pachinko' ? group === 'pachinko' : group !== 'pachinko';
}

function RankMedallion({ rank }: { rank: number }) {
  if (rank === 1 || rank === 2 || rank === 3) {
    const idPrefix = `list-medal-${rank}`;
    const stops =
      rank === 1
        ? ['#FFF4B8', '#F6C945', '#CE8E17', '#8D5B07']
        : rank === 2
          ? ['#FFFFFF', '#DCE3EC', '#9BA6B6', '#646F7E']
          : ['#FCD5B5', '#D98A54', '#A15524', '#683010'];
    const ribbon =
      rank === 1 ? ['#C93B3B', '#9E2222'] : rank === 2 ? ['#3A5B8C', '#243D63'] : ['#8F4F24', '#633213'];
    const textColor = rank === 1 ? '#5E3803' : rank === 2 ? '#1F2937' : '#431C06';

    return (
      <svg
        viewBox="0 0 40 44"
        className="h-9 w-9 shrink-0 drop-shadow-xs"
        aria-label={`${rank}位メダル`}
      >
        <defs>
          <radialGradient id={idPrefix} cx="35%" cy="32%" r="68%">
            <stop offset="0%" stopColor={stops[0]} />
            <stop offset="38%" stopColor={stops[1]} />
            <stop offset="80%" stopColor={stops[2]} />
            <stop offset="100%" stopColor={stops[3]} />
          </radialGradient>
        </defs>
        <polygon points="10,1 18,1 21,14 13,14" fill={ribbon[0]} />
        <polygon points="22,1 30,1 27,14 19,14" fill={ribbon[1]} />
        <circle cx="20" cy="25" r="15" fill={`url(#${idPrefix})`} stroke={stops[0]} strokeWidth="1.2" />
        <circle cx="20" cy="25" r="11.6" fill="none" stroke={textColor} strokeOpacity="0.35" strokeWidth="1" />
        <text
          x="20"
          y="29.5"
          textAnchor="middle"
          fill={textColor}
          fontSize="14.5"
          fontWeight="800"
          className="font-num"
        >
          {rank}
        </text>
      </svg>
    );
  }
  return (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-hairline bg-obsidian font-num text-[12.5px] font-semibold text-pewter">
      {rank}
    </div>
  );
}

export function MachineRankingView({ onNotify, onSwipePrevTab }: MachineRankingViewProps) {
  const rankings = useLiveQuery(() => db.machineRankings.toArray(), []) ?? [];
  const machines = useLiveQuery(() => db.machines.toArray(), []) ?? [];
  const sessions = useLiveQuery(() => db.sessions.toArray(), []) ?? [];

  const favoriteLookup = useMemo(() => {
    const ids = new Set<string>();
    const catalogIds = new Set<string>();
    const names = new Set<string>();
    for (const m of machines) {
      if (!m.isFavorite) continue;
      ids.add(m.id);
      if (m.catalogId) catalogIds.add(m.catalogId);
      const key = normalizeCompareKey(m.name);
      if (key) names.add(key);
    }
    return { ids, catalogIds, names };
  }, [machines]);

  const [mediaKind, setMediaKind] = useState<RankingMediaKind>('slot');
  const [era, setEra] = useState<RankingEraKey>('all');
  const [lastYearEra, setLastYearEra] = useState<Exclude<RankingEraKey, 'all'>>('2026');

  const selectEra = (nextEra: RankingEraKey) => {
    setEra(nextEra);
    if (nextEra !== 'all') {
      setLastYearEra(nextEra);
    }
  };

  // 共有カタログ
  const [catalogItems, setCatalogItems] = useState<CatalogMachineEntry[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // 機種選択シート
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTargetIndex, setPickerTargetIndex] = useState<number | null>(null); // null=末尾追加, number=その枠を差替
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerAllEras, setPickerAllEras] = useState(false);
  const [pickerPlayedOnly, setPickerPlayedOnly] = useState(false);

  // コメント編集シート
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [addingPreset, setAddingPreset] = useState(false);

  // シェア・スクショモーダル
  const [shareOpen, setShareOpen] = useState(false);

  // 初回マウント時にカタログを静かにプリロード
  useEffect(() => {
    let active = true;
    setCatalogLoading(true);
    fetchMachineCatalog()
      .then((res) => {
        if (!active) return;
        setCatalogItems(res.machines);
        setCatalogError(null);
      })
      .catch((err) => {
        if (!active) return;
        setCatalogError(err instanceof Error ? err.message : 'カタログの読み込みに失敗しました');
      })
      .finally(() => {
        if (active) setCatalogLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const rankingMap = useMemo(() => {
    const map = new Map<string, MachineRankingItem[]>();
    for (const r of rankings) {
      map.set(r.id, r.items);
    }
    return map;
  }, [rankings]);

  const currentListId = makeMachineRankingListId(mediaKind, era);
  const currentItems = rankingMap.get(currentListId) ?? [];

  // 完了済み実戦から機種別の簡易成績を集計
  const statsByKey = useMemo(() => {
    const map = new Map<string, MachineStatSummary>();
    for (const s of sessions) {
      if (s.status !== 'completed') continue;
      const key = normalizeCompareKey(s.machineName);
      if (!key) continue;
      const profit = s.groupSettlement ? s.myRecovery - s.myInvestment : s.netProfit;
      const prev = map.get(key) ?? { count: 0, wins: 0, totalProfit: 0 };
      prev.count += 1;
      if (profit > 0) prev.wins += 1;
      prev.totalProfit += profit;
      map.set(key, prev);
    }
    return map;
  }, [sessions]);

  const presetByKey = useMemo(() => {
    const map = new Map<string, MachinePreset>();
    for (const m of machines) {
      const k = normalizeCompareKey(m.name);
      if (k) map.set(k, m);
    }
    return map;
  }, [machines]);

  const presetByCatalogId = useMemo(() => {
    const map = new Map<string, MachinePreset>();
    for (const m of machines) {
      if (m.catalogId) map.set(m.catalogId, m);
    }
    return map;
  }, [machines]);

  const catalogById = useMemo(() => {
    const map = new Map<string, CatalogMachineEntry>();
    for (const c of catalogItems) {
      map.set(c.catalogId, c);
    }
    return map;
  }, [catalogItems]);

  // 候補リスト（マイ機種 + 共有カタログを重複なく統合）
  const pickerCandidates = useMemo(() => {
    const map = new Map<string, PickerCandidate>();

    for (const c of catalogItems) {
      if (!isMediaMatch(c.category, mediaKind)) continue;
      const key = normalizeCompareKey(c.name);
      if (!key) continue;
      const matchedPreset = presetByCatalogId.get(c.catalogId) ?? presetByKey.get(key);
      map.set(key, {
        key,
        name: c.name,
        catalogId: c.catalogId,
        machineId: matchedPreset?.id,
        category: c.category,
        maker: c.maker,
        releaseMonth: c.releaseMonth,
        aliases: c.aliases,
        tags: c.tags ?? [],
        fromPreset: Boolean(matchedPreset),
        catalogEntry: c,
      });
    }

    for (const m of machines) {
      if (!isMediaMatch(m.category, mediaKind)) continue;
      const key = normalizeCompareKey(m.name);
      if (!key || map.has(key)) continue;
      const linkedCat = m.catalogId ? catalogById.get(m.catalogId) : undefined;
      map.set(key, {
        key,
        name: m.name,
        catalogId: m.catalogId,
        machineId: m.id,
        category: m.category,
        maker: linkedCat?.maker,
        releaseMonth: linkedCat?.releaseMonth,
        aliases: linkedCat?.aliases ?? [],
        tags: linkedCat?.tags ?? [],
        fromPreset: true,
        catalogEntry: linkedCat,
      });
    }

    const qKey = normalizeSearchKey(pickerQuery.trim());
    const list = Array.from(map.values()).filter((item) => {
      if (era !== 'all' && !pickerAllEras) {
        // マイ機種で導入月不明のものは、検索語があれば表示、なければ年代一致のみ
        if (item.releaseMonth) {
          if (getCatalogReleaseEra(item.releaseMonth) !== era) return false;
        } else if (!qKey) {
          return false;
        }
      }
      if (pickerPlayedOnly) {
        const stat = statsByKey.get(item.key);
        if (!stat || stat.count === 0) return false;
      }
      if (!qKey) return true;
      if (normalizeSearchKey(item.name).includes(qKey)) return true;
      if (item.maker && normalizeSearchKey(item.maker).includes(qKey)) return true;
      if (item.aliases.some((a) => normalizeSearchKey(a).includes(qKey))) return true;
      return item.tags.some((t) => normalizeSearchKey(t).includes(qKey));
    });

    // 実戦あり＆マイ機種を優先しつつ、新しい導入月順にソート
    list.sort((a, b) => {
      const aPlayed = statsByKey.get(a.key)?.count ?? 0;
      const bPlayed = statsByKey.get(b.key)?.count ?? 0;
      if (pickerPlayedOnly && aPlayed !== bPlayed) return bPlayed - aPlayed;
      if (a.fromPreset !== b.fromPreset) return a.fromPreset ? -1 : 1;
      const aMonth = a.releaseMonth ?? '';
      const bMonth = b.releaseMonth ?? '';
      if (aMonth !== bMonth) return bMonth.localeCompare(aMonth);
      return a.name.localeCompare(b.name, 'ja');
    });

    return list;
  }, [
    catalogItems,
    machines,
    mediaKind,
    era,
    pickerAllEras,
    pickerPlayedOnly,
    pickerQuery,
    presetByCatalogId,
    presetByKey,
    catalogById,
    statsByKey,
  ]);

  const currentRankIndexByKey = useMemo(() => {
    const map = new Map<string, number>();
    currentItems.forEach((item, idx) => {
      map.set(normalizeCompareKey(item.machineName), idx);
    });
    return map;
  }, [currentItems]);

  const openPickerForSlot = (replaceIndex: number | null) => {
    setPickerTargetIndex(replaceIndex);
    setPickerQuery('');
    setPickerAllEras(era === 'all');
    setPickerPlayedOnly(false);
    setPickerOpen(true);
    if (catalogItems.length === 0 && !catalogLoading) {
      setCatalogLoading(true);
      fetchMachineCatalog(true)
        .then((res) => {
          setCatalogItems(res.machines);
          setCatalogError(null);
        })
        .catch((err) => {
          setCatalogError(err instanceof Error ? err.message : 'カタログの読み込みに失敗しました');
        })
        .finally(() => setCatalogLoading(false));
    }
  };

  const handleSelectCandidate = async (candidate: {
    name: string;
    catalogId?: string;
    machineId?: string;
    category?: MachineCategory;
    maker?: string;
    releaseMonth?: string;
  }) => {
    const targetKey = normalizeCompareKey(candidate.name);
    const existingIdx = currentRankIndexByKey.get(targetKey);
    if (existingIdx !== undefined && existingIdx !== pickerTargetIndex) {
      onNotify(`「${candidate.name}」はすでに ${existingIdx + 1}位 に登録されています`, 'error');
      return;
    }

    const nextItems = [...currentItems];
    if (pickerTargetIndex !== null && pickerTargetIndex < nextItems.length) {
      const prev = nextItems[pickerTargetIndex];
      if (!prev) return;
      nextItems[pickerTargetIndex] = {
        id: prev.id,
        ...(candidate.catalogId ? { catalogId: candidate.catalogId } : {}),
        ...(candidate.machineId ? { machineId: candidate.machineId } : {}),
        machineName: candidate.name,
        ...(candidate.category ? { category: candidate.category } : {}),
        ...(candidate.maker ? { maker: candidate.maker } : {}),
        ...(candidate.releaseMonth ? { releaseMonth: candidate.releaseMonth } : {}),
        comment: prev.machineName === candidate.name ? prev.comment : '',
      };
      await saveMachineRankingList(mediaKind, era, nextItems);
      onNotify(`${pickerTargetIndex + 1}位を「${candidate.name}」に変更しました`);
    } else {
      if (nextItems.length >= MACHINE_RANKING_MAX_ITEMS) {
        onNotify('TOP5は最大5機種までです', 'error');
        return;
      }
      const rankNum = nextItems.length + 1;
      nextItems.push({
        id: createId(),
        ...(candidate.catalogId ? { catalogId: candidate.catalogId } : {}),
        ...(candidate.machineId ? { machineId: candidate.machineId } : {}),
        machineName: candidate.name,
        ...(candidate.category ? { category: candidate.category } : {}),
        ...(candidate.maker ? { maker: candidate.maker } : {}),
        ...(candidate.releaseMonth ? { releaseMonth: candidate.releaseMonth } : {}),
        comment: '',
      });
      await saveMachineRankingList(mediaKind, era, nextItems);
      onNotify(`${rankNum}位に「${candidate.name}」を登録しました`);
    }
    setPickerOpen(false);
  };

  const handleMoveItem = async (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= currentItems.length) return;
    const next = [...currentItems];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(nextIdx, 0, moved);
    await saveMachineRankingList(mediaKind, era, next);
  };

  const [confirmRemoveIdx, setConfirmRemoveIdx] = useState<number | null>(null);

  const handleRemoveItem = async (index: number) => {
    const target = currentItems[index];
    if (!target) return;
    const next = currentItems.filter((_, i) => i !== index);
    await saveMachineRankingList(mediaKind, era, next);
    if (editingIndex === index) {
      setEditingIndex(null);
    }
    setConfirmRemoveIdx(null);
    onNotify(`「${target.machineName}」をランキングから外しました`);
  };

  const openEditComment = (index: number) => {
    const item = currentItems[index];
    if (!item) return;
    setEditingIndex(index);
    setCommentDraft(item.comment);
  };

  const handleSaveComment = async () => {
    if (editingIndex === null) return;
    const next = currentItems.map((item, idx) =>
      idx === editingIndex ? { ...item, comment: commentDraft.trim() } : item
    );
    await saveMachineRankingList(mediaKind, era, next);
    setEditingIndex(null);
    onNotify('コメントを保存しました');
  };

  const handleAppendCommentChip = (chip: string) => {
    setCommentDraft((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return chip;
      if (trimmed.includes(chip)) return prev;
      return `${trimmed} / ${chip}`;
    });
  };

  const handleAddToMyPreset = async (item: MachineRankingItem) => {
    setAddingPreset(true);
    try {
      const cat = item.catalogId ? catalogById.get(item.catalogId) : undefined;
      await createMachinePreset({
        catalogId: cat?.catalogId ?? item.catalogId,
        name: cat?.name ?? item.machineName,
        category: cat?.category ?? item.category ?? (mediaKind === 'pachinko' ? 'pachinko-middle' : 'smart-at'),
        memo: cat?.memo ?? '',
        counterDefs: cat?.counterDefs?.map((d) => ({ ...d, id: d.id || createId() })),
      });
      onNotify(`「${item.machineName}」をマイリストの機種に追加しました`);
    } finally {
      setAddingPreset(false);
    }
  };

  const mediaTotalCounts = useMemo(() => {
    let slot = 0;
    let pachinko = 0;
    for (const r of rankings) {
      if (r.mediaKind === 'slot') slot += r.items.length;
      if (r.mediaKind === 'pachinko') pachinko += r.items.length;
    }
    return { slot, pachinko };
  }, [rankings]);

  const currentEraMeta = ERA_OPTIONS.find((e) => e.id === era) ?? {
    id: 'all' as const,
    label: '総合',
    longLabel: '総合（全年代）',
  };
  const shareEntries: RankingShareEntry[] = useMemo(
    () =>
      currentItems.map((item, idx) => ({
        rank: idx + 1,
        machineName: item.machineName,
        categoryLabel: item.category
          ? getCatalogCategoryLabel(normalizeMachineCategory(item.category))
          : null,
        maker: item.maker,
        releaseMonth: item.releaseMonth,
        comment: item.comment,
        stat: statsByKey.get(normalizeCompareKey(item.machineName)) ?? null,
      })),
    [currentItems, statsByKey]
  );
  const editingItem = editingIndex !== null ? currentItems[editingIndex] ?? null : null;
  const editingItemHasPreset = editingItem
    ? Boolean(
        (editingItem.catalogId && presetByCatalogId.has(editingItem.catalogId)) ||
          presetByKey.has(normalizeCompareKey(editingItem.machineName))
      )
    : true;

  const currentEraIndex = ERA_OPTIONS.findIndex((e) => e.id === era);
  const canSwipePrevEra = currentEraIndex > 0;
  const canSwipeNextEra = currentEraIndex >= 0 && currentEraIndex < ERA_OPTIONS.length - 1;

  const eraSwipe = useHorizontalSwipe({
    enabled: !pickerOpen && editingIndex === null && !shareOpen,
    onSwipeLeft: () => {
      if (canSwipeNextEra) {
        const next = ERA_OPTIONS[currentEraIndex + 1];
        if (next) selectEra(next.id);
      }
    },
    onSwipeRight: () => {
      if (canSwipePrevEra) {
        const prev = ERA_OPTIONS[currentEraIndex - 1];
        if (prev) selectEra(prev.id);
      } else {
        onSwipePrevTab?.();
      }
    },
  });

  const allEraCount = rankingMap.get(makeMachineRankingListId(mediaKind, 'all'))?.length ?? 0;
  const yearEraSelectOptions = useMemo(() => {
    const years = YEAR_ERA_OPTIONS.map((opt) => {
      const count = rankingMap.get(makeMachineRankingListId(mediaKind, opt.id))?.length ?? 0;
      return {
        value: opt.id,
        label: `${opt.label}（${count}/${MACHINE_RANKING_MAX_ITEMS}）`,
      };
    });
    if (era === 'all') {
      return [{ value: '__none__', label: '年代別を選ぶ…' }, ...years];
    }
    return years;
  }, [era, mediaKind, rankingMap]);

  const trimmedPickerQuery = pickerQuery.trim();
  const hasExactCandidate =
    trimmedPickerQuery.length > 0 &&
    pickerCandidates.some((c) => c.key === normalizeCompareKey(trimmedPickerQuery));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 種別切替（スロット / パチンコ）＋ 年代タブ */}
      <div className="border-b border-hairline bg-obsidian lg:bg-panel">
        <div className="mx-auto w-full max-w-[1040px] space-y-2.5 px-4 py-3 lg:px-6">
          <div className="grid grid-cols-2 gap-1.5 rounded-[10px] border border-hairline bg-panel p-1 lg:max-w-[340px]">
            {MEDIA_OPTIONS.map((opt) => {
              const active = mediaKind === opt.id;
              const total = opt.id === 'slot' ? mediaTotalCounts.slot : mediaTotalCounts.pachinko;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMediaKind(opt.id)}
                  className={`flex h-9 items-center justify-center gap-1.5 rounded-[7px] text-[13px] font-semibold transition-colors ${
                    active
                      ? 'bg-brass text-on-brass shadow-xs'
                      : 'text-pewter hover:text-chalk active:text-chalk'
                  }`}
                >
                  <span>{opt.label}</span>
                  {total > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-num text-[10.5px] font-bold ${
                        active ? 'bg-on-brass/15 text-on-brass' : 'bg-obsidian text-pewter'
                      }`}
                    >
                      {total}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* 総合（殿堂入り）と 年代別 を分離して表示 */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => selectEra('all')}
              className={`flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[8px] border px-3 text-[12.5px] font-semibold transition-colors ${
                era === 'all'
                  ? 'border-brass bg-brass text-on-brass shadow-xs'
                  : 'border-hairline bg-panel text-pewter active:text-chalk'
              }`}
            >
              <Trophy className="h-3.5 w-3.5 shrink-0" />
              <span>総合</span>
              <span
                className={`rounded-full px-1.5 py-0.5 font-num text-[10px] font-bold ${
                  era === 'all' ? 'bg-on-brass/15 text-on-brass' : 'bg-obsidian text-pewter'
                }`}
              >
                {allEraCount}/{MACHINE_RANKING_MAX_ITEMS}
              </span>
            </button>

            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <button
                type="button"
                onClick={() => selectEra(lastYearEra)}
                className={`shrink-0 text-[11.5px] font-semibold transition-colors ${
                  era !== 'all' ? 'text-brass' : 'text-pewter'
                }`}
              >
                年代
              </button>
              <CompactSelect
                id="ranking-era-select"
                ariaLabel="年代を選択"
                value={era === 'all' ? '__none__' : era}
                onChange={(val) => {
                  if (val === '__none__') return;
                  selectEra(val as Exclude<RankingEraKey, 'all'>);
                }}
                options={yearEraSelectOptions}
                className={`h-9 min-w-0 flex-1 rounded-[8px] border px-2.5 transition-colors ${
                  era !== 'all'
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-panel text-pewter'
                }`}
                textClassName="text-[12.5px] font-semibold"
              />
            </div>
          </div>

          {/* 総合 ⇄ 年代 スワイプ位置インジケーター（タップでも切替可） */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-1.5">
              {ERA_OPTIONS.map((opt) => {
                const active = opt.id === era;
                const isAll = opt.id === 'all';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => selectEra(opt.id)}
                    aria-label={opt.label}
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                      active
                        ? 'bg-brass/20 text-brass'
                        : 'text-pewter/75 active:text-chalk'
                    } ${isAll ? 'mr-1 border-r border-hairline pr-2.5 rounded-r-none' : ''}`}
                  >
                    {opt.shortLabel}
                  </button>
                );
              })}
            </div>
            <span className="hidden shrink-0 text-[10px] text-pewter/70 sm:inline">
              左右スワイプで切替
            </span>
          </div>
        </div>
      </div>

      {/* TOP5 本体（左右スワイプで総合・年代を行き来可能） */}
      <div
        {...eraSwipe.handlers}
        className="min-h-0 flex-1 overflow-x-clip overflow-y-auto px-4 pt-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:px-6 lg:pb-8"
      >
        <div
          style={{
            transform: eraSwipe.dragOffset ? `translateX(${eraSwipe.dragOffset}px)` : undefined,
            transition: eraSwipe.isSwiping ? 'none' : 'transform 160ms ease-out',
          }}
          className="mx-auto w-full max-w-[760px] space-y-3"
        >
          {/* 見出しバー */}
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex min-w-0 items-center gap-2">
              <Trophy className="h-4 w-4 shrink-0 text-brass" />
              <h2 className="truncate text-[14px] font-semibold text-chalk">
                {mediaKind === 'slot' ? 'スロット' : 'パチンコ'} {currentEraMeta.label} TOP5
              </h2>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="font-num text-[12px] text-pewter">
                {currentItems.length} / {MACHINE_RANKING_MAX_ITEMS} 枠
              </span>
              <button
                type="button"
                disabled={currentItems.length === 0}
                onClick={() => setShareOpen(true)}
                aria-label="ランキングを画像でシェア・保存"
                className="flex h-8 items-center gap-1.5 rounded-[8px] border border-brass/50 bg-brass/15 px-2.5 text-[12px] font-semibold text-brass transition-colors hover:bg-brass/25 active:bg-brass/30 disabled:cursor-not-allowed disabled:border-hairline disabled:bg-panel disabled:text-pewter/50"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>シェア</span>
              </button>
            </div>
          </div>

          {/* 1位〜5位の5枠 */}
          <div className="space-y-2.5">
            {Array.from({ length: MACHINE_RANKING_MAX_ITEMS }, (_, idx) => {
              const rank = idx + 1;
              const item = currentItems[idx];

              if (!item) {
                const isNextSlot = idx === currentItems.length;
                return (
                  <button
                    key={`empty-${rank}`}
                    type="button"
                    onClick={() => openPickerForSlot(null)}
                    className={`flex w-full items-center justify-between gap-3 rounded-[12px] border border-dashed px-3.5 py-3 text-left transition-colors ${
                      isNextSlot
                        ? 'border-brass/50 bg-brass/5 hover:bg-brass/10 active:bg-brass/15'
                        : 'border-hairline/80 bg-panel/40 hover:bg-panel/70 active:bg-panel'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <RankMedallion rank={rank} />
                      <div>
                        <div
                          className={`text-[13px] font-semibold ${
                            isNextSlot ? 'text-brass' : 'text-pewter'
                          }`}
                        >
                          {rank}位を選ぶ
                        </div>
                        <div className="text-[11px] text-pewter/80">
                          {isNextSlot
                            ? 'カタログ・マイ機種・自由入力から登録'
                            : '空き枠（タップで追加）'}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] ${
                        isNextSlot
                          ? 'bg-brass/15 text-brass'
                          : 'border border-hairline bg-obsidian text-pewter'
                      }`}
                    >
                      <Plus className="h-4 w-4" />
                    </span>
                  </button>
                );
              }

              const stat = statsByKey.get(normalizeCompareKey(item.machineName));
              const catLabel = item.category
                ? getCatalogCategoryLabel(normalizeMachineCategory(item.category))
                : null;
              const isFavorite =
                (item.machineId ? favoriteLookup.ids.has(item.machineId) : false) ||
                (item.catalogId ? favoriteLookup.catalogIds.has(item.catalogId) : false) ||
                favoriteLookup.names.has(normalizeCompareKey(item.machineName));

              return (
                <div
                  key={item.id}
                  className={`rounded-[12px] border p-3.5 transition-colors ${
                    isFavorite
                      ? 'favorite-machine-card'
                      : rank === 1
                        ? 'border-brass/50 bg-gradient-to-br from-brass/10 via-panel to-panel'
                        : 'border-hairline bg-panel'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <RankMedallion rank={rank} />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {isFavorite && (
                              <FavoriteStar aria-label="お気に入り台" size="md" />
                            )}
                            <span className="truncate text-[14.5px] font-bold text-chalk">
                              {item.machineName}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-pewter">
                            {catLabel && (
                              <span className="rounded-[4px] border border-hairline bg-obsidian px-1.5 py-0.5 text-[10px] font-medium text-chalk/80">
                                {catLabel}
                              </span>
                            )}
                            {item.maker && <span>{item.maker}</span>}
                            {item.releaseMonth && (
                              <span className="font-num text-pewter/80">{item.releaseMonth}</span>
                            )}
                          </div>
                        </div>

                        {/* 順位入替ボタン */}
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => void handleMoveItem(idx, -1)}
                            aria-label="順位を上げる"
                            className="flex h-8 w-8 items-center justify-center rounded-[7px] border border-hairline bg-obsidian text-chalk disabled:opacity-30 active:bg-panel-raised"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === currentItems.length - 1}
                            onClick={() => void handleMoveItem(idx, 1)}
                            aria-label="順位を下げる"
                            className="flex h-8 w-8 items-center justify-center rounded-[7px] border border-hairline bg-obsidian text-chalk disabled:opacity-30 active:bg-panel-raised"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* 実戦成績バッジ（自動連携） */}
                      {stat && stat.count > 0 && (
                        <div className="mt-2 inline-flex flex-wrap items-center gap-2 rounded-[7px] border border-hairline/80 bg-obsidian/70 px-2.5 py-1 text-[11px]">
                          <span className="text-pewter">
                            実戦 <span className="font-num font-semibold text-chalk">{stat.count}</span>回
                          </span>
                          <span className="text-hairline">|</span>
                          <span className="text-pewter">
                            勝率{' '}
                            <span className="font-num font-semibold text-chalk">
                              {Math.round((stat.wins / stat.count) * 100)}%
                            </span>
                          </span>
                          <span className="text-hairline">|</span>
                          <AmountText
                            amount={stat.totalProfit}
                            className="font-num text-[11.5px] font-bold"
                          />
                        </div>
                      )}

                      {/* 推しポイント・ひとことコメント */}
                      {item.comment ? (
                        <button
                          type="button"
                          onClick={() => openEditComment(idx)}
                          className="mt-2.5 block w-full rounded-[8px] border border-hairline/70 bg-obsidian/50 px-3 py-2 text-left text-[12px] leading-relaxed text-chalk/90 active:bg-obsidian"
                        >
                          {item.comment}
                        </button>
                      ) : null}

                      {/* アクション行 */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditComment(idx)}
                          className="flex h-8 items-center gap-1 rounded-[7px] border border-hairline bg-obsidian px-2.5 text-[11.5px] font-medium text-pewter hover:text-chalk active:bg-panel-raised"
                        >
                          <MessageSquareText className="h-3.5 w-3.5" />
                          <span>{item.comment ? 'コメント編集' : '推しポイントを書く'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openPickerForSlot(idx)}
                          className="flex h-8 items-center gap-1 rounded-[7px] border border-hairline bg-obsidian px-2.5 text-[11.5px] font-medium text-pewter hover:text-chalk active:bg-panel-raised"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>差替</span>
                        </button>
                        {confirmRemoveIdx === idx ? (
                          <div className="ml-auto flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveIdx(null)}
                              className="h-8 rounded-[7px] border border-hairline bg-obsidian px-2 text-[11px] text-pewter"
                            >
                              戻る
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRemoveItem(idx)}
                              className="h-8 rounded-[7px] bg-crimson px-2.5 text-[11px] font-semibold text-white"
                            >
                              外す
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveIdx(idx)}
                            aria-label="ランキングから外す"
                            className="ml-auto flex h-8 w-8 items-center justify-center rounded-[7px] border border-hairline bg-obsidian text-pewter hover:text-crimson active:bg-panel-raised"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="pt-1 text-center text-[11px] text-pewter/80">
            登録したランキングはバックアップ・GitHub同期の対象になります
          </p>
        </div>
      </div>

      {/* 機種選択ボトムシート */}
      <BottomSheet
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title={
          pickerTargetIndex !== null
            ? `${pickerTargetIndex + 1}位の機種を差し替え`
            : `${currentItems.length + 1}位の機種を選ぶ`
        }
        subtitle={`${mediaKind === 'slot' ? 'スロット' : 'パチンコ'}・${currentEraMeta.label}`}
      >
        <div className="space-y-3">
          {/* 検索バー */}
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-pewter" />
            <input
              type="text"
              value={pickerQuery}
              onChange={(e) => setPickerQuery(e.target.value)}
              placeholder="機種名・略称・メーカーで検索…"
              className="h-10 w-full rounded-[9px] border border-hairline bg-obsidian pr-3 pl-9 text-[16px] text-chalk placeholder:text-pewter/70 focus:border-brass focus:outline-none sm:text-[13px]"
            />
          </div>

          {/* 絞り込みトグル */}
          <div className="flex flex-wrap items-center gap-1.5">
            {era !== 'all' && (
              <button
                type="button"
                onClick={() => setPickerAllEras((v) => !v)}
                className={`rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                  pickerAllEras
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-obsidian text-pewter'
                }`}
              >
                {pickerAllEras ? '全年代を表示中' : `${currentEraMeta.label}のみ`}
              </button>
            )}
            <button
              type="button"
              onClick={() => setPickerPlayedOnly((v) => !v)}
              className={`rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                pickerPlayedOnly
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-obsidian text-pewter'
              }`}
            >
              実戦ありのみ
            </button>
            <span className="ml-auto font-num text-[11px] text-pewter">
              {pickerCandidates.length}件
            </span>
          </div>

          {/* 自由入力での追加ボタン（検索語があり完全一致しないとき） */}
          {trimmedPickerQuery.length > 0 && !hasExactCandidate && (
            <button
              type="button"
              onClick={() =>
                void handleSelectCandidate({
                  name: trimmedPickerQuery,
                  category: mediaKind === 'pachinko' ? 'pachinko-middle' : 'smart-at',
                })
              }
              className="flex w-full items-center justify-between gap-2 rounded-[10px] border border-brass/50 bg-brass/10 px-3 py-2.5 text-left active:bg-brass/20"
            >
              <div className="min-w-0">
                <div className="truncate text-[13px] font-semibold text-chalk">
                  「{trimmedPickerQuery}」をそのまま登録
                </div>
                <div className="text-[11px] text-pewter">カタログ外の機種も自由に追加できます</div>
              </div>
              <Plus className="h-4 w-4 shrink-0 text-brass" />
            </button>
          )}

          {/* 候補リスト */}
          {catalogLoading && catalogItems.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-10 text-[12px] text-pewter">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>カタログを読み込み中…</span>
            </div>
          ) : catalogError && pickerCandidates.length === 0 ? (
            <div className="rounded-[10px] border border-crimson/40 bg-crimson/10 p-3 text-[12px] text-chalk">
              {catalogError}
            </div>
          ) : pickerCandidates.length === 0 ? (
            <div className="py-8 text-center text-[12.5px] text-pewter">
              該当する機種がありません。検索欄から自由入力でも登録できます。
            </div>
          ) : (
            <div className="max-h-[52vh] space-y-1.5 overflow-y-auto pr-0.5">
              {pickerCandidates.map((c) => {
                const alreadyIdx = currentRankIndexByKey.get(c.key);
                const isAlreadyRanked =
                  alreadyIdx !== undefined && alreadyIdx !== pickerTargetIndex;
                const stat = statsByKey.get(c.key);

                return (
                  <button
                    key={c.key}
                    type="button"
                    disabled={isAlreadyRanked}
                    onClick={() => void handleSelectCandidate(c)}
                    className={`flex w-full items-center justify-between gap-2.5 rounded-[10px] border px-3 py-2.5 text-left transition-colors ${
                      isAlreadyRanked
                        ? 'border-hairline/60 bg-obsidian/40 opacity-55'
                        : 'border-hairline bg-obsidian hover:border-brass/50 active:bg-panel-raised'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[13px] font-semibold text-chalk">
                          {c.name}
                        </span>
                        {c.fromPreset && (
                          <span className="shrink-0 rounded-[4px] bg-brass/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-brass">
                            マイ機種
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-pewter">
                        {c.category && (
                          <span>{getCatalogCategoryLabel(normalizeMachineCategory(c.category))}</span>
                        )}
                        {c.maker && <span>{c.maker}</span>}
                        {c.releaseMonth && <span className="font-num">{c.releaseMonth}</span>}
                        {stat && stat.count > 0 && (
                          <span className="font-num text-chalk/80">
                            実戦{stat.count}回
                          </span>
                        )}
                      </div>
                    </div>

                    {isAlreadyRanked ? (
                      <span className="flex shrink-0 items-center gap-1 rounded-full bg-panel-raised px-2 py-0.5 font-num text-[10.5px] font-semibold text-pewter">
                        <Check className="h-3 w-3" />
                        {alreadyIdx + 1}位
                      </span>
                    ) : (
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-brass/15 text-brass">
                        <Plus className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </BottomSheet>

      {/* コメント編集・マイ機種追加ボトムシート */}
      <BottomSheet
        open={editingIndex !== null && editingItem !== null}
        onClose={() => setEditingIndex(null)}
        title={editingItem ? `${(editingIndex ?? 0) + 1}位：${editingItem.machineName}` : 'コメント編集'}
        subtitle="推しポイントや思い出メモを残せます"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingIndex(null)}
              className="h-10 rounded-[8px] border border-hairline bg-panel px-4 text-[13px] font-semibold text-pewter"
            >
              キャンセル
            </button>
            <button
              type="button"
              onClick={() => void handleSaveComment()}
              className="h-10 rounded-[8px] bg-brass px-5 text-[13px] font-semibold text-on-brass active:bg-brass-pressed"
            >
              保存する
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1.5 block text-[12px] font-semibold text-pewter">
              ひとことコメント
            </label>
            <textarea
              rows={3}
              value={commentDraft}
              onChange={(e) => setCommentDraft(e.target.value)}
              placeholder="例：AT中の自力感が最高、万枚出した思い出の台…"
              className="w-full rounded-[9px] border border-hairline bg-obsidian px-3 py-2 text-[13px] text-chalk placeholder:text-pewter/60 focus:border-brass focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center gap-1 text-[11.5px] text-pewter">
              <Sparkles className="h-3.5 w-3.5 text-brass" />
              <span>タップでタグ追記</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {COMMENT_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleAppendCommentChip(chip)}
                  className="rounded-full border border-hairline bg-obsidian px-2.5 py-1 text-[11.5px] font-medium text-chalk/85 active:border-brass active:text-brass"
                >
                  + {chip}
                </button>
              ))}
            </div>
          </div>

          {editingItem && !editingItemHasPreset && (
            <div className="rounded-[10px] border border-hairline bg-obsidian/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[12px] text-pewter">
                  この機種はまだマイリストに未登録です
                </div>
                <button
                  type="button"
                  disabled={addingPreset}
                  onClick={() => void handleAddToMyPreset(editingItem)}
                  className="flex h-8 shrink-0 items-center gap-1 rounded-[7px] border border-brass/50 bg-brass/15 px-2.5 text-[11.5px] font-semibold text-brass disabled:opacity-50"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  <span>マイリストに追加</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </BottomSheet>
      {/* シェア・画像保存＆スクショ用モーダル */}
      <RankingShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        mediaKind={mediaKind}
        eraId={era}
        eraLabel={currentEraMeta.label}
        items={shareEntries}
        onNotify={onNotify}
      />
    </div>
  );
}
