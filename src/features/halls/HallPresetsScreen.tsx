import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';
import { createId, db } from '../../db/database';
import {
  createHallPreset,
  createMachinePreset,
  createMemberPreset,
  deleteHallPreset,
  deleteMachinePreset,
  deleteMemberPreset,
  reorderPresets,
  updateHallPreset,
  updateMachinePreset,
  updateMemberPreset,
} from '../../db/repositories';
import type {
  CounterItemKind,
  HallPreset,
  MachineCategory,
  MachineCounterDef,
  MachinePreset,
  MemberPreset,
} from '../../db/types';
import {
  normalizeCompareKey,
  normalizeExchangeRateFields,
  sortPresetsByOrder,
} from '../../db/normalize';
import {
  CATALOG_ERA_OPTIONS,
  CATALOG_GROUP_OPTIONS,
  CATALOG_SUBCATEGORY_OPTIONS,
  extractCatalogMakers,
  fetchMachineCatalog,
  filterCatalogMachines,
  getCatalogCategoryGroup,
  getCatalogCategoryLabel,
  isRecentNewMachine,
  MACHINE_COUNTER_TEMPLATES,
  normalizeMachineCategory,
  type CatalogEraFilter,
  type CatalogMachineCategory,
  type CatalogMachineEntry,
  type CatalogMachineGroup,
  type CounterTemplateDef,
} from '../../db/presetCatalog';
import { BottomSheet } from '../../components/BottomSheet';
import {
  ExchangeRateSelector,
  parseMedalInputText,
  type ExchangeRateDraft,
} from '../../components/ExchangeRateSelector';
import {
  COUNTER_ICON_LIST,
  CounterIconBadge,
  CounterIconSvg,
  inferCounterIcon,
  inferCounterRarity,
} from '../counter/CounterIcons';
import { MachineRankingView } from './MachineRankingView';

type PresetTab = 'halls' | 'machines' | 'members';

interface HallPresetsScreenProps {
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

const EMPTY_RATE_DRAFT: ExchangeRateDraft = {
  type: 'none',
  loanText: '',
  exchangeText: '',
};

export function HallPresetsScreen({ onNotify }: HallPresetsScreenProps) {
  const rawHalls = useLiveQuery(() => db.halls.toArray(), []) ?? [];
  const rawMachines = useLiveQuery(() => db.machines.toArray(), []) ?? [];
  const rawMembers = useLiveQuery(() => db.members.toArray(), []) ?? [];

  const halls = sortPresetsByOrder(rawHalls);
  const machines = sortPresetsByOrder(rawMachines);
  const members = sortPresetsByOrder(rawMembers);

  const [tab, setTab] = useState<PresetTab>('halls');
  const [showRanking, setShowRanking] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);
  const [machineFilterGroup, setMachineFilterGroup] = useState<'all' | CatalogMachineGroup>('all');
  const [machineFilterCategory, setMachineFilterCategory] = useState<'all' | CatalogMachineCategory>(
    'all'
  );

  // 店舗フォーム
  const [hallSheetOpen, setHallSheetOpen] = useState(false);
  const [editingHall, setEditingHall] = useState<HallPreset | null>(null);
  const [hallName, setHallName] = useState('');
  const [rateDraft, setRateDraft] = useState<ExchangeRateDraft>(EMPTY_RATE_DRAFT);
  const [replayMemo, setReplayMemo] = useState('');
  const [confirmDeleteHallId, setConfirmDeleteHallId] = useState<string | null>(null);

  // 機種フォーム
  const [machineSheetOpen, setMachineSheetOpen] = useState(false);
  const [editingMachine, setEditingMachine] = useState<MachinePreset | null>(null);
  const [machineCatalogId, setMachineCatalogId] = useState<string | undefined>(undefined);
  const [machineName, setMachineName] = useState('');
  const [machineCategory, setMachineCategory] = useState<MachineCategory | ''>('');
  const [machineMemo, setMachineMemo] = useState('');
  const [counterDefs, setCounterDefs] = useState<MachineCounterDef[]>([]);
  const [expandedDefId, setExpandedDefId] = useState<string | null>(null);
  const [manualIconIds, setManualIconIds] = useState<Set<string>>(() => new Set());
  const [manualRarityIds, setManualRarityIds] = useState<Set<string>>(() => new Set());
  const [confirmDeleteMachineId, setConfirmDeleteMachineId] = useState<string | null>(null);

  // 共有機種カタログシート
  const [catalogSheetOpen, setCatalogSheetOpen] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogItems, setCatalogItems] = useState<CatalogMachineEntry[]>([]);
  const [catalogUpdatedAt, setCatalogUpdatedAt] = useState('');
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogGroup, setCatalogGroup] = useState<'all' | CatalogMachineGroup>('all');
  const [catalogCategory, setCatalogCategory] = useState<'all' | CatalogMachineCategory>('all');
  const [catalogEra, setCatalogEra] = useState<CatalogEraFilter>('all');
  const [catalogMaker, setCatalogMaker] = useState<string>('all');
  const [catalogAddingId, setCatalogAddingId] = useState<string | null>(null);

  // ノリ打ちメンバーフォーム
  const [memberSheetOpen, setMemberSheetOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberPreset | null>(null);
  const [memberName, setMemberName] = useState('');
  const [memberMemo, setMemberMemo] = useState('');
  const [confirmDeleteMemberId, setConfirmDeleteMemberId] = useState<string | null>(null);

  const openCreateHall = () => {
    setEditingHall(null);
    setHallName('');
    setRateDraft(EMPTY_RATE_DRAFT);
    setReplayMemo('');
    setConfirmDeleteHallId(null);
    setHallSheetOpen(true);
  };

  const openEditHall = (hall: HallPreset) => {
    const normalizedRate = normalizeExchangeRateFields(hall);
    setEditingHall(hall);
    setHallName(hall.name);
    setRateDraft({
      type: normalizedRate.exchangeRateType,
      loanText: normalizedRate.loanMedals !== null ? String(normalizedRate.loanMedals) : '',
      exchangeText:
        normalizedRate.exchangeRateType === 'non_equal' && normalizedRate.exchangeMedals !== null
          ? String(normalizedRate.exchangeMedals)
          : '',
    });
    setReplayMemo(hall.replayMemo);
    setConfirmDeleteHallId(null);
    setHallSheetOpen(true);
  };

  const handleSaveHall = async () => {
    if (!hallName.trim()) {
      onNotify('店舗名を入力してください', 'error');
      return;
    }

    const loanMedals = parseMedalInputText(rateDraft.loanText);
    const exchangeMedals =
      rateDraft.type === 'equal' ? loanMedals : parseMedalInputText(rateDraft.exchangeText);

    if (editingHall) {
      await updateHallPreset(editingHall.id, {
        name: hallName,
        exchangeRateType: rateDraft.type,
        loanMedals,
        exchangeMedals,
        replayMemo,
      });
      onNotify('店舗プリセットを更新しました');
    } else {
      await createHallPreset({
        name: hallName,
        exchangeRateType: rateDraft.type,
        loanMedals,
        exchangeMedals,
        replayMemo,
      });
      onNotify('店舗プリセットを追加しました');
    }
    setHallSheetOpen(false);
  };

  const handleDeleteHall = async (hall: HallPreset) => {
    await deleteHallPreset(hall.id);
    setConfirmDeleteHallId(null);
    setHallSheetOpen(false);
    onNotify(`「${hall.name}」を削除しました`);
  };

  const openCreateMachine = () => {
    setEditingMachine(null);
    setMachineName('');
    setMachineCategory(
      machineFilterCategory !== 'all'
        ? normalizeMachineCategory(machineFilterCategory)
        : machineFilterGroup === 'pachinko'
          ? 'pachinko-middle'
          : machineFilterGroup === 'smart'
            ? 'smart-at'
            : machineFilterGroup === 'medal'
              ? 'juggler'
              : ''
    );
    setMachineMemo('');
    setMachineCatalogId(undefined);
    setCounterDefs([]);
    setManualIconIds(new Set());
    setManualRarityIds(new Set());
    setExpandedDefId(null);
    setConfirmDeleteMachineId(null);
    setMachineSheetOpen(true);
  };

  const openEditMachine = (machine: MachinePreset) => {
    setEditingMachine(machine);
    setMachineCatalogId(machine.catalogId);
    setMachineName(machine.name);
    setMachineCategory(machine.category ? normalizeMachineCategory(machine.category) : '');
    setMachineMemo(machine.memo);
    const defs = (machine.counterDefs ?? []).map((d) => ({ ...d }));
    setCounterDefs(defs);
    setManualIconIds(new Set(defs.filter((d) => Boolean(d.icon)).map((d) => d.id)));
    setManualRarityIds(new Set(defs.filter((d) => Boolean(d.rarity)).map((d) => d.id)));
    setExpandedDefId(null);
    setConfirmDeleteMachineId(null);
    setMachineSheetOpen(true);
  };

  const filteredMachines = machines.filter((m) => {
    if (machineFilterGroup === 'all') return true;
    if (!m.category) return false;
    if (getCatalogCategoryGroup(m.category) !== machineFilterGroup) return false;
    if (
      machineFilterCategory !== 'all' &&
      normalizeMachineCategory(m.category) !== normalizeMachineCategory(machineFilterCategory)
    ) {
      return false;
    }
    return true;
  });
  const mySmartMachineCount = machines.filter(
    (m) => m.category && getCatalogCategoryGroup(m.category) === 'smart'
  ).length;
  const myMedalMachineCount = machines.filter(
    (m) => m.category && getCatalogCategoryGroup(m.category) === 'medal'
  ).length;
  const myPachinkoMachineCount = machines.filter(
    (m) => m.category && getCatalogCategoryGroup(m.category) === 'pachinko'
  ).length;

  const handleMovePreset = async (
    entity: 'halls' | 'machines' | 'members',
    visibleIds: string[],
    allIds: string[],
    visibleIndex: number,
    delta: -1 | 1
  ) => {
    const targetVisibleIndex = visibleIndex + delta;
    if (targetVisibleIndex < 0 || targetVisibleIndex >= visibleIds.length) return;
    const idA = visibleIds[visibleIndex];
    const idB = visibleIds[targetVisibleIndex];
    const idxA = allIds.indexOf(idA);
    const idxB = allIds.indexOf(idB);
    if (idxA < 0 || idxB < 0) return;
    const next = [...allIds];
    next[idxA] = idB;
    next[idxB] = idA;
    await reorderPresets(entity, next);
  };

  const registeredMachineKeys = new Set(machines.map((m) => normalizeCompareKey(m.name)));
  const registeredCatalogIds = new Set(
    machines.map((m) => m.catalogId).filter((id): id is string => Boolean(id))
  );
  const catalogMakers = extractCatalogMakers(catalogItems);
  const filteredCatalog = filterCatalogMachines(
    catalogItems,
    catalogQuery,
    catalogGroup,
    catalogCategory,
    catalogEra,
    catalogMaker
  );
  const smartCatalogCount = catalogItems.filter(
    (m) => getCatalogCategoryGroup(m.category) === 'smart'
  ).length;
  const medalCatalogCount = catalogItems.filter(
    (m) => getCatalogCategoryGroup(m.category) === 'medal'
  ).length;
  const pachinkoCatalogCount = catalogItems.filter(
    (m) => getCatalogCategoryGroup(m.category) === 'pachinko'
  ).length;
  const newCatalogCount = catalogItems.filter((m) => isRecentNewMachine(m.releaseMonth)).length;

  const openCatalogSheet = async (forceReload = false) => {
    setCatalogSheetOpen(true);
    if (catalogItems.length > 0 && !forceReload) return;
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const payload = await fetchMachineCatalog(forceReload);
      setCatalogItems(payload.machines);
      setCatalogUpdatedAt(payload.updatedAt);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'カタログの読み込みに失敗しました');
    } finally {
      setCatalogLoading(false);
    }
  };

  const handleQuickAddFromCatalog = async (entry: CatalogMachineEntry) => {
    setCatalogAddingId(entry.catalogId);
    try {
      const defs = entry.counterDefs.map((d) => ({ ...d, id: d.id || createId() }));
      await createMachinePreset({
        catalogId: entry.catalogId,
        name: entry.name,
        category: entry.category,
        memo: entry.memo,
        counterDefs: defs,
      });
      onNotify(`「${entry.name}」を追加しました（判別 ${defs.length}項目）`);
    } catch {
      onNotify('機種の追加に失敗しました', 'error');
    } finally {
      setCatalogAddingId(null);
    }
  };

  const handleEditFromCatalog = (entry: CatalogMachineEntry) => {
    const defs = entry.counterDefs.map((d) => ({ ...d, id: d.id || createId() }));
    setEditingMachine(null);
    setMachineCatalogId(entry.catalogId);
    setMachineName(entry.name);
    setMachineCategory(entry.category);
    setMachineMemo(entry.memo);
    setCounterDefs(defs);
    setManualIconIds(new Set(defs.filter((d) => Boolean(d.icon)).map((d) => d.id)));
    setManualRarityIds(new Set(defs.filter((d) => Boolean(d.rarity)).map((d) => d.id)));
    setExpandedDefId(defs[0]?.id ?? null);
    setConfirmDeleteMachineId(null);
    setCatalogSheetOpen(false);
    setMachineSheetOpen(true);
  };

  const handleApplyCounterTemplate = (tpl: CounterTemplateDef) => {
    const added = tpl.createDefs(createId);
    setCounterDefs((prev) => [...prev, ...added]);
    setManualIconIds((prev) => {
      const next = new Set(prev);
      added.forEach((d) => {
        if (d.icon) next.add(d.id);
      });
      return next;
    });
    setManualRarityIds((prev) => {
      const next = new Set(prev);
      added.forEach((d) => {
        if (d.rarity) next.add(d.id);
      });
      return next;
    });
    setExpandedDefId(added[0]?.id ?? null);
    onNotify(`「${tpl.label}」テンプレート（${added.length}項目）を挿入しました`);
  };

  const handleAddCounterDef = (kind: CounterItemKind) => {
    const newDef: MachineCounterDef =
      kind === 'rate'
        ? {
            id: createId(),
            label: '',
            kind: 'rate',
            denomLabel: '試行',
            numerLabel: '当選',
            referenceText: '',
          }
        : {
            id: createId(),
            label: '',
            kind: 'count',
            showPerGame: true,
            referenceText: '',
          };
    setCounterDefs((prev) => [...prev, newDef]);
    setExpandedDefId(newDef.id);
  };

  const updateCounterDef = (id: string, patch: Partial<MachineCounterDef>) => {
    setCounterDefs((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const removeCounterDef = (id: string) => {
    setCounterDefs((prev) => prev.filter((d) => d.id !== id));
    if (expandedDefId === id) setExpandedDefId(null);
  };

  const moveCounterDef = (index: number, delta: -1 | 1) => {
    setCounterDefs((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleSaveMachine = async () => {
    const trimmed = machineName.trim();
    if (!trimmed) {
      onNotify('機種名を入力してください', 'error');
      return;
    }

    const duplicated = machines.some(
      (m) => m.name.trim() === trimmed && m.id !== editingMachine?.id
    );
    if (duplicated) {
      onNotify('同じ機種名がすでに登録されています', 'error');
      return;
    }

    const cleanedDefs = counterDefs
      .map((d) => ({
        ...d,
        label: d.label.trim(),
        icon: d.icon ?? inferCounterIcon(d.label),
        rarity: d.rarity ?? inferCounterRarity(d.label),
        combineGroup: d.combineGroup?.trim() || undefined,
        denomLabel: d.kind === 'rate' ? d.denomLabel?.trim() || '試行' : undefined,
        numerLabel: d.kind === 'rate' ? d.numerLabel?.trim() || '当選' : undefined,
        showPerGame: d.kind === 'count' ? Boolean(d.showPerGame) : undefined,
        referenceText: d.referenceText.trim(),
      }))
      .filter((d) => d.label.length > 0);

    if (editingMachine) {
      await updateMachinePreset(editingMachine.id, {
        name: trimmed,
        category: machineCategory || null,
        memo: machineMemo,
        counterDefs: cleanedDefs,
      });
      onNotify('機種プリセットを更新しました');
    } else {
      await createMachinePreset({
        catalogId: machineCatalogId,
        name: trimmed,
        category: machineCategory || undefined,
        memo: machineMemo,
        counterDefs: cleanedDefs,
      });
      onNotify('機種プリセットを追加しました');
    }
    setMachineSheetOpen(false);
  };

  const handleDeleteMachine = async (machine: MachinePreset) => {
    await deleteMachinePreset(machine.id);
    setConfirmDeleteMachineId(null);
    setMachineSheetOpen(false);
    onNotify(`「${machine.name}」を削除しました`);
  };

  const openCreateMember = () => {
    setEditingMember(null);
    setMemberName('');
    setMemberMemo('');
    setConfirmDeleteMemberId(null);
    setMemberSheetOpen(true);
  };

  const openEditMember = (member: MemberPreset) => {
    setEditingMember(member);
    setMemberName(member.name);
    setMemberMemo(member.memo);
    setConfirmDeleteMemberId(null);
    setMemberSheetOpen(true);
  };

  const handleSaveMember = async () => {
    const trimmed = memberName.trim();
    if (!trimmed) {
      onNotify('メンバー名を入力してください', 'error');
      return;
    }
    const duplicated = members.some(
      (m) => m.name.trim() === trimmed && m.id !== editingMember?.id
    );
    if (duplicated) {
      onNotify('同じメンバー名がすでに登録されています', 'error');
      return;
    }
    if (editingMember) {
      await updateMemberPreset(editingMember.id, { name: trimmed, memo: memberMemo });
      onNotify('メンバーを更新しました');
    } else {
      await createMemberPreset({ name: trimmed, memo: memberMemo });
      onNotify('メンバーを追加しました');
    }
    setMemberSheetOpen(false);
  };

  const handleDeleteMember = async (member: MemberPreset) => {
    await deleteMemberPreset(member.id);
    setConfirmDeleteMemberId(null);
    setMemberSheetOpen(false);
    onNotify(`「${member.name}」を削除しました`);
  };

  if (showRanking) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <header className="border-b border-hairline bg-obsidian lg:bg-panel">
          <div className="mx-auto flex w-full max-w-[1040px] items-center justify-between gap-2 px-4 py-3.5 lg:px-6">
            <div>
              <h1 className="flex items-center gap-1.5 text-[18px] font-semibold tracking-tight text-chalk">
                <Trophy className="h-4.5 w-4.5 text-brass" />
                <span>マイランキング</span>
              </h1>
              <p className="mt-0.5 text-[12px] text-pewter">
                年代別 TOP5（スロット・パチンコ）
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRanking(false)}
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-[8px] border border-hairline bg-panel px-3 text-[12.5px] font-semibold text-chalk active:bg-panel-raised"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-pewter" />
              <span>プリセットへ</span>
            </button>
          </div>
        </header>
        <MachineRankingView onNotify={onNotify} />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="border-b border-hairline bg-obsidian lg:bg-panel">
        <div className="mx-auto flex w-full max-w-[1040px] items-center justify-between gap-2 px-4 py-3.5 lg:px-6">
          <div className="min-w-0">
            <h1 className="text-[18px] font-semibold tracking-tight text-chalk">プリセット</h1>
            <p className="mt-0.5 truncate text-[12px] text-pewter">
              店舗・機種・ノリ打ちメンバーを管理
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setReorderMode(false);
                setShowRanking(true);
              }}
              title="年代別 TOP5 ランキング"
              className="flex h-10 items-center gap-1 rounded-[8px] border border-brass/40 bg-brass/10 px-2.5 text-[12px] font-semibold text-brass transition-colors active:bg-brass/20"
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>TOP5</span>
            </button>
            {((tab === 'halls' && halls.length > 1) ||
              (tab === 'machines' && filteredMachines.length > 1) ||
              (tab === 'members' && members.length > 1)) && (
              <button
                type="button"
                onClick={() => setReorderMode((v) => !v)}
                className={`flex h-10 items-center gap-1 rounded-[8px] border px-2.5 text-[12px] font-semibold transition-colors ${
                  reorderMode
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-panel text-pewter active:text-chalk'
                }`}
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                <span>{reorderMode ? '完了' : '並替'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={
                tab === 'halls'
                  ? openCreateHall
                  : tab === 'machines'
                    ? openCreateMachine
                    : openCreateMember
              }
              className="flex h-10 items-center gap-1.5 rounded-[8px] bg-brass px-3 text-[13px] font-semibold text-on-brass active:bg-brass-pressed"
            >
              <Plus className="h-4 w-4" />
              {tab === 'halls' ? '店舗' : tab === 'machines' ? '機種' : 'メンバー'}
            </button>
          </div>
        </div>

        <div className="border-t border-hairline">
          <div className="mx-auto grid w-full max-w-[1040px] grid-cols-3 lg:px-6">
          <button
            type="button"
            onClick={() => {
              setTab('halls');
              setReorderMode(false);
            }}
            className={`flex h-10 items-center justify-center gap-1.5 text-[13px] font-semibold transition-colors ${
              tab === 'halls'
                ? 'border-b-2 border-brass text-chalk'
                : 'text-pewter active:text-chalk'
            }`}
          >
            <span>店舗</span>
            <span className="font-num text-[12px] text-pewter">{halls.length}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('machines');
              setReorderMode(false);
            }}
            className={`flex h-10 items-center justify-center gap-1.5 text-[13px] font-semibold transition-colors ${
              tab === 'machines'
                ? 'border-b-2 border-brass text-chalk'
                : 'text-pewter active:text-chalk'
            }`}
          >
            <span>機種</span>
            <span className="font-num text-[12px] text-pewter">{machines.length}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('members');
              setReorderMode(false);
            }}
            className={`flex h-10 items-center justify-center gap-1.5 text-[13px] font-semibold transition-colors ${
              tab === 'members'
                ? 'border-b-2 border-brass text-chalk'
                : 'text-pewter active:text-chalk'
            }`}
          >
            <span>メンバー</span>
            <span className="font-num text-[12px] text-pewter">{members.length}</span>
          </button>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto pb-28 lg:pb-8">
        <div className="lg:mx-auto lg:w-full lg:max-w-[1040px] lg:px-6 lg:py-5">
        {tab === 'halls' ? (
          halls.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="text-[14px] text-chalk">登録済みの店舗はまだありません</p>
              <p className="mt-1.5 text-[12px] text-pewter">
                よく行く店舗を登録しておくと、実戦開始や過去記録の入力時にすぐ選べます。
              </p>
              <button
                type="button"
                onClick={openCreateHall}
                className="mt-5 h-11 rounded-[8px] border border-hairline bg-panel px-5 text-[14px] font-medium text-chalk active:bg-panel-raised"
              >
                最初の店舗を登録
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-hairline border-b border-hairline lg:grid lg:grid-cols-2 lg:gap-3 lg:divide-y-0 lg:border-b-0">
              {halls.map((hall, idx) => (
                <li
                  key={hall.id}
                  className="flex items-center bg-obsidian lg:overflow-hidden lg:rounded-[10px] lg:border lg:border-hairline lg:bg-panel"
                >
                  <button
                    type="button"
                    onClick={() => openEditHall(hall)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-panel-raised/60 active:bg-panel"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[15px] font-medium text-chalk">
                          {hall.name}
                        </span>
                        {hall.exchangeRateLabel && (
                          <span className="shrink-0 rounded-[4px] border border-hairline bg-panel px-2 py-0.5 text-[11px] font-medium text-brass">
                            {hall.exchangeRateLabel}
                          </span>
                        )}
                      </div>
                      {hall.replayMemo ? (
                        <p className="mt-1 truncate text-[12px] text-pewter">{hall.replayMemo}</p>
                      ) : (
                        <p className="mt-1 text-[12px] text-pewter/50">
                          {hall.exchangeRateLabel ? 'メモなし' : '交換率・メモ未設定'}
                        </p>
                      )}
                    </div>
                    {!reorderMode && <Pencil className="h-4 w-4 shrink-0 text-pewter" />}
                  </button>
                  {reorderMode && (
                    <div className="flex shrink-0 items-center gap-1 pr-3">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          void handleMovePreset(
                            'halls',
                            halls.map((h) => h.id),
                            halls.map((h) => h.id),
                            idx,
                            -1
                          )
                        }
                        aria-label="上へ移動"
                        className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-panel text-chalk active:border-brass disabled:opacity-30"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === halls.length - 1}
                        onClick={() =>
                          void handleMovePreset(
                            'halls',
                            halls.map((h) => h.id),
                            halls.map((h) => h.id),
                            idx,
                            1
                          )
                        }
                        aria-label="下へ移動"
                        className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-panel text-chalk active:border-brass disabled:opacity-30"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )
        ) : tab === 'machines' ? (
          <div className="lg:space-y-4">
            <div className="space-y-2.5 border-b border-hairline bg-panel/60 px-4 py-3 lg:rounded-[10px] lg:border lg:bg-panel/80">
              <button
                type="button"
                onClick={() => void openCatalogSheet()}
                className="flex w-full items-center justify-between gap-3 rounded-[8px] border border-brass/40 bg-brass/10 px-3.5 py-2.5 text-left active:bg-brass/20"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <BookOpen className="h-4 w-4 shrink-0 text-brass" />
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-chalk">
                      共有カタログから機種を追加
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-pewter">
                      人気機種の小役カウンター・解析メモを1タップで取り込めます
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-[6px] bg-brass px-2.5 py-1 text-[11.5px] font-semibold text-on-brass">
                  開く
                </span>
              </button>

              {machines.length > 0 && (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-4 gap-1 rounded-[8px] border border-hairline bg-obsidian p-1">
                    {CATALOG_GROUP_OPTIONS.map((opt) => {
                      const count =
                        opt.id === 'all'
                          ? machines.length
                          : opt.id === 'smart'
                            ? mySmartMachineCount
                            : opt.id === 'medal'
                              ? myMedalMachineCount
                              : myPachinkoMachineCount;
                      const active = machineFilterGroup === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setMachineFilterGroup(opt.id);
                            setMachineFilterCategory('all');
                          }}
                          className={`flex h-7 items-center justify-center gap-1 rounded-[6px] text-[11px] font-semibold transition-colors ${
                            active ? 'bg-brass text-on-brass' : 'text-pewter active:text-chalk'
                          }`}
                        >
                          <span>{opt.label}</span>
                          <span
                            className={`font-num text-[10px] ${
                              active ? 'text-on-brass/80' : 'text-pewter/70'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {machineFilterGroup !== 'all' && (
                    <div className="flex flex-wrap gap-1.5">
                      {CATALOG_SUBCATEGORY_OPTIONS[machineFilterGroup].map((sub) => {
                        const subCount =
                          sub.id === 'all'
                            ? machineFilterGroup === 'smart'
                              ? mySmartMachineCount
                              : machineFilterGroup === 'medal'
                                ? myMedalMachineCount
                                : myPachinkoMachineCount
                            : machines.filter(
                                (m) => m.category && normalizeMachineCategory(m.category) === sub.id
                              ).length;
                        const active = machineFilterCategory === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => setMachineFilterCategory(sub.id)}
                            className={`inline-flex h-7 items-center gap-1 rounded-[6px] border px-2 text-[11px] font-medium transition-colors ${
                              active
                                ? 'border-brass bg-brass/15 text-brass'
                                : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                            }`}
                          >
                            <span>{sub.label}</span>
                            <span className="font-num text-[10px] opacity-75">{subCount}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {machines.length === 0 ? (
              <div className="px-4 py-12 text-center">
                <p className="text-[14px] text-chalk">登録済みの機種はまだありません</p>
                <p className="mt-1.5 text-[12px] text-pewter">
                  上の「共有カタログ」から1タップ追加するか、手動で機種を登録できます。
                </p>
                <button
                  type="button"
                  onClick={openCreateMachine}
                  className="mt-5 h-11 rounded-[8px] border border-hairline bg-panel px-5 text-[14px] font-medium text-chalk active:bg-panel-raised"
                >
                  手動で機種を登録
                </button>
              </div>
            ) : filteredMachines.length === 0 ? (
              <div className="px-4 py-10 text-center text-[13px] text-pewter">
                このカテゴリーに登録済みの機種はありません
              </div>
            ) : (
              <ul className="divide-y divide-hairline border-b border-hairline lg:grid lg:grid-cols-2 lg:gap-3 lg:divide-y-0 lg:border-b-0">
                {filteredMachines.map((machine, idx) => {
                  const defCount = machine.counterDefs?.length ?? 0;
                  return (
                    <li
                      key={machine.id}
                      className="flex items-center bg-obsidian lg:overflow-hidden lg:rounded-[10px] lg:border lg:border-hairline lg:bg-panel"
                    >
                      <button
                        type="button"
                        onClick={() => openEditMachine(machine)}
                        className="flex min-w-0 flex-1 items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-panel-raised/60 active:bg-panel"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[15px] font-medium leading-snug text-chalk">
                              {machine.name}
                            </span>
                            {machine.category && (
                              <span
                                className={`shrink-0 rounded-[4px] border px-1.5 py-0.5 text-[10px] font-medium ${
                                  getCatalogCategoryGroup(machine.category) === 'pachinko'
                                    ? 'border-jade/35 bg-jade/10 text-jade'
                                    : 'border-hairline bg-panel text-pewter'
                                }`}
                              >
                                {getCatalogCategoryLabel(machine.category)}
                              </span>
                            )}
                            {defCount > 0 && (
                              <span className="shrink-0 rounded-[4px] border border-hairline bg-panel px-1.5 py-0.5 font-num text-[11px] font-medium text-brass">
                                判別 {defCount}項目
                              </span>
                            )}
                          </div>
                          {machine.counterDefs && machine.counterDefs.length > 0 ? (
                            <p className="mt-1 truncate text-[12px] text-pewter">
                              {machine.counterDefs.map((d) => d.label).join(' / ')}
                            </p>
                          ) : machine.memo ? (
                            <p className="mt-1 truncate text-[12px] text-pewter">{machine.memo}</p>
                          ) : (
                            <p className="mt-1 text-[12px] text-pewter/50">判別項目未設定</p>
                          )}
                        </div>
                        {!reorderMode && <Pencil className="h-4 w-4 shrink-0 text-pewter" />}
                      </button>
                      {reorderMode && (
                        <div className="flex shrink-0 items-center gap-1 pr-3">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              void handleMovePreset(
                                'machines',
                                filteredMachines.map((m) => m.id),
                                machines.map((m) => m.id),
                                idx,
                                -1
                              )
                            }
                            aria-label="上へ移動"
                            className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-panel text-chalk active:border-brass disabled:opacity-30"
                          >
                            <ArrowUp className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === filteredMachines.length - 1}
                            onClick={() =>
                              void handleMovePreset(
                                'machines',
                                filteredMachines.map((m) => m.id),
                                machines.map((m) => m.id),
                                idx,
                                1
                              )
                            }
                            aria-label="下へ移動"
                            className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-panel text-chalk active:border-brass disabled:opacity-30"
                          >
                            <ArrowDown className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : members.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <p className="text-[14px] text-chalk">登録済みのノリ打ちメンバーはまだありません</p>
            <p className="mt-1.5 text-[12px] text-pewter">
              よく一緒に打つ友達を登録しておくと、ノリ精算時に1タップで選べて相性分析にも反映されます。
            </p>
            <button
              type="button"
              onClick={openCreateMember}
              className="mt-5 h-11 rounded-[8px] border border-hairline bg-panel px-5 text-[14px] font-medium text-chalk active:bg-panel-raised"
            >
              最初のメンバーを登録
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-hairline border-b border-hairline lg:grid lg:grid-cols-2 lg:gap-3 lg:divide-y-0 lg:border-b-0">
            {members.map((member, idx) => (
              <li
                key={member.id}
                className="flex items-center bg-obsidian lg:overflow-hidden lg:rounded-[10px] lg:border lg:border-hairline lg:bg-panel"
              >
                <button
                  type="button"
                  onClick={() => openEditMember(member)}
                  className="flex min-w-0 flex-1 items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-panel-raised/60 active:bg-panel"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-medium text-chalk">
                      {member.name}
                    </div>
                    {member.memo ? (
                      <p className="mt-1 truncate text-[12px] text-pewter">{member.memo}</p>
                    ) : (
                      <p className="mt-1 text-[12px] text-pewter/50">メモなし</p>
                    )}
                  </div>
                  {!reorderMode && <Pencil className="h-4 w-4 shrink-0 text-pewter" />}
                </button>
                {reorderMode && (
                  <div className="flex shrink-0 items-center gap-1 pr-3">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() =>
                        void handleMovePreset(
                          'members',
                          members.map((m) => m.id),
                          members.map((m) => m.id),
                          idx,
                          -1
                        )
                      }
                      aria-label="上へ移動"
                      className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-panel text-chalk active:border-brass disabled:opacity-30"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === members.length - 1}
                      onClick={() =>
                        void handleMovePreset(
                          'members',
                          members.map((m) => m.id),
                          members.map((m) => m.id),
                          idx,
                          1
                        )
                      }
                      aria-label="下へ移動"
                      className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-panel text-chalk active:border-brass disabled:opacity-30"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        </div>
      </div>

      {/* 店舗追加・編集シート */}
      <BottomSheet
        open={hallSheetOpen}
        onClose={() => setHallSheetOpen(false)}
        title={editingHall ? '店舗プリセットを編集' : '店舗プリセットを追加'}
        footer={
          <div className="flex gap-2.5">
            {editingHall &&
              (confirmDeleteHallId === editingHall.id ? (
                <button
                  type="button"
                  onClick={() => handleDeleteHall(editingHall)}
                  className="h-12 shrink-0 rounded-[8px] bg-crimson px-4 text-[14px] font-semibold text-on-brass"
                >
                  本当に削除
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteHallId(editingHall.id)}
                  aria-label="店舗を削除"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-panel text-crimson active:bg-panel-raised"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              ))}
            <button
              type="button"
              onClick={handleSaveHall}
              className="h-12 flex-1 rounded-[8px] bg-brass text-[15px] font-semibold text-on-brass active:bg-brass-pressed"
            >
              {editingHall ? '変更を保存' : '店舗を保存'}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="hall-name" className="block text-[13px] font-medium text-pewter">
              店舗名
            </label>
            <input
              id="hall-name"
              type="text"
              value={hallName}
              onChange={(e) => setHallName(e.target.value)}
              placeholder="例：アイランド秋葉原店"
              className="mt-1.5 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[15px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-[13px] font-medium text-pewter">交換率（任意）</span>
            <ExchangeRateSelector value={rateDraft} onChange={setRateDraft} />
          </div>

          <div>
            <label htmlFor="hall-replay" className="block text-[13px] font-medium text-pewter">
              再プレイ・店舗メモ（任意）
            </label>
            <textarea
              id="hall-replay"
              rows={3}
              value={replayMemo}
              onChange={(e) => setReplayMemo(e.target.value)}
              placeholder="例：貯メダル上限460枚/日、特定日メモなど"
              className="mt-1.5 w-full rounded-[8px] border border-hairline bg-obsidian px-3 py-2.5 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
            />
          </div>
        </div>
      </BottomSheet>

      {/* 機種追加・編集シート（判別項目カスタム対応） */}
      <BottomSheet
        open={machineSheetOpen}
        onClose={() => setMachineSheetOpen(false)}
        title={editingMachine ? '機種プリセットを編集' : '機種プリセットを追加'}
        subtitle="判別・小役項目や解析メモはいつでもスマホから変更できます"
        footer={
          <div className="flex gap-2.5">
            {editingMachine &&
              (confirmDeleteMachineId === editingMachine.id ? (
                <button
                  type="button"
                  onClick={() => handleDeleteMachine(editingMachine)}
                  className="h-12 shrink-0 rounded-[8px] bg-crimson px-4 text-[14px] font-semibold text-on-brass"
                >
                  本当に削除
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteMachineId(editingMachine.id)}
                  aria-label="機種を削除"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-panel text-crimson active:bg-panel-raised"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              ))}
            <button
              type="button"
              onClick={handleSaveMachine}
              className="h-12 flex-1 rounded-[8px] bg-brass text-[15px] font-semibold text-on-brass active:bg-brass-pressed"
            >
              {editingMachine ? '変更を保存' : '機種を保存'}
            </button>
          </div>
        }
      >
        <div className="space-y-5">
          <div>
            <label htmlFor="machine-name" className="block text-[13px] font-medium text-pewter">
              機種名
            </label>
            <input
              id="machine-name"
              type="text"
              value={machineName}
              onChange={(e) => setMachineName(e.target.value)}
              placeholder="例：スマスロモンキーターンV"
              className="mt-1.5 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[15px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
            />

            <div className="mt-3">
              <label
                htmlFor="machine-category"
                className="block text-[12px] font-medium text-pewter"
              >
                カテゴリー（任意）
              </label>
              <select
                id="machine-category"
                value={machineCategory}
                onChange={(e) => setMachineCategory(e.target.value as MachineCategory | '')}
                className="mt-1 h-10 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[13.5px] text-chalk focus:border-brass focus:outline-none"
              >
                <option value="">未分類</option>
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
            </div>
            <div className="mt-2.5">
              <div className="text-[11px] font-medium text-pewter">
                定番テンプレートから判別項目を挿入（1タップ）
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {MACHINE_COUNTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleApplyCounterTemplate(tpl)}
                    title={tpl.description}
                    className="inline-flex h-8 items-center gap-1 rounded-[6px] border border-hairline bg-obsidian px-2.5 text-[11.5px] font-medium text-chalk active:border-brass active:text-brass"
                  >
                    <Plus className="h-3 w-3 text-brass" />
                    <span>{tpl.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 判別・小役カウンター定義 */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-pewter">
                設定判別・小役カウンター（{counterDefs.length}項目）
              </span>
            </div>

            {counterDefs.length > 0 && (
              <div className="mt-2 space-y-2">
                {counterDefs.map((def, idx) => {
                  const isOpen = expandedDefId === def.id;
                  return (
                    <div
                      key={def.id}
                      className="rounded-[8px] border border-hairline bg-obsidian"
                    >
                      <div className="flex items-center gap-1 pr-2">
                        <button
                          type="button"
                          onClick={() => setExpandedDefId(isOpen ? null : def.id)}
                          className="flex min-w-0 flex-1 items-center justify-between gap-2 py-2.5 pl-3 text-left"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <CounterIconBadge
                                icon={def.icon ?? inferCounterIcon(def.label)}
                                rarity={def.rarity ?? inferCounterRarity(def.label)}
                                size="sm"
                              />
                              <span
                                className={`shrink-0 rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold ${
                                  def.kind === 'rate'
                                    ? 'border-brass/50 bg-brass/15 text-brass'
                                    : 'border-hairline bg-panel text-pewter'
                                }`}
                              >
                                {def.kind === 'rate' ? '当選率' : 'カウント'}
                              </span>
                              <span className="truncate text-[13px] font-medium text-chalk">
                                {def.label || '（項目名未入力）'}
                              </span>
                            </div>
                            {def.referenceText && !isOpen && (
                              <p className="mt-0.5 truncate text-[11px] text-pewter">
                                {def.referenceText}
                              </p>
                            )}
                          </div>
                          {isOpen ? (
                            <ChevronUp className="h-4 w-4 shrink-0 text-pewter" />
                          ) : (
                            <ChevronDown className="h-4 w-4 shrink-0 text-pewter" />
                          )}
                        </button>
                        {counterDefs.length > 1 && (
                          <div className="flex shrink-0 flex-col gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveCounterDef(idx, -1)}
                              aria-label="上へ移動"
                              className="flex h-5 w-6 items-center justify-center rounded-[4px] border border-hairline bg-panel text-pewter active:text-chalk disabled:opacity-30"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === counterDefs.length - 1}
                              onClick={() => moveCounterDef(idx, 1)}
                              aria-label="下へ移動"
                              className="flex h-5 w-6 items-center justify-center rounded-[4px] border border-hairline bg-panel text-pewter active:text-chalk disabled:opacity-30"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </div>

                      {isOpen && (
                        <div className="space-y-3 border-t border-hairline p-3">
                          <div>
                            <label className="block text-[11px] text-pewter">項目名</label>
                            <input
                              type="text"
                              value={def.label}
                              onChange={(e) => {
                                const val = e.target.value;
                                const patch: Partial<MachineCounterDef> = { label: val };
                                if (!manualIconIds.has(def.id)) {
                                  patch.icon = inferCounterIcon(val);
                                }
                                if (!manualRarityIds.has(def.id)) {
                                  patch.rarity = inferCounterRarity(val);
                                }
                                updateCounterDef(def.id, patch);
                              }}
                              placeholder={
                                def.kind === 'rate'
                                  ? '例：スイカ → マギアチャレンジ'
                                  : '例：弱チェリー、強チェリー、5枚役'
                              }
                              className="mt-1 h-10 w-full rounded-[6px] border border-hairline bg-panel px-2.5 text-[14px] text-chalk focus:border-brass focus:outline-none"
                            />
                          </div>

                          {/* 小役アイコン＆強レア役枠 */}
                          <div>
                            <div className="mb-1.5 flex items-center justify-between text-[11px] text-pewter">
                              <span>小役アイコン</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setManualRarityIds((prev) => new Set(prev).add(def.id));
                                  updateCounterDef(def.id, {
                                    rarity: def.rarity === 'strong' ? 'normal' : 'strong',
                                  });
                                }}
                                className={`inline-flex items-center gap-1 rounded-[5px] border px-2 py-0.5 text-[11px] font-semibold ${
                                  def.rarity === 'strong'
                                    ? 'border-brass bg-brass/20 text-brass'
                                    : 'border-hairline bg-panel text-pewter'
                                }`}
                              >
                                <Sparkles className="h-3 w-3" />
                                <span>
                                  {def.rarity === 'strong' ? '強レア役（金縁ON）' : '通常枠（強レア切替）'}
                                </span>
                              </button>
                            </div>
                            <div className="grid grid-cols-5 gap-1.5">
                              {COUNTER_ICON_LIST.map((ic) => {
                                const currentIcon = def.icon ?? inferCounterIcon(def.label);
                                const selected = currentIcon === ic.id;
                                return (
                                  <button
                                    key={ic.id}
                                    type="button"
                                    onClick={() => {
                                      setManualIconIds((prev) => new Set(prev).add(def.id));
                                      updateCounterDef(def.id, { icon: ic.id });
                                    }}
                                    className={`flex flex-col items-center gap-0.5 rounded-[6px] border py-1 text-[10px] ${
                                      selected
                                        ? 'border-brass bg-brass/15 text-brass'
                                        : 'border-hairline bg-panel text-pewter'
                                    }`}
                                  >
                                    <CounterIconSvg icon={ic.id} className="h-4 w-4" />
                                    <span className="truncate">{ic.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateCounterDef(def.id, {
                                  kind: 'rate',
                                  denomLabel: def.denomLabel || '試行',
                                  numerLabel: def.numerLabel || '当選',
                                })
                              }
                              className={`h-9 rounded-[6px] border text-[12px] font-semibold ${
                                def.kind === 'rate'
                                  ? 'border-brass bg-brass/15 text-brass'
                                  : 'border-hairline bg-panel text-pewter'
                              }`}
                            >
                              当選率・発光率（%）
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateCounterDef(def.id, {
                                  kind: 'count',
                                  showPerGame: def.showPerGame ?? true,
                                })
                              }
                              className={`h-9 rounded-[6px] border text-[12px] font-semibold ${
                                def.kind === 'count'
                                  ? 'border-brass bg-brass/15 text-brass'
                                  : 'border-hairline bg-panel text-pewter'
                              }`}
                            >
                              小役・回数カウント
                            </button>
                          </div>

                          {def.kind === 'rate' ? (
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[11px] text-pewter">分母ラベル</label>
                                <input
                                  type="text"
                                  value={def.denomLabel ?? ''}
                                  onChange={(e) =>
                                    updateCounterDef(def.id, { denomLabel: e.target.value })
                                  }
                                  placeholder="例：スイカ"
                                  className="mt-1 h-9 w-full rounded-[6px] border border-hairline bg-panel px-2.5 text-[13px] text-chalk"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] text-pewter">分子ラベル</label>
                                <input
                                  type="text"
                                  value={def.numerLabel ?? ''}
                                  onChange={(e) =>
                                    updateCounterDef(def.id, { numerLabel: e.target.value })
                                  }
                                  placeholder="例：当選 / 発光"
                                  className="mt-1 h-9 w-full rounded-[6px] border border-hairline bg-panel px-2.5 text-[13px] text-chalk"
                                />
                              </div>
                            </div>
                          ) : (
                            <label className="flex items-center justify-between rounded-[6px] border border-hairline bg-panel px-3 py-2 text-[12px] text-chalk">
                              <span>総G数から確率（1/○）を計算</span>
                              <input
                                type="checkbox"
                                checked={Boolean(def.showPerGame)}
                                onChange={(e) =>
                                  updateCounterDef(def.id, { showPerGame: e.target.checked })
                                }
                                className="h-4 w-4 accent-[var(--color-brass)]"
                              />
                            </label>
                          )}

                          <div>
                            <label className="block text-[11px] text-pewter">
                              合算グループ名（任意・同じ名前を付けた項目を合算表示）
                            </label>
                            <input
                              type="text"
                              value={def.combineGroup ?? ''}
                              onChange={(e) =>
                                updateCounterDef(def.id, { combineGroup: e.target.value })
                              }
                              placeholder="例：3チャンス目合算、ボーナス合算"
                              className="mt-1 h-9 w-full rounded-[6px] border border-hairline bg-panel px-2.5 text-[12px] text-chalk focus:border-brass focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] text-pewter">
                              参考解析メモ（任意・いつでも編集可）
                            </label>
                            <textarea
                              rows={2}
                              value={def.referenceText}
                              onChange={(e) =>
                                updateCounterDef(def.id, { referenceText: e.target.value })
                              }
                              placeholder="例：設定1: 20.3% 〜 設定6: 33.6%"
                              className="mt-1 w-full rounded-[6px] border border-hairline bg-panel px-2.5 py-2 text-[12px] text-chalk focus:border-brass focus:outline-none"
                            />
                          </div>

                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => removeCounterDef(def.id)}
                              className="flex items-center gap-1 text-[12px] text-crimson"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              この項目を削除
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleAddCounterDef('rate')}
                className="flex h-10 items-center justify-center gap-1 rounded-[8px] border border-hairline bg-obsidian text-[12px] font-medium text-brass active:bg-panel-raised"
              >
                <Plus className="h-3.5 w-3.5" />
                当選率項目を追加
              </button>
              <button
                type="button"
                onClick={() => handleAddCounterDef('count')}
                className="flex h-10 items-center justify-center gap-1 rounded-[8px] border border-hairline bg-obsidian text-[12px] font-medium text-chalk active:bg-panel-raised"
              >
                <Plus className="h-3.5 w-3.5" />
                小役・回数を追加
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="machine-memo" className="block text-[13px] font-medium text-pewter">
              機種メモ（任意）
            </label>
            <textarea
              id="machine-memo"
              rows={3}
              value={machineMemo}
              onChange={(e) => setMachineMemo(e.target.value)}
              placeholder="例：天井G数、リセット恩恵、設定判別で見るポイントなど"
              className="mt-1.5 w-full rounded-[8px] border border-hairline bg-obsidian px-3 py-2.5 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
            />
          </div>
        </div>
      </BottomSheet>

      {/* ノリ打ちメンバー追加・編集シート */}
      <BottomSheet
        open={memberSheetOpen}
        onClose={() => setMemberSheetOpen(false)}
        title={editingMember ? 'メンバーを編集' : 'メンバーを追加'}
        subtitle="ノリ打ち精算で1タップ選択でき、メンバー別の相性分析に集計されます"
        footer={
          <div className="flex gap-2.5">
            {editingMember &&
              (confirmDeleteMemberId === editingMember.id ? (
                <button
                  type="button"
                  onClick={() => void handleDeleteMember(editingMember)}
                  className="h-12 shrink-0 rounded-[8px] bg-crimson px-4 text-[14px] font-semibold text-on-brass"
                >
                  本当に削除
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteMemberId(editingMember.id)}
                  aria-label="メンバーを削除"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-panel text-crimson active:bg-panel-raised"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              ))}
            <button
              type="button"
              onClick={() => void handleSaveMember()}
              className="h-12 flex-1 rounded-[8px] bg-brass text-[15px] font-semibold text-on-brass active:bg-brass-pressed"
            >
              {editingMember ? '変更を保存' : 'メンバーを保存'}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="member-name" className="block text-[13px] font-medium text-pewter">
              メンバー名
            </label>
            <input
              id="member-name"
              type="text"
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              placeholder="例：たかし、Aくん"
              className="mt-1.5 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[15px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="member-memo" className="block text-[13px] font-medium text-pewter">
              メモ（任意）
            </label>
            <textarea
              id="member-memo"
              rows={2}
              value={memberMemo}
              onChange={(e) => setMemberMemo(e.target.value)}
              placeholder="例：PayPay精算、よく行く店など"
              className="mt-1.5 w-full rounded-[8px] border border-hairline bg-obsidian px-3 py-2 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
            />
          </div>
        </div>
      </BottomSheet>

      {/* 共有機種プリセットカタログシート */}
      <BottomSheet
        open={catalogSheetOpen}
        onClose={() => setCatalogSheetOpen(false)}
        title="共有機種カタログ"
        subtitle={
          catalogUpdatedAt
            ? `更新日 ${catalogUpdatedAt} / 1タップで小役カウンター付きで追加できます`
            : '人気機種の小役カウンター・解析メモを1タップで追加できます'
        }
      >
        <div className="space-y-3.5">
          {/* 検索＆カテゴリフィルタ */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-pewter" />
              <input
                type="text"
                value={catalogQuery}
                onChange={(e) => setCatalogQuery(e.target.value)}
                placeholder="機種名・略称・メーカーで検索（例：サミー、ハナビ、リコリコ）"
                className="h-10 w-full rounded-[8px] border border-hairline bg-obsidian pl-9 pr-3 text-[13.5px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
            </div>

            {/* 大分類：すべて / スマスロ / メダル機 / パチンコ */}
            <div className="grid grid-cols-4 gap-1 rounded-[8px] border border-hairline bg-obsidian p-1">
              {CATALOG_GROUP_OPTIONS.map((opt) => {
                const count =
                  opt.id === 'all'
                    ? catalogItems.length
                    : opt.id === 'smart'
                      ? smartCatalogCount
                      : opt.id === 'medal'
                        ? medalCatalogCount
                        : pachinkoCatalogCount;
                const active = catalogGroup === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setCatalogGroup(opt.id);
                      setCatalogCategory('all');
                    }}
                    className={`flex h-8 items-center justify-center gap-1 rounded-[6px] text-[11.5px] font-semibold transition-colors ${
                      active ? 'bg-brass text-on-brass' : 'text-pewter active:text-chalk'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {catalogItems.length > 0 && (
                      <span
                        className={`font-num text-[10px] ${
                          active ? 'text-on-brass/80' : 'text-pewter/70'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* サブ分類（スマスロ / メダル機 / パチンコ選択時に表示） */}
            {catalogGroup !== 'all' && (
              <div className="flex flex-wrap gap-1.5">
                {CATALOG_SUBCATEGORY_OPTIONS[catalogGroup].map((sub) => {
                  const subCount =
                    sub.id === 'all'
                      ? catalogGroup === 'smart'
                        ? smartCatalogCount
                        : catalogGroup === 'medal'
                          ? medalCatalogCount
                          : pachinkoCatalogCount
                      : catalogItems.filter((m) => m.category === sub.id).length;
                  const active = catalogCategory === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setCatalogCategory(sub.id)}
                      className={`inline-flex h-7 items-center gap-1 rounded-[6px] border px-2.5 text-[11.5px] font-medium transition-colors ${
                        active
                          ? 'border-brass bg-brass/15 text-brass'
                          : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                      }`}
                    >
                      <span>{sub.label}</span>
                      {catalogItems.length > 0 && (
                        <span className="font-num text-[10px] opacity-75">{subCount}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* 年代別（直近3ヶ月自動新台含む）＆メーカー絞り込み */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {CATALOG_ERA_OPTIONS.map((era) => {
                  const active = catalogEra === era.id;
                  return (
                    <button
                      key={era.id}
                      type="button"
                      onClick={() => setCatalogEra(era.id)}
                      className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-[6px] border px-2 text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-brass bg-brass/15 text-brass'
                          : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                      }`}
                    >
                      <span>{era.label}</span>
                      {era.id === 'new' && newCatalogCount > 0 && (
                        <span className="font-num text-[10px] opacity-80">{newCatalogCount}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {catalogMakers.length > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <select
                    aria-label="メーカー絞り込み"
                    value={catalogMaker}
                    onChange={(e) => setCatalogMaker(e.target.value)}
                    className="h-8 flex-1 rounded-[6px] border border-hairline bg-obsidian px-2.5 text-[11.5px] text-chalk focus:border-brass focus:outline-none"
                  >
                    <option value="all">すべてのメーカー</option>
                    {catalogMakers.map((mk) => (
                      <option key={mk} value={mk}>
                        {mk}
                      </option>
                    ))}
                  </select>
                  <span className="shrink-0 font-num text-[11px] text-pewter">
                    {filteredCatalog.length} / {catalogItems.length}件
                  </span>
                </div>
              )}
            </div>
          </div>

          {catalogLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-[13px] text-pewter">
              <Loader2 className="h-4 w-4 animate-spin text-brass" />
              <span>カタログを読み込み中…</span>
            </div>
          ) : catalogError ? (
            <div className="rounded-[8px] border border-crimson/40 bg-crimson/10 p-3.5 text-center">
              <p className="text-[12.5px] text-crimson">{catalogError}</p>
              <button
                type="button"
                onClick={() => void openCatalogSheet(true)}
                className="mt-2.5 h-9 rounded-[6px] border border-hairline bg-obsidian px-4 text-[12px] font-medium text-chalk"
              >
                再読み込み
              </button>
            </div>
          ) : filteredCatalog.length === 0 ? (
            <div className="py-8 text-center text-[13px] text-pewter">
              一致する機種が見つかりませんでした
            </div>
          ) : (
            <ul className="space-y-2.5">
              {filteredCatalog.map((entry) => {
                const isRegistered =
                  registeredCatalogIds.has(entry.catalogId) ||
                  registeredMachineKeys.has(normalizeCompareKey(entry.name));
                const isAdding = catalogAddingId === entry.catalogId;
                return (
                  <li
                    key={entry.catalogId}
                    className="rounded-[8px] border border-hairline bg-obsidian p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[14px] font-semibold leading-snug text-chalk">
                            {entry.name}
                          </span>
                          <span
                            className={`shrink-0 rounded-[4px] border px-1.5 py-0.5 text-[10px] font-medium ${
                              getCatalogCategoryGroup(entry.category) === 'pachinko'
                                ? 'border-jade/35 bg-jade/10 text-jade'
                                : 'border-hairline bg-panel text-pewter'
                            }`}
                          >
                            {getCatalogCategoryLabel(entry.category)}
                          </span>
                          {entry.maker && (
                            <button
                              type="button"
                              onClick={() =>
                                setCatalogMaker((prev) => (prev === entry.maker ? 'all' : entry.maker!))
                              }
                              className={`shrink-0 rounded-[4px] border px-1.5 py-0.5 text-[10px] transition-colors ${
                                catalogMaker === entry.maker
                                  ? 'border-brass bg-brass/15 text-brass'
                                  : 'border-hairline bg-panel text-pewter'
                              }`}
                            >
                              {entry.maker}
                            </button>
                          )}
                          {isRecentNewMachine(entry.releaseMonth) && (
                            <span className="shrink-0 rounded-[4px] border border-brass/50 bg-brass/20 px-1.5 py-0.5 text-[10px] font-semibold text-brass">
                              新台
                            </span>
                          )}
                          {entry.releaseMonth && (
                            <span className="shrink-0 rounded-[4px] border border-hairline bg-panel px-1.5 py-0.5 font-num text-[10px] font-medium text-pewter">
                              {entry.releaseMonth.replace('-', '/')}
                            </span>
                          )}
                          {(entry.tags ?? [])
                            .filter((t) => !(t === '新台' && entry.releaseMonth))
                            .map((tag) => (
                              <span
                                key={tag}
                                className="shrink-0 rounded-[4px] border border-hairline bg-panel px-1.5 py-0.5 text-[10px] text-pewter"
                              >
                                {tag}
                              </span>
                            ))}
                          {entry.counterDefs.length > 0 && (
                            <span className="shrink-0 rounded-[4px] border border-hairline bg-panel px-1.5 py-0.5 font-num text-[10px] font-medium text-brass">
                              判別 {entry.counterDefs.length}項目
                            </span>
                          )}
                          {isRegistered && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[4px] border border-jade/40 bg-jade/10 px-1.5 py-0.5 text-[10px] font-semibold text-jade">
                              <Check className="h-2.5 w-2.5" />
                              登録済み
                            </span>
                          )}
                        </div>
                        {entry.counterDefs.length > 0 && (
                          <p className="mt-1 text-[11.5px] text-pewter">
                            {entry.counterDefs.map((d) => d.label).join(' / ')}
                          </p>
                        )}
                        {entry.memo && (
                          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-pewter/80">
                            {entry.memo}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        disabled={isAdding}
                        onClick={() => void handleQuickAddFromCatalog(entry)}
                        className="flex h-9 flex-1 items-center justify-center gap-1 rounded-[6px] bg-brass text-[12px] font-semibold text-on-brass active:bg-brass-pressed disabled:opacity-50"
                      >
                        {isAdding ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                        <span>{isRegistered ? '最新項目で更新' : '1タップで追加'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditFromCatalog(entry)}
                        className="flex h-9 items-center justify-center gap-1 rounded-[6px] border border-hairline bg-panel px-3 text-[12px] font-medium text-chalk active:bg-panel-raised"
                      >
                        <Pencil className="h-3 w-3 text-pewter" />
                        <span>編集して追加</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </BottomSheet>
    </div>
  );
}
