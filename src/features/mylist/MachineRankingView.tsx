import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Share2, Trophy } from 'lucide-react';
import { ReorderModeBanner } from '../../components/ReorderModeBanner';
import { createId, db } from '../../db/database';
import {
  createMachinePreset,
  getRankingMaxItems,
  MACHINE_RANKING_ALL_MAX_ITEMS,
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
import { CompactSelect } from '../../components/CompactSelect';
import { useDragReorder } from '../../hooks/useDragReorder';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { RankingShareModal } from './RankingShareModal';
import type { RankingShareEntry } from './rankingShare';
import { RankingSlotCard, type MachineStatSummary } from './RankingSlotCard';
import { RankingMachinePickerSheet, type PickerCandidate } from './RankingMachinePickerSheet';
import { RankingCommentSheet } from './RankingCommentSheet';
import { MachineTierView } from './MachineTierView';

interface MachineRankingViewProps {
  mode?: 'ranking' | 'tier';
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

function isMediaMatch(category: MachineCategory | undefined, mediaKind: RankingMediaKind): boolean {
  if (!category) return mediaKind === 'slot';
  const group = getCatalogCategoryGroup(category);
  return mediaKind === 'pachinko' ? group === 'pachinko' : group !== 'pachinko';
}

export function MachineRankingView({
  mode = 'ranking',
  onNotify,
  onSwipePrevTab,
}: MachineRankingViewProps) {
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
  const [reorderMode, setReorderMode] = useState(false);

  const selectEra = (nextEra: RankingEraKey) => {
    setReorderMode(false);
    setEra(nextEra);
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

  const currentMaxItems = getRankingMaxItems(era);
  const currentListId = makeMachineRankingListId(mediaKind, era);
  const currentItems = rankingMap.get(currentListId) ?? [];

  if (reorderMode && currentItems.length <= 1) {
    setReorderMode(false);
  }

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
  const allMediaCandidates = useMemo(() => {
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

    const list = Array.from(map.values());
    // 実戦あり＆マイ機種を優先しつつ、新しい導入月順にソート
    list.sort((a, b) => {
      const aPlayed = statsByKey.get(a.key)?.count ?? 0;
      const bPlayed = statsByKey.get(b.key)?.count ?? 0;
      if (aPlayed !== bPlayed && (aPlayed > 0 || bPlayed > 0)) {
        if ((aPlayed > 0) !== (bPlayed > 0)) return aPlayed > 0 ? -1 : 1;
      }
      if (a.fromPreset !== b.fromPreset) return a.fromPreset ? -1 : 1;
      const aMonth = a.releaseMonth ?? '';
      const bMonth = b.releaseMonth ?? '';
      if (aMonth !== bMonth) return bMonth.localeCompare(aMonth);
      return a.name.localeCompare(b.name, 'ja');
    });

    return list;
  }, [catalogItems, machines, mediaKind, presetByCatalogId, presetByKey, catalogById, statsByKey]);

  const pickerCandidates = useMemo(() => {
    const qKey = normalizeSearchKey(pickerQuery.trim());
    const list = allMediaCandidates.filter((item) => {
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

    if (pickerPlayedOnly) {
      return [...list].sort(
        (a, b) => (statsByKey.get(b.key)?.count ?? 0) - (statsByKey.get(a.key)?.count ?? 0)
      );
    }
    return list;
  }, [allMediaCandidates, era, pickerAllEras, pickerPlayedOnly, pickerQuery, statsByKey]);

  const currentRankIndexByKey = useMemo(() => {
    const map = new Map<string, number>();
    currentItems.forEach((item, idx) => {
      map.set(normalizeCompareKey(item.machineName), idx);
    });
    return map;
  }, [currentItems]);

  const refreshCatalogIfEmpty = () => {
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

  const openPickerForSlot = (replaceIndex: number | null) => {
    setPickerTargetIndex(replaceIndex);
    setPickerQuery('');
    setPickerAllEras(era === 'all');
    setPickerPlayedOnly(false);
    setPickerOpen(true);
    refreshCatalogIfEmpty();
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
      if (nextItems.length >= currentMaxItems) {
        onNotify(`TOP${currentMaxItems}は最大${currentMaxItems}機種までです`, 'error');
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

  const itemIds = useMemo(() => currentItems.map((i) => i.id), [currentItems]);
  const {
    listRef: rankingListRef,
    orderedIds: orderedRankingIds,
    draggingId,
    getLongPressDragProps,
    getDragItemStyle,
  } = useDragReorder<HTMLDivElement>({
    ids: itemIds,
    enabled: currentItems.length > 1,
    onCommitOrder: (nextIds) => {
      const byId = new Map(currentItems.map((i) => [i.id, i]));
      const next = nextIds
        .map((id) => byId.get(id))
        .filter((item): item is MachineRankingItem => Boolean(item));
      if (next.length === currentItems.length) {
        void saveMachineRankingList(mediaKind, era, next);
      }
    },
  });
  const displayItems = useMemo(() => {
    const byId = new Map(currentItems.map((i) => [i.id, i]));
    return orderedRankingIds
      .map((id) => byId.get(id))
      .filter((item): item is MachineRankingItem => Boolean(item));
  }, [currentItems, orderedRankingIds]);

  const handleRemoveItem = async (index: number) => {
    const target = currentItems[index];
    if (!target) return;
    const next = currentItems.filter((_, i) => i !== index);
    await saveMachineRankingList(mediaKind, era, next);
    if (editingIndex === index) {
      setEditingIndex(null);
    }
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
        isFavorite: true,
      });
      onNotify(`「${item.machineName}」をマイページの機種に追加しました`);
    } finally {
      setAddingPreset(false);
    }
  };

  const mediaTotalCounts = useMemo(() => {
    let slot = 0;
    let pachinko = 0;
    for (const r of rankings) {
      if (r.era === 'tier') continue;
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
    enabled: !pickerOpen && editingIndex === null && !shareOpen && !draggingId,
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

  if (mode === 'tier') {
    const tierItems = rankingMap.get(makeMachineRankingListId(mediaKind, 'tier')) ?? [];
    return (
      <MachineTierView
        mediaKind={mediaKind}
        onChangeMediaKind={setMediaKind}
        items={tierItems}
        allCandidates={allMediaCandidates}
        catalogLoading={catalogLoading}
        catalogItemsCount={catalogItems.length}
        catalogError={catalogError}
        onRequestRefreshCatalog={refreshCatalogIfEmpty}
        statsByKey={statsByKey}
        onNotify={onNotify}
        onSwipePrevTab={onSwipePrevTab}
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 種別切替（スロット / パチンコ）＋ 年代タブ */}
      <div className="border-b border-hairline bg-panel">
        <div className="mx-auto w-full max-w-[1040px] space-y-2.5 px-4 py-3 lg:px-6">
          <div className="grid grid-cols-2 gap-1.5 rounded-[10px] border border-hairline bg-obsidian p-1 lg:max-w-[340px]">
            {MEDIA_OPTIONS.map((opt) => {
              const active = mediaKind === opt.id;
              const total = opt.id === 'slot' ? mediaTotalCounts.slot : mediaTotalCounts.pachinko;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setReorderMode(false);
                    setMediaKind(opt.id);
                  }}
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
                {allEraCount}/{MACHINE_RANKING_ALL_MAX_ITEMS}
              </span>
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
      </div>

      {/* ランキング本体（左右スワイプで総合・年代を行き来可能） */}
      <div
        {...(reorderMode || draggingId ? {} : eraSwipe.handlers)}
        className="min-h-0 flex-1 overflow-x-clip overflow-y-auto px-4 pt-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:px-6 lg:pb-8"
      >
        <div
          style={{
            transform:
              !reorderMode && !draggingId && eraSwipe.dragOffset
                ? `translateX(${eraSwipe.dragOffset}px)`
                : undefined,
            transition: eraSwipe.isSwiping ? 'none' : 'transform 160ms ease-out',
          }}
          className="mx-auto w-full max-w-[760px] space-y-3"
        >
          {/* 見出しバー */}
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex min-w-0 items-center gap-2">
              <Trophy className="h-4 w-4 shrink-0 text-brass" />
              <h2 className="truncate text-[14px] font-semibold text-chalk">
                {mediaKind === 'slot' ? 'スロット' : 'パチンコ'} {currentEraMeta.label} TOP
                {currentMaxItems}
              </h2>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="font-num text-[12px] text-pewter">
                {currentItems.length} / {currentMaxItems} 枠
              </span>
              <button
                type="button"
                disabled={currentItems.length === 0}
                onClick={() => setShareOpen(true)}
                aria-label="ランキングを画像でシェア・保存"
                className="flex h-9 items-center gap-1.5 rounded-[8px] border border-brass/50 bg-brass/15 px-3 text-[12.5px] font-semibold text-brass transition-colors hover:bg-brass/25 active:bg-brass/30 disabled:cursor-not-allowed disabled:border-hairline disabled:bg-panel disabled:text-pewter/50"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>シェア</span>
              </button>
            </div>
          </div>

          {reorderMode && <ReorderModeBanner onDone={() => setReorderMode(false)} />}

          {/* 1位〜N位の枠 */}
          <div ref={rankingListRef} className="space-y-2.5">
            {Array.from({ length: currentMaxItems }, (_, idx) => {
              const rank = idx + 1;
              const item = displayItems[idx];
              return (
                <RankingSlotCard
                  key={item ? item.id : `empty-${rank}`}
                  rank={rank}
                  index={idx}
                  item={item}
                  totalItems={displayItems.length}
                  favoriteLookup={favoriteLookup}
                  reorderMode={reorderMode}
                  isDragging={Boolean(item && draggingId === item.id)}
                  dragStyle={item ? getDragItemStyle(item.id) : undefined}
                  cardInteractionProps={
                    item
                      ? getLongPressDragProps(item.id, {
                          isReorderMode: reorderMode,
                          onTap: () => openEditComment(idx),
                          onEnterReorderMode: () => {
                            setReorderMode(true);
                            onNotify('並び替えモードになりました（そのまま上下にドラッグ）');
                          },
                        })
                      : undefined
                  }
                  onAddEmpty={() => openPickerForSlot(null)}
                  onEditComment={() => openEditComment(idx)}
                />
              );
            })}
          </div>

          <p className="pt-1 text-center text-[11px] text-pewter/80">
            カードを長押しで順位を並び替えできます（総合TOP10・年代別TOP5）
          </p>
        </div>
      </div>

      {/* 機種選択ボトムシート */}
      <RankingMachinePickerSheet
        open={pickerOpen}
        mediaKind={mediaKind}
        era={era}
        eraLabel={currentEraMeta.label}
        pickerTargetIndex={pickerTargetIndex}
        currentItemsCount={currentItems.length}
        pickerQuery={pickerQuery}
        onChangeQuery={setPickerQuery}
        pickerAllEras={pickerAllEras}
        onToggleAllEras={() => setPickerAllEras((v) => !v)}
        pickerPlayedOnly={pickerPlayedOnly}
        onTogglePlayedOnly={() => setPickerPlayedOnly((v) => !v)}
        pickerCandidates={pickerCandidates}
        catalogLoading={catalogLoading}
        catalogItemsCount={catalogItems.length}
        catalogError={catalogError}
        currentRankIndexByKey={currentRankIndexByKey}
        statsByKey={statsByKey}
        onClose={() => setPickerOpen(false)}
        onSelectCandidate={(candidate) => void handleSelectCandidate(candidate)}
      />

      {/* コメント編集・マイ機種追加ボトムシート */}
      <RankingCommentSheet
        open={editingIndex !== null && editingItem !== null}
        editingIndex={editingIndex}
        editingItem={editingItem}
        commentDraft={commentDraft}
        hasPreset={editingItemHasPreset}
        addingPreset={addingPreset}
        onChangeComment={setCommentDraft}
        onAppendChip={handleAppendCommentChip}
        onSave={() => void handleSaveComment()}
        onAddToMyPreset={(item) => void handleAddToMyPreset(item)}
        onReplace={() => {
          const targetIdx = editingIndex;
          setEditingIndex(null);
          if (targetIdx !== null) {
            openPickerForSlot(targetIdx);
          }
        }}
        onRemove={() => {
          if (editingIndex !== null) {
            void handleRemoveItem(editingIndex);
          }
        }}
        onClose={() => setEditingIndex(null)}
      />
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
