import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, Check, Coins, Loader2, Pencil, Plus, Search, X } from 'lucide-react';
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
import { BottomSheet } from '../../components/BottomSheet';
import { FieldError, OptionalBadge, RequiredBadge } from '../../components/FormFieldMeta';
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

  const [carryInMedalsText, setCarryInMedalsText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [machineError, setMachineError] = useState<string | null>(null);
  const manualMachineInputRef = useRef<HTMLInputElement | null>(null);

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
    setMachineTab(favoriteMachinesAll.length > 0 ? 'favorites' : 'catalog');
    setMachineGroupFilter('all');
    setMachineQuery('');
    setSelectedItemKey('');
    setManualMode(false);
    setManualMachineName('');
    setManualMachineCategory('');
    setSaveUnregisteredMachine(false);
    setCarryInMedalsText(
      initialCarryInMedals && initialCarryInMedals > 0 ? String(initialCarryInMedals) : ''
    );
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

  // お気に入りタブ用の統一リスト（検索・カテゴリー分類対応）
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
        // カタログ対応がある機種はクエリ検索エンジン（単価>=等も含む）で判定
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

  // 全機種タブ用の統一リスト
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

  // 選択中のアイテムを解決（タブを切り替えても選択を維持）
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
    // 誤タップ防止：すでにお気に入り済みの場合はマイリストから解除してもらう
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

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="実戦を開始"
      subtitle="各台ごとに記録・ノリ打ちは解散時に日単位でまとめて精算できます"
      footer={
        <button
          type="button"
          disabled={submitting}
          onClick={handleStart}
          className="tactile-brass h-13 w-full rounded-[10px] bg-brass text-[16px] font-bold text-on-brass active:bg-brass-pressed"
        >
          {submitting ? '開始中…' : 'この内容で実戦を開始'}
        </button>
      }
    >
      <div className="space-y-5">
        {/* 店舗選択 */}
        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="start-hall"
              className="flex items-center text-[13px] font-medium text-pewter"
            >
              店舗
              <OptionalBadge />
            </label>
            <button
              type="button"
              onClick={() => setCreatingHall((v) => !v)}
              className="flex items-center gap-1 text-[12px] font-medium text-brass"
            >
              <Plus className="h-3.5 w-3.5" />
              {creatingHall ? '一覧から選ぶ' : '新規店舗を登録'}
            </button>
          </div>

          {!creatingHall ? (
            <>
              <CompactSelect
                id="start-hall"
                value={selectedHallId}
                onChange={setSelectedHallId}
                options={hallSelectOptions}
                className="mt-1.5 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-chalk"
                textClassName="text-[13.5px] font-medium"
              />

              {selectedHall && (selectedHall.exchangeRateLabel || selectedHall.replayMemo) && (
                <div className="mt-2 rounded-[6px] border border-hairline bg-obsidian px-3 py-2 text-[12px]">
                  {selectedHall.exchangeRateLabel && (
                    <div className="flex items-center gap-2">
                      <span className="text-pewter">交換率</span>
                      <span className="font-medium text-brass">
                        {selectedHall.exchangeRateLabel}
                      </span>
                    </div>
                  )}
                  {selectedHall.replayMemo && (
                    <p
                      className={
                        selectedHall.exchangeRateLabel ? 'mt-1 text-pewter' : 'text-pewter'
                      }
                    >
                      {selectedHall.replayMemo}
                    </p>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="mt-2 space-y-2.5 rounded-[8px] border border-hairline bg-obsidian p-3">
              <input
                type="text"
                value={newHallName}
                onChange={(e) => setNewHallName(e.target.value)}
                placeholder="店舗名（例：アイランド秋葉原店）"
                className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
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
                className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
              <button
                type="button"
                onClick={handleQuickCreateHall}
                className="h-10 w-full rounded-[6px] border border-brass/50 bg-brass/15 text-[13px] font-semibold text-brass"
              >
                この店舗をマイリスト保存して選択
              </button>
            </div>
          )}
        </div>

        {/* 機種選択（★お気に入り / 📖全機種 の統一リストUI ＋ 手動入力切替） */}
        <div>
          <div className="flex items-center justify-between">
            <span className="flex items-center text-[13px] font-medium text-pewter">
              機種
              <RequiredBadge />
            </span>
            <button
              type="button"
              onClick={() => {
                setManualMode((prev) => !prev);
                setMachineError(null);
              }}
              className="flex items-center gap-1 text-[12px] font-medium text-brass"
            >
              {manualMode ? (
                <>
                  <BookOpen className="h-3.5 w-3.5" />
                  一覧から選ぶ
                </>
              ) : (
                <>
                  <Pencil className="h-3.5 w-3.5" />
                  手動で入力
                </>
              )}
            </button>
          </div>

          {manualMode ? (
            <div className="mt-2 space-y-2 rounded-[8px] border border-hairline bg-obsidian p-3">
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
                className={`h-10 w-full rounded-[6px] border bg-panel px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:outline-none ${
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
                      className="h-9 w-full rounded-[6px] border border-hairline bg-panel px-2.5 text-chalk"
                      textClassName="text-[12.5px]"
                    />
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="mt-1.5 space-y-2.5">
              {/* 2タブ切替：★お気に入り / 全機種 */}
              <div className="grid grid-cols-2 gap-1 rounded-[8px] border border-hairline bg-obsidian p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMachineTab('favorites');
                    setMachineError(null);
                  }}
                  className={`flex h-9 items-center justify-center gap-1.5 rounded-[6px] text-[12px] font-semibold transition-colors ${
                    machineTab === 'favorites'
                      ? 'bg-brass text-on-brass'
                      : 'text-pewter active:text-chalk'
                  }`}
                >
                  <FavoriteStar
                    active
                    size="sm"
                    tone={machineTab === 'favorites' ? 'on-brass' : 'default'}
                  />
                  <span>お気に入り</span>
                  <span
                    className={`font-num text-[11px] ${
                      machineTab === 'favorites' ? 'text-on-brass/80' : 'text-pewter/75'
                    }`}
                  >
                    {favoriteMachinesAll.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMachineTab('catalog');
                    setMachineError(null);
                  }}
                  className={`flex h-9 items-center justify-center gap-1.5 rounded-[6px] text-[12px] font-semibold transition-colors ${
                    machineTab === 'catalog'
                      ? 'bg-brass text-on-brass'
                      : 'text-pewter active:text-chalk'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>全機種</span>
                  {catalogItems.length > 0 && (
                    <span
                      className={`font-num text-[11px] ${
                        machineTab === 'catalog' ? 'text-on-brass/80' : 'text-pewter/75'
                      }`}
                    >
                      {catalogItems.length}
                    </span>
                  )}
                </button>
              </div>

              <div className="space-y-2.5 rounded-[8px] border border-hairline bg-obsidian p-2.5">
                {/* 選択中の機種プレビュー */}
                {selectedItem && (
                  <div className="flex items-center justify-between gap-2 rounded-[7px] border border-brass/60 bg-brass/12 px-2.5 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 shrink-0 text-brass" />
                        <span className="truncate text-[13px] font-semibold text-chalk">
                          {selectedItem.name}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10.5px] text-pewter">
                        {selectedItem.category && (
                          <span>{getCatalogCategoryLabel(selectedItem.category)}</span>
                        )}
                        {selectedItem.coinPriceNum !== null && (
                          <span className="font-num text-brass">
                            単価{selectedItem.coinPriceNum.toFixed(1)}円
                          </span>
                        )}
                        {selectedItem.counterCount > 0 && (
                          <span className="text-brass">判別 {selectedItem.counterCount}項目</span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={togglingFavKey === selectedItem.key}
                      onClick={() => void handleToggleFavoriteItem(selectedItem)}
                      aria-label="お気に入りを切り替え"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-hairline bg-panel active:scale-95"
                    >
                      <FavoriteStar active={selectedItem.isFavorite} size="md" glow />
                    </button>
                  </div>
                )}

                {/* カテゴリー分類（お気に入り・全機種共通） */}
                <div className="grid grid-cols-4 gap-1 rounded-[7px] border border-hairline bg-panel p-1">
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

                {/* 検索バー（お気に入り・全機種共通） */}
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-pewter" />
                  <input
                    type="text"
                    value={machineQuery}
                    onChange={(e) => setMachineQuery(e.target.value)}
                    placeholder={
                      machineTab === 'favorites'
                        ? 'お気に入り内を検索（機種名・単価>=3.8 等）'
                        : '全機種から検索（機種名・メーカー・単価>=3.8）'
                    }
                    className="h-10 w-full rounded-[6px] border border-hairline bg-panel pr-8 pl-8 text-[16px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none sm:text-[13.5px]"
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

                {/* 機種リスト本体 */}
                {machineTab === 'catalog' && catalogLoading ? (
                  <div className="flex items-center justify-center gap-2 py-6 text-[12.5px] text-pewter">
                    <Loader2 className="h-4 w-4 animate-spin text-brass" />
                    機種一覧を読み込み中…
                  </div>
                ) : machineTab === 'catalog' && catalogError ? (
                  <div className="space-y-2 rounded-[6px] border border-crimson/30 bg-crimson/10 p-3 text-center text-[12px] text-crimson">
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
                  <div className="space-y-2 py-4 text-center">
                    <p className="text-[12px] text-pewter">
                      {machineTab === 'favorites' && favoriteMachinesAll.length === 0
                        ? 'お気に入り登録済みの機種はまだありません'
                        : '一致する機種が見つかりませんでした'}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {machineTab === 'favorites' && (
                        <button
                          type="button"
                          onClick={() => setMachineTab('catalog')}
                          className="rounded-[6px] border border-brass/50 bg-brass/15 px-3 py-1.5 text-[12px] font-semibold text-brass"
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
                  <>
                    <div className="flex items-center justify-between text-[11px] text-pewter">
                      <span>{activeListItems.length}件（タップで選択）</span>
                    </div>
                    <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
                      {activeListItems.slice(0, 60).map((item) => {
                        const isSelected = selectedItem?.key === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => {
                              setSelectedItemKey(item.key);
                              if (machineError) setMachineError(null);
                            }}
                            className={`flex w-full items-center justify-between gap-2 rounded-[6px] border px-2.5 py-2 text-left transition-colors ${
                              isSelected
                                ? 'border-brass bg-brass/15'
                                : 'border-hairline bg-panel active:border-brass/60'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1">
                                {item.isFavorite && <FavoriteStar active size="sm" />}
                                <span className="truncate text-[13px] font-semibold text-chalk">
                                  {item.name}
                                </span>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-pewter">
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
                              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[4px] bg-brass px-2 py-0.5 text-[10.5px] font-bold text-on-brass">
                                <Check className="h-3 w-3" />
                                選択中
                              </span>
                            ) : (
                              <span className="shrink-0 text-[11px] font-medium text-pewter">
                                選択
                              </span>
                            )}
                          </button>
                        );
                      })}
                      {activeListItems.length > 60 && (
                        <p className="py-1 text-center text-[11px] text-pewter">
                          ほか {activeListItems.length - 60}件あります。キーワードで絞り込んでください。
                        </p>
                      )}
                    </div>
                  </>
                )}

                <FieldError id="start-machine-error" message={machineError} />
              </div>
            </div>
          )}
        </div>

        {/* 持ち込みメダル（台移動時や貯メダル開始用・任意） */}
        <div
          className={`rounded-[8px] border p-3 ${
            carryInMedalsText
              ? 'border-brass/40 bg-brass/10'
              : 'border-hairline bg-obsidian/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="start-carry-in-medals"
              className="flex items-center gap-1.5 text-[12px] font-medium text-chalk"
            >
              <Coins className="h-3.5 w-3.5 text-brass" />
              持ち込みメダル（枚）
              <OptionalBadge />
            </label>
            {carryInMedalsText && (
              <button
                type="button"
                onClick={() => setCarryInMedalsText('')}
                className="text-[11px] text-pewter active:text-chalk"
              >
                クリア
              </button>
            )}
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <input
              id="start-carry-in-medals"
              type="text"
              inputMode="numeric"
              value={carryInMedalsText}
              onChange={(e) => setCarryInMedalsText(e.target.value.replace(/[^\d]/g, ''))}
              placeholder="台移動の持ちメダルがあれば入力（例：1200）"
              className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 font-num text-[15px] font-semibold text-chalk placeholder:font-sans placeholder:text-[12px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
            />
          </div>
          {initialCarryInMedals && initialCarryInMedals > 0 && carryInMedalsText && (
            <p className="mt-1 text-[11px] text-brass">
              前の台の持ちメダルを引き継いでいます（このまま開始すると実戦画面に反映されます）
            </p>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
