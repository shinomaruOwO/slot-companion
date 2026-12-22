import type { RefObject } from 'react';
import { BookOpen, Check, Loader2, Pencil, Search, X } from 'lucide-react';
import { CompactSelect, type CompactSelectGroup } from '../../components/CompactSelect';
import { FavoriteStar } from '../../components/FavoriteStar';
import { FieldError } from '../../components/FormFieldMeta';
import {
  CATALOG_GROUP_OPTIONS,
  getCatalogCategoryLabel,
  type CatalogMachineEntry,
  type CatalogMachineGroup,
} from '../../db/presetCatalog';
import type { MachineCategory, MachinePreset } from '../../db/types';
import type { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';

export type MachineSourceTab = 'favorites' | 'catalog';

export interface SelectedMachineItem {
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

interface StartSessionMachineListProps {
  manualMode: boolean;
  machineTab: MachineSourceTab;
  machineGroupFilter: 'all' | CatalogMachineGroup;
  searchOpen: boolean;
  machineQuery: string;
  searchInputRef: RefObject<HTMLInputElement | null>;
  manualMachineInputRef: RefObject<HTMLInputElement | null>;
  favoriteCount: number;
  catalogCount: number;
  selectedItem: SelectedMachineItem | null;
  togglingFavKey: string | null;
  manualMachineName: string;
  manualMachineCategory: MachineCategory | '';
  saveUnregisteredMachine: boolean;
  isUnregisteredMachine: boolean;
  machineError: string | null;
  catalogLoading: boolean;
  catalogError: string | null;
  activeListItems: SelectedMachineItem[];
  listSwipe: ReturnType<typeof useHorizontalSwipe>;
  onSelectTab: (tab: MachineSourceTab) => void;
  onToggleManualMode: () => void;
  onChangeGroupFilter: (group: 'all' | CatalogMachineGroup) => void;
  onToggleSearchOpen: () => void;
  onChangeQuery: (value: string) => void;
  onToggleFavoriteItem: (item: SelectedMachineItem) => void;
  onChangeManualName: (value: string) => void;
  onChangeManualCategory: (value: MachineCategory | '') => void;
  onChangeSaveUnregistered: (checked: boolean) => void;
  onReloadCatalog: () => void;
  onSelectItemKey: (key: string) => void;
  onSwitchToManualWithQuery: (query: string) => void;
}

export function StartSessionMachineList({
  manualMode,
  machineTab,
  machineGroupFilter,
  searchOpen,
  machineQuery,
  searchInputRef,
  manualMachineInputRef,
  favoriteCount,
  catalogCount,
  selectedItem,
  togglingFavKey,
  manualMachineName,
  manualMachineCategory,
  saveUnregisteredMachine,
  isUnregisteredMachine,
  machineError,
  catalogLoading,
  catalogError,
  activeListItems,
  listSwipe,
  onSelectTab,
  onToggleManualMode,
  onChangeGroupFilter,
  onToggleSearchOpen,
  onChangeQuery,
  onToggleFavoriteItem,
  onChangeManualName,
  onChangeManualCategory,
  onChangeSaveUnregistered,
  onReloadCatalog,
  onSelectItemKey,
  onSwitchToManualWithQuery,
}: StartSessionMachineListProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col px-4 pt-3 pb-2">
      {/* 2タブ（★お気に入り / 全機種）＋ 手動入力切替 */}
      <div className="shrink-0 space-y-2">
        <div className="flex items-center gap-2">
          <div className="ui-segment-track grid flex-1 grid-cols-2 gap-1 rounded-[8px] border border-hairline bg-panel p-1">
            <button
              type="button"
              onClick={() => onSelectTab('favorites')}
              className={`flex h-8.5 items-center justify-center gap-1 rounded-[6px] text-[12px] font-semibold transition-colors ${
                !manualMode && machineTab === 'favorites'
                  ? 'bg-brass text-on-brass'
                  : 'text-pewter active:text-chalk'
              }`}
            >
              <FavoriteStar active size="sm" tone="default" />
              <span>お気に入り</span>
              <span
                className={`font-num text-[11px] ${
                  !manualMode && machineTab === 'favorites'
                    ? 'text-chalk/75'
                    : 'text-pewter/75'
                }`}
              >
                {favoriteCount}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('catalog')}
              className={`flex h-8.5 items-center justify-center gap-1 rounded-[6px] text-[12px] font-semibold transition-colors ${
                !manualMode && machineTab === 'catalog'
                  ? 'bg-brass text-on-brass'
                  : 'text-pewter active:text-chalk'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>全機種</span>
              {catalogCount > 0 && (
                <span
                  className={`font-num text-[11px] ${
                    !manualMode && machineTab === 'catalog'
                      ? 'text-chalk/75'
                      : 'text-pewter/75'
                  }`}
                >
                  {catalogCount}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleManualMode}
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
                onClick={onToggleSearchOpen}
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
                  onChange={(e) => onChangeQuery(e.target.value)}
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
                    onClick={() => onChangeQuery('')}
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
                    onClick={() => onToggleFavoriteItem(selectedItem)}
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

      {/* 機種リスト or 手動入力 */}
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
            onChange={(e) => onChangeManualName(e.target.value)}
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
                  onChange={(e) => onChangeSaveUnregistered(e.target.checked)}
                  className="h-4 w-4 accent-[var(--color-brass)]"
                />
                <span>「{manualMachineName.trim()}」をお気に入りにも保存する</span>
              </label>

              {saveUnregisteredMachine && (
                <CompactSelect
                  ariaLabel="カテゴリー選択"
                  value={manualMachineCategory}
                  onChange={(val) => onChangeManualCategory(val as MachineCategory | '')}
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
                onClick={onReloadCatalog}
                className="rounded-[5px] border border-crimson/40 px-3 py-1 text-[11.5px] font-semibold"
              >
                再読み込み
              </button>
            </div>
          ) : activeListItems.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center space-y-2.5 px-4 text-center">
              <p className="text-[12.5px] text-pewter">
                {machineTab === 'favorites' && favoriteCount === 0
                  ? 'お気に入り登録済みの機種はまだありません'
                  : '一致する機種が見つかりませんでした'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {machineTab === 'favorites' && (
                  <button
                    type="button"
                    onClick={() => onSelectTab('catalog')}
                    className="rounded-[6px] border border-brass/50 bg-brass/15 px-3.5 py-1.5 text-[12px] font-semibold text-brass"
                  >
                    全機種から探す
                  </button>
                )}
                {machineQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => onSwitchToManualWithQuery(machineQuery.trim())}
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
          <FieldError id="start-machine-error" message={machineError} />
        </div>
      )}
    </div>
  );
}
