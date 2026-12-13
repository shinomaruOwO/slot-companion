import { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Pencil, Plus, Search } from 'lucide-react';
import { createId } from '../../db/database';
import { applyCatalogSyncToMachines, createMachinePreset } from '../../db/repositories';
import { normalizeCompareKey } from '../../db/normalize';
import type { MachinePreset } from '../../db/types';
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
  planCatalogSync,
  type CatalogEraFilter,
  type CatalogMachineCategory,
  type CatalogMachineEntry,
  type CatalogMachineGroup,
  type CatalogSyncCandidate,
  type CatalogSyncPlan,
} from '../../db/presetCatalog';
import { SubPageHeader } from '../../components/SubPageHeader';
import { MachineInfoLinkButton } from '../../components/MachineInfoLinkButton';
import { CatalogSyncConfirmSheet } from './CatalogSyncConfirmSheet';

interface MachineCatalogSubPageProps {
  registeredMachines: MachinePreset[];
  onBack: () => void;
  onEditFromCatalog: (entry: CatalogMachineEntry) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function MachineCatalogSubPage({
  registeredMachines,
  onBack,
  onEditFromCatalog,
  onNotify,
}: MachineCatalogSubPageProps) {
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
  const [confirmPlan, setConfirmPlan] = useState<CatalogSyncPlan | null>(null);
  const [applyingConfirm, setApplyingConfirm] = useState(false);

  const loadCatalog = async (forceReload = false) => {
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

  useEffect(() => {
    void loadCatalog(false);
  }, []);

  const registeredMachineKeys = useMemo(
    () => new Set(registeredMachines.map((m) => normalizeCompareKey(m.name))),
    [registeredMachines]
  );
  const registeredCatalogIds = useMemo(
    () =>
      new Set(
        registeredMachines.map((m) => m.catalogId).filter((id): id is string => Boolean(id))
      ),
    [registeredMachines]
  );
  const catalogMakers = useMemo(() => extractCatalogMakers(catalogItems), [catalogItems]);
  const filteredCatalog = useMemo(
    () =>
      filterCatalogMachines(
        catalogItems,
        catalogQuery,
        catalogGroup,
        catalogCategory,
        catalogEra,
        catalogMaker
      ),
    [catalogItems, catalogQuery, catalogGroup, catalogCategory, catalogEra, catalogMaker]
  );
  const { smartCatalogCount, medalCatalogCount, pachinkoCatalogCount, newCatalogCount } = useMemo(() => {
    let smart = 0;
    let medal = 0;
    let pachinko = 0;
    let recent = 0;
    for (const m of catalogItems) {
      const g = getCatalogCategoryGroup(m.category);
      if (g === 'smart') smart += 1;
      else if (g === 'medal') medal += 1;
      else if (g === 'pachinko') pachinko += 1;
      if (isRecentNewMachine(m.releaseMonth)) recent += 1;
    }
    return {
      smartCatalogCount: smart,
      medalCatalogCount: medal,
      pachinkoCatalogCount: pachinko,
      newCatalogCount: recent,
    };
  }, [catalogItems]);

  const handleQuickAdd = async (entry: CatalogMachineEntry) => {
    setCatalogAddingId(entry.catalogId);
    try {
      const existing = registeredMachines.find(
        (m) =>
          (entry.catalogId && m.catalogId === entry.catalogId) ||
          normalizeCompareKey(m.name) === normalizeCompareKey(entry.name)
      );

      if (existing) {
        const plan = planCatalogSync([existing], [entry]);
        if (plan.autoUpdate.length === 0 && plan.needsConfirm.length === 0) {
          onNotify(`「${entry.name}」はすでに最新の内容です`);
          return;
        }
        if (plan.needsConfirm.length > 0) {
          setConfirmPlan(plan);
          return;
        }
        await applyCatalogSyncToMachines([{ machineId: existing.id, entry }]);
        onNotify(`「${entry.name}」を最新カタログの内容に更新しました`);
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
      });
      onNotify(`「${entry.name}」を追加しました（判別 ${defs.length}項目）`);
    } catch {
      onNotify('機種の追加・更新に失敗しました', 'error');
    } finally {
      setCatalogAddingId(null);
    }
  };

  const handleApplyConfirm = async (selected: CatalogSyncCandidate[]) => {
    if (selected.length === 0) {
      setConfirmPlan(null);
      return;
    }
    setApplyingConfirm(true);
    try {
      const count = await applyCatalogSyncToMachines(
        selected.map((c) => ({ machineId: c.machine.id, entry: c.catalogEntry }))
      );
      setConfirmPlan(null);
      onNotify(
        count === 1
          ? `「${selected[0].catalogEntry.name}」を最新カタログの内容に更新しました`
          : `${count}件の機種を最新カタログの内容に更新しました`
      );
    } catch {
      onNotify('最新カタログの反映に失敗しました', 'error');
    } finally {
      setApplyingConfirm(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubPageHeader
        title="共有機種カタログ"
        subtitle={
          catalogUpdatedAt
            ? `更新日 ${catalogUpdatedAt} / 1タップで小役カウンター付き追加`
            : '人気機種の小役カウンター・解析メモを1タップで追加'
        }
        onBack={onBack}
        maxWidthClass="max-w-[1040px]"
      />

      {/* 検索＆カテゴリフィルタ（上部固定） */}
      <div className="shrink-0 border-b border-hairline bg-panel/70">
        <div className="mx-auto w-full max-w-[1040px] space-y-2 px-4 py-3 lg:px-6">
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
      </div>

      {/* カタログ一覧 */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 pb-28 lg:px-6 lg:py-5 lg:pb-8">
        <div className="mx-auto w-full max-w-[1040px]">
          {catalogLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-pewter">
              <Loader2 className="h-4 w-4 animate-spin text-brass" />
              <span>カタログを読み込み中…</span>
            </div>
          ) : catalogError ? (
            <div className="rounded-[8px] border border-crimson/40 bg-crimson/10 p-4 text-center">
              <p className="text-[12.5px] text-crimson">{catalogError}</p>
              <button
                type="button"
                onClick={() => void loadCatalog(true)}
                className="mt-2.5 h-9 rounded-[6px] border border-hairline bg-obsidian px-4 text-[12px] font-medium text-chalk"
              >
                再読み込み
              </button>
            </div>
          ) : filteredCatalog.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-pewter">
              一致する機種が見つかりませんでした
            </div>
          ) : (
            <ul className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
              {filteredCatalog.map((entry) => {
                const isRegistered =
                  registeredCatalogIds.has(entry.catalogId) ||
                  registeredMachineKeys.has(normalizeCompareKey(entry.name));
                const isAdding = catalogAddingId === entry.catalogId;
                return (
                  <li
                    key={entry.catalogId}
                    className="flex flex-col justify-between rounded-[9px] border border-hairline bg-panel p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[14px] font-semibold leading-snug text-chalk">
                          {entry.name}
                        </span>
                        <span
                          className={`shrink-0 rounded-[4px] border px-1.5 py-0.5 text-[10px] font-medium ${
                            getCatalogCategoryGroup(entry.category) === 'pachinko'
                              ? 'border-jade/35 bg-jade/10 text-jade'
                              : 'border-hairline bg-obsidian text-pewter'
                          }`}
                        >
                          {getCatalogCategoryLabel(entry.category)}
                        </span>
                        {entry.maker && (
                          <button
                            type="button"
                            onClick={() =>
                              setCatalogMaker((prev) =>
                                prev === entry.maker ? 'all' : entry.maker!
                              )
                            }
                            className={`shrink-0 rounded-[4px] border px-1.5 py-0.5 text-[10px] transition-colors ${
                              catalogMaker === entry.maker
                                ? 'border-brass bg-brass/15 text-brass'
                                : 'border-hairline bg-obsidian text-pewter'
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
                          <span className="shrink-0 rounded-[4px] border border-hairline bg-obsidian px-1.5 py-0.5 font-num text-[10px] font-medium text-pewter">
                            {entry.releaseMonth.replace('-', '/')}
                          </span>
                        )}
                        {(entry.tags ?? [])
                          .filter((t) => !(t === '新台' && entry.releaseMonth))
                          .map((tag) => (
                            <span
                              key={tag}
                              className="shrink-0 rounded-[4px] border border-hairline bg-obsidian px-1.5 py-0.5 text-[10px] text-pewter"
                            >
                              {tag}
                            </span>
                          ))}
                        {entry.counterDefs.length > 0 && (
                          <span className="shrink-0 rounded-[4px] border border-hairline bg-obsidian px-1.5 py-0.5 font-num text-[10px] font-medium text-brass">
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
                        <p className="mt-1.5 text-[11.5px] text-pewter">
                          {entry.counterDefs.map((d) => d.label).join(' / ')}
                        </p>
                      )}
                      {entry.memo && (
                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-pewter/80">
                          {entry.memo}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        disabled={isAdding}
                        onClick={() => void handleQuickAdd(entry)}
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
                        onClick={() => onEditFromCatalog(entry)}
                        className="flex h-9 items-center justify-center gap-1 rounded-[6px] border border-hairline bg-obsidian px-3 text-[12px] font-medium text-chalk active:bg-panel-raised"
                      >
                        <Pencil className="h-3 w-3 text-pewter" />
                        <span>編集して追加</span>
                      </button>
                      <MachineInfoLinkButton
                        machineName={entry.name}
                        variant="icon"
                        className="h-9 w-9 rounded-[6px]"
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <CatalogSyncConfirmSheet
        open={confirmPlan !== null}
        plan={confirmPlan}
        applying={applyingConfirm}
        onClose={() => setConfirmPlan(null)}
        onApply={handleApplyConfirm}
      />
    </div>
  );
}
