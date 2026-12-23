import { Info } from 'lucide-react';
import type { SessionCounterItem } from '../../db/types';
import {
  formatPerGameProb,
  formatRatePercent,
  type CombinedCounterSummary,
} from './counterHelpers';
import {
  CounterIconBadge,
  getCounterIconMeta,
  inferCounterIcon,
  inferCounterRarity,
} from './CounterIcons';
import { HapticTapControl } from './haptics';

interface CounterItemsGridProps {
  totalGames: number | null;
  combinedSummaries: CombinedCounterSummary[];
  rateItems: SessionCounterItem[];
  countItems: SessionCounterItem[];
  viewMode: 'tile' | 'list';
  isMinus: boolean;
  expandedRefIds: Record<string, boolean>;
  flashState: { id: string; tone: 'plus' | 'minus' } | null;
  onToggleRef: (defId: string) => void;
  onAdjustRate: (defId: string, deltaCount: number, deltaHits: number) => void;
  onTapCountItem: (defId: string) => void;
}

export function CounterItemsGrid({
  totalGames,
  combinedSummaries,
  rateItems,
  countItems,
  viewMode,
  isMinus,
  expandedRefIds,
  flashState,
  onToggleRef,
  onAdjustRate,
  onTapCountItem,
}: CounterItemsGridProps) {
  return (
    <>
      {/* 複数項目の自動合算バー */}
      {combinedSummaries.length > 0 && (
        <section className="space-y-1.5">
          {combinedSummaries.map((g) => {
            const prob =
              g.kind === 'count' ? formatPerGameProb(g.totalCount, totalGames) : null;
            return (
              <div
                key={`${g.kind}:${g.groupName}`}
                className="flex items-center justify-between rounded-[9px] border border-brass/35 bg-brass/10 px-3 py-2"
              >
                <span className="text-[12px] font-semibold text-brass">{g.groupName}</span>
                {g.kind === 'rate' ? (
                  <div className="flex items-baseline gap-2 font-num">
                    <span className="text-[12px] text-pewter">
                      {g.totalHits}/{g.totalCount}
                    </span>
                    <span className="text-[19px] font-bold text-chalk">
                      {formatRatePercent(g.totalHits, g.totalCount)}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-baseline gap-2 font-num">
                    <span className="text-[12px] text-pewter">{g.totalCount}回</span>
                    <span className="text-[19px] font-bold text-jade">{prob ?? '1/—'}</span>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* 当選率・発光率カウンター（横1行インライン型・区切り線まとめ） */}
      {rateItems.length > 0 && (
        <section
          className={`divide-y divide-hairline overflow-hidden rounded-[12px] border bg-panel shadow-[var(--ios-card-shadow)] ${
            isMinus ? 'border-crimson/55' : 'border-hairline'
          }`}
        >
          {rateItems.map((item) => {
            const denomLabel = item.denomLabel || '試行';
            const numerLabel = item.numerLabel || '当選';
            const pctText = formatRatePercent(item.hits, item.count);
            const refOpen = Boolean(expandedRefIds[item.defId]);
            const iconId = item.icon ?? inferCounterIcon(item.label);
            const rarity = item.rarity ?? inferCounterRarity(item.label);
            const isFlashing = flashState?.id === item.defId;
            const flashClass = isFlashing
              ? flashState.tone === 'minus'
                ? 'counter-flash-minus'
                : 'counter-flash-plus'
              : '';
            const hasRef = Boolean(item.referenceText);

            return (
              <div key={item.defId} className={flashClass}>
                <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                  {hasRef ? (
                    <button
                      type="button"
                      onClick={() => onToggleRef(item.defId)}
                      aria-expanded={refOpen}
                      aria-label={`${item.label}の解析値を見る`}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <CounterIconBadge icon={iconId} rarity={rarity} size="sm" />
                        <span className="truncate text-[12px] font-bold text-chalk">
                          {item.label}
                        </span>
                        <Info
                          className={`h-3.5 w-3.5 shrink-0 ${
                            refOpen ? 'text-brass' : 'text-pewter'
                          }`}
                        />
                      </div>
                      <div className="mt-0.5 flex items-baseline gap-1.5 pl-7 font-num">
                        <span className="text-[11px] text-pewter">
                          {item.hits}/{item.count}
                        </span>
                        <span className="text-[15px] font-bold leading-none text-brass">
                          {pctText}
                        </span>
                      </div>
                    </button>
                  ) : (
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <CounterIconBadge icon={iconId} rarity={rarity} size="sm" />
                        <span className="truncate text-[12px] font-bold text-chalk">
                          {item.label}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-baseline gap-1.5 pl-7 font-num">
                        <span className="text-[11px] text-pewter">
                          {item.hits}/{item.count}
                        </span>
                        <span className="text-[15px] font-bold leading-none text-brass">
                          {pctText}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="flex shrink-0 items-center gap-1.5">
                    <HapticTapControl
                      vibrateMs={10}
                      ariaLabel={`${item.label} ${denomLabel}${isMinus ? 'マイナス1' : 'プラス1'}`}
                      onTap={() => onAdjustRate(item.defId, isMinus ? -1 : 1, 0)}
                      className={`tactile-key flex h-10 min-w-[54px] items-center justify-center rounded-[8px] border px-2 text-[11px] font-semibold ${
                        isMinus
                          ? 'border-crimson/60 bg-crimson/15 text-crimson'
                          : 'border-hairline bg-panel-raised text-chalk active:bg-obsidian'
                      }`}
                    >
                      <span className="truncate">
                        {denomLabel}
                        {isMinus ? '−1' : ''}
                      </span>
                    </HapticTapControl>
                    <HapticTapControl
                      vibrateMs={10}
                      ariaLabel={`${item.label} ${numerLabel}${isMinus ? '取消' : 'プラス1'}`}
                      onTap={() =>
                        onAdjustRate(item.defId, isMinus ? -1 : 1, isMinus ? -1 : 1)
                      }
                      className={`flex h-10 min-w-[54px] items-center justify-center rounded-[8px] px-2 text-[11.5px] font-bold ${
                        isMinus
                          ? 'tactile-key border border-crimson/60 bg-crimson/20 text-crimson'
                          : 'tactile-brass bg-brass text-on-brass active:bg-brass-pressed'
                      }`}
                    >
                      <span className="truncate">
                        {isMinus ? '取消' : `${numerLabel}+1`}
                      </span>
                    </HapticTapControl>
                  </div>
                </div>

                {refOpen && item.referenceText && (
                  <div className="border-t border-hairline/70 bg-obsidian/60 px-3 py-1.5 text-[11px] leading-relaxed text-chalk">
                    {item.referenceText}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* 小役・回数カウント（3列コンパクトタイル / 詳細リスト） */}
      {countItems.length > 0 && (
        <section>
          {viewMode === 'tile' ? (
            <div
              className={
                countItems.length <= 2 ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-3 gap-1.5'
              }
            >
              {countItems.map((item) => {
                const iconId = item.icon ?? inferCounterIcon(item.label);
                const rarity = item.rarity ?? inferCounterRarity(item.label);
                const meta = getCounterIconMeta(iconId);
                const isStrong = rarity === 'strong';
                const probText = item.showPerGame
                  ? (formatPerGameProb(item.count, totalGames) ?? '1/—')
                  : '回数のみ';
                const isFlashing = flashState?.id === item.defId;
                const flashClass = isFlashing
                  ? flashState.tone === 'minus'
                    ? 'counter-flash-minus'
                    : 'counter-flash-plus'
                  : '';

                return (
                  <HapticTapControl
                    key={item.defId}
                    vibrateMs={10}
                    ariaLabel={`${item.label} ${isMinus ? 'マイナス1' : 'プラス1'}`}
                    onTap={() => onTapCountItem(item.defId)}
                    className={`tactile-key relative flex flex-col justify-between rounded-[11px] border p-2 text-left ${flashClass} ${
                      isMinus
                        ? 'border-crimson/70 bg-crimson/10'
                        : isStrong
                          ? 'border-brass/65 bg-brass/8'
                          : 'border-hairline bg-panel'
                    }`}
                    style={
                      !isMinus
                        ? {
                            borderTopWidth: '2.5px',
                            borderTopColor: isStrong ? 'var(--color-brass)' : meta.color,
                          }
                        : undefined
                    }
                  >
                    <div className="flex items-center justify-between gap-1">
                      <CounterIconBadge icon={iconId} rarity={rarity} size="sm" />
                      <span
                        className={`rounded-[4px] px-1 py-0.2 font-num text-[9.5px] font-bold ${
                          isMinus
                            ? 'bg-crimson/20 text-crimson'
                            : isStrong
                              ? 'bg-brass/20 text-brass'
                              : 'bg-obsidian text-pewter'
                        }`}
                      >
                        {isMinus ? '−1' : '+1'}
                      </span>
                    </div>

                    <div className="mt-1.5 truncate text-[11px] font-semibold text-chalk">
                      {item.label}
                    </div>

                    <div className="mt-1 flex items-baseline justify-between gap-1 font-num">
                      <span className="text-[19px] font-bold leading-none text-chalk">
                        {item.count}
                      </span>
                      <span
                        className="truncate text-[10.5px] font-semibold"
                        style={{
                          color: item.showPerGame
                            ? isStrong
                              ? 'var(--color-brass)'
                              : meta.color
                            : 'var(--color-pewter)',
                        }}
                      >
                        {probText}
                      </span>
                    </div>
                  </HapticTapControl>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2">
              {countItems.map((item) => {
                const iconId = item.icon ?? inferCounterIcon(item.label);
                const rarity = item.rarity ?? inferCounterRarity(item.label);
                const meta = getCounterIconMeta(iconId);
                const isStrong = rarity === 'strong';
                const probText = item.showPerGame
                  ? formatPerGameProb(item.count, totalGames)
                  : null;
                const isFlashing = flashState?.id === item.defId;
                const flashClass = isFlashing
                  ? flashState.tone === 'minus'
                    ? 'counter-flash-minus'
                    : 'counter-flash-plus'
                  : '';

                return (
                  <HapticTapControl
                    key={item.defId}
                    vibrateMs={10}
                    ariaLabel={`${item.label} ${isMinus ? 'マイナス1' : 'プラス1'}`}
                    onTap={() => onTapCountItem(item.defId)}
                    className={`tactile-key flex w-full items-center justify-between gap-2.5 rounded-[10px] border px-3 py-2.5 text-left ${flashClass} ${
                      isMinus
                        ? 'border-crimson/70 bg-crimson/10'
                        : isStrong
                          ? 'border-brass/65 bg-brass/8'
                          : 'border-hairline bg-panel'
                    }`}
                    style={
                      !isMinus
                        ? {
                            borderLeftWidth: '3px',
                            borderLeftColor: isStrong ? 'var(--color-brass)' : meta.color,
                          }
                        : undefined
                    }
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <CounterIconBadge icon={iconId} rarity={rarity} size="md" />
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold text-chalk">
                          {item.label}
                        </div>
                        <div
                          className="font-num text-[11px] font-semibold"
                          style={{
                            color: probText
                              ? isStrong
                                ? 'var(--color-brass)'
                                : meta.color
                              : 'var(--color-pewter)',
                          }}
                        >
                          {probText ?? '回数メモ'}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-baseline gap-1.5 font-num">
                      <span className="text-[26px] font-bold leading-none text-chalk">
                        {item.count}
                      </span>
                      <span
                        className={`text-[11px] font-bold ${
                          isMinus ? 'text-crimson' : 'text-brass'
                        }`}
                      >
                        {isMinus ? '−1' : '+1'}
                      </span>
                    </div>
                  </HapticTapControl>
                );
              })}
            </div>
          )}
        </section>
      )}
    </>
  );
}
