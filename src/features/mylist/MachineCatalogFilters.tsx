import { ChevronDown, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { CompactSelect } from '../../components/CompactSelect';
import { FavoriteStar } from '../../components/FavoriteStar';
import {
  CATALOG_COIN_PRICE_OPTIONS,
  CATALOG_FIRST_HIT_OPTIONS,
  type CatalogCoinPriceFilter,
  type CatalogFirstHitFilter,
  type CatalogSortOption,
} from '../../db/catalogSearch';
import {
  CATALOG_GROUP_OPTIONS,
  CATALOG_SUBCATEGORY_OPTIONS,
  type CatalogEraFilter,
  type CatalogMachineCategory,
  type CatalogMachineEntry,
  type CatalogMachineGroup,
} from '../../db/presetCatalog';

interface MachineCatalogFiltersProps {
  catalogItems: readonly CatalogMachineEntry[];
  filteredCount: number;
  catalogQuery: string;
  onChangeQuery: (q: string) => void;
  catalogGroup: 'all' | CatalogMachineGroup;
  onChangeGroup: (group: 'all' | CatalogMachineGroup) => void;
  catalogCategory: 'all' | CatalogMachineCategory;
  onChangeCategory: (cat: 'all' | CatalogMachineCategory) => void;
  smartCatalogCount: number;
  medalCatalogCount: number;
  pachinkoCatalogCount: number;
  catalogEra: CatalogEraFilter;
  onChangeEra: (era: CatalogEraFilter) => void;
  eraSelectOptions: { value: string; label: string }[];
  advancedOpen: boolean;
  onToggleAdvancedOpen: () => void;
  activeAdvancedFilterCount: number;
  showFavorites: boolean;
  onToggleShowFavorites: () => void;
  catalogFavoriteCount: number;
  catalogMakers: readonly string[];
  catalogMaker: string;
  onChangeMaker: (maker: string) => void;
  makerSelectOptions: { value: string; label: string }[];
  catalogSort: CatalogSortOption;
  onChangeSort: (sort: CatalogSortOption) => void;
  sortSelectOptions: { value: string; label: string }[];
  catalogCoinPrice: CatalogCoinPriceFilter;
  onChangeCoinPrice: (val: CatalogCoinPriceFilter) => void;
  catalogFirstHit: CatalogFirstHitFilter;
  onChangeFirstHit: (val: CatalogFirstHitFilter) => void;
  hasAnyFilter: boolean;
  onResetAllFilters: () => void;
}

export function MachineCatalogFilters({
  catalogItems,
  filteredCount,
  catalogQuery,
  onChangeQuery,
  catalogGroup,
  onChangeGroup,
  catalogCategory,
  onChangeCategory,
  smartCatalogCount,
  medalCatalogCount,
  pachinkoCatalogCount,
  catalogEra,
  onChangeEra,
  eraSelectOptions,
  advancedOpen,
  onToggleAdvancedOpen,
  activeAdvancedFilterCount,
  showFavorites,
  onToggleShowFavorites,
  catalogFavoriteCount,
  catalogMakers,
  catalogMaker,
  onChangeMaker,
  makerSelectOptions,
  catalogSort,
  onChangeSort,
  sortSelectOptions,
  catalogCoinPrice,
  onChangeCoinPrice,
  catalogFirstHit,
  onChangeFirstHit,
  hasAnyFilter,
  onResetAllFilters,
}: MachineCatalogFiltersProps) {
  return (
    <div className="shrink-0 border-b border-hairline bg-panel/70">
      <div className="mx-auto w-full max-w-[1040px] space-y-2 px-4 py-2.5 lg:px-6">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-pewter" />
          <input
            type="text"
            value={catalogQuery}
            onChange={(e) => onChangeQuery(e.target.value)}
            placeholder="機種名・略称・メーカーで検索（例：サミー、リコリコ）"
            className="h-10 w-full rounded-[8px] border border-hairline bg-obsidian pl-9 pr-9 text-[16px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none sm:text-[13.5px]"
          />
          {catalogQuery && (
            <button
              type="button"
              aria-label="検索条件をクリア"
              onClick={() => onChangeQuery('')}
              className="hit-44 absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-pewter active:bg-panel-raised active:text-chalk"
            >
              <X className="h-4 w-4" />
            </button>
          )}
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
                  onChangeGroup(opt.id);
                  onChangeCategory('all');
                }}
                className={`flex h-9 items-center justify-center gap-1 rounded-[8px] text-[12px] font-semibold transition-colors ${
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
                  onClick={() => onChangeCategory(sub.id)}
                  className={`inline-flex h-9 items-center gap-1 rounded-[8px] border px-2.5 text-[12px] font-medium transition-colors ${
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

        {/* スリムな1行コントロールバー（詳細フィルタは折りたたみ内へ集約） */}
        <div className="flex items-center gap-1.5">
          <CompactSelect
            ariaLabel="年代・新台で絞り込み"
            value={catalogEra}
            onChange={(val) => onChangeEra(val as CatalogEraFilter)}
            options={eraSelectOptions}
            className="h-9 w-[124px] shrink-0 rounded-[8px] border border-hairline bg-obsidian px-2.5 text-chalk"
            textClassName="text-[12px] font-medium"
          />

          <button
            type="button"
            onClick={onToggleAdvancedOpen}
            aria-expanded={advancedOpen}
            className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] border px-3 text-[12px] font-semibold transition-colors ${
              advancedOpen || activeAdvancedFilterCount > 0
                ? 'border-brass bg-brass/15 text-brass'
                : 'border-hairline bg-obsidian text-pewter active:text-chalk'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>絞り込み</span>
            {activeAdvancedFilterCount > 0 && (
              <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brass px-1 font-num text-[10px] font-bold text-on-brass">
                {activeAdvancedFilterCount}
              </span>
            )}
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${advancedOpen ? 'rotate-180' : ''}`}
            />
          </button>

          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <span className="font-num text-[11px] text-pewter">
              {filteredCount}/{catalogItems.length}件
            </span>
          </div>
        </div>

        {/* 折りたたみ式：お気に入り表示・メーカー・並び替え・スペック絞り込み */}
        {advancedOpen && (
          <div className="space-y-2.5 rounded-[8px] border border-hairline bg-obsidian/90 p-2.5">
            {/* お気に入り表示 */}
            <div className="flex items-center justify-between gap-2">
              <span className="shrink-0 text-[11px] font-semibold text-pewter">
                お気に入り機種
              </span>
              <button
                type="button"
                onClick={onToggleShowFavorites}
                aria-pressed={showFavorites}
                title={
                  showFavorites
                    ? 'お気に入り登録済みの機種も表示中（タップで非表示）'
                    : 'お気に入り登録済みの機種を非表示中（タップで表示）'
                }
                className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] border px-3 text-[12px] font-semibold transition-colors ${
                  showFavorites
                    ? 'favorite-machine-chip text-brass'
                    : 'border-hairline bg-panel text-pewter active:text-chalk'
                }`}
              >
                <FavoriteStar active={showFavorites} size="sm" tone="filter" />
                <span>{showFavorites ? 'お気に入り表示中' : 'お気に入り表示'}</span>
                <span className="font-num text-[10.5px] opacity-80">{catalogFavoriteCount}</span>
              </button>
            </div>

            {/* メーカー絞り込み */}
            {catalogMakers.length > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="shrink-0 text-[11px] font-semibold text-pewter">メーカー</span>
                <CompactSelect
                  ariaLabel="メーカー絞り込み"
                  value={catalogMaker}
                  onChange={onChangeMaker}
                  options={makerSelectOptions}
                  className="h-9 w-[190px] rounded-[8px] border border-hairline bg-panel px-2.5 text-chalk"
                  textClassName="text-[12px] font-medium"
                />
              </div>
            )}

            {/* 並び替え */}
            <div className="flex items-center justify-between gap-2">
              <span className="shrink-0 text-[11px] font-semibold text-pewter">並び替え</span>
              <CompactSelect
                ariaLabel="並び替え"
                value={catalogSort}
                onChange={(val) => onChangeSort(val as CatalogSortOption)}
                options={sortSelectOptions}
                className="h-9 w-[190px] rounded-[8px] border border-hairline bg-panel px-2.5 text-chalk"
                textClassName="text-[12px] font-medium"
              />
            </div>

            {/* コイン単価 */}
            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-pewter">コイン単価（スロット）</div>
              <div className="flex flex-wrap gap-1.5">
                {CATALOG_COIN_PRICE_OPTIONS.map((opt) => {
                  const active = catalogCoinPrice === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeCoinPrice(opt.id)}
                      className={`h-9 rounded-[8px] border px-2.5 text-[12px] font-medium transition-colors ${
                        active
                          ? 'border-brass bg-brass/20 text-brass'
                          : 'border-hairline bg-panel text-pewter active:text-chalk'
                      }`}
                    >
                      {opt.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 初当たり確率 */}
            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-pewter">
                初当たり確率（AT/ボーナス目安）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CATALOG_FIRST_HIT_OPTIONS.map((opt) => {
                  const active = catalogFirstHit === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeFirstHit(opt.id)}
                      className={`h-9 rounded-[8px] border px-2.5 text-[12px] font-medium transition-colors ${
                        active
                          ? 'border-brass bg-brass/20 text-brass'
                          : 'border-hairline bg-panel text-pewter active:text-chalk'
                      }`}
                    >
                      {opt.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* リセット */}
            {hasAnyFilter && (
              <div className="flex justify-end border-t border-hairline/70 pt-2">
                <button
                  type="button"
                  onClick={onResetAllFilters}
                  className="inline-flex h-9 items-center gap-1 rounded-[8px] px-3 text-[12px] font-semibold text-pewter active:text-chalk"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  条件をリセット
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
