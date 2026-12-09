import {
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
} from 'lucide-react';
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
}: AnalyticsHeaderProps) {
  return (
    <header className="border-b border-hairline bg-panel">
      <div className="flex items-center justify-between gap-2 border-b border-hairline px-3 py-2">
        {scope === 'month' ? (
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => onShiftMonth(-1)}
              aria-label="前月"
              className="flex h-9 w-9 items-center justify-center rounded-[6px] text-pewter active:bg-panel-raised active:text-chalk"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={onOpenSingleMonthPicker}
              className="inline-flex h-9 items-center gap-1 rounded-[7px] px-2 font-num text-[18px] font-semibold tracking-tight text-chalk active:bg-panel-raised"
            >
              <span>{formatMonthLabelJa(selectedMonthKey)}</span>
              <ChevronDown className="h-4 w-4 text-brass" />
            </button>
            <button
              type="button"
              onClick={() => onShiftMonth(1)}
              aria-label="翌月"
              className="flex h-9 w-9 items-center justify-center rounded-[6px] text-pewter active:bg-panel-raised active:text-chalk"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        ) : scope === 'year' ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={selectedYear <= minYear}
              onClick={() => onShiftYear(-1)}
              aria-label="前年"
              className="flex h-9 w-9 items-center justify-center rounded-[6px] text-pewter active:bg-panel-raised active:text-chalk disabled:opacity-35"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <h1 className="min-w-[80px] text-center font-num text-[19px] font-semibold tracking-tight text-chalk">
              {selectedYear}年
            </h1>
            <button
              type="button"
              disabled={selectedYear >= maxYear}
              onClick={() => onShiftYear(1)}
              aria-label="翌年"
              className="flex h-9 w-9 items-center justify-center rounded-[6px] text-pewter active:bg-panel-raised active:text-chalk disabled:opacity-35"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        ) : (
          <h1 className="truncate px-1.5 text-[17px] font-semibold tracking-tight text-chalk">
            {scopeTitle}データ
          </h1>
        )}

        <div className="flex shrink-0 items-center gap-1.5">
          {scope === 'month' && selectedMonthKey !== currentMonthKey && (
            <button
              type="button"
              onClick={onJumpCurrentMonth}
              className="h-8 rounded-[7px] border border-hairline bg-obsidian px-2 text-[11px] font-semibold text-brass active:bg-panel-raised"
            >
              今月
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSearch}
            className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-hairline bg-obsidian px-2.5 text-[12px] font-medium text-chalk active:border-brass active:text-brass"
          >
            <Search className="h-3.5 w-3.5 text-brass" />
            <span>検索</span>
          </button>
        </div>
      </div>

      {/* 4期間モードタブ */}
      <div className="grid grid-cols-4 gap-1 border-b border-hairline px-3 py-2">
        {SCOPE_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChangeScope(opt.value)}
            className={`h-8 rounded-[6px] text-[12px] font-semibold transition-colors ${
              scope === opt.value
                ? 'bg-brass text-obsidian'
                : 'border border-hairline bg-obsidian text-pewter active:text-chalk'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* 期間指定コントロールバー（rangeモード時のみ展開） */}
      {scope === 'range' && (
        <div className="space-y-2 border-b border-hairline bg-obsidian/55 px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <CalendarRange className="h-4 w-4 shrink-0 text-brass" />
            <button
              type="button"
              onClick={onOpenRangeStartPicker}
              className="flex h-9 min-w-0 flex-1 items-center justify-between gap-1 rounded-[7px] border border-hairline bg-panel px-2.5 text-[13px] font-semibold text-chalk active:border-brass"
            >
              <span className="truncate font-num">{formatMonthLabelJa(normalizedStartKey)}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-brass" />
            </button>
            <span className="shrink-0 text-[12px] font-medium text-pewter">〜</span>
            <button
              type="button"
              onClick={onOpenRangeEndPicker}
              className="flex h-9 min-w-0 flex-1 items-center justify-between gap-1 rounded-[7px] border border-hairline bg-panel px-2.5 text-[13px] font-semibold text-chalk active:border-brass"
            >
              <span className="truncate font-num">{formatMonthLabelJa(normalizedEndKey)}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-brass" />
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {rangePresets.map((preset) => {
              const isActive =
                normalizedStartKey === preset.start && normalizedEndKey === preset.end;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => onApplyRangePreset(preset.start, preset.end)}
                  className={`h-6 rounded-[5px] border px-2 text-[11px] font-medium transition-colors ${
                    isActive
                      ? 'border-brass bg-brass/15 text-brass'
                      : 'border-hairline bg-panel text-pewter active:text-chalk'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 集計基準（個人実収支 vs 精算後） */}
      <div className="flex items-center justify-between gap-2 border-b border-hairline/70 px-3.5 py-2">
        <span className="shrink-0 text-[11px] font-medium text-pewter">集計基準</span>
        <div className="grid grid-cols-2 gap-1 rounded-[7px] border border-hairline bg-obsidian p-0.5">
          <button
            type="button"
            onClick={() => onChangeProfitBasis('personal')}
            className={`h-7 rounded-[5px] px-2.5 text-[11px] font-semibold transition-colors ${
              profitBasis === 'personal'
                ? 'bg-brass text-obsidian'
                : 'text-pewter active:text-chalk'
            }`}
          >
            個人実収支
          </button>
          <button
            type="button"
            onClick={() => onChangeProfitBasis('settled')}
            className={`h-7 rounded-[5px] px-2.5 text-[11px] font-semibold transition-colors ${
              profitBasis === 'settled'
                ? 'bg-brass text-obsidian'
                : 'text-pewter active:text-chalk'
            }`}
          >
            精算後（手元）
          </button>
        </div>
      </div>

      {/* 稼働スタイルフィルタ（日単位） */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2">
        <span className="text-[11px] text-pewter">対象稼働（日単位）</span>
        <div className="flex gap-1.5">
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
              className={`h-7 rounded-[6px] border px-2.5 text-[11px] font-medium ${
                styleFilter === val
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-obsidian text-pewter'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}
