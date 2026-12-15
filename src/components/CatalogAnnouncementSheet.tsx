import { useEffect } from 'react';
import { BottomSheet } from './BottomSheet';
import {
  getCatalogCategoryLabel,
  markCatalogAnnouncementSeen,
  type CatalogAnnouncement,
} from '../db/presetCatalog';

interface CatalogAnnouncementSheetProps {
  open: boolean;
  announcements: readonly CatalogAnnouncement[];
  onClose: () => void;
  onOpenMyList?: () => void;
}

export function CatalogAnnouncementSheet({
  open,
  announcements,
  onClose,
  onOpenMyList,
}: CatalogAnnouncementSheetProps) {
  const latest = announcements[0];

  useEffect(() => {
    if (open && latest) {
      markCatalogAnnouncementSeen(latest.id);
    }
  }, [open, latest]);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="新台追加のお知らせ"
      subtitle={latest ? `最新更新 ${latest.date}（+${latest.addedCount}機種）` : '共通カタログ更新履歴'}
      footer={
        <div className="flex gap-2">
          {onOpenMyList && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMyList();
              }}
              className="flex h-11 flex-1 items-center justify-center rounded-[8px] border border-brass/50 bg-brass/12 text-[13px] font-bold text-brass transition-colors active:bg-brass/20"
            >
              マイリストを開く
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 flex-1 items-center justify-center rounded-[8px] bg-brass text-[13px] font-bold text-on-brass transition-colors active:bg-brass-pressed"
          >
            閉じる
          </button>
        </div>
      }
    >
      <div className="space-y-3 pb-1">
        {announcements.map((ann, idx) => (
          <section
            key={ann.id}
            className={`rounded-[10px] border p-3 ${
              idx === 0
                ? 'border-brass/40 bg-brass/8'
                : 'border-hairline bg-slate/40'
            }`}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {idx === 0 && (
                  <span className="rounded-[4px] bg-brass px-1.5 py-0.5 text-[10px] font-bold text-on-brass">
                    NEW
                  </span>
                )}
                <span className="font-num text-[12px] font-bold text-chalk">{ann.date}</span>
              </div>
              <span className="text-[11px] font-medium text-pewter">
                新台 {ann.addedCount}機種を追加
              </span>
            </div>

            <ul className="space-y-1.5">
              {ann.machines.map((m) => (
                <li
                  key={`${ann.id}-${m.catalogId || m.name}`}
                  className="rounded-[7px] border border-hairline/70 bg-obsidian/70 px-2.5 py-2"
                >
                  <div className="text-[12px] font-semibold text-chalk">{m.name}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-pewter">
                    <span className="text-brass">{getCatalogCategoryLabel(m.category)}</span>
                    {m.maker && <span>{m.maker}</span>}
                    {m.releaseMonth && <span className="font-num">{m.releaseMonth}導入</span>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </BottomSheet>
  );
}
