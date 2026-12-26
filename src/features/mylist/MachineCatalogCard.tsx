import { Loader2 } from 'lucide-react';
import { FavoriteStar } from '../../components/FavoriteStar';
import { extractCatalogSpecMetrics } from '../../db/catalogSearch';
import {
  getCatalogCategoryGroup,
  getCatalogCategoryLabel,
  isRecentNewMachine,
  type CatalogMachineEntry,
} from '../../db/presetCatalog';

interface MachineCatalogCardProps {
  entry: CatalogMachineEntry;
  isFavorite: boolean;
  isTogglingFav: boolean;
  onOpenDetail: (entry: CatalogMachineEntry) => void;
  onToggleFavorite: (entry: CatalogMachineEntry) => void;
}

export function MachineCatalogCard({
  entry,
  isFavorite,
  isTogglingFav,
  onOpenDetail,
  onToggleFavorite,
}: MachineCatalogCardProps) {
  const group = getCatalogCategoryGroup(entry.category);
  const metrics = extractCatalogSpecMetrics(entry);

  return (
    <li
      className={`flex flex-col justify-between space-y-2.5 rounded-[11px] border p-3 transition-colors ${
        isFavorite ? 'favorite-machine-card' : 'border-hairline bg-panel'
      }`}
    >
      {/* 上段：★ボタン ＋ 機種名（1行省略）＋ サブ情報＆スペックバッジ */}
      <div className="flex items-start gap-1.5">
        <button
          type="button"
          disabled={isTogglingFav}
          onClick={() => onToggleFavorite(entry)}
          aria-label={
            isFavorite
              ? `${entry.name}（お気に入り登録済み）`
              : `${entry.name}をお気に入りに登録`
          }
          aria-pressed={isFavorite}
          className="hit-44 flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] transition-transform active:scale-90 disabled:opacity-50"
        >
          <FavoriteStar active={isFavorite} size="lg" glow />
        </button>

        <button
          type="button"
          onClick={() => onOpenDetail(entry)}
          className="min-w-0 flex-1 space-y-1.5 text-left"
        >
          <div className="flex items-center gap-1.5">
            <span
              className={`h-4 w-1 shrink-0 rounded-full ${
                group === 'pachinko' ? 'bg-jade' : 'bg-brass'
              }`}
            />
            <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-chalk">
              {entry.name}
            </span>
            {isRecentNewMachine(entry.releaseMonth) && (
              <span className="shrink-0 rounded-[4px] border border-brass/50 bg-brass/15 px-1.5 py-0.5 text-[10px] font-semibold text-brass">
                新台
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 pl-2.5 text-[11px] text-pewter">
            {entry.maker && <span className="truncate">{entry.maker}</span>}
            {entry.maker && <span className="opacity-50">·</span>}
            <span className="shrink-0">{getCatalogCategoryLabel(entry.category)}</span>
            {metrics.coinPriceNum !== null && (
              <span className="rounded-[4px] border border-brass/35 bg-brass/10 px-1.5 py-0.2 font-num text-[10.5px] font-semibold text-brass">
                単価 {metrics.coinPriceNum.toFixed(1)}円
              </span>
            )}
            {metrics.firstHitDenom !== null && (
              <span className="rounded-[4px] border border-hairline bg-obsidian px-1.5 py-0.2 font-num text-[10.5px] text-chalk/85">
                1/{Math.round(metrics.firstHitDenom)}
              </span>
            )}
            {entry.counterDefs.length > 0 && (
              <span className="shrink-0 font-num text-[10.5px] text-pewter">
                判別{entry.counterDefs.length}
              </span>
            )}
          </div>
        </button>
      </div>

      {/* 下段：詳細を見る ＋ お気に入りトグル */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onOpenDetail(entry)}
          className="flex h-9 flex-1 items-center justify-center rounded-[7px] border border-hairline bg-obsidian text-[12px] font-medium text-chalk active:bg-panel-raised"
        >
          詳細・スペックを見る
        </button>
        <button
          type="button"
          disabled={isTogglingFav}
          onClick={() => onToggleFavorite(entry)}
          className={`flex h-9 flex-1 items-center justify-center gap-1 rounded-[7px] text-[12px] font-semibold transition-colors disabled:opacity-50 ${
            isFavorite
              ? 'favorite-machine-chip text-brass'
              : 'bg-brass text-on-brass active:bg-brass-pressed'
          }`}
        >
          {isTogglingFav ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <FavoriteStar
              active={isFavorite}
              size="sm"
              tone={isFavorite ? 'default' : 'on-brass'}
            />
          )}
          <span>{isFavorite ? 'お気に入り済み' : 'お気に入り登録'}</span>
        </button>
      </div>
    </li>
  );
}
