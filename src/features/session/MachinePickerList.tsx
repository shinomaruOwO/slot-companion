import type { RefObject } from 'react';
import { BookOpen, Check, Loader2, Plus, Search, X } from 'lucide-react';
import { FavoriteStar } from '../../components/FavoriteStar';
import { FieldError } from '../../components/FormFieldMeta';
import { normalizeCompareKey } from '../../db/normalize';
import {
  CATALOG_GROUP_OPTIONS,
  getCatalogCategoryLabel,
  type CatalogMachineGroup,
} from '../../db/presetCatalog';
import type { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import type { MachineSourceTab, SelectedMachineItem } from './useMachinePicker';

interface MachinePickerListProps {
  machineTab: MachineSourceTab;
  machineGroupFilter: 'all' | CatalogMachineGroup;
  searchOpen: boolean;
  machineQuery: string;
  searchInputRef: RefObject<HTMLInputElement | null>;
  favoriteCount: number;
  catalogCount: number;
  selectedItem: SelectedMachineItem | null;
  selectedCustomName?: string | null;
  hasExactMatchInAll?: boolean;
  allowCustomName?: boolean;
  catalogOnly?: boolean;
  embedded?: boolean;
  currentMachineName?: string;
  togglingFavKey: string | null;
  machineError: string | null;
  catalogLoading: boolean;
  catalogError: string | null;
  activeListItems: SelectedMachineItem[];
  listSwipe: ReturnType<typeof useHorizontalSwipe>;
  onSelectTab: (tab: MachineSourceTab) => void;
  onChangeGroupFilter: (group: 'all' | CatalogMachineGroup) => void;
  onToggleSearchOpen: () => void;
  onChangeQuery: (value: string) => void;
  onToggleFavoriteItem: (item: SelectedMachineItem) => void;
  onReloadCatalog: () => void;
  onSelectItemKey: (key: string) => void;
  onSelectCustomName?: (name: string) => void;
  onClearSelection?: () => void;
}

export function MachinePickerList({
  machineTab,
  machineGroupFilter,
  searchOpen,
  machineQuery,
  searchInputRef,
  favoriteCount,
  catalogCount,
  selectedItem,
  selectedCustomName = null,
  hasExactMatchInAll = true,
  allowCustomName = false,
  catalogOnly = false,
  embedded = false,
  currentMachineName,
  togglingFavKey,
  machineError,
  catalogLoading,
  catalogError,
  activeListItems,
  listSwipe,
  onSelectTab,
  onChangeGroupFilter,
  onToggleSearchOpen,
  onChangeQuery,
  onToggleFavoriteItem,
  onReloadCatalog,
  onSelectItemKey,
  onSelectCustomName,
  onClearSelection,
}: MachinePickerListProps) {
  const trimmedQuery = machineQuery.trim();
  const showCustomUseButton =
    allowCustomName && Boolean(onSelectCustomName) && trimmedQuery.length > 0 && !hasExactMatchInAll;
  const currentKey = currentMachineName ? normalizeCompareKey(currentMachineName) : '';
  const showSearchBar = embedded || searchOpen || trimmedQuery.length > 0;

  return (
    <div
      className={
        embedded
          ? 'flex flex-col space-y-2'
          : 'flex min-h-0 flex-1 flex-col px-4 pt-3 pb-2'
      }
    >
      {/* 2タブ（★お気に入り / 全機種） */}
      <div className="shrink-0 space-y-2">
        {!catalogOnly ? (
          <div className="ui-segment-track grid grid-cols-2 gap-1 rounded-[8px] border border-hairline bg-panel p-1">
            <button
              type="button"
              onClick={() => onSelectTab('favorites')}
              className={`flex h-9 items-center justify-center gap-1 rounded-[6px] text-[12px] font-semibold transition-colors ${
                machineTab === 'favorites'
                  ? 'bg-brass text-on-brass'
                  : 'text-pewter active:text-chalk'
              }`}
            >
              <FavoriteStar active size="sm" tone="default" />
              <span>お気に入り</span>
              <span
                className={`font-num text-[11px] ${
                  machineTab === 'favorites' ? 'text-chalk/75' : 'text-pewter/75'
                }`}
              >
                {favoriteCount}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('catalog')}
              className={`flex h-9 items-center justify-center gap-1 rounded-[6px] text-[12px] font-semibold transition-colors ${
                machineTab === 'catalog'
                  ? 'bg-brass text-on-brass'
                  : 'text-pewter active:text-chalk'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>全機種</span>
              {catalogCount > 0 && (
                <span
                  className={`font-num text-[11px] ${
                    machineTab === 'catalog' ? 'text-chalk/75' : 'text-pewter/75'
                  }`}
                >
                  {catalogCount}
                </span>
              )}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 px-0.5 text-[12px] font-semibold text-pewter">
            <BookOpen className="h-3.5 w-3.5 text-brass" />
            <span>全機種（機種一覧）から変更先を選択</span>
            {catalogCount > 0 && (
              <span className="font-num text-[11px] text-pewter/80">{catalogCount}機種</span>
            )}
          </div>
        )}

        {/* カテゴリー切替 ＋ 🔍検索トグル */}
        <div className="flex items-center gap-1.5">
          <div className="ui-segment-track grid flex-1 grid-cols-4 gap-1 rounded-[7px] border border-hairline bg-panel p-1">
            {CATALOG_GROUP_OPTIONS.map((opt) => {
              const active = machineGroupFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeGroupFilter(opt.id)}
                  className={`h-9 rounded-[7px] text-[12px] font-semibold transition-colors ${
                    active ? 'bg-brass text-on-brass' : 'text-pewter active:text-chalk'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          {!embedded && (
            <button
              type="button"
              aria-label={searchOpen ? '検索欄を閉じる' : '機種名で検索'}
              aria-expanded={searchOpen}
              onClick={onToggleSearchOpen}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[7px] border transition-colors ${
                searchOpen || trimmedQuery
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-panel text-pewter active:text-chalk'
              }`}
            >
              <Search className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* 機種名検索バー */}
        {showSearchBar && (
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-pewter" />
            <input
              ref={searchInputRef}
              type="text"
              aria-label={allowCustomName ? '機種名を検索または自由入力' : '機種名を検索'}
              value={machineQuery}
              onChange={(e) => onChangeQuery(e.target.value)}
              placeholder={
                allowCustomName
                  ? machineTab === 'favorites'
                    ? 'お気に入り検索・自由入力'
                    : '全機種検索・自由入力'
                  : machineTab === 'favorites'
                    ? 'お気に入り内を検索（機種名・メーカー）'
                    : '全機種から検索（機種名・メーカー）'
              }
              className="h-10 w-full rounded-[8px] border border-hairline bg-panel pr-9 pl-8 text-[16px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none sm:text-[13.5px]"
            />
            {machineQuery && (
              <button
                type="button"
                aria-label="検索をクリア"
                onClick={() => onChangeQuery('')}
                className="hit-44 absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-pewter active:text-chalk"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {/* 選択中プレビュー（選択時のみスリム表示） */}
        {selectedItem ? (
          <div className="flex items-center justify-between gap-2 rounded-[8px] border border-brass/60 bg-brass/12 px-2.5 py-1.5">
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
            <div className="flex shrink-0 items-center gap-1">
              {!selectedItem.isFavorite && (
                <button
                  type="button"
                  disabled={togglingFavKey === selectedItem.key}
                  onClick={() => onToggleFavoriteItem(selectedItem)}
                  aria-label="お気に入りに登録"
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] border border-hairline bg-panel px-2.5 text-[12px] font-semibold text-pewter active:text-brass"
                >
                  <FavoriteStar active={false} size="sm" />
                  <span>登録</span>
                </button>
              )}
              {embedded && onClearSelection && (
                <button
                  type="button"
                  aria-label="選択を解除"
                  onClick={onClearSelection}
                  className="hit-44 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-pewter active:text-chalk"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        ) : selectedCustomName ? (
          <div className="flex items-center justify-between gap-2 rounded-[8px] border border-brass/60 bg-brass/12 px-2.5 py-1.5">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <Check className="h-3.5 w-3.5 shrink-0 text-brass" />
              <span className="truncate text-[12.5px] font-semibold text-chalk">
                {selectedCustomName}
              </span>
              <span className="shrink-0 rounded-[4px] border border-brass/40 bg-obsidian/70 px-1.5 py-0.5 text-[10px] font-semibold text-brass">
                自由入力
              </span>
            </div>
            {embedded && onClearSelection && (
              <button
                type="button"
                aria-label="選択を解除"
                onClick={onClearSelection}
                className="hit-44 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-pewter active:text-chalk"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ) : null}

        {/* カタログ外・自由入力ボタン */}
        {showCustomUseButton && onSelectCustomName && (
          <button
            type="button"
            onClick={() => onSelectCustomName(trimmedQuery)}
            className={`flex h-10 w-full items-center justify-between gap-2 rounded-[8px] border px-3 text-left text-[12.5px] font-semibold transition-colors ${
              selectedCustomName === trimmedQuery
                ? 'border-brass bg-brass/18 text-brass'
                : 'border-brass/50 bg-brass/10 text-brass active:bg-brass/20'
            }`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <Plus className="h-4 w-4 shrink-0" />
              <span className="truncate">「{trimmedQuery}」を自由入力で使う</span>
            </span>
            {selectedCustomName === trimmedQuery && <Check className="h-4 w-4 shrink-0" />}
          </button>
        )}
      </div>

      {/* 機種リスト */}
      <div
        {...listSwipe.handlers}
        style={{
          transform: listSwipe.dragOffset ? `translateX(${listSwipe.dragOffset}px)` : undefined,
          transition: listSwipe.isSwiping ? 'none' : 'transform 160ms ease-out',
        }}
        className={
          embedded
            ? 'flex flex-col overflow-x-clip'
            : 'mt-2 flex min-h-0 flex-1 flex-col overflow-x-clip'
        }
      >
        {machineTab === 'catalog' && catalogLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-[12.5px] text-pewter">
            <Loader2 className="h-4 w-4 animate-spin text-brass" />
            機種一覧を読み込み中…
          </div>
        ) : machineTab === 'catalog' && catalogError ? (
          <div className="mt-2 space-y-2 rounded-[8px] border border-crimson/30 bg-crimson/10 p-4 text-center text-[12px] text-crimson">
            <div>{catalogError}</div>
            <button
              type="button"
              onClick={onReloadCatalog}
              className="h-9 rounded-[8px] border border-crimson/40 px-3 text-[12px] font-semibold"
            >
              再読み込み
            </button>
          </div>
        ) : activeListItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center space-y-2.5 px-4 py-8 text-center">
            <p className="text-[12.5px] text-pewter">
              {machineTab === 'favorites' && favoriteCount === 0
                ? 'お気に入り登録済みの機種はまだありません'
                : '一致する機種が見つかりませんでした'}
            </p>
            {machineTab === 'favorites' && (
              <button
                type="button"
                onClick={() => onSelectTab('catalog')}
                className="h-9 rounded-[8px] border border-brass/50 bg-brass/15 px-3.5 text-[12px] font-semibold text-brass"
              >
                全機種から探す
              </button>
            )}
          </div>
        ) : (
          <div
            className={
              embedded
                ? 'max-h-56 space-y-1.5 overflow-y-auto overscroll-contain pb-1'
                : 'min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain pb-2'
            }
          >
            {activeListItems.map((item) => {
              const isSelected = selectedItem?.key === item.key;
              const isCurrent =
                Boolean(currentKey) && normalizeCompareKey(item.name) === currentKey;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectItemKey(item.key)}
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
                      {isCurrent && (
                        <span className="shrink-0 rounded-[4px] border border-hairline bg-obsidian px-1.5 py-0.5 text-[10px] font-semibold text-pewter">
                          現在
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-pewter">
                      {item.category && <span>{getCatalogCategoryLabel(item.category)}</span>}
                      {item.coinPriceNum !== null && (
                        <span className="font-num text-brass">
                          単価{item.coinPriceNum.toFixed(1)}円
                        </span>
                      )}
                      {item.firstHitDenom !== null && (
                        <span className="font-num">1/{Math.round(item.firstHitDenom)}</span>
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
        <FieldError id="machine-picker-error" message={machineError} />
      </div>
    </div>
  );
}
