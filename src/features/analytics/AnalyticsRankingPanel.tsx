import { useState } from 'react';
import { ChevronRight, TrendingDown, TrendingUp } from 'lucide-react';
import type { SessionRecord } from '../../db/types';
import { AmountText } from '../../components/AmountText';
import { SettingBadges } from '../../components/SettingTagSelector';
import { useDesignPref } from '../../hooks/useDesignPref';
import { formatYen } from '../session/calculations';
import type {
  BreakdownItem,
  RankedBreakdownEntry,
  RankedDayEntry,
  RankedSessionEntry,
} from './analytics';

type RankingDirection = 'win' | 'loss';
type RankingUnit = 'session' | 'day' | 'machine' | 'hall';

interface AnalyticsRankingPanelProps {
  sessionRankings: { wins: RankedSessionEntry[]; losses: RankedSessionEntry[] };
  dayRankings: { wins: RankedDayEntry[]; losses: RankedDayEntry[] };
  machineRankings: { wins: RankedBreakdownEntry[]; losses: RankedBreakdownEntry[] };
  hallRankings: { wins: RankedBreakdownEntry[]; losses: RankedBreakdownEntry[] };
  onSelectSession: (session: SessionRecord) => void;
  onSelectDate?: (dateKey: string) => void;
  onSelectBreakdown: (kind: 'machine' | 'hall', item: BreakdownItem) => void;
}

const DEFAULT_VISIBLE_LIMIT = 15;

function RankBadge({ rank, direction }: { rank: number; direction: RankingDirection }) {
  if (rank === 1) {
    return (
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-num text-[11.5px] font-bold ${
          direction === 'win'
            ? 'bg-brass text-on-brass'
            : 'bg-crimson text-white'
        }`}
      >
        1
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-chalk/35 bg-panel-raised font-num text-[11.5px] font-bold text-chalk">
        2
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-brass/45 bg-brass/15 font-num text-[11.5px] font-bold text-brass">
        3
      </span>
    );
  }
  return (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center font-num text-[11.5px] font-semibold text-pewter">
      {rank}
    </span>
  );
}

export function AnalyticsRankingPanel({
  sessionRankings,
  dayRankings,
  machineRankings,
  hallRankings,
  onSelectSession,
  onSelectDate,
  onSelectBreakdown,
}: AnalyticsRankingPanelProps) {
  const isRefined = useDesignPref() === 'refined';
  const [direction, setDirection] = useState<RankingDirection>('win');
  const [unit, setUnit] = useState<RankingUnit>('session');
  const [showAll, setShowAll] = useState(false);

  const handleDirectionChange = (next: RankingDirection) => {
    setDirection(next);
    setShowAll(false);
  };

  const handleUnitChange = (next: RankingUnit) => {
    setUnit(next);
    setShowAll(false);
  };

  const winCount =
    unit === 'session'
      ? sessionRankings.wins.length
      : unit === 'day'
        ? dayRankings.wins.length
        : unit === 'machine'
          ? machineRankings.wins.length
          : hallRankings.wins.length;

  const lossCount =
    unit === 'session'
      ? sessionRankings.losses.length
      : unit === 'day'
        ? dayRankings.losses.length
        : unit === 'machine'
          ? machineRankings.losses.length
          : hallRankings.losses.length;

  const renderRankingBody = (dir: RankingDirection) => {
    const barColor = dir === 'win' ? 'bg-jade' : 'bg-crimson';
    const inlineBarBg = dir === 'win' ? 'bg-jade/12' : 'bg-crimson/12';

    if (unit === 'session') {
      const fullList = dir === 'win' ? sessionRankings.wins : sessionRankings.losses;
      if (fullList.length === 0) {
        return (
          <div className="px-4 py-10 text-center text-[13px] text-pewter">
            {dir === 'win'
              ? 'この期間のプラス収支（勝ち）実戦はありません'
              : 'この期間のマイナス収支（負け）実戦はありません'}
          </div>
        );
      }
      const maxAbs = Math.max(1, Math.abs(fullList[0]?.profit ?? 0));
      const visible = showAll ? fullList : fullList.slice(0, DEFAULT_VISIBLE_LIMIT);

      return (
        <>
          <ul className="divide-y divide-hairline">
            {visible.map((entry) => {
              const pct = Math.min(100, Math.max(4, (Math.abs(entry.profit) / maxAbs) * 100));
              return (
                <li key={entry.session.id} className="relative overflow-hidden">
                  {isRefined && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-y-1 left-0 rounded-r-[3px] ${inlineBarBg}`}
                      style={{ width: `${pct}%` }}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectSession(entry.session)}
                    className="relative w-full px-3.5 py-2.5 text-left transition-colors hover:bg-panel/70 active:bg-panel lg:px-4"
                  >
                    <div className="flex items-start gap-2.5">
                      <RankBadge rank={entry.rank} direction={dir} />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[13.5px] font-semibold leading-snug text-chalk">
                            {entry.machineName}
                          </span>
                          <SettingBadges
                            confirmedSetting={entry.session.confirmedSetting}
                            estimatedSetting={entry.session.estimatedSetting}
                          />
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-pewter">
                          <span className="font-num">{entry.dateKey}</span>
                          <span className="truncate">{entry.hallName}</span>
                          <span className="font-num">
                            投資 {formatYen(entry.investment)} / 回収 {formatYen(entry.recovery)}
                          </span>
                        </div>
                        {entry.session.memo && (
                          <p className="mt-0.5 truncate text-[11px] text-brass/85">
                            {entry.session.memo}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 text-right">
                        <AmountText amount={entry.profit} className="text-[16.5px] font-bold" />
                      </div>
                    </div>

                    {!isRefined && (
                      <div className="mt-2 ml-8.5 h-1.5 overflow-hidden rounded-full bg-panel">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          {fullList.length > DEFAULT_VISIBLE_LIMIT && (
            <div className="border-t border-hairline p-2.5 text-center">
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className="h-8 rounded-[6px] border border-hairline bg-panel px-4 text-[12px] font-semibold text-brass transition-colors hover:bg-panel-raised active:bg-panel-raised"
              >
                {showAll
                  ? '上位15件に折りたたむ'
                  : `すべて表示（全${fullList.length}台）`}
              </button>
            </div>
          )}
        </>
      );
    }

    if (unit === 'day') {
      const fullList = dir === 'win' ? dayRankings.wins : dayRankings.losses;
      if (fullList.length === 0) {
        return (
          <div className="px-4 py-10 text-center text-[13px] text-pewter">
            {dir === 'win'
              ? 'この期間のプラス収支（勝ち）日はありません'
              : 'この期間のマイナス収支（負け）日はありません'}
          </div>
        );
      }
      const maxAbs = Math.max(1, Math.abs(fullList[0]?.profit ?? 0));
      const visible = showAll ? fullList : fullList.slice(0, DEFAULT_VISIBLE_LIMIT);

      return (
        <>
          <ul className="divide-y divide-hairline">
            {visible.map((entry) => {
              const pct = Math.min(100, Math.max(4, (Math.abs(entry.profit) / maxAbs) * 100));
              const inner = (
                <>
                  <div className="flex items-start gap-2.5">
                    <RankBadge rank={entry.rank} direction={dir} />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-num text-[14px] font-semibold text-chalk">
                          {entry.dateKey}
                        </span>
                        <span className="font-num text-[11px] text-pewter">
                          {entry.playCount}台稼働
                        </span>
                        {entry.isGroupDay && (
                          <span className="rounded-[4px] bg-brass/18 px-1.5 py-0.5 text-[9px] font-bold text-brass">
                            ノリ日
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-[11.5px] text-chalk/85">
                        {entry.leadMachineNames}
                      </div>
                      <div className="mt-0.5 font-num text-[11px] text-pewter">
                        投資 {formatYen(entry.investment)} / 回収 {formatYen(entry.recovery)}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <AmountText amount={entry.profit} className="text-[16.5px] font-bold" />
                      {onSelectDate && <ChevronRight className="h-4 w-4 text-pewter/60" />}
                    </div>
                  </div>

                  {!isRefined && (
                    <div className="mt-2 ml-8.5 h-1.5 overflow-hidden rounded-full bg-panel">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                </>
              );

              return (
                <li key={entry.dateKey} className="relative overflow-hidden">
                  {isRefined && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-y-1 left-0 rounded-r-[3px] ${inlineBarBg}`}
                      style={{ width: `${pct}%` }}
                    />
                  )}
                  {onSelectDate ? (
                    <button
                      type="button"
                      onClick={() => onSelectDate(entry.dateKey)}
                      className="relative w-full px-3.5 py-2.5 text-left transition-colors hover:bg-panel/70 active:bg-panel lg:px-4"
                    >
                      {inner}
                    </button>
                  ) : (
                    <div className="relative px-3.5 py-2.5 lg:px-4">{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
          {fullList.length > DEFAULT_VISIBLE_LIMIT && (
            <div className="border-t border-hairline p-2.5 text-center">
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className="h-8 rounded-[6px] border border-hairline bg-panel px-4 text-[12px] font-semibold text-brass transition-colors hover:bg-panel-raised active:bg-panel-raised"
              >
                {showAll
                  ? '上位15件に折りたたむ'
                  : `すべて表示（全${fullList.length}日）`}
              </button>
            </div>
          )}
        </>
      );
    }

    const targetRankings = unit === 'machine' ? machineRankings : hallRankings;
    const fullList = dir === 'win' ? targetRankings.wins : targetRankings.losses;
    const kindLabel = unit === 'machine' ? '機種' : '店舗';

    if (fullList.length === 0) {
      return (
        <div className="px-4 py-10 text-center text-[13px] text-pewter">
          {dir === 'win'
            ? `この期間にトータルプラスの${kindLabel}はありません`
            : `この期間にトータルマイナスの${kindLabel}はありません`}
        </div>
      );
    }
    const maxAbs = Math.max(1, Math.abs(fullList[0]?.item.profit ?? 0));
    const visible = showAll ? fullList : fullList.slice(0, DEFAULT_VISIBLE_LIMIT);

    return (
      <>
        <ul className="divide-y divide-hairline">
          {visible.map(({ rank, item }) => {
            const pct = Math.min(100, Math.max(4, (Math.abs(item.profit) / maxAbs) * 100));
            return (
              <li key={item.key} className="relative overflow-hidden">
                {isRefined && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-y-1 left-0 rounded-r-[3px] ${inlineBarBg}`}
                    style={{ width: `${pct}%` }}
                  />
                )}
                <button
                  type="button"
                  onClick={() => onSelectBreakdown(unit, item)}
                  className="relative w-full px-3.5 py-2.5 text-left transition-colors hover:bg-panel/70 active:bg-panel lg:px-4"
                >
                  <div className="flex items-start gap-2.5">
                    <RankBadge rank={rank} direction={dir} />

                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-semibold leading-snug text-chalk">
                        {item.label}
                      </div>
                      <div className="mt-0.5 font-num text-[11px] text-pewter">
                        {item.count}台（{item.wins}勝{item.losses}敗 / 勝率{item.winRate}%）
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <AmountText amount={item.profit} className="block text-[16.5px] font-bold" />
                      <div className="mt-0.5 font-num text-[10.5px] text-pewter">
                        平均 {formatYen(item.avgProfit, { showSign: true })}
                      </div>
                    </div>
                  </div>

                  {!isRefined && (
                    <div className="mt-2 ml-8.5 h-1.5 overflow-hidden rounded-full bg-panel">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        {fullList.length > DEFAULT_VISIBLE_LIMIT && (
          <div className="border-t border-hairline p-2.5 text-center">
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="h-8 rounded-[6px] border border-hairline bg-panel px-4 text-[12px] font-semibold text-brass transition-colors hover:bg-panel-raised active:bg-panel-raised"
            >
              {showAll
                ? '上位15件に折りたたむ'
                : `すべて表示（全${fullList.length}${kindLabel}）`}
            </button>
          </div>
        )}
      </>
    );
  };

  return (
    <div className="border-b border-hairline bg-obsidian lg:border-b-0">
      {/* コントロールヘッダー：モバイルは勝ち/負け2択＋単位、PCは単位のみ（下段で左右並列） */}
      <div className="space-y-2 border-b border-hairline bg-panel/65 px-3.5 py-2.5 lg:flex lg:items-center lg:justify-between lg:space-y-0 lg:px-5">
        {/* モバイル時：勝ち額順 / 負け額順 2択トグル */}
        <div className="grid grid-cols-2 gap-1.5 lg:hidden">
          <button
            type="button"
            onClick={() => handleDirectionChange('win')}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-[8px] border text-[12.5px] font-bold transition-colors ${
              direction === 'win'
                ? 'border-jade/60 bg-jade/15 text-jade'
                : 'border-hairline bg-obsidian text-pewter active:text-chalk'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            <span>勝ち額順</span>
            <span className="font-num text-[11px] font-semibold opacity-80">({winCount})</span>
          </button>

          <button
            type="button"
            onClick={() => handleDirectionChange('loss')}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-[8px] border text-[12.5px] font-bold transition-colors ${
              direction === 'loss'
                ? 'border-crimson/60 bg-crimson/15 text-crimson'
                : 'border-hairline bg-obsidian text-pewter active:text-chalk'
            }`}
          >
            <TrendingDown className="h-3.5 w-3.5" />
            <span>負け額順</span>
            <span className="font-num text-[11px] font-semibold opacity-80">({lossCount})</span>
          </button>
        </div>

        {/* 単位切替：1台 / 1日 / 機種別 / 店舗別 */}
        <div className="grid grid-cols-4 gap-1 lg:inline-flex lg:gap-1.5">
          {(
            [
              ['session', '1台（実戦）'],
              ['day', '1日（日計）'],
              ['machine', '機種別'],
              ['hall', '店舗別'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => handleUnitChange(key)}
              className={`h-7 whitespace-nowrap rounded-[6px] border text-[11px] font-semibold transition-colors lg:h-8 lg:px-3 lg:text-[12px] ${
                unit === key
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-obsidian text-pewter hover:text-chalk active:text-chalk'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="hidden items-center gap-3 font-num text-[12px] text-pewter lg:flex">
          <span className="inline-flex items-center gap-1 text-jade">
            <TrendingUp className="h-3.5 w-3.5" />
            勝ち {winCount}件
          </span>
          <span className="inline-flex items-center gap-1 text-crimson">
            <TrendingDown className="h-3.5 w-3.5" />
            負け {lossCount}件
          </span>
        </div>
      </div>

      {/* モバイル：単一表示 */}
      <div className="lg:hidden">{renderRankingBody(direction)}</div>

      {/* PC：勝ち額ランキング・負け額ランキングを左右2列並列表示 */}
      <div className="hidden lg:grid lg:grid-cols-2 lg:divide-x lg:divide-hairline">
        <div className="min-w-0">
          <div className="flex items-center justify-between border-b border-hairline bg-jade/8 px-4 py-2">
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-jade">
              <TrendingUp className="h-4 w-4" />
              勝ち額ランキング
            </span>
            <span className="font-num text-[11.5px] text-pewter">{winCount}件</span>
          </div>
          {renderRankingBody('win')}
        </div>

        <div className="min-w-0">
          <div className="flex items-center justify-between border-b border-hairline bg-crimson/8 px-4 py-2">
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-crimson">
              <TrendingDown className="h-4 w-4" />
              負け額ランキング
            </span>
            <span className="font-num text-[11.5px] text-pewter">{lossCount}件</span>
          </div>
          {renderRankingBody('loss')}
        </div>
      </div>
    </div>
  );
}
