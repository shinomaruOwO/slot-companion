import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Lock,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { CompactSelect, type CompactSelectGroup } from '../../components/CompactSelect';
import { MachineQuickSpecCard } from '../../components/MachineQuickSpecCard';
import { createId } from '../../db/database';
import {
  createMachinePreset,
  deleteMachinePreset,
  updateMachinePreset,
} from '../../db/repositories';
import type {
  CounterItemKind,
  MachineCategory,
  MachineCounterDef,
  MachinePreset,
} from '../../db/types';
import {
  type CatalogMachineEntry,
  fetchMachineCatalog,
  getCachedMachineCatalog,
  getCatalogCategoryGroup,
  getCatalogCategoryLabel,
  MACHINE_COUNTER_TEMPLATES,
  normalizeMachineCategory,
  resolveCatalogEntry,
  type CounterTemplateDef,
} from '../../db/presetCatalog';
import {
  buildMachineInfoUrl,
  getMachineInfoOpenMode,
  getMachineInfoSite,
} from '../../db/uiPrefs';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import {
  COUNTER_ICON_LIST,
  CounterIconBadge,
  CounterIconSvg,
  inferCounterIcon,
  inferCounterRarity,
} from '../counter/CounterIcons';
import { SubPageHeader } from '../../components/SubPageHeader';

const CATEGORY_SELECT_GROUPS: CompactSelectGroup[] = [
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

export interface MachineEditorDraft {
  editingMachine: MachinePreset | null;
  catalogId?: string;
  name: string;
  category: MachineCategory | '';
  memo: string;
  counterDefs: MachineCounterDef[];
  initialExpandedDefId?: string | null;
}

interface MachineEditorSubPageProps {
  draft: MachineEditorDraft;
  existingMachines: MachinePreset[];
  onBack: () => void;
  onSaved: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function MachineEditorSubPage({
  draft,
  existingMachines,
  onBack,
  onSaved,
  onNotify,
}: MachineEditorSubPageProps) {
  const editingMachine = draft.editingMachine;
  const isExistingMachine = editingMachine !== null;
  const [activeTab, setActiveTab] = useState<'detail' | 'edit'>(() =>
    isExistingMachine && !draft.initialExpandedDefId ? 'detail' : 'edit'
  );
  const [machineName, setMachineName] = useState(draft.name);
  const [machineCategory, setMachineCategory] = useState<MachineCategory | ''>(
    draft.category ? normalizeMachineCategory(draft.category) : ''
  );
  const [machineMemo, setMachineMemo] = useState(draft.memo);
  const [counterDefs, setCounterDefs] = useState<MachineCounterDef[]>(() =>
    draft.counterDefs.map((d) => ({ ...d }))
  );
  const [expandedDefId, setExpandedDefId] = useState<string | null>(
    draft.initialExpandedDefId ?? null
  );
  const [manualIconIds, setManualIconIds] = useState<Set<string>>(
    () => new Set(draft.counterDefs.filter((d) => Boolean(d.icon)).map((d) => d.id))
  );
  const [manualRarityIds, setManualRarityIds] = useState<Set<string>>(
    () => new Set(draft.counterDefs.filter((d) => Boolean(d.rarity)).map((d) => d.id))
  );
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [catalogEntry, setCatalogEntry] = useState<CatalogMachineEntry | undefined>(() =>
    resolveCatalogEntry(draft.name, draft.catalogId ?? editingMachine?.catalogId)
  );

  useEffect(() => {
    const targetCatalogId = draft.catalogId ?? editingMachine?.catalogId;
    const cached = getCachedMachineCatalog();
    if (cached) {
      setCatalogEntry(resolveCatalogEntry(machineName, targetCatalogId));
      return;
    }
    let cancelled = false;
    void fetchMachineCatalog()
      .then(() => {
        if (!cancelled) {
          setCatalogEntry(resolveCatalogEntry(machineName, targetCatalogId));
        }
      })
      .catch(() => {
        // カタログ読込失敗時は保存済みデータのみ表示
      });
    return () => {
      cancelled = true;
    };
  }, [machineName, draft.catalogId, editingMachine?.catalogId]);

  const swipe = useHorizontalSwipe({
    enabled: isExistingMachine,
    onSwipeLeft: () => {
      if (activeTab === 'detail') setActiveTab('edit');
    },
    onSwipeRight: () => {
      if (activeTab === 'edit') setActiveTab('detail');
    },
  });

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
      if (!moved) return prev;
      next.splice(target, 0, moved);
      return next;
    });
  };

  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (saving) return;
    const trimmed = machineName.trim();
    if (!trimmed) {
      onNotify('機種名を入力してください', 'error');
      return;
    }

    const duplicated = existingMachines.some(
      (m) => m.name.trim() === trimmed && m.id !== editingMachine?.id
    );
    if (duplicated) {
      onNotify('同じ機種名がすでに登録されています', 'error');
      return;
    }

    const emptyLabelDef = counterDefs.find((d) => !d.label.trim());
    if (emptyLabelDef) {
      setExpandedDefId(emptyLabelDef.id);
      onNotify('項目名が未入力の判別項目があります（不要な場合は削除してください）', 'error');
      return;
    }

    setSaving(true);
    try {
      const cleanedDefs = counterDefs.map((d) => ({
        ...d,
        label: d.label.trim(),
        icon: d.icon ?? inferCounterIcon(d.label),
        rarity: d.rarity ?? inferCounterRarity(d.label),
        combineGroup: d.combineGroup?.trim() || undefined,
        denomLabel: d.kind === 'rate' ? d.denomLabel?.trim() || '試行' : undefined,
        numerLabel: d.kind === 'rate' ? d.numerLabel?.trim() || '当選' : undefined,
        showPerGame: d.kind === 'count' ? Boolean(d.showPerGame) : undefined,
        referenceText: d.referenceText.trim(),
      }));

      if (editingMachine) {
        // お気に入り既存機種では機種名・カテゴリーを固定し、カウンター項目とメモのみ更新
        await updateMachinePreset(editingMachine.id, {
          name: editingMachine.name,
          category: editingMachine.category ?? null,
          memo: machineMemo,
          counterDefs: cleanedDefs,
          catalogCustomized: true,
        });
        onNotify('カウンター・メモを保存しました');
      } else {
        await createMachinePreset({
          catalogId: draft.catalogId,
          name: trimmed,
          category: machineCategory || undefined,
          memo: machineMemo,
          counterDefs: cleanedDefs,
          catalogCustomized: true,
          isFavorite: true,
        });
        onNotify('お気に入り機種に追加しました');
      }
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingMachine) return;
    await deleteMachinePreset(editingMachine.id);
    onNotify(`「${editingMachine.name}」を削除しました`);
    onSaved();
  };

  const preferredSite = getMachineInfoSite();
  const openMode = getMachineInfoOpenMode();
  const linkTargetProps =
    openMode === 'chrome' ? {} : { target: '_blank' as const, rel: 'noopener noreferrer' };
  const chonboHref = buildMachineInfoUrl(
    machineName,
    'chonborista',
    catalogEntry?.infoUrls,
    openMode
  );
  const dmmHref = buildMachineInfoUrl(machineName, 'dmm', catalogEntry?.infoUrls, openMode);
  const googleHref = buildMachineInfoUrl(machineName, 'google', catalogEntry?.infoUrls, openMode);
  const isPachinko =
    (machineCategory ? getCatalogCategoryGroup(machineCategory) : null) === 'pachinko';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubPageHeader
        title={isExistingMachine ? editingMachine.name : '機種を追加'}
        subtitle={
          isExistingMachine
            ? '左右スワイプで台詳細・解析とカウンター・メモ編集を切替'
            : '判別・小役項目や解析メモはいつでも変更できます'
        }
        onBack={onBack}
        maxWidthClass="max-w-[860px]"
        rightSlot={
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="h-9 rounded-[7px] bg-brass px-3.5 text-[13px] font-semibold text-on-brass active:bg-brass-pressed disabled:opacity-50"
          >
            {saving ? '保存中…' : '保存'}
          </button>
        }
      />

      {/* 既存機種のみ：台詳細・解析 / カウンター・メモ編集 の2タブ */}
      {isExistingMachine && (
        <div className="shrink-0 border-b border-hairline bg-obsidian lg:bg-panel">
          <div className="mx-auto grid w-full max-w-[860px] grid-cols-2 px-4 lg:px-6">
            <button
              type="button"
              onClick={() => setActiveTab('detail')}
              className={`flex h-10 items-center justify-center gap-1.5 text-[13px] font-semibold transition-colors ${
                activeTab === 'detail'
                  ? 'border-b-2 border-brass text-chalk'
                  : 'text-pewter active:text-chalk'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>台詳細・解析</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('edit')}
              className={`flex h-10 items-center justify-center gap-1.5 text-[13px] font-semibold transition-colors ${
                activeTab === 'edit'
                  ? 'border-b-2 border-brass text-chalk'
                  : 'text-pewter active:text-chalk'
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>カウンター・メモ編集</span>
            </button>
          </div>
        </div>
      )}

      <div
        {...swipe.handlers}
        style={
          swipe.dragOffset !== 0
            ? { transform: `translateX(${swipe.dragOffset}px)`, transition: 'none' }
            : { transition: 'transform 180ms ease-out' }
        }
        className="flex-1 overflow-y-auto px-4 py-4 pb-28 lg:px-6 lg:py-5 lg:pb-8"
      >
        {isExistingMachine && activeTab === 'detail' ? (
          <div className="mx-auto w-full max-w-[860px] space-y-4">
            {/* 外部解析サイトボタン（押しやすい大型2ボタン＋Google検索） */}
            <section className="space-y-2.5 rounded-[10px] border border-hairline bg-panel p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-chalk">
                  <BookOpen className="h-4 w-4 text-brass" />
                  <span>解析サイトを開く</span>
                </div>
                <span className="text-[11px] text-pewter">
                  {openMode === 'chrome' ? 'Chromeで直接起動' : '別タブで開く'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <a
                  href={chonboHref}
                  {...linkTargetProps}
                  className={`flex h-12 items-center justify-center gap-1.5 rounded-[8px] border px-3 text-[13.5px] font-bold transition-colors ${
                    preferredSite === 'chonborista'
                      ? 'border-brass bg-brass text-on-brass active:bg-brass-pressed'
                      : 'border-brass/45 bg-brass/12 text-brass active:bg-brass/20'
                  }`}
                >
                  <span>ちょんぼりすた</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
                <a
                  href={dmmHref}
                  {...linkTargetProps}
                  className={`flex h-12 items-center justify-center gap-1.5 rounded-[8px] border px-3 text-[13.5px] font-bold transition-colors ${
                    preferredSite === 'dmm'
                      ? 'border-brass bg-brass text-on-brass active:bg-brass-pressed'
                      : 'border-hairline bg-obsidian text-chalk active:bg-panel-raised'
                  }`}
                >
                  <span>DMMぱちタウン</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              </div>

              <a
                href={googleHref}
                {...linkTargetProps}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-[7px] border border-hairline bg-obsidian px-3 text-[12px] font-medium text-pewter active:text-chalk"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Googleで「{machineName}」の解析を検索</span>
                <ExternalLink className="h-3 w-3 opacity-70" />
              </a>
            </section>

            {/* 簡易スペック（コイン単価・初当り・機械割/ボーダー・天井・主な小役確率） */}
            {catalogEntry?.quickSpec && (
              <MachineQuickSpecCard
                quickSpec={catalogEntry.quickSpec}
                isPachinko={isPachinko}
              />
            )}

            {/* 自分の解析・カスタムメモ（横にスライドして編集できるプラスアルファ情報） */}
            <section className="space-y-2 rounded-[10px] border border-hairline bg-panel p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-semibold text-chalk">
                  カスタムメモ・解析メモ
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('edit')}
                  className="inline-flex items-center gap-1 rounded-[6px] border border-brass/45 bg-brass/10 px-2.5 py-1 text-[11px] font-semibold text-brass active:bg-brass/20"
                >
                  <Pencil className="h-3 w-3" />
                  <span>{machineMemo.trim() ? 'メモを編集' : 'メモを追記'}</span>
                </button>
              </div>
              {machineMemo.trim() ? (
                <p className="whitespace-pre-wrap rounded-[8px] border border-hairline bg-obsidian p-3 text-[12.5px] leading-relaxed text-chalk/90">
                  {machineMemo.trim()}
                </p>
              ) : (
                <p className="rounded-[8px] border border-dashed border-hairline bg-obsidian/60 px-3 py-3 text-[12px] text-pewter">
                  まだメモはありません。「メモを追記」または左スワイプで自分用の狙い目・判別メモを追加できます。
                </p>
              )}
            </section>

            {/* 小役・判別カウンター項目一覧 */}
            <section className="space-y-2 rounded-[10px] border border-hairline bg-panel p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[12.5px] font-semibold text-chalk">
                    設定判別カウンター項目
                  </span>
                  <span className="font-num text-[11px] font-semibold text-brass">
                    {counterDefs.length}件
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('edit')}
                  className="inline-flex items-center gap-1 rounded-[6px] border border-hairline bg-obsidian px-2.5 py-1 text-[11px] font-semibold text-chalk active:bg-panel-raised"
                >
                  <Pencil className="h-3 w-3 text-pewter" />
                  <span>項目を編集</span>
                </button>
              </div>
              {counterDefs.length === 0 ? (
                <p className="rounded-[8px] border border-dashed border-hairline bg-obsidian/60 px-3 py-3 text-[12px] text-pewter">
                  登録済みのカウンター項目はありません。「項目を編集」から追加できます。
                </p>
              ) : (
                <div className="space-y-2">
                  {counterDefs.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-[8px] border border-hairline bg-obsidian px-3 py-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <CounterIconBadge icon={d.icon ?? inferCounterIcon(d.label)} size="sm" />
                        <span className="text-[13px] font-semibold text-chalk">{d.label}</span>
                        <span className="ml-auto shrink-0 rounded-[4px] border border-hairline bg-panel px-1.5 py-0.5 text-[10px] text-pewter">
                          {d.kind === 'rate'
                            ? `${d.denomLabel ?? '対象'} → ${d.numerLabel ?? '成功'}`
                            : '回数カウント'}
                        </span>
                      </div>
                      {d.referenceText.trim() && (
                        <p className="mt-1.5 whitespace-pre-wrap text-[11.5px] leading-relaxed text-pewter">
                          {d.referenceText}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-[860px] space-y-5">
            {isExistingMachine ? (
              <section className="space-y-3 rounded-[10px] border border-hairline bg-panel p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-pewter">
                      <Lock className="h-3 w-3" />
                      <span>機種名・カテゴリーは変更できません</span>
                    </div>
                    <div className="mt-1 truncate text-[15px] font-bold text-chalk">
                      {editingMachine.name}
                    </div>
                  </div>
                  {editingMachine.category && (
                    <span className="shrink-0 rounded-[5px] border border-hairline bg-obsidian px-2 py-1 text-[11px] font-medium text-pewter">
                      {getCatalogCategoryLabel(editingMachine.category)}
                    </span>
                  )}
                </div>

                <div className="border-t border-hairline/70 pt-3">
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
              </section>
            ) : (
              <section className="space-y-3 rounded-[10px] border border-hairline bg-panel p-4">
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
                </div>

                <div>
                  <label
                    htmlFor="machine-category"
                    className="block text-[12px] font-medium text-pewter"
                  >
                    カテゴリー（任意）
                  </label>
                  <CompactSelect
                    id="machine-category"
                    value={machineCategory}
                    onChange={(val) => setMachineCategory(val as MachineCategory | '')}
                    placeholder="未分類"
                    groups={CATEGORY_SELECT_GROUPS}
                    className="mt-1 h-10 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-chalk"
                    textClassName="text-[13px] font-medium"
                  />
                </div>

                <div>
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
              </section>
            )}

          {/* 判別・小役カウンター定義 */}
          <section className="space-y-3 rounded-[10px] border border-hairline bg-panel p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-chalk">
                設定判別・小役カウンター（{counterDefs.length}項目）
              </span>
            </div>

            {counterDefs.length > 0 && (
              <div className="space-y-2">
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
                                  {def.rarity === 'strong'
                                    ? '強レア役（金縁ON）'
                                    : '通常枠（強レア切替）'}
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

            <div className="grid grid-cols-2 gap-2">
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
          </section>

          <section className="rounded-[10px] border border-hairline bg-panel p-4">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="machine-memo" className="block text-[13px] font-medium text-pewter">
                カスタムメモ・解析メモ（任意）
              </label>
              {isExistingMachine && (
                <span className="text-[10.5px] text-pewter">「台詳細・解析」タブにも表示</span>
              )}
            </div>
            <textarea
              id="machine-memo"
              rows={4}
              value={machineMemo}
              onChange={(e) => setMachineMemo(e.target.value)}
              placeholder="例：天井G数、リセット恩恵、自分の狙い目・設定判別ポイントなど"
              className="mt-1.5 w-full rounded-[8px] border border-hairline bg-obsidian px-3 py-2.5 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
            />
          </section>

          {/* 下部アクション（保存・削除） */}
          <div className="flex gap-2.5 pt-1">
            {editingMachine &&
              (confirmDelete ? (
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  className="h-12 shrink-0 rounded-[8px] bg-crimson px-4 text-[14px] font-semibold text-on-brass"
                >
                  本当に削除
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  aria-label="機種を削除"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-panel text-crimson active:bg-panel-raised"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              ))}
            <button
              type="button"
              onClick={() => void handleSave()}
              className="h-12 flex-1 rounded-[8px] bg-brass text-[15px] font-semibold text-on-brass active:bg-brass-pressed"
            >
              {editingMachine ? '変更を保存' : '機種を保存'}
            </button>
          </div>
          </div>
        )}
      </div>
    </div>
  );
}
