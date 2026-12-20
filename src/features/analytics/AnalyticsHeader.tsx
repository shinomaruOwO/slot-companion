import { useState } from 'react';
import {
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Search,
  Share2,
  SlidersHorizontal,
} from 'lucide-react';
import { useDesignPref } from '../../hooks/useDesignPref';
import {
  formatMonthLabelJa,
  type AnalyticsScope,
  type PlayStyleFilter,
  type ProfitBasis,
} from './analytics';

export interface RangePreset {
  label: string;
  start: string;
  end: string;
}

interface AnalyticsHeaderProps {
  scope: AnalyticsScope;
  scopeTitle: string;
  selectedMonthKey: string;
  currentMonthKey: string;
  selectedYear: number;
  minYear: number;
  maxYear: number;
  normalizedStartKey: string;
  normalizedEndKey: string;
  rangePresets: RangePreset[];
  profitBasis: ProfitBasis;
  styleFilter: PlayStyleFilter;
  onChangeScope: (scope: AnalyticsScope) => void;
  onShiftMonth: (delta: number) => void;
  onShiftYear: (delta: number) => void;
  onJumpCurrentMonth: () => void;
  onOpenSingleMonthPicker: () => void;
  onOpenRangeStartPicker: () => void;
  onOpenRangeEndPicker: () => void;
  onApplyRangePreset: (startKey: string, endKey: string) => void;
  onChangeProfitBasis: (basis: ProfitBasis) => void;
  onChangeStyleFilter: (filter: PlayStyleFilter) => void;
  onOpenSearch: () => void;
  onOpenShare: () => void;
}

const SCOPE_OPTIONS: { value: AnalyticsScope; label: string }[] = [
  { value: 'month', label: '月別' },
  { value: 'range', label: '期間指定' },
  { value: 'year', label: '年別' },
  { value: 'all', label: '全期間' },
];

export function AnalyticsHeader({
  scope,
  scopeTitle,
  selectedMonthKey,
  currentMonthKey,
  selectedYear,
  minYear,
  maxYear,
  normalizedStartKey,
  normalizedEndKey,
  rangePresets,
  profitBasis,
  styleFilter,
  onChangeScope,
  onShiftMonth,
  onShiftYear,
  onJumpCurrentMonth,
  onOpenSingleMonthPicker,
  onOpenRangeStartPicker,
  onOpenRangeEndPicker,
  onApplyRangePreset,
  onChangeProfitBasis,
  onChangeStyleFilter,
  onOpenSearch,
  onOpenShare,
}: AnalyticsHeaderProps) {
  const isRefined = useDesignPref() === 'refined';
  const [filterOpen, setFilterOpen] = useState(false);

  const basisShort = profitBasis === 'personal' ? '個人' : '精算後';
  const styleShort =
    styleFilter === 'all' ? 'すべて' : styleFilter === 'solo' ? 'ピン' : 'ノリ';
  const hasCustomFilter = profitBasis !== 'settled' || styleFilter !== 'all';

  return (
    <header className={isRefined ? 'bg-obsidian' : 'border-b border-hairline bg-panel'}>
      <div className="lg:mx-auto lg:max-w-[1360px] lg:px-6">
        {/* 1行目：期間ナビ ＋ (PC時は期間切替・集計基準・稼働対象を常時表示) ＋ 検索 */}
        <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 lg:flex-wrap lg:gap-3 lg:px-0 lg:py-2.5">
          <div className="flex shrink-0 items-center gap-2 lg:gap-3">
            {scope === 'month' ? (
              <div className="flex shrink-0 items-center">
                <button
                  type="button"
                  onClick={() => onShiftMonth(-1)}
                  aria-label="前月"
                  className="hit-44 flex h-8 w-7 shrink-0 items-center justify-center rounded-[6px] text-pewter transition-colors hover:bg-panel-raised hover:text-chalk active:bg-panel-raised active:text-chalk"
                >
                  <ChevronLeft className="h-5 w-5 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={onOpenSingleMonthPicker}
                  className="hit-44 inline-flex h-8 shrink-0 items-center gap-0.5 whitespace-nowrap rounded-[7px] px-1.5 font-num text-[16px] font-semibold tracking-tight text-chalk transition-colors hover:bg-panel-raised active:bg-panel-raised lg:text-[17px]"
                >
                  <span className="whitespace-nowrap">{formatMonthLabelJa(selectedMonthKey)}</span>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-brass" />
                </button>
                <button
                  type="button"
                  onClick={() => onShiftMonth(1)}
                  aria-label="翌月"
                  className="hit-44 flex h-8 w-7 shrink-0 items-center justify-center rounded-[6px] text-pewter transition-colors hover:bg-panel-raised hover:text-chalk active:bg-panel-raised active:text-chalk"
                >
                  <ChevronRight className="h-5 w-5 shrink-0" />
                </button>
              </div>
            ) : scope === 'year' ? (
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  disabled={selectedYear <= minYear}
                  onClick={() => onShiftYear(-1)}
                  aria-label="前年"
                  className="hit-44 flex h-8 w-8 items-center justify-center rounded-[6px] text-pewter transition-colors hover:bg-panel-raised hover:text-chalk active:bg-panel-raised active:text-chalk disabled:opacity-35"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <h1 className="min-w-[74px] text-center font-num text-[18px] font-semibold tracking-tight text-chalk">
                  {selectedYear}年
                </h1>
                <button
                  type="button"
                  disabled={selectedYear >= maxYear}
                  onClick={() => onShiftYear(1)}
                  aria-label="翌年"
                  className="hit-44 flex h-8 w-8 items-center justify-center rounded-[6px] text-pewter transition-colors hover:bg-panel-raised hover:text-chalk active:bg-panel-raised active:text-chalk disabled:opacity-35"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            ) : (
              <h1 className="truncate px-1.5 text-[16px] font-semibold tracking-tight text-chalk lg:text-[17px]">
                {scopeTitle}データ
              </h1>
            )}

            {scope === 'month' && selectedMonthKey !== currentMonthKey && (
              <button
                type="button"
                onClick={onJumpCurrentMonth}
                className="hidden h-7 rounded-[6px] border border-hairline bg-obsidian px-2 text-[11px] font-semibold text-brass transition-colors hover:bg-panel-raised lg:inline-flex lg:items-center"
              >
                今月
              </button>
            )}

            {/* PC時：4期間セグメントをツールバー内に常時配置 */}
            <div className="hidden items-center rounded-[7px] border border-hairline bg-obsidian p-0.5 lg:inline-flex">
              {SCOPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeScope(opt.value)}
                  className={`h-7 rounded-[5px] px-2.5 text-[12px] font-semibold transition-colors ${
                    scope === opt.value
                      ? 'bg-panel text-brass shadow-xs'
                      : 'text-pewter hover:text-chalk'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {scope === 'month' && selectedMonthKey !== currentMonthKey && (
              <button
                type="button"
                onClick={onJumpCurrentMonth}
                className="hit-44 h-8 rounded-[6px] border border-control-border bg-obsidian px-2 text-[11px] font-semibold text-brass active:bg-panel-raised lg:hidden"
              >
                今月
              </button>
            )}

            {/* モバイル時：折りたたみフィルタボタン */}
            <button
              type="button"
              onClick={() => setFilterOpen((v) => !v)}
              aria-expanded={filterOpen}
              className={`hit-44 inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition-colors lg:hidden ${
                isRefined
                  ? filterOpen || hasCustomFilter
                    ? 'bg-brass/15 text-brass'
                    : 'bg-panel text-chalk shadow-xs active:bg-panel-raised'
                  : `border ${
                      filterOpen || hasCustomFilter
                        ? 'border-brass bg-brass/12 text-brass'
                        : 'border-control-border bg-obsidian text-chalk active:bg-panel-raised'
                    }`
              }`}
            >
              <SlidersHorizontal className="h-3 w-3 shrink-0" />
              <span>
                {basisShort} · {styleShort}
              </span>
              {filterOpen ? (
                <ChevronUp className="h-3 w-3 shrink-0" />
              ) : (
                <ChevronDown className="h-3 w-3 shrink-0" />
              )}
            </button>

            {/* PC時：集計基準＋対象稼働を常時表示 */}
            <div className="hidden items-center gap-2 lg:flex">
              <fieldset
                aria-label="集計基準"
                className="inline-flex rounded-[7px] border border-hairline bg-obsidian p-0.5"
              >
                <button
                  type="button"
                  onClick={() => onChangeProfitBasis('settled')}
                  className={`h-7 rounded-[5px] px-2.5 text-[11.5px] font-semibold transition-colors ${
                    profitBasis === 'settled'
                      ? 'bg-brass text-on-brass'
                      : 'text-pewter hover:text-chalk'
                  }`}
                >
                  精算後
                </button>
                <button
                  type="button"
                  onClick={() => onChangeProfitBasis('personal')}
                  className={`h-7 rounded-[5px] px-2.5 text-[11.5px] font-semibold transition-colors ${
                    profitBasis === 'personal'
                      ? 'bg-brass text-on-brass'
                      : 'text-pewter hover:text-chalk'
                  }`}
                >
                  個人実収支
                </button>
              </fieldset>

              <fieldset
                aria-label="対象稼働"
                className="inline-flex rounded-[7px] border border-hairline bg-obsidian p-0.5"
              >
                {(
                  [
                    ['all', 'すべて'],
                    ['solo', 'ピン日'],
                    ['group', 'ノリ日'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onChangeStyleFilter(val)}
                    className={`h-7 rounded-[5px] px-2 text-[11.5px] font-semibold transition-colors ${
                      styleFilter === val
                        ? 'bg-panel text-brass shadow-xs'
                        : 'text-pewter hover:text-chalk'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </fieldset>
            </div>

            <button
              type="button"
              onClick={onOpenShare}
              aria-label="収支を画像でシェア・保存"
              className={`hit-44 flex h-8 w-8 items-center justify-center rounded-full transition-colors lg:w-auto lg:gap-1.5 lg:rounded-[7px] lg:px-2.5 lg:text-[12px] lg:font-semibold ${
                isRefined
                  ? 'bg-panel text-brass shadow-xs active:bg-panel-raised'
                  : 'border border-brass/50 bg-brass/15 text-brass hover:bg-brass/25 active:bg-brass/30'
              }`}
            >
              <Share2 className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">シェア</span>
            </button>

            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="実戦を検索"
              className={`hit-44 flex h-8 w-8 items-center justify-center rounded-full transition-colors lg:w-auto lg:gap-1.5 lg:rounded-[7px] lg:px-2.5 lg:text-[12px] lg:font-medium ${
                isRefined
                  ? 'bg-panel text-pewter shadow-xs active:bg-panel-raised active:text-chalk'
                  : 'border border-control-border bg-obsidian text-pewter hover:border-brass hover:text-brass active:border-brass active:text-brass'
              }`}
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">検索</span>
            </button>
          </div>
        </div>

        {/* モバイル時のみ：折りたたみフィルタ（集計基準・対象稼働） */}
        {filterOpen && (
          <div className="space-y-2 border-t border-hairline bg-obsidian/70 px-3.5 py-2.5 lg:hidden">
            <div className="flex items-center justify-between gap-2">
              <span className="shrink-0 text-[11px] font-medium text-pewter">集計基準</span>
              <div className="grid grid-cols-2 gap-1 rounded-[7px] border border-hairline bg-panel p-0.5">
                <button
                  type="button"
                  onClick={() => onChangeProfitBasis('settled')}
                  className={`h-7 rounded-[5px] px-2.5 text-[11px] font-semibold transition-colors ${
                    profitBasis === 'settled'
                      ? 'bg-brass text-on-brass'
                      : 'text-pewter active:text-chalk'
                  }`}
                >
                  精算後（手元）
                </button>
                <button
                  type="button"
                  onClick={() => onChangeProfitBasis('personal')}
                  className={`h-7 rounded-[5px] px-2.5 text-[11px] font-semibold transition-colors ${
                    profitBasis === 'personal'
                      ? 'bg-brass text-on-brass'
                      : 'text-pewter active:text-chalk'
                  }`}
                >
                  個人実収支
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-pewter">対象稼働（日単位）</span>
              <div className="flex gap-1">
                {(
                  [
                    ['all', 'すべて'],
                    ['solo', 'ピン日'],
                    ['group', 'ノリ打ち日'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onChangeStyleFilter(val)}
                    className={`h-7 rounded-[6px] border px-2.5 text-[11px] font-semibold transition-colors ${
                      styleFilter === val
                        ? 'border-brass bg-brass/15 text-brass'
                        : 'border-hairline bg-panel text-pewter active:text-chalk'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* モバイル時のみ：4期間切替（refined時はiOS標準セグメント） */}
        {isRefined ? (
          <div className="px-3 pb-2 lg:hidden">
            <div role="tablist" aria-label="集計期間" className="ui-segment-track grid grid-cols-4">
              {SCOPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={scope === opt.value}
                  onClick={() => onChangeScope(opt.value)}
                  className={`h-8 text-[12px] font-semibold ${
                    scope === opt.value ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-4 border-t border-hairline lg:hidden">
            {SCOPE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeScope(opt.value)}
                className={`h-11 text-[12px] font-semibold transition-colors ${
                  scope === opt.value
                    ? 'border-b-2 border-brass text-chalk'
                    : 'text-pewter active:text-chalk'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {/* 期間指定コントロールバー（rangeモード時のみ展開） */}
        {scope === 'range' && (
          <div className="space-y-2 border-t border-hairline bg-obsidian/55 px-3 py-2.5 lg:flex lg:items-center lg:justify-between lg:gap-4 lg:space-y-0 lg:bg-transparent lg:px-0">
            <div className="flex items-center gap-1.5 lg:w-[340px]">
              <CalendarRange className="h-4 w-4 shrink-0 text-brass" />
              <button
                type="button"
                onClick={onOpenRangeStartPicker}
                className="flex h-10 min-w-0 flex-1 items-center justify-between gap-1 rounded-[7px] border border-control-border bg-panel px-2.5 text-[13px] font-semibold text-chalk hover:border-brass/70 active:border-brass lg:h-8 lg:bg-obsidian"
              >
                <span className="truncate font-num">{formatMonthLabelJa(normalizedStartKey)}</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-brass" />
              </button>
              <span className="shrink-0 text-[12px] font-medium text-pewter">〜</span>
              <button
                type="button"
                onClick={onOpenRangeEndPicker}
                className="flex h-10 min-w-0 flex-1 items-center justify-between gap-1 rounded-[7px] border border-control-border bg-panel px-2.5 text-[13px] font-semibold text-chalk hover:border-brass/70 active:border-brass lg:h-8 lg:bg-obsidian"
              >
                <span className="truncate font-num">{formatMonthLabelJa(normalizedEndKey)}</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-brass" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {rangePresets.map((preset) => {
                const isActive =
                  normalizedStartKey === preset.start && normalizedEndKey === preset.end;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onApplyRangePreset(preset.start, preset.end)}
                    className={`hit-44 h-8 rounded-[5px] border px-2.5 text-[11px] font-medium transition-colors lg:h-7 ${
                      isActive
                        ? 'border-brass bg-brass/15 text-brass'
                        : 'border-control-border bg-panel text-pewter hover:text-chalk active:text-chalk lg:bg-obsidian'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
