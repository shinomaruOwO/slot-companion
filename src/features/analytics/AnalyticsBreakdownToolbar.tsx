import { CompactSelect } from '../../components/CompactSelect';
import { FavoriteStar } from '../../components/FavoriteStar';
import type { AnalyticsScope, BreakdownMediaFilter } from './analytics';
import type { SortKey } from './useAnalyticsData';

export type BreakdownGroup = 'timeline' | 'entity' | 'insights' | 'group';
export type TimelineSubTab = 'period' | 'weekday';
export type EntitySubTab = 'machine' | 'hall';
export type InsightsSubTab = 'ranking' | 'trends';

interface AnalyticsBreakdownToolbarProps {
  activeBreakdownView: string;
  scope: AnalyticsScope;
  hasOnJumpToDate: boolean;
  breakdownGroup: BreakdownGroup;
  onChangeBreakdownGroup: (group: BreakdownGroup) => void;
  breakdownMediaFilter: BreakdownMediaFilter;
  onChangeBreakdownMediaFilter: (filter: BreakdownMediaFilter) => void;
  showMediaFilter?: boolean;
  showGroupTab?: boolean;
}

export function AnalyticsBreakdownToolbar({
  activeBreakdownView,
  scope,
  hasOnJumpToDate,
  breakdownGroup,
  onChangeBreakdownGroup,
  breakdownMediaFilter,
  onChangeBreakdownMediaFilter,
  showMediaFilter = true,
  showGroupTab = true,
}: AnalyticsBreakdownToolbarProps) {
  const groupItems: readonly [BreakdownGroup, string][] = showGroupTab
    ? [
        ['timeline', '推移'],
        ['entity', '機種・店舗'],
        ['insights', 'ランク・傾向'],
        ['group', 'ノリ打ち'],
      ]
    : [
        ['timeline', '推移'],
        ['entity', '機種・店舗'],
        ['insights', 'ランク・傾向'],
      ];
  return (
    <>
      <div className="flex items-center justify-between px-1 pb-2">
        <h2 className="text-[14px] font-bold text-chalk">
          内訳データ
          {(activeBreakdownView === 'machine' ||
            activeBreakdownView === 'hall' ||
            activeBreakdownView === 'ranking') && (
            <span className="ml-1.5 text-[11.5px] font-normal text-pewter">（タップで詳細）</span>
          )}
          {activeBreakdownView === 'period' && scope === 'month' && hasOnJumpToDate && (
            <span className="ml-1.5 text-[11.5px] font-normal text-pewter">（タップで当日へ）</span>
          )}
          {activeBreakdownView === 'period' && scope !== 'month' && (
            <span className="ml-1.5 text-[11.5px] font-normal text-pewter">（タップで月別へ）</span>
          )}
        </h2>
      </div>

      {/* 大分類タブ（推移 / 機種・店舗 / ランキング・傾向 / ノリ打ち） */}
      <div
        className={`ui-segment-track mb-2.5 grid ${
          showGroupTab ? 'grid-cols-4' : 'grid-cols-3'
        }`}
      >
        {groupItems.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => onChangeBreakdownGroup(key)}
            className={`h-10 whitespace-nowrap px-1.5 text-[12.5px] font-bold sm:text-[13px] ${
              breakdownGroup === key ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {showMediaFilter && breakdownGroup !== 'group' && (
        <div className="ui-segment-track mb-2.5 grid grid-cols-3">
          {(
            [
              ['all', 'すべて'],
              ['slot', 'スロット'],
              ['pachinko', 'パチンコ'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => onChangeBreakdownMediaFilter(key)}
              className={`h-9 text-[12.5px] font-semibold ${
                breakdownMediaFilter === key
                  ? 'bg-panel text-brass'
                  : 'text-pewter active:text-chalk'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

interface AnalyticsBreakdownSubBarProps {
  breakdownGroup: BreakdownGroup;
  scope: AnalyticsScope;
  timelineSubTab: TimelineSubTab;
  onChangeTimelineSubTab: (tab: TimelineSubTab) => void;
  entitySubTab: EntitySubTab;
  onChangeEntitySubTab: (tab: EntitySubTab) => void;
  insightsSubTab: InsightsSubTab;
  onChangeInsightsSubTab: (tab: InsightsSubTab) => void;
  sortKey: SortKey;
  onChangeSortKey: (sort: SortKey) => void;
  favoriteMachinesOnly: boolean;
  onToggleFavoriteMachinesOnly: () => void;
}

export function AnalyticsBreakdownSubBar({
  breakdownGroup,
  scope,
  timelineSubTab,
  onChangeTimelineSubTab,
  entitySubTab,
  onChangeEntitySubTab,
  insightsSubTab,
  onChangeInsightsSubTab,
  sortKey,
  onChangeSortKey,
  favoriteMachinesOnly,
  onToggleFavoriteMachinesOnly,
}: AnalyticsBreakdownSubBarProps) {
  if (breakdownGroup === 'timeline') {
    return (
      <div className="grid grid-cols-2 gap-2 border-b border-hairline bg-obsidian/70 p-2.5">
        {(
          [
            ['period', scope === 'month' ? '日別推移' : '月別推移'],
            ['weekday', '曜日別'],
          ] as const
        ).map(([subKey, subLabel]) => (
          <button
            key={subKey}
            type="button"
            onClick={() => onChangeTimelineSubTab(subKey)}
            className={`h-10 rounded-[9px] border px-3 text-[13px] font-semibold transition-colors ${
              timelineSubTab === subKey
                ? 'border-brass bg-brass/15 text-brass'
                : 'border-hairline bg-panel text-pewter active:text-chalk'
            }`}
          >
            {subLabel}
          </button>
        ))}
      </div>
    );
  }

  if (breakdownGroup === 'entity') {
    return (
      <div className="space-y-2 border-b border-hairline bg-obsidian/70 p-2.5">
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ['machine', '機種別'],
              ['hall', '店舗別'],
            ] as const
          ).map(([subKey, subLabel]) => (
            <button
              key={subKey}
              type="button"
              onClick={() => onChangeEntitySubTab(subKey)}
              className={`h-10 rounded-[9px] border px-3 text-[13px] font-semibold transition-colors ${
                entitySubTab === subKey
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-panel text-pewter active:text-chalk'
              }`}
            >
              {subLabel}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <CompactSelect
            ariaLabel="並び替え順"
            value={sortKey}
            onChange={(val) => onChangeSortKey(val as SortKey)}
            options={[
              { value: 'profit_desc', label: '勝ち額順' },
              { value: 'profit_asc', label: '負け額順' },
              { value: 'count', label: '稼働順' },
            ]}
            className="h-9 min-w-0 flex-1 rounded-[8px] border border-hairline bg-panel px-3 text-chalk"
            textClassName="text-[12.5px] font-semibold"
          />

          {entitySubTab === 'machine' && (
            <button
              type="button"
              aria-pressed={favoriteMachinesOnly}
              onClick={onToggleFavoriteMachinesOnly}
              className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[8px] border px-3 text-[12px] font-semibold transition-colors ${
                favoriteMachinesOnly
                  ? 'favorite-machine-chip text-brass'
                  : 'border-hairline bg-panel text-pewter active:text-chalk'
              }`}
            >
              <FavoriteStar active={favoriteMachinesOnly} size="sm" tone="filter" />
              <span>お気に入り</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (breakdownGroup === 'insights') {
    return (
      <div className="grid grid-cols-2 gap-2 border-b border-hairline bg-obsidian/70 p-2.5">
        {(
          [
            ['ranking', '収支ランキング'],
            ['trends', '立ち回り傾向'],
          ] as const
        ).map(([subKey, subLabel]) => (
          <button
            key={subKey}
            type="button"
            onClick={() => onChangeInsightsSubTab(subKey)}
            className={`h-10 rounded-[9px] border px-3 text-[13px] font-semibold transition-colors ${
              insightsSubTab === subKey
                ? 'border-brass bg-brass/15 text-brass'
                : 'border-hairline bg-panel text-pewter active:text-chalk'
            }`}
          >
            {subLabel}
          </button>
        ))}
      </div>
    );
  }

  return null;
}
