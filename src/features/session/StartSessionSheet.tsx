import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, Check, Coins, Loader2, Plus, Search, X } from 'lucide-react';
import { CompactSelect, type CompactSelectGroup } from '../../components/CompactSelect';
import { FavoriteStar } from '../../components/FavoriteStar';
import { createId, db } from '../../db/database';
import {
  buildHallSnapshotFromPreset,
  normalizeCompareKey,
  sortPresetsByOrder,
} from '../../db/normalize';
import {
  extractCatalogSpecMetrics,
  filterAndSortCatalogMachines,
} from '../../db/catalogSearch';
import {
  CATALOG_GROUP_OPTIONS,
  fetchMachineCatalog,
  getCatalogCategoryGroup,
  getCatalogCategoryLabel,
  getCatalogGroupLabel,
  normalizeMachineCategory,
  type CanonicalMachineCategory,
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

const EMPTY_RATE_DRAFT: ExchangeRateDraft = {
  type: 'none',
  loanText: '',
  exchangeText: '',
};

const MACHINE_GROUP_ORDER: readonly (CanonicalMachineCategory | 'uncategorized')[] = [
  'smart-at',
  'smart-bt',
  'smart-a-art',
  'juggler',
  'medal-normal',
  'medal-at',
  'pachinko-middle',
  'pachinko-light',
  'pachinko-ama',
  'uncategorized',
];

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

function getMachineOptgroupLabel(key: CanonicalMachineCategory | 'uncategorized'): string {
  if (key === 'uncategorized') return '未分類';
  const groupPrefix = `${getCatalogGroupLabel(getCatalogCategoryGroup(key))}：`;
  return `${groupPrefix}${getCatalogCategoryLabel(key)}`;
}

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
  const [selectedMachineChoice, setSelectedMachineChoice] = useState<string>('');
  const [selectedCatalogEntry, setSelectedCatalogEntry] = useState<CatalogMachineEntry | null>(
    null
  );
  const [manualMachineName, setManualMachineName] = useState('');
  const [manualMachineCategory, setManualMachineCategory] = useState<MachineCategory | ''>('');
  const [saveUnregisteredMachine, setSaveUnregisteredMachine] = useState(false);

  const [catalogItems, setCatalogItems] = useState<CatalogMachineEntry[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogGroup, setCatalogGroup] = useState<'all' | CatalogMachineGroup>('all');
  const [togglingCatalogFavId, setTogglingCatalogFavId] = useState<string | null>(null);

  const [carryInMedalsText, setCarryInMedalsText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [machineError, setMachineError] = useState<string | null>(null);
  const machineSelectRef = useRef<HTMLSelectElement | null>(null);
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
    setSelectedMachineChoice('');
    setSelectedCatalogEntry(null);
    setManualMachineName('');
    setManualMachineCategory('');
    setSaveUnregisteredMachine(false);
    setCatalogQuery('');
    setCatalogGroup('all');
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

  const filteredCatalog = useMemo(
    () =>
      filterAndSortCatalogMachines(catalogItems, {
        query: catalogQuery,
        group: catalogGroup,
        isFavorite: (entry) => Boolean(findRegisteredForEntry(entry)?.isFavorite),
      }),
    [catalogItems, catalogQuery, catalogGroup, registeredByCatalogId, registeredByKey]
  );

  const filteredFavorites = useMemo(() => {
    if (machineGroupFilter === 'all') return favoriteMachinesAll;
    return favoriteMachinesAll.filter(
      (m) => m.category && getCatalogCategoryGroup(m.category) === machineGroupFilter
    );
  }, [favoriteMachinesAll, machineGroupFilter]);

  const favoriteSelectGroups = useMemo<CompactSelectGroup[]>(() => {
    const map = new Map<CanonicalMachineCategory | 'uncategorized', MachinePreset[]>();
    for (const m of filteredFavorites) {
      const key: CanonicalMachineCategory | 'uncategorized' = m.category
        ? normalizeMachineCategory(m.category)
        : 'uncategorized';
      const list = map.get(key);
      if (list) list.push(m);
      else map.set(key, [m]);
    }
    const groups: CompactSelectGroup[] = [];
    for (const k of MACHINE_GROUP_ORDER) {
      const items = map.get(k);
      if (items && items.length > 0) {
        groups.push({
          key: k,
          label: getMachineOptgroupLabel(k),
          options: items.map((m) => ({
            value: `preset:${m.id}`,
            label: m.name,
          })),
        });
      }
    }
    groups.push({
      key: 'other-group',
      label: 'その他',
      options: [{ value: 'other', label: 'その他（機種名を手動で入力）' }],
    });
    return groups;
  }, [filteredFavorites]);

  const selectedMachinePreset = useMemo(() => {
    if (machineTab !== 'favorites' || !selectedMachineChoice.startsWith('preset:')) return null;
    const id = selectedMachineChoice.slice('preset:'.length);
    return machines.find((m) => m.id === id) ?? null;
  }, [machineTab, selectedMachineChoice, machines]);

  const presetNameSet = useMemo(
    () => new Set(machines.map((m) => m.name.trim().toLowerCase())),
    [machines]
  );

  const isManualOther = machineTab === 'favorites' && selectedMachineChoice === 'other';
  const resolvedMachineName =
    machineTab === 'catalog'
      ? (selectedCatalogEntry?.name ?? '')
      : isManualOther
        ? manualMachineName.trim()
        : (selectedMachinePreset?.name ?? '');

  const isUnregisteredMachine =
    isManualOther &&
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

  const handleToggleFavoriteInSheet = async (entry: CatalogMachineEntry) => {
    if (togglingCatalogFavId === entry.catalogId) return;
    setTogglingCatalogFavId(entry.catalogId);
    try {
      const existing = findRegisteredForEntry(entry);
      if (existing) {
        const next = !existing.isFavorite;
        await setMachineFavorite(existing.id, next);
        onNotify(
          next
            ? `「${entry.name}」をお気に入りに登録しました`
            : `「${entry.name}」のお気に入りを解除しました`
        );
        return;
      }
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
    } catch {
      onNotify('お気に入りの更新に失敗しました', 'error');
    } finally {
      setTogglingCatalogFavId(null);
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
      const msg =
        machineTab === 'catalog'
          ? '機種一覧から機種を選択してください'
          : isManualOther
            ? '機種名を入力してください'
            : '機種を選択してください';
      setMachineError(msg);
      if (isManualOther) {
        manualMachineInputRef.current?.focus();
      } else if (machineTab === 'favorites') {
        machineSelectRef.current?.focus();
      }
      return;
    }
    setMachineError(null);
    setSubmitting(true);
    try {
      let resolvedMachineId: string | null = null;
      let resolvedCategory: MachineCategory | undefined;

      if (machineTab === 'catalog' && selectedCatalogEntry) {
        const matchedExisting = findRegisteredForEntry(selectedCatalogEntry);
        resolvedMachineId = matchedExisting?.id ?? null;
        resolvedCategory = selectedCatalogEntry.category;
      } else if (isManualOther) {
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
      } else if (selectedMachinePreset) {
        resolvedMachineId = selectedMachinePreset.id;
        resolvedCategory = selectedMachinePreset.category;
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
      setSelectedMachineChoice('');
      setSelectedCatalogEntry(null);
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

        {/* 機種選択（2タブ：★お気に入りプルダウン / 📖全機種から探す） */}
        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="start-machine-select"
              className="flex items-center text-[13px] font-medium text-pewter"
            >
              機種
              <RequiredBadge />
            </label>
          </div>

          {/* 2タブ切替 */}
          <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-[8px] border border-hairline bg-obsidian p-1">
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
              <span>全機種から探す</span>
            </button>
          </div>

          {machineTab === 'favorites' ? (
            <div className="mt-2.5 space-y-2">
              {favoriteMachinesAll.length > 0 && (
                <div className="grid grid-cols-4 gap-1 rounded-[8px] border border-hairline bg-obsidian p-1">
                  {CATALOG_GROUP_OPTIONS.map((opt) => {
                    const active = machineGroupFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setMachineGroupFilter(opt.id);
                          if (
                            selectedMachinePreset &&
                            opt.id !== 'all' &&
                            (!selectedMachinePreset.category ||
                              getCatalogCategoryGroup(selectedMachinePreset.category) !== opt.id)
                          ) {
                            setSelectedMachineChoice('');
                          }
                        }}
                        className={`h-7 rounded-[6px] text-[11.5px] font-semibold transition-colors ${
                          active ? 'bg-brass text-on-brass' : 'text-pewter active:text-chalk'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              )}

              <CompactSelect
                id="start-machine-select"
                selectRef={machineSelectRef}
                value={selectedMachineChoice}
                ariaInvalid={Boolean(machineError && !isManualOther)}
                ariaDescribedBy={machineError ? 'start-machine-error' : undefined}
                placeholder={
                  favoriteMachinesAll.length > 0
                    ? 'お気に入り機種から選択'
                    : 'お気に入り未登録（手動入力 or 全機種タブへ）'
                }
                groups={favoriteSelectGroups}
                onChange={(val) => {
                  setSelectedMachineChoice(val);
                  if (machineError && val && val !== 'other') setMachineError(null);
                  if (val !== 'other') {
                    setSaveUnregisteredMachine(false);
                  }
                }}
                className={`h-11 w-full rounded-[8px] border bg-obsidian px-3 text-chalk ${
                  machineError && !isManualOther
                    ? 'border-crimson focus-within:border-crimson'
                    : 'border-hairline focus-within:border-brass'
                }`}
                textClassName="text-[13.5px] font-medium"
              />

              {selectedMachinePreset && selectedMachinePreset.memo && (
                <div className="rounded-[6px] border border-hairline bg-obsidian px-3 py-2 text-[12px] text-pewter">
                  {selectedMachinePreset.memo}
                </div>
              )}

              {!isManualOther && <FieldError id="start-machine-error" message={machineError} />}

              {isManualOther && (
                <div className="space-y-2 rounded-[8px] border border-hairline bg-obsidian p-3">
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
              )}
            </div>
          ) : (
            <div className="mt-2.5 space-y-2.5 rounded-[8px] border border-hairline bg-obsidian p-2.5">
              {/* 選択中のカタログ機種プレビュー */}
              {selectedCatalogEntry && (
                <div className="flex items-center justify-between gap-2 rounded-[7px] border border-brass/60 bg-brass/12 px-2.5 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 shrink-0 text-brass" />
                      <span className="truncate text-[13px] font-semibold text-chalk">
                        {selectedCatalogEntry.name}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10.5px] text-pewter">
                      <span>{getCatalogCategoryLabel(selectedCatalogEntry.category)}</span>
                      {selectedCatalogEntry.counterDefs.length > 0 && (
                        <span className="text-brass">
                          判別 {selectedCatalogEntry.counterDefs.length}項目
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={togglingCatalogFavId === selectedCatalogEntry.catalogId}
                    onClick={() => void handleToggleFavoriteInSheet(selectedCatalogEntry)}
                    aria-label="お気に入りを切り替え"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-hairline bg-panel active:scale-95"
                  >
                    <FavoriteStar
                      active={Boolean(findRegisteredForEntry(selectedCatalogEntry)?.isFavorite)}
                      size="md"
                      glow
                    />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-4 gap-1 rounded-[7px] border border-hairline bg-panel p-1">
                {CATALOG_GROUP_OPTIONS.map((opt) => {
                  const active = catalogGroup === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setCatalogGroup(opt.id)}
                      className={`h-7 rounded-[5px] text-[11px] font-semibold transition-colors ${
                        active ? 'bg-brass text-on-brass' : 'text-pewter active:text-chalk'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-pewter" />
                <input
                  type="text"
                  value={catalogQuery}
                  onChange={(e) => setCatalogQuery(e.target.value)}
                  placeholder="機種名・メーカー・条件（例：単価>=3.8）"
                  className="h-10 w-full rounded-[6px] border border-hairline bg-panel pr-8 pl-8 text-[16px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none sm:text-[13.5px]"
                />
                {catalogQuery && (
                  <button
                    type="button"
                    aria-label="検索をクリア"
                    onClick={() => setCatalogQuery('')}
                    className="absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center text-pewter"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {catalogLoading ? (
                <div className="flex items-center justify-center gap-2 py-6 text-[12.5px] text-pewter">
                  <Loader2 className="h-4 w-4 animate-spin text-brass" />
                  機種一覧を読み込み中…
                </div>
              ) : catalogError ? (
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
              ) : filteredCatalog.length === 0 ? (
                <div className="space-y-2 py-4 text-center">
                  <p className="text-[12px] text-pewter">一致する機種が見つかりませんでした</p>
                  {catalogQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setManualMachineName(catalogQuery.trim());
                        setMachineTab('favorites');
                        setSelectedMachineChoice('other');
                      }}
                      className="rounded-[6px] border border-brass/50 bg-brass/15 px-3 py-1.5 text-[12px] font-semibold text-brass"
                    >
                      「{catalogQuery.trim()}」を手動入力で開始する
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between text-[11px] text-pewter">
                    <span>{filteredCatalog.length}件（タップでそのまま選択・開始）</span>
                  </div>
                  <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
                    {filteredCatalog.slice(0, 60).map((entry) => {
                      const isSelected = selectedCatalogEntry?.catalogId === entry.catalogId;
                      const isFav = Boolean(findRegisteredForEntry(entry)?.isFavorite);
                      const metrics = extractCatalogSpecMetrics(entry);
                      return (
                        <button
                          key={entry.catalogId}
                          type="button"
                          onClick={() => {
                            setSelectedCatalogEntry(entry);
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
                              {isFav && <FavoriteStar active size="sm" />}
                              <span className="truncate text-[13px] font-semibold text-chalk">
                                {entry.name}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-pewter">
                              <span>{getCatalogCategoryLabel(entry.category)}</span>
                              {metrics.coinPriceNum !== null && (
                                <span className="font-num text-brass">
                                  単価{metrics.coinPriceNum.toFixed(1)}円
                                </span>
                              )}
                              {metrics.firstHitDenom !== null && (
                                <span className="font-num">
                                  1/{Math.round(metrics.firstHitDenom)}
                                </span>
                              )}
                              {entry.counterDefs.length > 0 && (
                                <span className="font-num text-pewter/80">
                                  判別{entry.counterDefs.length}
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
                    {filteredCatalog.length > 60 && (
                      <p className="py-1 text-center text-[11px] text-pewter">
                        ほか {filteredCatalog.length - 60}件あります。キーワードで絞り込んでください。
                      </p>
                    )}
                  </div>
                </>
              )}

              <FieldError id="start-machine-error" message={machineError} />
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
