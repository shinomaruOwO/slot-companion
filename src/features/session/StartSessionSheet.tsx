import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronDown, Coins, X } from 'lucide-react';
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
  fetchMachineCatalog,
  findMatchingCatalogEntry,
  getCatalogCategoryGroup,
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
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import {
  parseMedalInputText,
  type ExchangeRateDraft,
} from '../../components/ExchangeRateSelector';
import { toDateKey } from './calculations';
import { StartSessionHallSection } from './StartSessionHallSection';
import {
  StartSessionMachineList,
  type MachineSourceTab,
  type SelectedMachineItem,
} from './StartSessionMachineList';

interface StartSessionSheetProps {
  open: boolean;
  onClose: () => void;
  defaultDateKey?: string;
  initialHallId?: string | null;
  initialCarryInMedals?: number | null;
  onStarted: (session: SessionRecord) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

const EMPTY_RATE_DRAFT: ExchangeRateDraft = {
  type: 'none',
  loanText: '',
  exchangeText: '',
};

export function StartSessionSheet({
  open,
  onClose,
  defaultDateKey,
  initialHallId,
  initialCarryInMedals,
  onStarted,
  onNotify,
}: StartSessionSheetProps) {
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

  const loadCatalog = useCallback(async (forceReload = false) => {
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
  }, []);

  useEffect(() => {
    if (!open || catalogItems.length > 0 || catalogLoading || catalogError) return;
    void loadCatalog(false);
  }, [open, catalogItems.length, catalogLoading, catalogError, loadCatalog]);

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

  const findRegisteredForEntry = useCallback(
    (entry: CatalogMachineEntry): MachinePreset | undefined =>
      registeredByCatalogId.get(entry.catalogId) ??
      registeredByKey.get(normalizeCompareKey(entry.name)),
    [registeredByCatalogId, registeredByKey]
  );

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
  }, [catalogItems, machineQuery, machineGroupFilter, findRegisteredForEntry]);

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
  }, [selectedItemKey, manualMode, machines, catalogItems, findRegisteredForEntry]);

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
      className="fixed inset-0 z-50 flex flex-col justify-end bg-black/55 pt-10 backdrop-blur-[2px] lg:items-center lg:justify-center lg:p-6"
    >
      <div className="sheet-panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-[28px] bg-obsidian shadow-2xl lg:max-h-[88dvh] lg:w-full lg:max-w-[680px] lg:rounded-[22px]">
        {/* 上部ヘッダー（×ボタンのみで閉じる・スワイプ誤閉じなし） */}
        <header className="shrink-0 border-b border-hairline bg-panel">
          <div className="flex justify-center pt-2 pb-0.5 lg:hidden">
            <span aria-hidden="true" className="h-[5px] w-9 rounded-full bg-pewter/35" />
          </div>
          <div className="flex items-center justify-between gap-2 px-4 pt-1.5 pb-3 lg:py-3">
            <div className="min-w-0">
              <h2 className="text-[17px] font-bold tracking-tight text-chalk">実戦を開始</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="閉じる"
              className="hit-44 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-panel-raised text-pewter active:opacity-70"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 店舗：初めからプルダウンで1タップ選択 ＋ 新規登録ボタン */}
          <StartSessionHallSection
            selectedHallId={selectedHallId}
            selectedHall={selectedHall}
            hallSelectOptions={hallSelectOptions}
            creatingHall={creatingHall}
            newHallName={newHallName}
            newHallRateDraft={newHallRateDraft}
            newHallReplayMemo={newHallReplayMemo}
            onSelectHall={(val) => {
              setSelectedHallId(val);
              setCreatingHall(false);
            }}
            onToggleCreatingHall={() => setCreatingHall((v) => !v)}
            onChangeNewHallName={setNewHallName}
            onChangeNewHallRateDraft={setNewHallRateDraft}
            onChangeNewHallReplayMemo={setNewHallReplayMemo}
            onQuickCreateHall={handleQuickCreateHall}
          />
        </header>

        {/* メイン領域：機種選択（残りスペースを100%活用） */}
        <StartSessionMachineList
          manualMode={manualMode}
          machineTab={machineTab}
          machineGroupFilter={machineGroupFilter}
          searchOpen={searchOpen}
          machineQuery={machineQuery}
          searchInputRef={searchInputRef}
          manualMachineInputRef={manualMachineInputRef}
          favoriteCount={favoriteMachinesAll.length}
          catalogCount={catalogItems.length}
          selectedItem={selectedItem}
          togglingFavKey={togglingFavKey}
          manualMachineName={manualMachineName}
          manualMachineCategory={manualMachineCategory}
          saveUnregisteredMachine={saveUnregisteredMachine}
          isUnregisteredMachine={isUnregisteredMachine}
          machineError={machineError}
          catalogLoading={catalogLoading}
          catalogError={catalogError}
          activeListItems={activeListItems}
          listSwipe={listSwipe}
          onSelectTab={(nextTab) => {
            setManualMode(false);
            setMachineTab(nextTab);
            setMachineError(null);
          }}
          onToggleManualMode={() => {
            setManualMode((prev) => !prev);
            setMachineError(null);
          }}
          onChangeGroupFilter={setMachineGroupFilter}
          onToggleSearchOpen={() => {
            setSearchOpen((prev) => {
              const next = !prev;
              if (next) {
                window.setTimeout(() => searchInputRef.current?.focus(), 30);
              }
              return next;
            });
          }}
          onChangeQuery={setMachineQuery}
          onToggleFavoriteItem={(item) => void handleToggleFavoriteItem(item)}
          onChangeManualName={(val) => {
            setManualMachineName(val);
            if (machineError && val.trim()) setMachineError(null);
          }}
          onChangeManualCategory={setManualMachineCategory}
          onChangeSaveUnregistered={setSaveUnregisteredMachine}
          onReloadCatalog={() => void loadCatalog(true)}
          onSelectItemKey={(key) => {
            setSelectedItemKey(key);
            if (machineError) setMachineError(null);
          }}
          onSwitchToManualWithQuery={(query) => {
            setManualMachineName(query);
            setManualMode(true);
          }}
        />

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
            className={`h-12 w-full rounded-full text-[15.5px] font-bold transition-colors disabled:opacity-60 ${
              resolvedMachineName
                ? 'bg-brass text-on-brass active:bg-brass-pressed'
                : 'bg-panel-raised text-pewter active:text-chalk'
            }`}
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
