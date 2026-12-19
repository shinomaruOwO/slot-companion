import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, Check, Coins, Loader2, Plus, Search } from 'lucide-react';
import { FavoriteStar } from '../../components/FavoriteStar';
import { createId, db } from '../../db/database';
import {
  buildHallSnapshotFromPreset,
  normalizeCompareKey,
  sortPresetsByOrder,
} from '../../db/normalize';
import {
  CATALOG_GROUP_OPTIONS,
  fetchMachineCatalog,
  filterCatalogMachines,
  getCatalogCategoryGroup,
  getCatalogCategoryLabel,
  getCatalogGroupLabel,
  normalizeMachineCategory,
  type CanonicalMachineCategory,
  type CatalogMachineEntry,
  type CatalogMachineGroup,
} from '../../db/presetCatalog';
import { createHallPreset, createMachinePreset, startNewSession } from '../../db/repositories';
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

  const [selectedHallId, setSelectedHallId] = useState<string>('none');
  const [creatingHall, setCreatingHall] = useState(false);
  const [newHallName, setNewHallName] = useState('');
  const [newHallRateDraft, setNewHallRateDraft] = useState<ExchangeRateDraft>(EMPTY_RATE_DRAFT);
  const [newHallReplayMemo, setNewHallReplayMemo] = useState('');

  const [machineGroupFilter, setMachineGroupFilter] = useState<'all' | CatalogMachineGroup>('all');
  const [selectedMachineChoice, setSelectedMachineChoice] = useState<string>('');
  const [manualMachineName, setManualMachineName] = useState('');
  const [manualMachineCategory, setManualMachineCategory] = useState<MachineCategory | ''>('');
  const [creatingMachine, setCreatingMachine] = useState(false);
  const [machineCreateTab, setMachineCreateTab] = useState<'catalog' | 'manual'>('catalog');
  const [catalogItems, setCatalogItems] = useState<CatalogMachineEntry[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogGroup, setCatalogGroup] = useState<'all' | CatalogMachineGroup>('all');
  const [catalogImportingId, setCatalogImportingId] = useState<string | null>(null);
  const [newMachineName, setNewMachineName] = useState('');
  const [newMachineCategory, setNewMachineCategory] = useState<MachineCategory | ''>('');
  const [newMachineMemo, setNewMachineMemo] = useState('');
  const [saveUnregisteredMachine, setSaveUnregisteredMachine] = useState(false);
  const [carryInMedalsText, setCarryInMedalsText] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [machineError, setMachineError] = useState<string | null>(null);
  const machineSelectRef = useRef<HTMLSelectElement | null>(null);
  const manualMachineInputRef = useRef<HTMLInputElement | null>(null);

  // シートが開いたタイミングで直近店舗・当日店舗を自動選択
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
    setCreatingMachine(false);
    setMachineCreateTab('catalog');
    setCatalogQuery('');
    setCatalogGroup('all');
    setMachineGroupFilter('all');
    setSelectedMachineChoice('');
    setManualMachineName('');
    setManualMachineCategory('');
    setNewMachineName('');
    setNewMachineCategory('');
    setNewMachineMemo('');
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
      setCatalogError(err instanceof Error ? err.message : 'カタログの読み込みに失敗しました');
    } finally {
      setCatalogLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !creatingMachine || catalogItems.length > 0 || catalogLoading || catalogError) return;
    void loadCatalog(false);
  }, [open, creatingMachine, catalogItems.length, catalogLoading, catalogError]);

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

  const filteredCatalog = useMemo(
    () => filterCatalogMachines(catalogItems, catalogQuery, catalogGroup),
    [catalogItems, catalogQuery, catalogGroup]
  );

  const handleImportFromCatalog = async (entry: CatalogMachineEntry) => {
    const existing =
      registeredByCatalogId.get(entry.catalogId) ??
      registeredByKey.get(normalizeCompareKey(entry.name));
    if (existing) {
      setMachineGroupFilter('all');
      setSelectedMachineChoice(`preset:${existing.id}`);
      setCreatingMachine(false);
      onNotify(`「${existing.name}」は登録済みのため選択しました`);
      return;
    }
    setCatalogImportingId(entry.catalogId);
    try {
      const defs = entry.counterDefs.map((d) => ({ ...d, id: d.id || createId() }));
      const created = await createMachinePreset({
        catalogId: entry.catalogId,
        name: entry.name,
        category: entry.category,
        memo: entry.memo,
        counterDefs: defs,
      });
      setMachineGroupFilter('all');
      setSelectedMachineChoice(`preset:${created.id}`);
      setCreatingMachine(false);
      setCatalogQuery('');
      onNotify(
        defs.length > 0
          ? `「${created.name}」を取り込んで選択しました（判別 ${defs.length}項目）`
          : `「${created.name}」を取り込んで選択しました`
      );
    } catch {
      onNotify('カタログからの取り込みに失敗しました', 'error');
    } finally {
      setCatalogImportingId(null);
    }
  };

  const filteredMachines = useMemo(() => {
    if (machineGroupFilter === 'all') return machines;
    return machines.filter(
      (m) => m.category && getCatalogCategoryGroup(m.category) === machineGroupFilter
    );
  }, [machines, machineGroupFilter]);

  const favoriteMachines = useMemo(
    () => filteredMachines.filter((m) => m.isFavorite),
    [filteredMachines]
  );

  const groupedMachines = useMemo(() => {
    const groups: { key: string; label: string; items: MachinePreset[] }[] = [];
    const favs = filteredMachines.filter((m) => m.isFavorite);
    if (favs.length > 0) {
      groups.push({
        key: 'favorite',
        label: '★ お気に入り',
        items: favs,
      });
    }
    const map = new Map<CanonicalMachineCategory | 'uncategorized', MachinePreset[]>();
    for (const m of filteredMachines) {
      if (m.isFavorite) continue;
      const key: CanonicalMachineCategory | 'uncategorized' = m.category
        ? normalizeMachineCategory(m.category)
        : 'uncategorized';
      const list = map.get(key);
      if (list) list.push(m);
      else map.set(key, [m]);
    }
    for (const k of MACHINE_GROUP_ORDER) {
      const items = map.get(k);
      if (items && items.length > 0) {
        groups.push({
          key: k,
          label: getMachineOptgroupLabel(k),
          items,
        });
      }
    }
    return groups;
  }, [filteredMachines]);

  const selectedMachinePreset = useMemo(() => {
    if (!selectedMachineChoice.startsWith('preset:')) return null;
    const id = selectedMachineChoice.slice('preset:'.length);
    return machines.find((m) => m.id === id) ?? null;
  }, [selectedMachineChoice, machines]);

  const presetNameSet = useMemo(
    () => new Set(machines.map((m) => m.name.trim().toLowerCase())),
    [machines]
  );
  const isManualOther = selectedMachineChoice === 'other';
  const resolvedMachineName = isManualOther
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

  const handleQuickCreateMachine = async () => {
    const trimmed = newMachineName.trim();
    if (!trimmed) {
      onNotify('機種名を入力してください', 'error');
      return;
    }
    const existing = machines.find((m) => m.name.trim().toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      setMachineGroupFilter('all');
      setSelectedMachineChoice(`preset:${existing.id}`);
      setCreatingMachine(false);
      onNotify(`「${existing.name}」は登録済みのため選択しました`);
      return;
    }
    const created = await createMachinePreset({
      name: trimmed,
      category: newMachineCategory || undefined,
      memo: newMachineMemo,
      counterDefs: [],
    });
    setMachineGroupFilter('all');
    setSelectedMachineChoice(`preset:${created.id}`);
    setCreatingMachine(false);
    setNewMachineName('');
    setNewMachineCategory('');
    setNewMachineMemo('');
    onNotify(`「${created.name}」をマイリストに追加しました`);
  };

  const handleStart = async () => {
    const trimmedMachine = resolvedMachineName.trim();
    if (!trimmedMachine) {
      const msg = isManualOther ? '機種名を入力してください' : '機種を選択してください';
      setMachineError(msg);
      if (isManualOther) {
        manualMachineInputRef.current?.focus();
      } else {
        machineSelectRef.current?.focus();
      }
      return;
    }
    setMachineError(null);
    setSubmitting(true);
    try {
      if (saveUnregisteredMachine && isUnregisteredMachine) {
        await createMachinePreset({
          name: trimmedMachine,
          category: manualMachineCategory || undefined,
          memo: '',
          counterDefs: [],
        });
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
        machineId: selectedMachinePreset?.id ?? null,
        machineName: trimmedMachine,
        machineCategory: selectedMachinePreset?.category ?? (manualMachineCategory || undefined),
        playStyle: 'solo',
        dateKey: targetDateKey,
        carryInMedals: parsedCarryIn && parsedCarryIn > 0 ? parsedCarryIn : null,
      });
      setSelectedMachineChoice('');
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
            <label htmlFor="start-hall" className="flex items-center text-[13px] font-medium text-pewter">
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
              <select
                id="start-hall"
                value={selectedHallId}
                onChange={(e) => setSelectedHallId(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[15px] text-chalk focus:border-brass focus:outline-none"
              >
                <option value="none">店舗を指定しない</option>
                {halls.map((hall) => (
                  <option key={hall.id} value={hall.id}>
                    {hall.exchangeRateLabel
                      ? `${hall.name}（${hall.exchangeRateLabel}）`
                      : hall.name}
                  </option>
                ))}
              </select>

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

        {/* 機種選択（カテゴリー別グループ＋その他手動入力） */}
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="start-machine-select" className="flex items-center text-[13px] font-medium text-pewter">
              機種
              <RequiredBadge />
            </label>
            <button
              type="button"
              onClick={() => {
                setCreatingMachine((v) => {
                  const next = !v;
                  if (next) {
                    setMachineCreateTab('catalog');
                    setCatalogGroup(machineGroupFilter);
                    if (manualMachineName.trim()) {
                      setCatalogQuery(manualMachineName.trim());
                      if (!newMachineName) setNewMachineName(manualMachineName.trim());
                    }
                  }
                  return next;
                });
              }}
              className="flex items-center gap-1 text-[12px] font-medium text-brass"
            >
              {creatingMachine ? (
                <>
                  <Plus className="h-3.5 w-3.5 rotate-45" />
                  一覧から選ぶ
                </>
              ) : (
                <>
                  <BookOpen className="h-3.5 w-3.5" />
                  カタログ / 新規登録
                </>
              )}
            </button>
          </div>

          {!creatingMachine ? (
            <>
              {machines.length > 0 && (
                <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-[8px] border border-hairline bg-obsidian p-1">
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

              {favoriteMachines.length > 0 && (
                <div className="mt-2 space-y-1">
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-brass">
                    <FavoriteStar size="sm" />
                    <span>お気に入りから1タップ選択</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {favoriteMachines.map((m) => {
                      const active = selectedMachineChoice === `preset:${m.id}`;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setSelectedMachineChoice(`preset:${m.id}`);
                            setSaveUnregisteredMachine(false);
                            if (machineError) setMachineError(null);
                          }}
                          className={`inline-flex max-w-full items-center gap-1 rounded-[7px] border px-2.5 py-1.5 text-[12px] font-semibold transition-colors ${
                            active
                              ? 'border-brass bg-brass text-on-brass shadow-xs'
                              : 'favorite-machine-chip text-chalk active:opacity-85'
                          }`}
                        >
                          <FavoriteStar
                            size="sm"
                            tone={active ? 'on-brass' : 'default'}
                          />
                          <span className="truncate">{m.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <select
                ref={machineSelectRef}
                id="start-machine-select"
                value={selectedMachineChoice}
                aria-invalid={Boolean(machineError && !isManualOther)}
                aria-describedby={machineError ? 'start-machine-error' : undefined}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedMachineChoice(val);
                  if (machineError && val && val !== 'other') setMachineError(null);
                  if (val !== 'other') {
                    setSaveUnregisteredMachine(false);
                  }
                }}
                className={`mt-1.5 h-11 w-full rounded-[8px] border bg-obsidian px-3 text-[15px] text-chalk focus:outline-none ${
                  machineError && !isManualOther
                    ? 'border-crimson focus:border-crimson'
                    : 'border-hairline focus:border-brass'
                }`}
              >
                <option value="">以下から機種を選択</option>
                {groupedMachines.map((group) => (
                  <optgroup key={group.key} label={group.label}>
                    {group.items.map((m) => (
                      <option key={m.id} value={`preset:${m.id}`}>
                        {m.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
                <option value="other">その他（手動で入力）</option>
              </select>

              {selectedMachinePreset && selectedMachinePreset.memo && (
                <div className="mt-2 rounded-[6px] border border-hairline bg-obsidian px-3 py-2 text-[12px] text-pewter">
                  {selectedMachinePreset.memo}
                </div>
              )}

              {!isManualOther && <FieldError id="start-machine-error" message={machineError} />}

              {isManualOther && (
                <div className="mt-2.5 space-y-2 rounded-[8px] border border-hairline bg-obsidian p-3">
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
                        <span>「{manualMachineName.trim()}」をマイリストにも保存する</span>
                      </label>

                      {saveUnregisteredMachine && (
                        <select
                          value={manualMachineCategory}
                          onChange={(e) =>
                            setManualMachineCategory(e.target.value as MachineCategory | '')
                          }
                          className="h-9 w-full rounded-[6px] border border-hairline bg-panel px-2.5 text-[12.5px] text-chalk focus:border-brass focus:outline-none"
                        >
                          <option value="">カテゴリー：未分類</option>
                          <optgroup label="スマスロ">
                            <option value="smart-at">スマスロ AT</option>
                            <option value="smart-bt">スマスロ BT</option>
                            <option value="smart-a-art">スマスロ A+ART・介入</option>
                          </optgroup>
                          <optgroup label="メダル機">
                            <option value="juggler">ジャグラー</option>
                            <option value="medal-normal">メダル Aタイプ・介入</option>
                            <option value="medal-at">メダルAT</option>
                          </optgroup>
                          <optgroup label="パチンコ">
                            <option value="pachinko-middle">ミドル・LT</option>
                            <option value="pachinko-light">ライトミドル</option>
                            <option value="pachinko-ama">甘デジ・遊パチ</option>
                          </optgroup>
                        </select>
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setCreatingMachine(true);
                      setMachineCreateTab('catalog');
                      setCatalogGroup(machineGroupFilter);
                      if (manualMachineName.trim()) {
                        setCatalogQuery(manualMachineName.trim());
                      }
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-[6px] border border-hairline bg-panel px-3 py-2 text-[12px] font-medium text-brass active:bg-brass/10"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    共有カタログから探して取り込む
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="mt-2 space-y-2.5 rounded-[8px] border border-hairline bg-obsidian p-3">
              {/* タブ切替：共有カタログ / 手動登録 */}
              <div className="grid grid-cols-2 gap-1 rounded-[7px] border border-hairline bg-panel p-1">
                <button
                  type="button"
                  onClick={() => setMachineCreateTab('catalog')}
                  className={`flex h-8 items-center justify-center gap-1.5 rounded-[5px] text-[12px] font-semibold transition-colors ${
                    machineCreateTab === 'catalog'
                      ? 'bg-brass text-on-brass'
                      : 'text-pewter active:text-chalk'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  共有カタログから追加
                </button>
                <button
                  type="button"
                  onClick={() => setMachineCreateTab('manual')}
                  className={`flex h-8 items-center justify-center gap-1.5 rounded-[5px] text-[12px] font-semibold transition-colors ${
                    machineCreateTab === 'manual'
                      ? 'bg-brass text-on-brass'
                      : 'text-pewter active:text-chalk'
                  }`}
                >
                  <Plus className="h-3.5 w-3.5" />
                  手動で登録
                </button>
              </div>

              {machineCreateTab === 'catalog' ? (
                <div className="space-y-2">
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
                      placeholder="機種名・略称・メーカーで検索…"
                      className="h-10 w-full rounded-[6px] border border-hairline bg-panel pr-3 pl-8 text-[16px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none sm:text-[13.5px]"
                    />
                  </div>

                  {catalogLoading ? (
                    <div className="flex items-center justify-center gap-2 py-6 text-[12.5px] text-pewter">
                      <Loader2 className="h-4 w-4 animate-spin text-brass" />
                      カタログを読み込み中…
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
                      <p className="text-[12px] text-pewter">
                        該当する機種がカタログに見つかりません
                      </p>
                      {catalogQuery.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            setNewMachineName(catalogQuery.trim());
                            setMachineCreateTab('manual');
                          }}
                          className="rounded-[6px] border border-brass/50 bg-brass/15 px-3 py-1.5 text-[12px] font-semibold text-brass"
                        >
                          「{catalogQuery.trim()}」を手動で登録する
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-[11px] text-pewter">
                        <span>
                          {filteredCatalog.length}件ヒット（タップで取り込み＆選択）
                        </span>
                      </div>
                      <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
                        {filteredCatalog.slice(0, 60).map((entry) => {
                          const registered =
                            registeredByCatalogId.has(entry.catalogId) ||
                            registeredByKey.has(normalizeCompareKey(entry.name));
                          const importing = catalogImportingId === entry.catalogId;
                          return (
                            <button
                              key={entry.catalogId}
                              type="button"
                              disabled={importing}
                              onClick={() => void handleImportFromCatalog(entry)}
                              className="flex w-full items-center justify-between gap-2 rounded-[6px] border border-hairline bg-panel px-2.5 py-2 text-left transition-colors active:border-brass/60 active:bg-brass/10"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[13px] font-semibold text-chalk">
                                  {entry.name}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-pewter">
                                  <span>{getCatalogCategoryLabel(entry.category)}</span>
                                  {entry.maker && <span>{entry.maker}</span>}
                                  {entry.counterDefs.length > 0 && (
                                    <span className="text-brass">
                                      判別 {entry.counterDefs.length}項目
                                    </span>
                                  )}
                                </div>
                              </div>
                              {importing ? (
                                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brass" />
                              ) : registered ? (
                                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[4px] bg-jade/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-jade">
                                  <Check className="h-3 w-3" />
                                  選択
                                </span>
                              ) : (
                                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[4px] border border-brass/50 bg-brass/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-brass">
                                  <Plus className="h-3 w-3" />
                                  取り込む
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
                </div>
              ) : (
                <>
                  <input
                    type="text"
                    value={newMachineName}
                    onChange={(e) => setNewMachineName(e.target.value)}
                    placeholder="機種名（例：スマスロ リコリス・リコイル）"
                    className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                  />
                  <select
                    value={newMachineCategory}
                    onChange={(e) => setNewMachineCategory(e.target.value as MachineCategory | '')}
                    className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[13.5px] text-chalk focus:border-brass focus:outline-none"
                  >
                    <option value="">カテゴリー：未分類</option>
                    <optgroup label="スマスロ">
                      <option value="smart-at">スマスロ AT</option>
                      <option value="smart-bt">スマスロ BT</option>
                      <option value="smart-a-art">スマスロ A+ART・介入</option>
                    </optgroup>
                    <optgroup label="メダル機">
                      <option value="juggler">ジャグラー</option>
                      <option value="medal-normal">メダル Aタイプ・介入</option>
                      <option value="medal-at">メダルAT</option>
                    </optgroup>
                    <optgroup label="パチンコ">
                      <option value="pachinko-middle">ミドル・LT</option>
                      <option value="pachinko-light">ライトミドル</option>
                      <option value="pachinko-ama">甘デジ・遊パチ</option>
                    </optgroup>
                  </select>
                  <textarea
                    rows={2}
                    value={newMachineMemo}
                    onChange={(e) => setNewMachineMemo(e.target.value)}
                    placeholder="機種メモ（任意：天井G数・リセット恩恵・判別ポイントなど）"
                    className="w-full rounded-[6px] border border-hairline bg-panel px-3 py-2 text-[13px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                  />
                  <p className="text-[11px] text-pewter">
                    ※小役カウンター項目は実戦中の「設定判別」タブやマイリスト画面からいつでも追加できます。
                  </p>
                  <button
                    type="button"
                    onClick={handleQuickCreateMachine}
                    className="h-10 w-full rounded-[6px] border border-brass/50 bg-brass/15 text-[13px] font-semibold text-brass"
                  >
                    この機種をマイリスト保存して選択
                  </button>
                </>
              )}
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
