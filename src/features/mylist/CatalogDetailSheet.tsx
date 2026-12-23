import { Loader2, Pencil, Search } from 'lucide-react';
import { BottomSheet } from '../../components/BottomSheet';
import { FavoriteStar } from '../../components/FavoriteStar';
import { MachineExternalLinks } from '../../components/MachineExternalLinks';
import { MachineQuickSpecCard } from '../../components/MachineQuickSpecCard';
import {
  getCatalogCategoryGroup,
  getCatalogCategoryLabel,
  isRecentNewMachine,
  type CatalogMachineEntry,
} from '../../db/presetCatalog';

interface CatalogDetailSheetProps {
  entry: CatalogMachineEntry | null;
  isFavorite: boolean;
  isTogglingFav: boolean;
  selectedMaker: string;
  onClose: () => void;
  onToggleFavorite: (entry: CatalogMachineEntry) => void;
  onEditFromCatalog: (entry: CatalogMachineEntry) => void;
  onSelectMaker: (maker: string) => void;
}

/**
 * 機種一覧（カタログ）の機種詳細＆スペック確認シート
 */
export function CatalogDetailSheet({
  entry,
  isFavorite,
  isTogglingFav,
  selectedMaker,
  onClose,
  onToggleFavorite,
  onEditFromCatalog,
  onSelectMaker,
}: CatalogDetailSheetProps) {
  const subtitleParts: string[] = [];
  if (entry?.maker) subtitleParts.push(entry.maker);
  if (entry?.releaseMonth) subtitleParts.push(`${entry.releaseMonth.replace('-', '/')} 導入`);

  return (
    <BottomSheet
      open={entry !== null}
      onClose={onClose}
      title={entry?.name ?? ''}
      subtitle={subtitleParts.length > 0 ? subtitleParts.join(' / ') : undefined}
      footer={
        entry ? (
          <div className="flex gap-2">
            <button
              type="button"
              disabled={isTogglingFav}
              onClick={() => onToggleFavorite(entry)}
              aria-pressed={isFavorite}
              className={`flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[8px] text-[13px] font-semibold transition-colors disabled:opacity-50 ${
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
              <span>{isFavorite ? 'お気に入り済み' : 'お気に入りに登録'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditFromCatalog(entry);
              }}
              className="flex h-10 items-center justify-center gap-1 rounded-[8px] border border-hairline bg-obsidian px-3 text-[12.5px] font-medium text-chalk active:bg-panel-raised"
            >
              <Pencil className="h-3.5 w-3.5 text-pewter" />
              <span>項目を編集</span>
            </button>
          </div>
        ) : undefined
      }
    >
      {entry && (
        <div className="space-y-4">
          <MachineExternalLinks machineName={entry.name} infoUrls={entry.infoUrls} />

          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-[4px] border px-2 py-0.5 text-[11px] font-medium ${
                getCatalogCategoryGroup(entry.category) === 'pachinko'
                  ? 'border-jade/35 bg-jade/10 text-jade'
                  : 'border-hairline bg-obsidian text-pewter'
              }`}
            >
              {getCatalogCategoryLabel(entry.category)}
            </span>
            {entry.maker && (
              <button
                type="button"
                onClick={() => {
                  const maker = entry.maker;
                  if (maker) onSelectMaker(maker);
                  onClose();
                }}
                className={`inline-flex h-8 items-center gap-1 rounded-[8px] border px-2.5 text-[11.5px] font-semibold transition-colors ${
                  selectedMaker === entry.maker
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-control-border bg-panel text-chalk active:border-brass'
                }`}
              >
                <Search className="h-3 w-3 text-brass" />
                <span>{entry.maker}</span>
              </button>
            )}
            {isRecentNewMachine(entry.releaseMonth) && (
              <span className="rounded-[4px] border border-brass/50 bg-brass/20 px-2 py-0.5 text-[11px] font-semibold text-brass">
                新台
              </span>
            )}
            {entry.releaseMonth && (
              <span className="rounded-[4px] border border-hairline bg-obsidian px-2 py-0.5 font-num text-[11px] font-medium text-pewter">
                {entry.releaseMonth.replace('-', '/')}
              </span>
            )}
            {(entry.tags ?? [])
              .filter((t) => !(t === '新台' && entry.releaseMonth))
              .map((tag) => (
                <span
                  key={tag}
                  className="rounded-[4px] border border-hairline bg-obsidian px-2 py-0.5 text-[11px] text-pewter"
                >
                  {tag}
                </span>
              ))}
          </div>

          {entry.counterDefs.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[12px] font-semibold text-chalk">
                  小役・判別カウンター項目
                </span>
                <span className="font-num text-[11px] font-medium text-brass">
                  {entry.counterDefs.length}項目
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {entry.counterDefs.map((d) => (
                  <span
                    key={d.id}
                    className="rounded-[6px] border border-hairline bg-obsidian px-2.5 py-1 text-[12px] text-chalk"
                  >
                    {d.label}
                  </span>
                ))}
              </div>
            </div>
          )}

          {entry.quickSpec && (
            <MachineQuickSpecCard
              key={entry.catalogId}
              quickSpec={entry.quickSpec}
              isPachinko={getCatalogCategoryGroup(entry.category) === 'pachinko'}
            />
          )}

          {entry.memo && (
            <div>
              <div className="mb-1.5 text-[12px] font-semibold text-chalk">解析メモ</div>
              <p className="whitespace-pre-wrap rounded-[8px] border border-hairline bg-obsidian p-3 text-[12px] leading-relaxed text-pewter">
                {entry.memo}
              </p>
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
}
