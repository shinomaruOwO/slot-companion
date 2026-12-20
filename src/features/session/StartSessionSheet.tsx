import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  Check,
  ChevronDown,
  Coins,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { CompactSelect, type CompactSelectGroup } from '../../components/CompactSelect';
import { FavoriteStar } from '../../components/FavoriteStar';
import { createId, db } from '../../db/database';
import {
  buildHallSnapshotFromPreset,
  normalizeCompareKey,
  normalizeSearchKey,
  sortPresetsByOrder,
} from '../../db/normalize';
import {
  extractCatalogSpecMetrics,
  filterAndSortCatalogMachines,
} from '../../db/catalogSearch';
import {
  CATALOG_GROUP_OPTIONS,
  fetchMachineCatalog,
  findMatchingCatalogEntry,
  getCatalogCategoryGroup,
  getCatalogCategoryLabel,
  type CatalogMachineEntry,
  type CatalogMachineGroup,
} from '../../db/presetCatalog';
import {
  createHallPreset,
  createMachinePreset,
  setMachineFavorite,
  startNewSession,
} from '../../db/repositories';
import type { MachineCategory, MachinePreset, SessionRecord } from '../../db/types';
import { FieldError } from '../../components/FormFieldMeta';
import { useDesignPref } from '../../hooks/useDesignPref';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import {
  ExchangeRateSelector,
  parseMedalInputText,
  type ExchangeRateDraft,
} from '../../components/ExchangeRateSelector';
import { toDateKey } from './calculations';

interface StartSessionSheetProps {
  open: boolean;
  onClose: () => void;
  defaultDateKey?: string;
  initialHallId?: string | null;
  initialCarryInMedals?: number | null;
  onStarted: (session: SessionRecord) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

type MachineSourceTab = 'favorites' | 'catalog';

interface SelectedMachineItem {
  key: string;
  name: string;
  category?: MachineCategory;
  preset?: MachinePreset;
  catalogEntry?: CatalogMachineEntry;
  counterCount: number;
  coinPriceNum: number | null;
  firstHitDenom: number | null;
  isFavorite: boolean;
}

const EMPTY_RATE_DRAFT: ExchangeRateDraft = {
  type: 'none',
  loanText: '',
  exchangeText: '',
};

const MANUAL_CATEGORY_GROUPS: CompactSelectGroup[] = [
  {
    key: 'smart',
    label: 'スマスロ',
    options: [
      { value: 'smart-at', label: 'スマスロ AT' },
      { value: 'smart-bt', label: 'スマスロ BT' },
      { value: 'smart-a-art', label: 'スマスロ A+ART・介入' },
    ],
  },
  {
    key: 'medal',
    label: 'メダル機',
    options: [
      { value: 'juggler', label: 'ジャグラー' },
      { value: 'medal-normal', label: 'メダル Aタイプ・介入' },
      { value: 'medal-at', label: 'メダルAT' },
    ],
  },
  {
    key: 'pachinko',
    label: 'パチンコ',
    options: [
      { value: 'pachinko-middle', label: 'ミドル・LT' },
      { value: 'pachinko-light', label: 'ライトミドル' },
      { value: 'pachinko-ama', label: '甘デジ・遊パチ' },
    ],
  },
];

export function StartSessionSheet({
  open,
  onClose,
  defaultDateKey,
  initialHallId,
  initialCarryInMedals,
  onStarted,
  onNotify,
}: StartSessionSheetProps) {
  const isRefined = useDesignPref() === 'refined';
  const rawHalls = useLiveQuery(() => db.halls.toArray(), []) ?? [];
  const rawMachines = useLiveQuery(() => db.machines.toArray(), []) ?? [];
  const allSessions = useLiveQuery(() => db.sessions.toArray(), []) ?? [];

  const halls = useMemo(() => sortPresetsByOrder(rawHalls), [rawHalls]);
  const machines = useMemo(() => sortPresetsByOrder(rawMachines), [rawMachines]);
  const favoriteMachinesAll = useMemo(
    () => machines.filter((m) => Boolean(m.isFavorite) || !m.catalogId),
    [machines]
  );

  const [selectedHallId, setSelectedHallId] = useState<string>('none');
  const [creatingHall, setCreatingHall] = useState(false);
  const [newHallName, setNewHallName] = useState('');
  const [newHallRateDraft, setNewHallRateDraft] = useState<ExchangeRateDraft>(EMPTY_RATE_DRAFT);
  const [newHallReplayMemo, setNewHallReplayMemo] = useState('');

  const [machineTab, setMachineTab] = useState<MachineSourceTab>('favorites');
  const [machineGroupFilter, setMachineGroupFilter] = useState<'all' | CatalogMachineGroup>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [machineQuery, setMachineQuery] = useState('');
  const [selectedItemKey, setSelectedItemKey] = useState<string>('');
  const [manualMode, setManualMode] = useState(false);
  const [manualMachineName, setManualMachineName] = useState('');
  const [manualMachineCategory, setManualMachineCategory] = useState<MachineCategory | ''>('');
  const [saveUnregisteredMachine, setSaveUnregisteredMachine] = useState(false);

  const [catalogItems, setCatalogItems] = useState<CatalogMachineEntry[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [togglingFavKey, setTogglingFavKey] = useState<string | null>(null);

  const [carryInExpanded, setCarryInExpanded] = useState(false);
  const [carryInMedalsText, setCarryInMedalsText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [machineError, setMachineError] = useState<string | null>(null);
  const manualMachineInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [wasOpen, setWasOpen] = useState(false);
  const targetDateKey = defaultDateKey ?? toDateKey(new Date());

  const defaultHallId = useMemo(() => {
    if (initialHallId && halls.some((h) => h.id === initialHallId)) {
      return initialHallId;
    }
    const completed = allSessions
      .filter((s) => s.status === 'completed' && s.hallId)
      .sort((a, b) => b.startedAt - a.startedAt);
    const sameDay = completed.find((s) => s.dateKey === targetDateKey);
    if (sameDay?.hallId && halls.some((h) => h.id === sameDay.hallId)) {
      return sameDay.hallId;
    }
    const latest = completed[0];
    if (latest?.hallId && halls.some((h) => h.id === latest.hallId)) {
      return latest.hallId;
    }
    return 'none';
  }, [initialHallId, allSessions, halls, targetDateKey]);

  if (open && !wasOpen) {
    setWasOpen(true);
    setSelectedHallId(defaultHallId);
    setCreatingHall(false);
    setNewHallName('');
    setNewHallRateDraft(EMPTY_RATE_DRAFT);
    setNewHallReplayMemo('');
    // 常に「★ お気に入り」をデフォルト表示（DB読込タイミングに左右されない）
    setMachineTab('favorites');
    setMachineGroupFilter('all');
    setSearchOpen(false);
    setMachineQuery('');
    setSelectedItemKey('');
    setManualMode(false);
    setManualMachineName('');
    setManualMachineCategory('');
    setSaveUnregisteredMachine(false);
    const hasCarryIn = Boolean(initialCarryInMedals && initialCarryInMedals > 0);
    setCarryInExpanded(hasCarryIn);
    setCarryInMedalsText(hasCarryIn ? String(initialCarryInMedals) : '');
    setMachineError(null);
  } else if (!open && wasOpen) {
    setWasOpen(false);
  }

  const loadCatalog = async (forceReload = false) => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const payload = await fetchMachineCatalog(forceReload);
      setCatalogItems(payload.machines);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : '機種一覧の読み込みに失敗しました');
    } finally {
      setCatalogLoading(false);
    }
  };

  useEffect(() => {
    if (!open || catalogItems.length > 0 || catalogLoading || catalogError) return;
    void loadCatalog(false);
  }, [open, catalogItems.length, catalogLoading, catalogError]);

  const registeredByCatalogId = useMemo(() => {
    const map = new Map<string, MachinePreset>();
    for (const m of machines) {
      if (m.catalogId) map.set(m.catalogId, m);
    }
    return map;
  }, [machines]);

  const registeredByKey = useMemo(() => {
    const map = new Map<string, MachinePreset>();
    for (const m of machines) {
      map.set(normalizeCompareKey(m.name), m);
    }
    return map;
  }, [machines]);

  const findRegisteredForEntry = (entry: CatalogMachineEntry): MachinePreset | undefined =>
    registeredByCatalogId.get(entry.catalogId) ??
    registeredByKey.get(normalizeCompareKey(entry.name));

  const favoriteDisplayItems = useMemo<SelectedMachineItem[]>(() => {
    const qTokens = machineQuery
      .trim()
      .split(/[\s\u3000]+/)
      .map((t) => normalizeSearchKey(t))
      .filter(Boolean);

    const matched: SelectedMachineItem[] = [];
    for (const m of favoriteMachinesAll) {
      if (
        machineGroupFilter !== 'all' &&
        (!m.category || getCatalogCategoryGroup(m.category) !== machineGroupFilter)
      ) {
        continue;
      }
      const catalogEntry = findMatchingCatalogEntry(m, catalogItems) ?? undefined;
      if (qTokens.length > 0) {
        if (catalogEntry) {
          const hit = filterAndSortCatalogMachines([catalogEntry], { query: machineQuery });
          if (hit.length === 0) {
            const nameKey = normalizeSearchKey(m.name);
            const memoKey = normalizeSearchKey(m.memo ?? '');
            const allMatch = qTokens.every((t) => nameKey.includes(t) || memoKey.includes(t));
            if (!allMatch) continue;
          }
        } else {
          const nameKey = normalizeSearchKey(m.name);
          const memoKey = normalizeSearchKey(m.memo ?? '');
          const allMatch = qTokens.every((t) => nameKey.includes(t) || memoKey.includes(t));
          if (!allMatch) continue;
        }
      }
      const metrics = catalogEntry ? extractCatalogSpecMetrics(catalogEntry) : null;
      matched.push({
        key: `preset:${m.id}`,
        name: m.name,
        category: m.category,
        preset: m,
        catalogEntry,
        counterCount: m.counterDefs?.length ?? catalogEntry?.counterDefs.length ?? 0,
        coinPriceNum: metrics?.coinPriceNum ?? null,
        firstHitDenom: metrics?.firstHitDenom ?? null,
        isFavorite: Boolean(m.isFavorite),
      });
    }
    return matched;
  }, [favoriteMachinesAll, machineGroupFilter, machineQuery, catalogItems]);

  const catalogDisplayItems = useMemo<SelectedMachineItem[]>(() => {
    const filtered = filterAndSortCatalogMachines(catalogItems, {
      query: machineQuery,
      group: machineGroupFilter,
      isFavorite: (entry) => Boolean(findRegisteredForEntry(entry)?.isFavorite),
    });
    return filtered.map((entry) => {
      const preset = findRegisteredForEntry(entry);
      const metrics = extractCatalogSpecMetrics(entry);
      return {
        key: `catalog:${entry.catalogId}`,
        name: entry.name,
        category: entry.category,
        preset,
        catalogEntry: entry,
        counterCount: preset?.counterDefs?.length ?? entry.counterDefs.length,
        coinPriceNum: metrics.coinPriceNum,
        firstHitDenom: metrics.firstHitDenom,
        isFavorite: Boolean(preset?.isFavorite),
      };
    });
  }, [catalogItems, machineQuery, machineGroupFilter, registeredByCatalogId, registeredByKey]);

  const activeListItems = machineTab === 'favorites' ? favoriteDisplayItems : catalogDisplayItems;

  const listSwipe = useHorizontalSwipe({
    enabled: open && !manualMode && !creatingHall,
    onSwipeLeft: () => {
      if (machineTab === 'favorites') {
        setMachineTab('catalog');
        setMachineError(null);
      }
    },
    onSwipeRight: () => {
      if (machineTab === 'catalog') {
        setMachineTab('favorites');
        setMachineError(null);
      }
    },
  });

  const selectedItem = useMemo<SelectedMachineItem | null>(() => {
    if (!selectedItemKey || manualMode) return null;
    if (selectedItemKey.startsWith('preset:')) {
      const id = selectedItemKey.slice('preset:'.length);
      const preset = machines.find((m) => m.id === id);
      if (!preset) return null;
      const catalogEntry = findMatchingCatalogEntry(preset, catalogItems) ?? undefined;
      const metrics = catalogEntry ? extractCatalogSpecMetrics(catalogEntry) : null;
      return {
        key: selectedItemKey,
        name: preset.name,
        category: preset.category,
        preset,
        catalogEntry,
        counterCount: preset.counterDefs?.length ?? catalogEntry?.counterDefs.length ?? 0,
        coinPriceNum: metrics?.coinPriceNum ?? null,
        firstHitDenom: metrics?.firstHitDenom ?? null,
        isFavorite: Boolean(preset.isFavorite),
      };
    }
    if (selectedItemKey.startsWith('catalog:')) {
      const cid = selectedItemKey.slice('catalog:'.length);
      const entry = catalogItems.find((c) => c.catalogId === cid);
      if (!entry) return null;
      const preset = findRegisteredForEntry(entry);
      const metrics = extractCatalogSpecMetrics(entry);
      return {
        key: selectedItemKey,
        name: entry.name,
        category: entry.category,
        preset,
        catalogEntry: entry,
        counterCount: preset?.counterDefs?.length ?? entry.counterDefs.length,
        coinPriceNum: metrics.coinPriceNum,
        firstHitDenom: metrics.firstHitDenom,
        isFavorite: Boolean(preset?.isFavorite),
      };
    }
    return null;
  }, [selectedItemKey, manualMode, machines, catalogItems, registeredByCatalogId, registeredByKey]);

  const presetNameSet = useMemo(
    () => new Set(machines.map((m) => m.name.trim().toLowerCase())),
    [machines]
  );

  const resolvedMachineName = manualMode ? manualMachineName.trim() : (selectedItem?.name ?? '');

  const isUnregisteredMachine =
    manualMode &&
    manualMachineName.trim().length > 0 &&
    !presetNameSet.has(manualMachineName.trim().toLowerCase());

  const selectedHall = useMemo(
    () => halls.find((h) => h.id === selectedHallId) ?? null,
    [halls, selectedHallId]
  );

  const hallSelectOptions = useMemo(
    () => [
      { value: 'none', label: '店舗を指定しない' },
      ...halls.map((hall) => ({
        value: hall.id,
        label: hall.exchangeRateLabel ? `${hall.name}（${hall.exchangeRateLabel}）` : hall.name,
      })),
    ],
    [halls]
  );

  const handleToggleFavoriteItem = async (item: SelectedMachineItem) => {
    if (togglingFavKey === item.key) return;
    if (item.preset?.isFavorite) {
      onNotify('お気に入りの解除はマイリストから機種を開いて行えます');
      return;
    }
    setTogglingFavKey(item.key);
    try {
      if (item.preset) {
        await setMachineFavorite(item.preset.id, true);
        onNotify(`「${item.name}」をお気に入りに登録しました`);
        return;
      }
      if (item.catalogEntry) {
        const entry = item.catalogEntry;
        const defs = entry.counterDefs.map((d) => ({ ...d, id: d.id || createId() }));
        await createMachinePreset({
          catalogId: entry.catalogId,
          name: entry.name,
          category: entry.category,
          memo: entry.memo,
          counterDefs: defs,
          catalogCustomized: false,
          isFavorite: true,
        });
        onNotify(`「${entry.name}」をお気に入りに登録しました`);
      }
    } catch {
      onNotify('お気に入りの更新に失敗しました', 'error');
    } finally {
      setTogglingFavKey(null);
    }
  };

  const handleQuickCreateHall = async () => {
    if (!newHallName.trim()) {
      onNotify('店舗名を入力してください', 'error');
      return;
    }
    const loanMedals = parseMedalInputText(newHallRateDraft.loanText);
    const exchangeMedals =
      newHallRateDraft.type === 'equal'
        ? loanMedals
        : parseMedalInputText(newHallRateDraft.exchangeText);
    const created = await createHallPreset({
      name: newHallName,
      exchangeRateType: newHallRateDraft.type,
      loanMedals,
      exchangeMedals,
      replayMemo: newHallReplayMemo,
    });
    setSelectedHallId(created.id);
    setCreatingHall(false);
    setNewHallName('');
    setNewHallRateDraft(EMPTY_RATE_DRAFT);
    setNewHallReplayMemo('');
    onNotify(`「${created.name}」をマイリストに追加しました`);
  };

  const handleStart = async () => {
    const trimmedMachine = resolvedMachineName.trim();
    if (!trimmedMachine) {
      const msg = manualMode ? '機種名を入力してください' : '一覧から機種を選択してください';
      setMachineError(msg);
      if (manualMode) {
        manualMachineInputRef.current?.focus();
      }
      return;
    }
    setMachineError(null);
    setSubmitting(true);
    try {
      let resolvedMachineId: string | null = null;
      let resolvedCategory: MachineCategory | undefined;

      if (manualMode) {
        if (saveUnregisteredMachine && isUnregisteredMachine) {
          const created = await createMachinePreset({
            name: trimmedMachine,
            category: manualMachineCategory || undefined,
            memo: '',
            counterDefs: [],
            isFavorite: true,
          });
          resolvedMachineId = created.id;
        }
        resolvedCategory = manualMachineCategory || undefined;
      } else if (selectedItem) {
        resolvedMachineId = selectedItem.preset?.id ?? null;
        resolvedCategory = selectedItem.category;
      }

      const hallSnapshot = selectedHall
        ? buildHallSnapshotFromPreset(selectedHall)
        : {
            name: '店舗未設定',
            exchangeRateType: 'none' as const,
            loanMedals: null,
            exchangeMedals: null,
            exchangeRateLabel: '',
            replayMemo: '',
          };

      const parsedCarryInDigits = carryInMedalsText.replace(/[^\d]/g, '');
      const parsedCarryIn = parsedCarryInDigits
        ? Number.parseInt(parsedCarryInDigits, 10) || 0
        : null;

      const session = await startNewSession({
        hallId: selectedHall?.id ?? null,
        hallSnapshot,
        machineId: resolvedMachineId,
        machineName: trimmedMachine,
        machineCategory: resolvedCategory,
        playStyle: 'solo',
        dateKey: targetDateKey,
        carryInMedals: parsedCarryIn && parsedCarryIn > 0 ? parsedCarryIn : null,
      });
      setSelectedItemKey('');
      setManualMachineName('');
      onStarted(session);
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="実戦を開始"
      className={
        isRefined
          ? 'fixed inset-0 z-50 flex flex-col justify-end bg-black/55 pt-10 backdrop-blur-[2px] lg:items-center lg:justify-center lg:p-6'
          : 'fixed inset-0 z-50 flex flex-col bg-obsidian lg:items-center lg:justify-center lg:bg-black/75 lg:p-6'
      }
    >
      <div
        className={
          isRefined
            ? 'sheet-panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-[28px] bg-obsidian shadow-2xl lg:max-h-[88dvh] lg:w-full lg:max-w-[680px] lg:rounded-[22px]'
            : 'flex min-h-0 flex-1 flex-col bg-obsidian lg:max-h-[88dvh] lg:w-full lg:max-w-[680px] lg:overflow-hidden lg:rounded-[14px] lg:border lg:border-hairline lg:shadow-2xl'
        }
      >
        {/* 上部ヘッダー（×ボタンのみで閉じる・スワイプ誤閉じなし） */}
        <header className={`${isRefined ? '' : 'safe-top '}shrink-0 border-b border-hairline bg-panel`}>
          {isRefined && (
            <div className="flex justify-center pt-2 pb-0.5 lg:hidden">
              <span aria-hidden="true" className="h-[5px] w-9 rounded-full bg-pewter/35" />
            </div>
          )}
          <div className={`flex items-center justify-between gap-2 px-4 ${isRefined ? 'pt-1.5 pb-3 lg:py-3' : 'py-3'}`}>
            <div className="min-w-0">
              <h2 className="text-[17px] font-bold tracking-tight text-chalk">実戦を開始</h2>
              {!isRefined && (
                <p className="truncate text-[11px] text-pewter">
                  機種を選んでそのままスタート（×ボタンで閉じる）
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="閉じる"
              className={
                isRefined
                  ? 'hit-44 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-panel-raised text-pewter active:opacity-70'
                  : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-obsidian text-pewter active:bg-panel-raised active:text-chalk'
              }
            >
              <X className={isRefined ? 'h-4 w-4' : 'h-4.5 w-4.5'} />
            </button>
          </div>

          {/* 店舗：初めからプルダウンで1タップ選択 ＋ 新規登録ボタン */}
          <div className="border-t border-hairline/70 bg-obsidian/60 px-4 py-2">
            <div className="flex items-center gap-2">
              <div className="flex shrink-0 items-center gap-1 text-[11.5px] font-medium text-pewter">
                <MapPin className="h-3.5 w-3.5 text-brass" />
                <span>店舗</span>
              </div>
              <CompactSelect
                id="start-hall"
                ariaLabel="店舗を選択"
                value={selectedHallId}
                onChange={(val) => {
                  setSelectedHallId(val);
                  setCreatingHall(false);
                }}
                options={hallSelectOptions}
                className="h-9 min-w-0 flex-1 rounded-[7px] border border-hairline bg-panel px-2.5 text-chalk"
                textClassName="text-[12.5px] font-semibold"
              />
              <button
                type="button"
                onClick={() => setCreatingHall((v) => !v)}
                className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-[7px] border px-2.5 text-[11.5px] font-semibold transition-colors ${
                  creatingHall
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-panel text-pewter active:text-chalk'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{creatingHall ? '閉じる' : '新規'}</span>
              </button>
            </div>

            {!creatingHall && selectedHall?.replayMemo && (
              <p className="mt-1 truncate text-[11px] text-pewter">{selectedHall.replayMemo}</p>
            )}

            {creatingHall && (
              <div className="mt-2 space-y-2 rounded-[8px] border border-hairline bg-panel p-2.5">
                <input
                  type="text"
                  value={newHallName}
                  onChange={(e) => setNewHallName(e.target.value)}
                  placeholder="店舗名（例：アイランド秋葉原店）"
                  className="h-9 w-full rounded-[6px] border border-hairline bg-obsidian px-3 text-[13.5px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                />
                <ExchangeRateSelector
                  compact
                  value={newHallRateDraft}
                  onChange={setNewHallRateDraft}
                />
                <input
                  type="text"
                  value={newHallReplayMemo}
                  onChange={(e) => setNewHallReplayMemo(e.target.value)}
                  placeholder="再プレイメモ（例：上限500枚/日）"
                  className="h-9 w-full rounded-[6px] border border-hairline bg-obsidian px-3 text-[13.5px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleQuickCreateHall}
                  className="h-9 w-full rounded-[6px] border border-brass/50 bg-brass/15 text-[12.5px] font-semibold text-brass"
                >
                  この店舗を保存して選択
                </button>
              </div>
            )}
          </div>
        </header>

        {/* メイン領域：機種選択（残りスペースを100%活用） */}
        <div className="flex min-h-0 flex-1 flex-col px-4 pt-3 pb-2">
          {/* 2タブ（★お気に入り / 全機種）＋ 手動入力切替 */}
          <div className="shrink-0 space-y-2">
            <div className="flex items-center gap-2">
              <div className="ui-segment-track grid flex-1 grid-cols-2 gap-1 rounded-[8px] border border-hairline bg-panel p-1">
                <button
                  type="button"
                  onClick={() => {
                    setManualMode(false);
                    setMachineTab('favorites');
                    setMachineError(null);
                  }}
                  className={`flex h-8.5 items-center justify-center gap-1 rounded-[6px] text-[12px] font-semibold transition-colors ${
                    !manualMode && machineTab === 'favorites'
                      ? 'bg-brass text-on-brass'
                      : 'text-pewter active:text-chalk'
                  }`}
                >
                  <FavoriteStar
                    active
                    size="sm"
                    tone={!manualMode && machineTab === 'favorites' && !isRefined ? 'on-brass' : 'default'}
                  />
                  <span>お気に入り</span>
                  <span
                    className={`font-num text-[11px] ${
                      !manualMode && machineTab === 'favorites'
                        ? isRefined
                          ? 'text-chalk/75'
                          : 'text-on-brass/80'
                        : 'text-pewter/75'
                    }`}
                  >
                    {favoriteMachinesAll.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setManualMode(false);
                    setMachineTab('catalog');
                    setMachineError(null);
                  }}
                  className={`flex h-8.5 items-center justify-center gap-1 rounded-[6px] text-[12px] font-semibold transition-colors ${
                    !manualMode && machineTab === 'catalog'
                      ? 'bg-brass text-on-brass'
                      : 'text-pewter active:text-chalk'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>全機種</span>
                  {catalogItems.length > 0 && (
                    <span
                      className={`font-num text-[11px] ${
                        !manualMode && machineTab === 'catalog'
                          ? isRefined
                            ? 'text-chalk/75'
                            : 'text-on-brass/80'
                          : 'text-pewter/75'
                      }`}
                    >
                      {catalogItems.length}
                    </span>
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setManualMode((prev) => !prev);
                  setMachineError(null);
                }}
                aria-pressed={manualMode}
                title="一覧にない機種を手動で入力"
                className={`flex h-10.5 shrink-0 items-center gap-1 rounded-[8px] border px-2.5 text-[11.5px] font-semibold transition-colors ${
                  manualMode
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-panel text-pewter active:text-chalk'
                }`}
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>手動</span>
              </button>
            </div>

            {!manualMode && (
              <>
                {/* カテゴリー切替 ＋ 🔍検索トグル（普段は検索欄を折りたたんで一覧を広く） */}
                <div className="flex items-center gap-1.5">
                  <div className="ui-segment-track grid flex-1 grid-cols-4 gap-1 rounded-[7px] border border-hairline bg-panel p-1">
                    {CATALOG_GROUP_OPTIONS.map((opt) => {
                      const active = machineGroupFilter === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setMachineGroupFilter(opt.id)}
                          className={`h-7 rounded-[5px] text-[11px] font-semibold transition-colors ${
                            active ? 'bg-brass text-on-brass' : 'text-pewter active:text-chalk'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    aria-label={searchOpen ? '検索欄を閉じる' : '機種名で検索'}
                    aria-expanded={searchOpen}
                    onClick={() => {
                      setSearchOpen((prev) => {
                        const next = !prev;
                        if (next) {
                          window.setTimeout(() => searchInputRef.current?.focus(), 30);
                        }
                        return next;
                      });
                    }}
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[7px] border transition-colors ${
                      searchOpen || machineQuery.trim()
                        ? 'border-brass bg-brass/15 text-brass'
                        : 'border-hairline bg-panel text-pewter active:text-chalk'
                    }`}
                  >
                    <Search className="h-4 w-4" />
                  </button>
                </div>

                {/* 折りたたみ式：機種名検索バー */}
                {(searchOpen || machineQuery.trim().length > 0) && (
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-pewter" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={machineQuery}
                      onChange={(e) => setMachineQuery(e.target.value)}
                      placeholder={
                        machineTab === 'favorites'
                          ? 'お気に入り内を検索（機種名・メーカー）'
                          : '全機種から検索（機種名・メーカー）'
                      }
                      className="h-10 w-full rounded-[7px] border border-hairline bg-panel pr-8 pl-8 text-[16px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none sm:text-[13.5px]"
                    />
                    {machineQuery && (
                      <button
                        type="button"
                        aria-label="検索をクリア"
                        onClick={() => setMachineQuery('')}
                        className="absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center text-pewter"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}

                {/* 選択中プレビュー（選択時のみスリム表示） */}
                {selectedItem && (
                  <div className="flex items-center justify-between gap-2 rounded-[7px] border border-brass/60 bg-brass/12 px-2.5 py-1.5">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 shrink-0 text-brass" />
                      <span className="truncate text-[12.5px] font-semibold text-chalk">
                        {selectedItem.name}
                      </span>
                      {selectedItem.coinPriceNum !== null && (
                        <span className="shrink-0 font-num text-[10.5px] text-brass">
                          単価{selectedItem.coinPriceNum.toFixed(1)}円
                        </span>
                      )}
                    </div>
                    {!selectedItem.isFavorite && (
                      <button
                        type="button"
                        disabled={togglingFavKey === selectedItem.key}
                        onClick={() => void handleToggleFavoriteItem(selectedItem)}
                        aria-label="お気に入りに登録"
                        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-[5px] border border-hairline bg-panel px-2 text-[10.5px] font-semibold text-pewter active:text-brass"
                      >
                        <FavoriteStar active={false} size="sm" />
                        <span>登録</span>
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* 機種リスト or 手動入力（残りの縦幅すべてを使う！） */}
          {manualMode ? (
            <div className="mt-3 space-y-2.5 overflow-y-auto rounded-[8px] border border-hairline bg-panel p-3.5">
              <label
                htmlFor="start-machine-manual"
                className="block text-[12px] font-semibold text-chalk"
              >
                機種名を手動で入力
              </label>
              <input
                ref={manualMachineInputRef}
                id="start-machine-manual"
                type="text"
                value={manualMachineName}
                aria-invalid={Boolean(machineError)}
                aria-describedby={machineError ? 'start-machine-error' : undefined}
                onChange={(e) => {
                  setManualMachineName(e.target.value);
                  if (machineError && e.target.value.trim()) setMachineError(null);
                }}
                placeholder="機種名を入力（例：スマスロ リコリス・リコイル）"
                className={`h-10 w-full rounded-[6px] border bg-obsidian px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:outline-none ${
                  machineError
                    ? 'border-crimson focus:border-crimson'
                    : 'border-hairline focus:border-brass'
                }`}
              />
              <FieldError id="start-machine-error" message={machineError} />

              {isUnregisteredMachine && (
                <div className="space-y-2">
                  <label className="flex items-center gap-2 rounded-[6px] border border-brass/30 bg-brass/10 px-3 py-2 text-[12px] text-chalk">
                    <input
                      type="checkbox"
                      checked={saveUnregisteredMachine}
                      onChange={(e) => setSaveUnregisteredMachine(e.target.checked)}
                      className="h-4 w-4 accent-[var(--color-brass)]"
                    />
                    <span>「{manualMachineName.trim()}」をお気に入りにも保存する</span>
                  </label>

                  {saveUnregisteredMachine && (
                    <CompactSelect
                      ariaLabel="カテゴリー選択"
                      value={manualMachineCategory}
                      onChange={(val) =>
                        setManualMachineCategory(val as MachineCategory | '')
                      }
                      placeholder="カテゴリー：未分類"
                      groups={MANUAL_CATEGORY_GROUPS}
                      className="h-9 w-full rounded-[6px] border border-hairline bg-obsidian px-2.5 text-chalk"
                      textClassName="text-[12.5px]"
                    />
                  )}
                </div>
              )}
            </div>
          ) : (
            <div
              {...listSwipe.handlers}
              style={{
                transform: listSwipe.dragOffset ? `translateX(${listSwipe.dragOffset}px)` : undefined,
                transition: listSwipe.isSwiping ? 'none' : 'transform 160ms ease-out',
              }}
              className="mt-2 flex min-h-0 flex-1 flex-col overflow-x-clip"
            >
              {machineTab === 'catalog' && catalogLoading ? (
                <div className="flex flex-1 items-center justify-center gap-2 text-[12.5px] text-pewter">
                  <Loader2 className="h-4 w-4 animate-spin text-brass" />
                  機種一覧を読み込み中…
                </div>
              ) : machineTab === 'catalog' && catalogError ? (
                <div className="mt-4 space-y-2 rounded-[8px] border border-crimson/30 bg-crimson/10 p-4 text-center text-[12px] text-crimson">
                  <div>{catalogError}</div>
                  <button
                    type="button"
                    onClick={() => void loadCatalog(true)}
                    className="rounded-[5px] border border-crimson/40 px-3 py-1 text-[11.5px] font-semibold"
                  >
                    再読み込み
                  </button>
                </div>
              ) : activeListItems.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center space-y-2.5 px-4 text-center">
                  <p className="text-[12.5px] text-pewter">
                    {machineTab === 'favorites' && favoriteMachinesAll.length === 0
                      ? 'お気に入り登録済みの機種はまだありません'
                      : '一致する機種が見つかりませんでした'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {machineTab === 'favorites' && (
                      <button
                        type="button"
                        onClick={() => setMachineTab('catalog')}
                        className="rounded-[6px] border border-brass/50 bg-brass/15 px-3.5 py-1.5 text-[12px] font-semibold text-brass"
                      >
                        全機種から探す
                      </button>
                    )}
                    {machineQuery.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          setManualMachineName(machineQuery.trim());
                          setManualMode(true);
                        }}
                        className="rounded-[6px] border border-hairline bg-panel px-3 py-1.5 text-[12px] font-medium text-chalk"
                      >
                        「{machineQuery.trim()}」を手動入力で開始
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain pb-2">
                  {activeListItems.map((item) => {
                    const isSelected = selectedItem?.key === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          setSelectedItemKey(item.key);
                          if (machineError) setMachineError(null);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-[8px] border px-3 py-2.5 text-left transition-colors ${
                          isSelected
                            ? 'border-brass bg-brass/15'
                            : 'border-hairline bg-panel active:border-brass/60'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {item.isFavorite && <FavoriteStar active size="sm" />}
                            <span className="truncate text-[13.5px] font-semibold text-chalk">
                              {item.name}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-pewter">
                            {item.category && (
                              <span>{getCatalogCategoryLabel(item.category)}</span>
                            )}
                            {item.coinPriceNum !== null && (
                              <span className="font-num text-brass">
                                単価{item.coinPriceNum.toFixed(1)}円
                              </span>
                            )}
                            {item.firstHitDenom !== null && (
                              <span className="font-num">
                                1/{Math.round(item.firstHitDenom)}
                              </span>
                            )}
                            {item.counterCount > 0 && (
                              <span className="font-num text-pewter/80">
                                判別{item.counterCount}
                              </span>
                            )}
                          </div>
                        </div>
                        {isSelected ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[5px] bg-brass px-2 py-0.5 text-[11px] font-bold text-on-brass">
                            <Check className="h-3 w-3" />
                            選択中
                          </span>
                        ) : (
                          <span className="shrink-0 text-[11px] font-medium text-pewter">選択</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
              <FieldError id="start-machine-error" message={machineError} />
            </div>
          )}
        </div>

        {/* 下部固定フッター：持ち込みメダル（折りたたみ）＋ 開始ボタン */}
        <footer className="safe-bottom shrink-0 space-y-2 border-t border-hairline bg-panel px-4 py-3">
          {carryInExpanded ? (
            <div className="space-y-1.5 rounded-[8px] border border-brass/35 bg-obsidian px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="start-carry-in-medals"
                  className="flex items-center gap-1.5 text-[11.5px] font-semibold text-chalk"
                >
                  <Coins className="h-3.5 w-3.5 text-brass" />
                  持ち込みメダル（枚）
                </label>
                <div className="flex items-center gap-2">
                  {carryInMedalsText && (
                    <button
                      type="button"
                      onClick={() => setCarryInMedalsText('')}
                      className="text-[11px] text-pewter active:text-chalk"
                    >
                      クリア
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setCarryInExpanded(false)}
                    className="text-[11px] font-medium text-pewter active:text-chalk"
                  >
                    閉じる
                  </button>
                </div>
              </div>
              <input
                id="start-carry-in-medals"
                type="text"
                inputMode="numeric"
                value={carryInMedalsText}
                onChange={(e) => setCarryInMedalsText(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="例：1200"
                className="h-9 w-full rounded-[6px] border border-hairline bg-panel px-3 font-num text-[15px] font-semibold text-chalk placeholder:font-sans placeholder:text-[12px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
              {initialCarryInMedals && initialCarryInMedals > 0 && carryInMedalsText && (
                <p className="text-[10.5px] text-brass">
                  前の台の持ちメダルを引き継いでいます
                </p>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setCarryInExpanded(true)}
              className="flex h-8 w-full items-center justify-between rounded-[7px] border border-hairline bg-obsidian px-3 text-[11.5px] text-pewter active:text-chalk"
            >
              <span className="flex items-center gap-1.5">
                <Coins className="h-3.5 w-3.5 text-brass" />
                <span>
                  {carryInMedalsText
                    ? `持ち込みメダル：${Number(carryInMedalsText).toLocaleString('ja-JP')}枚`
                    : '持ち込みメダルを追加（任意）'}
                </span>
              </span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={handleStart}
            className={
              isRefined
                ? `h-12 w-full rounded-full text-[15.5px] font-bold transition-colors disabled:opacity-60 ${
                    resolvedMachineName
                      ? 'bg-brass text-on-brass active:bg-brass-pressed'
                      : 'bg-panel-raised text-pewter active:text-chalk'
                  }`
                : 'tactile-brass h-12 w-full rounded-[10px] bg-brass text-[15.5px] font-bold text-on-brass active:bg-brass-pressed disabled:opacity-60'
            }
          >
            {submitting
              ? '開始中…'
              : resolvedMachineName
                ? `「${resolvedMachineName}」で実戦を開始`
                : 'この内容で実戦を開始'}
          </button>
        </footer>
      </div>
    </div>
  );
}
