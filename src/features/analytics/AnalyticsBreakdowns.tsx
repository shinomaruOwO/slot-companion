import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { MachineTierRank, SessionRecord } from '../../db/types';
import { normalizeCompareKey } from '../../db/normalize';
import { resolveMachineTier, TIER_META_BY_RANK } from '../mylist/tierMeta';
import { AmountText } from '../../components/AmountText';
import { FavoriteStar } from '../../components/FavoriteStar';
import { SettingBadges } from '../../components/SettingTagSelector';
import { UnlinkedBadge } from '../../components/UnlinkedBadge';
import {
  calcSessionEffectiveMetrics,
  formatMedals,
  formatSignedMedals,
  formatYen,
} from '../session/calculations';
import {
  getSessionPersonalProfit,
  type BreakdownItem,
  type DailyBucket,
  type MonthlyBucket,
  type ProfitBasis,
} from './analytics';

function getInlineBarBg(profit: number): string {
  if (profit > 0) return 'bg-jade/12';
  if (profit < 0) return 'bg-crimson/12';
  return 'bg-pewter/8';
}

export function SessionCompactList({
  sessions,
  basis = 'personal',
  tierByKey,
  onSelect,
}: {
  sessions: SessionRecord[];
  basis?: ProfitBasis;
  tierByKey?: ReadonlyMap<string, MachineTierRank>;
  onSelect: (session: SessionRecord) => void;
}) {
  if (sessions.length === 0) {
    return (
      <div className="rounded-[8px] border border-hairline bg-obsidian px-4 py-8 text-center text-[13px] text-pewter">
        該当する実戦記録はありません
      </div>
    );
  }
  const maxAbs = Math.max(
    1,
    ...sessions.map((s) => Math.abs(basis === 'personal' ? getSessionPersonalProfit(s) : s.netProfit))
  );
  return (
    <ul className="divide-y divide-hairline overflow-hidden rounded-[8px] border border-hairline bg-obsidian">
      {sessions.map((s) => {
        const displayProfit = basis === 'personal' ? getSessionPersonalProfit(s) : s.netProfit;
        const barPct = Math.min(100, Math.max(4, (Math.abs(displayProfit) / maxAbs) * 100));
        const tier = resolveMachineTier(
          tierByKey,
          { machineId: s.machineId, machineName: s.machineName },
          normalizeCompareKey
        );
        const metrics = calcSessionEffectiveMetrics(s, displayProfit);
        return (
          <li key={s.id} className="relative overflow-hidden">
            {displayProfit !== 0 && (
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-y-1 left-0 rounded-r-[3px] ${getInlineBarBg(displayProfit)}`}
                style={{ width: `${barPct}%` }}
              />
            )}
            {tier && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 z-10 w-[3.5px]"
                style={TIER_META_BY_RANK[tier].stripeStyle}
              />
            )}
            <button
              type="button"
              onClick={() => onSelect(s)}
              className="relative flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left active:bg-panel"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="shrink-0 font-num text-[11px] text-pewter">{s.dateKey}</span>
                  <span className="text-[13px] font-semibold leading-snug text-chalk">
                    {s.machineName}
                  </span>
                  <SettingBadges
                    confirmedSetting={s.confirmedSetting}
                    estimatedSetting={s.estimatedSetting}
                  />
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-pewter">
                  <span className="truncate">{s.hallSnapshot.name}</span>
                  <span className="font-num">
                    投資 {formatYen(s.myInvestment)}
                    {metrics.carryInMedals > 0 && (
                      <span className="ml-1 text-brass">
                        ＋持込{formatMedals(metrics.carryInMedals)}
                      </span>
                    )}
                  </span>
                  {metrics.diffMedals !== null && (
                    <span
                      className={`font-num font-semibold ${
                        metrics.diffMedals > 0
                          ? 'text-jade'
                          : metrics.diffMedals < 0
                            ? 'text-crimson'
                            : 'text-pewter'
                      }`}
                    >
                      差枚 {formatSignedMedals(metrics.diffMedals)}
                    </span>
                  )}
                </div>
                {s.memo && (
                  <p className="mt-0.5 truncate text-[11px] text-brass/85">{s.memo}</p>
                )}
              </div>
              <AmountText amount={displayProfit} className="shrink-0 text-[16px] font-bold" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function DailyTable({
  buckets,
  onSelectDate,
}: {
  buckets: DailyBucket[];
  onSelectDate?: (dateKey: string) => void;
}) {
  if (buckets.length === 0) {
    return (
      <div className="border-b border-hairline bg-obsidian px-4 py-10 text-center text-[13px] text-pewter">
        この月の稼働データはまだありません
      </div>
    );
  }

  const maxAbs = Math.max(1, ...buckets.map((b) => Math.abs(b.profit)));

  return (
    <div className="border-b border-hairline bg-obsidian lg:border-b-0">
      {/* PC向けテーブルヘッダー */}
      <div className="hidden border-b border-hairline bg-panel/45 px-5 py-2 text-[11px] font-semibold text-pewter lg:grid lg:grid-cols-[minmax(160px,1.4fr)_100px_130px_130px_150px_24px] lg:items-center lg:gap-3">
        <span>日付</span>
        <span className="text-right">稼働</span>
        <span className="text-right">投資</span>
        <span className="text-right">回収</span>
        <span className="text-right">収支</span>
        <span />
      </div>
      <ul className="divide-y divide-hairline">
        {buckets.map((b) => {
          const mobileInner = (
            <div className="flex w-full items-center justify-between gap-3 lg:hidden">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-num text-[14px] font-semibold text-chalk">{b.fullLabel}</span>
                  <span className="font-num text-[11px] text-pewter">{b.playCount}台稼働</span>
                  {b.isGroupDay && (
                    <span className="rounded-[4px] bg-brass/18 px-1.5 py-0.5 text-[9px] font-bold text-brass">
                      ノリ日
                    </span>
                  )}
                </div>
                <div className="mt-0.5 font-num text-[11px] text-pewter">
                  投資 {formatYen(b.investment)} / 回収 {formatYen(b.recovery)}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <AmountText amount={b.profit} className="text-[16px] font-bold" />
                {onSelectDate && <ChevronRight className="h-4 w-4 text-pewter/60" />}
              </div>
            </div>
          );

          const desktopInner = (
            <div className="hidden w-full lg:grid lg:grid-cols-[minmax(160px,1.4fr)_100px_130px_130px_150px_24px] lg:items-center lg:gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <span className="font-num text-[14px] font-semibold text-chalk">{b.fullLabel}</span>
                {b.isGroupDay && (
                  <span className="rounded-[4px] bg-brass/18 px-1.5 py-0.5 text-[10px] font-bold text-brass">
                    ノリ日
                  </span>
                )}
              </div>
              <span className="text-right font-num text-[12.5px] text-pewter">{b.playCount}台</span>
              <span className="text-right font-num text-[13px] text-chalk/85">
                {formatYen(b.investment)}
              </span>
              <span className="text-right font-num text-[13px] text-chalk/85">
                {formatYen(b.recovery)}
              </span>
              <div className="text-right">
                <AmountText amount={b.profit} className="text-[16px] font-bold" />
              </div>
              <div className="flex justify-end">
                {onSelectDate && <ChevronRight className="h-4 w-4 text-pewter/60" />}
              </div>
            </div>
          );

          const barPct = Math.min(100, Math.max(4, (Math.abs(b.profit) / maxAbs) * 100));

          return (
            <li key={b.dateKey} className="relative overflow-hidden">
              {b.profit !== 0 && (
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-y-1 left-0 rounded-r-[3px] ${getInlineBarBg(b.profit)}`}
                  style={{ width: `${barPct}%` }}
                />
              )}
              {onSelectDate ? (
                <button
                  type="button"
                  onClick={() => onSelectDate(b.dateKey)}
                  className="relative block w-full px-4 py-2.5 text-left transition-colors hover:bg-panel/70 active:bg-panel lg:px-5 lg:py-3"
                >
                  {mobileInner}
                  {desktopInner}
                </button>
              ) : (
                <div className="relative px-4 py-2.5 lg:px-5 lg:py-3">
                  {mobileInner}
                  {desktopInner}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function MonthlyTable({
  buckets,
  onSelectMonth,
}: {
  buckets: MonthlyBucket[];
  onSelectMonth: (monthKey: string) => void;
}) {
  const [showInactive, setShowInactive] = useState(false);
  const hasAny = buckets.some((b) => b.count > 0);
  if (!hasAny) {
    return (
      <div className="border-b border-hairline bg-surface-container px-4 py-10 text-center text-[13px] text-pewter lg:border-b-0">
        この期間の月別データはまだありません
      </div>
    );
  }

  const activeBuckets = buckets.filter((b) => b.count > 0);
  const inactiveBuckets = buckets.filter((b) => b.count === 0);
  const visibleBuckets =
    showInactive || inactiveBuckets.length === 0 ? buckets : activeBuckets;
  const maxAbs = Math.max(1, ...buckets.map((b) => Math.abs(b.profit)));

  return (
    <div className="border-b border-hairline bg-surface-container lg:border-b-0">
      {/* PC向けテーブルヘッダー */}
      <div className="hidden border-b border-hairline bg-panel/45 px-5 py-2 text-[11px] font-semibold text-pewter lg:grid lg:grid-cols-[120px_minmax(150px,1.2fr)_130px_130px_150px_24px] lg:items-center lg:gap-3">
        <span>年月</span>
        <span>日別戦績</span>
        <span className="text-right">投資</span>
        <span className="text-right">回収</span>
        <span className="text-right">収支</span>
        <span />
      </div>
      <ul className="divide-y divide-hairline">
        {visibleBuckets.map((b) => {
          const barPct = b.count > 0 ? Math.min(100, Math.max(4, (Math.abs(b.profit) / maxAbs) * 100)) : 0;
          return (
          <li key={b.monthKey} className={`relative overflow-hidden ${b.count === 0 ? 'opacity-70' : ''}`}>
            {b.count > 0 && b.profit !== 0 && (
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-y-1 left-0 rounded-r-[3px] ${getInlineBarBg(b.profit)}`}
                style={{ width: `${barPct}%` }}
              />
            )}
            <button
              type="button"
              onClick={() => onSelectMonth(b.monthKey)}
              className="relative block w-full px-4 py-2.5 text-left transition-colors hover:bg-panel/70 active:bg-panel lg:px-5 lg:py-3"
            >
              {/* モバイル表示 */}
              <div className="flex w-full items-center justify-between gap-3 lg:hidden">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span className="font-num text-[14px] font-semibold text-chalk">{b.label}</span>
                    <span className="font-num text-[11px] text-pewter">
                      {b.count > 0 ? `${b.wins}勝${b.losses}敗（日別${b.winRate}%）` : '稼働なし'}
                    </span>
                  </div>
                  {b.count > 0 && (
                    <div className="mt-0.5 font-num text-[11px] text-pewter">
                      投資 {formatYen(b.investment)} / 回収 {formatYen(b.recovery)}
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {b.count > 0 ? (
                    <AmountText amount={b.profit} className="text-[16px] font-bold" />
                  ) : (
                    <span className="font-num text-[13px] text-pewter">—</span>
                  )}
                  <ChevronRight className="h-4 w-4 text-pewter/60" />
                </div>
              </div>

              {/* PCテーブル表示 */}
              <div className="hidden w-full lg:grid lg:grid-cols-[120px_minmax(150px,1.2fr)_130px_130px_150px_24px] lg:items-center lg:gap-3">
                <span className="font-num text-[14px] font-semibold text-chalk">{b.label}</span>
                <span className="font-num text-[12.5px] text-pewter">
                  {b.count > 0 ? `${b.wins}勝${b.losses}敗（勝率 ${b.winRate}%）` : '稼働なし'}
                </span>
                <span className="text-right font-num text-[13px] text-chalk/85">
                  {b.count > 0 ? formatYen(b.investment) : '—'}
                </span>
                <span className="text-right font-num text-[13px] text-chalk/85">
                  {b.count > 0 ? formatYen(b.recovery) : '—'}
                </span>
                <div className="text-right">
                  {b.count > 0 ? (
                    <AmountText amount={b.profit} className="text-[16px] font-bold" />
                  ) : (
                    <span className="font-num text-[13px] text-pewter">—</span>
                  )}
                </div>
                <div className="flex justify-end">
                  <ChevronRight className="h-4 w-4 text-pewter/60" />
                </div>
              </div>
            </button>
          </li>
          );
        })}
      </ul>
      {inactiveBuckets.length > 0 && (
        <div className="border-t border-hairline/70 px-4 py-2.5">
          <button
            type="button"
            aria-expanded={showInactive}
            onClick={() => setShowInactive((v) => !v)}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-panel text-[12px] font-semibold text-pewter transition-colors active:bg-panel-raised active:text-chalk"
          >
            <span>
              {showInactive
                ? '未稼働の月を折りたたむ'
                : `他${inactiveBuckets.length}ヶ月（稼働なし）を表示`}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

export function BreakdownList({
  items,
  emptyLabel,
  unitLabel = '戦',
  showZeroRows = false,
  favoriteKeys,
  unlinkedKeys,
  tierByKey,
  onSelectItem,
}: {
  items: BreakdownItem[];
  emptyLabel: string;
  unitLabel?: string;
  showZeroRows?: boolean;
  favoriteKeys?: ReadonlySet<string>;
  unlinkedKeys?: ReadonlySet<string>;
  tierByKey?: ReadonlyMap<string, MachineTierRank>;
  onSelectItem?: (item: BreakdownItem) => void;
}) {
  const visible = showZeroRows ? items : items.filter((i) => i.count > 0);
  const hasData = items.some((i) => i.count > 0);

  if (!hasData || visible.length === 0) {
    return (
      <div className="border-b border-hairline bg-obsidian px-4 py-10 text-center text-[13px] text-pewter lg:border-b-0">
        {emptyLabel}
      </div>
    );
  }

  const maxAbs = Math.max(1, ...visible.map((i) => Math.abs(i.profit)));

  return (
    <div className="border-b border-hairline bg-obsidian lg:border-b-0">
      {/* PC向けテーブルヘッダー */}
      <div className="hidden border-b border-hairline bg-panel/45 px-5 py-2 text-[11px] font-semibold text-pewter lg:grid lg:grid-cols-[minmax(180px,1.5fr)_170px_minmax(120px,1fr)_120px_140px] lg:items-center lg:gap-4">
        <span>項目</span>
        <span>戦績 / 勝率</span>
        <span>収支バランス</span>
        <span className="text-right">平均収支</span>
        <span className="text-right">合計収支</span>
      </div>
      <ul className="divide-y divide-hairline">
        {visible.map((item) => {
          const barPct = item.count > 0 ? Math.min(100, (Math.abs(item.profit) / maxAbs) * 100) : 0;
          const barColor =
            item.profit > 0 ? 'bg-jade' : item.profit < 0 ? 'bg-crimson' : 'bg-pewter/50';
          const inlineBarBg = getInlineBarBg(item.profit);
          const isFavorite = favoriteKeys ? favoriteKeys.has(item.key) : false;
          const isUnlinked = unlinkedKeys ? unlinkedKeys.has(item.key) : false;
          const tier = tierByKey ? tierByKey.get(item.key) : undefined;

          const mobileInner = (
            <div className="relative lg:hidden">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[14px] font-medium leading-snug text-chalk">
                    {isFavorite && (
                      <FavoriteStar aria-label="お気に入り台" size="md" />
                    )}
                    <span className="truncate">{item.label}</span>
                    {isUnlinked && <UnlinkedBadge compact />}
                  </div>
                  <div className="mt-0.5 font-num text-[11px] text-pewter">
                    {item.count > 0
                      ? `${item.count}${unitLabel}（${item.wins}勝${item.losses}敗 / 勝率${item.winRate}%）`
                      : '稼働なし'}
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  {item.count > 0 ? (
                    <>
                      <AmountText amount={item.profit} className="block text-[16px] font-bold" />
                      <div className="mt-0.5 font-num text-[11px] text-pewter">
                        平均 {formatYen(item.avgProfit, { showSign: true })}
                      </div>
                    </>
                  ) : (
                    <span className="font-num text-[13px] text-pewter">—</span>
                  )}
                </div>
              </div>
            </div>
          );

          const desktopInner = (
            <div className="hidden lg:grid lg:grid-cols-[minmax(180px,1.5fr)_170px_minmax(120px,1fr)_120px_140px] lg:items-center lg:gap-4">
              <div className="flex min-w-0 items-center gap-1.5 text-[14px] font-semibold text-chalk">
                {isFavorite && (
                  <FavoriteStar aria-label="お気に入り台" size="md" />
                )}
                <span className="truncate">{item.label}</span>
                {isUnlinked && <UnlinkedBadge />}
              </div>
              <div className="font-num text-[12.5px] text-pewter">
                {item.count > 0
                  ? `${item.count}${unitLabel} · ${item.wins}勝${item.losses}敗 (${item.winRate}%)`
                  : '稼働なし'}
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-panel">
                {item.count > 0 && (
                  <div
                    className={`h-full rounded-full ${barColor}`}
                    style={{ width: `${Math.max(4, barPct)}%` }}
                  />
                )}
              </div>
              <div className="text-right font-num text-[12.5px] text-pewter">
                {item.count > 0 ? formatYen(item.avgProfit, { showSign: true }) : '—'}
              </div>
              <div className="text-right">
                {item.count > 0 ? (
                  <AmountText amount={item.profit} className="text-[16px] font-bold" />
                ) : (
                  <span className="font-num text-[13px] text-pewter">—</span>
                )}
              </div>
            </div>
          );

          return (
            <li
              key={item.key}
              className={`relative overflow-hidden ${item.count === 0 ? 'opacity-45' : ''}`}
            >
              {item.count > 0 && item.profit !== 0 && (
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-y-1 left-0 rounded-r-[3px] ${inlineBarBg}`}
                  style={{ width: `${Math.max(4, barPct)}%` }}
                />
              )}
              {tier && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 z-10 w-[3.5px]"
                  style={TIER_META_BY_RANK[tier].stripeStyle}
                />
              )}
              {onSelectItem && item.count > 0 ? (
                <button
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className="relative block w-full px-4 py-3 text-left transition-colors hover:bg-panel/70 active:bg-panel lg:px-5 lg:py-3"
                >
                  {mobileInner}
                  {desktopInner}
                </button>
              ) : (
                <div className="relative px-4 py-3 lg:px-5 lg:py-3">
                  {mobileInner}
                  {desktopInner}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
