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

function formatShortReference(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // 括弧内の「数値調査中…」などの未確定注記は削る
  const cleaned = trimmed
    .replace(/[（(][^）)]*調査中[^）)]*[）)]/g, '')
    .replace(/高設定ほど大幅優遇/g, '高設定大幅優遇')
    .replace(/高設定ほど優遇/g, '高設定優遇')
    .replace(/を目安/g, '')
    .trim();
  const parenMatch = cleaned.match(/^([^（(]+)[（(]([^）)]+)[）)]$/);
  if (parenMatch) {
    const head = (parenMatch[1] ?? '').trim();
    const body = (parenMatch[2] ?? '').trim();
    const joined = `${head} · ${body}`;
    return joined.length <= 16 ? joined : body.length <= 14 ? body : head;
  }
  return cleaned;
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
                className="flex items-center justify-between rounded-[14px] bg-brass/12 px-3.5 py-2"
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

      {/* 当選率・発光率カウンター（iOS Inset Grouped 横1行） */}
      {rateItems.length > 0 && (
        <section
          className={`divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)] ${
            isMinus ? 'ring-1 ring-crimson/60' : ''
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
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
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
                      className={`flex h-10 min-w-[54px] items-center justify-center rounded-[10px] px-2.5 text-[11.5px] font-semibold transition-transform active:scale-95 ${
                        isMinus
                          ? 'bg-crimson/15 text-crimson'
                          : 'bg-panel-raised/75 text-chalk'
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
                      className={`flex h-10 min-w-[54px] items-center justify-center rounded-[10px] px-2.5 text-[11.5px] font-bold transition-transform active:scale-95 ${
                        isMinus
                          ? 'bg-crimson/22 text-crimson'
                          : 'bg-brass text-on-brass active:bg-brass-pressed'
                      }`}
                    >
                      <span className="truncate">
                        {isMinus ? '取消' : `${numerLabel}+1`}
                      </span>
                    </HapticTapControl>
                  </div>
                </div>

                {refOpen && item.referenceText && (
                  <div className="bg-obsidian/45 px-3 py-2 text-[11px] leading-relaxed text-pewter">
                    {item.referenceText}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* 小役・回数カウント（1〜4項目は押しやすい2列大型タイル / 5項目以上は3列） */}
      {countItems.length > 0 && (
        <section>
          {viewMode === 'tile' ? (
            <div
              className={`grid gap-2 ${
                countItems.length <= 4 ? 'grid-cols-2' : 'grid-cols-3'
              }`}
            >
              {countItems.map((item) => {
                const iconId = item.icon ?? inferCounterIcon(item.label);
                const rarity = item.rarity ?? inferCounterRarity(item.label);
                const meta = getCounterIconMeta(iconId);
                const isStrong = rarity === 'strong';
                const isCompactThreeCol = countItems.length > 4;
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
                    className={`relative flex flex-col text-left shadow-[var(--ios-card-shadow)] transition-transform active:scale-[0.95] ${
                      isCompactThreeCol
                        ? 'aspect-square justify-between rounded-[16px] p-2.5'
                        : 'min-h-[126px] justify-start rounded-[20px] p-3.5'
                    } ${flashClass} ${
                      isMinus
                        ? 'bg-crimson/12 ring-1 ring-crimson/60'
                        : isStrong
                          ? 'bg-panel ring-1 ring-brass/40'
                          : 'bg-panel'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <CounterIconBadge icon={iconId} rarity={rarity} size={isCompactThreeCol ? 'sm' : 'md'} />
                      <span
                        className={`rounded-full px-1.5 py-0.5 font-num text-[10px] font-bold ${
                          isMinus
                            ? 'bg-crimson/20 text-crimson'
                            : isStrong
                              ? 'bg-brass/16 text-brass'
                              : 'bg-panel-raised/80 text-pewter'
                        }`}
                      >
                        {isMinus ? '−1' : '+1'}
                      </span>
                    </div>

                    <div className={`truncate font-semibold text-chalk ${isCompactThreeCol ? 'text-[11.5px]' : 'mt-2 text-[13.5px]'}`}>
                      {item.label}
                    </div>

                    <div className={`flex items-baseline justify-between gap-1.5 font-num ${isCompactThreeCol ? 'mt-0.5' : 'mt-1.5'}`}>
                      <span className={`font-bold leading-none text-chalk ${isCompactThreeCol ? 'text-[24px]' : 'text-[30px]'}`}>
                        {item.count}
                      </span>
                      <span
                        className={`truncate font-semibold leading-none ${isCompactThreeCol ? 'text-[11px]' : 'text-[13px]'}`}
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

                    {!isCompactThreeCol && item.referenceText && (
                      <div className="mt-auto pt-2 font-sans text-[10.5px] leading-snug text-pewter">
                        {formatShortReference(item.referenceText)}
                      </div>
                    )}
                  </HapticTapControl>
                );
              })}
            </div>
          ) : (
            <div
              className={`divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)] ${
                isMinus ? 'ring-1 ring-crimson/60' : ''
              }`}
            >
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
                    className={`flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition-colors active:bg-panel-raised/60 ${flashClass}`}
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
                      <span className="text-[24px] font-bold leading-none text-chalk">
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
