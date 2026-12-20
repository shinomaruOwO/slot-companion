import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Images } from 'lucide-react';
import { db } from '../../db/database';
import type { MediaAssetRecord, SessionRecord } from '../../db/types';
import { resolveSessionMediaKey } from '../../db/repositories/mediaAssets';
import { useBlobUrl } from '../../hooks/useMediaBlobUrl';
import { ImageLightboxModal } from '../../components/ImageLightboxModal';
import { SubPageHeader } from '../../components/SubPageHeader';

interface AlbumCardProps {
  item: MediaAssetRecord;
  session?: SessionRecord;
  onOpen: () => void;
}

function AlbumPhotoCard({ item, session, onOpen }: AlbumCardProps) {
  const url = useBlobUrl(item.blob);
  const label = item.label?.trim() || '実戦写真';

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex flex-col overflow-hidden rounded-[9px] border border-hairline bg-panel text-left transition-colors active:border-brass/60"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-obsidian">
        {url ? (
          <img
            src={url}
            alt={label}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[11px] text-pewter">
            読込中...
          </div>
        )}
        <span className="absolute top-1.5 left-1.5 max-w-[calc(100%-12px)] truncate rounded-[4px] border border-brass/40 bg-obsidian/85 px-1.5 py-0.5 text-[10px] font-bold text-brass backdrop-blur-xs">
          {label}
        </span>
      </div>
      <div className="min-w-0 px-2 py-1.5">
        <div className="truncate text-[11.5px] font-semibold text-chalk">
          {session?.machineName || '実戦メモ'}
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-pewter">
          <span className="font-num">{session?.dateKey ?? '—'}</span>
          {session?.hallSnapshot?.name && (
            <span className="truncate">{session.hallSnapshot.name}</span>
          )}
        </div>
      </div>
    </button>
  );
}

interface PhotoAlbumSubPageProps {
  onBack: () => void;
}

/**
 * マイリスト右上アイコンから開く「思い出ギャラリー（全実戦写真一覧）」
 * タグ絞り込みと全画面スワイプ閲覧に対応（端末内ローカル保存のみ）。
 */
export function PhotoAlbumSubPage({ onBack }: PhotoAlbumSubPageProps) {
  const photos =
    useLiveQuery(
      async () => {
        const list = await db.mediaAssets.where('kind').equals('session_photo').toArray();
        return list.sort((a, b) => b.createdAt - a.createdAt);
      },
      []
    ) ?? [];

  const sessions = useLiveQuery(() => db.sessions.toArray(), []) ?? [];

  const sessionByMediaKey = useMemo(() => {
    const map = new Map<string, SessionRecord>();
    for (const s of sessions) {
      map.set(resolveSessionMediaKey(s.id), s);
    }
    return map;
  }, [sessions]);

  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of photos) {
      const label = p.label?.trim() || '実戦写真';
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [photos]);

  const [selectedTag, setSelectedTag] = useState<string>('all');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const filteredPhotos = useMemo(() => {
    if (selectedTag === 'all') return photos;
    return photos.filter((p) => (p.label?.trim() || '実戦写真') === selectedTag);
  }, [photos, selectedTag]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubPageHeader
        title="思い出ギャラリー"
        subtitle={`全 ${photos.length} 枚（端末内保存）`}
        onBack={onBack}
      />

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 pb-24 lg:px-6 lg:pb-8">
        <div className="mx-auto w-full max-w-[1040px] space-y-3">
          {tagCounts.length > 0 && (
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedTag('all');
                  setLightboxIndex(null);
                }}
                className={`h-8 shrink-0 rounded-full border px-3 text-[11.5px] font-semibold whitespace-nowrap transition-colors ${
                  selectedTag === 'all'
                    ? 'border-brass bg-brass/18 text-brass'
                    : 'border-hairline bg-panel text-pewter active:text-chalk'
                }`}
              >
                すべて <span className="font-num">({photos.length})</span>
              </button>
              {tagCounts.map(([tag, count]) => {
                const active = selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setSelectedTag(tag);
                      setLightboxIndex(null);
                    }}
                    className={`h-8 shrink-0 rounded-full border px-3 text-[11.5px] font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'border-brass bg-brass/18 text-brass'
                        : 'border-hairline bg-panel text-pewter active:text-chalk'
                    }`}
                  >
                    {tag} <span className="font-num">({count})</span>
                  </button>
                );
              })}
            </div>
          )}

          {filteredPhotos.length > 0 ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {filteredPhotos.map((item, idx) => (
                <AlbumPhotoCard
                  key={item.id}
                  item={item}
                  session={sessionByMediaKey.get(item.ownerKey)}
                  onOpen={() => setLightboxIndex(idx)}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-hairline bg-panel/60 px-4 py-12 text-center">
              <Images className="h-8 w-8 text-pewter/70" />
              <div className="mt-2.5 text-[13.5px] font-semibold text-chalk">
                {photos.length === 0 ? 'まだ写真がありません' : '該当する写真がありません'}
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-pewter">
                実戦画面のメモから写真を残すと、ここに思い出として一覧表示されます。
              </p>
            </div>
          )}
        </div>
      </div>

      <ImageLightboxModal
        items={filteredPhotos}
        initialIndex={lightboxIndex ?? 0}
        open={lightboxIndex !== null}
        onClose={() => setLightboxIndex(null)}
      />
    </div>
  );
}
