import { lazy, Suspense, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Images, ArrowDownUp, Loader2, NotebookText, RefreshCw } from 'lucide-react';
import { loadRepoSyncConfig } from '../../db/cloudSyncState';
import { db } from '../../db/database';
import type { MediaAssetRecord, SessionRecord } from '../../db/types';
import { resolveSessionMediaKey } from '../../db/repositories/mediaAssets';
import { useMediaAssetUrl } from '../../hooks/useMediaBlobUrl';
import { ImageLightboxModal } from '../../components/ImageLightboxModal';
import { SubPageHeader } from '../../components/SubPageHeader';

const SessionDetailModal = lazy(() =>
  import('../session/SessionDetailModal').then((m) => ({ default: m.SessionDetailModal }))
);

interface AlbumCardProps {
  item: MediaAssetRecord;
  session?: SessionRecord;
  onOpen: () => void;
  onOpenSession?: () => void;
}

function AlbumPhotoCard({ item, session, onOpen, onOpenSession }: AlbumCardProps) {
  const { url, status, retry } = useMediaAssetUrl(item);
  const label = item.label?.trim() || '実戦写真';

  return (
    <div className="group flex flex-col overflow-hidden rounded-[9px] border border-hairline bg-panel text-left transition-colors active:border-brass/60">
      <button
        type="button"
        onClick={status === 'error' ? retry : onOpen}
        className="relative aspect-[4/3] w-full overflow-hidden bg-obsidian"
        aria-label={status === 'error' ? '写真を再取得する' : label}
      >
        {url ? (
          <img
            src={url}
            alt={label}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : status === 'error' ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-2 text-center text-[11px] text-pewter">
            <RefreshCw className="h-4 w-4 text-brass" />
            <span>取得に失敗・タップで再試行</span>
          </div>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] text-pewter">
            <Loader2 className="h-4 w-4 animate-spin text-brass/80" />
            <span>{status === 'loading' ? 'GitHubから取得中...' : '未取得'}</span>
          </div>
        )}
        <span className="absolute top-1.5 left-1.5 max-w-[calc(100%-12px)] truncate rounded-[4px] border border-brass/40 bg-obsidian/85 px-1.5 py-0.5 text-[10px] font-bold text-brass backdrop-blur-xs">
          {label}
        </span>
      </button>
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
        {session && onOpenSession && (
          <button
            type="button"
            onClick={onOpenSession}
            className="mt-1.5 flex h-9 w-full items-center justify-center gap-1 rounded-[7px] border border-brass/40 text-[11.5px] font-semibold text-brass active:bg-brass/18"
          >
            <NotebookText className="h-3 w-3" />
            当時の実戦を見る
          </button>
        )}
      </div>
    </div>
  );
}

interface PhotoAlbumSubPageProps {
  onBack: () => void;
  onNotify?: (text: string, tone?: 'neutral' | 'error') => void;
}

/**
 * マイリスト右上アイコンから開く「思い出ギャラリー（全実戦写真一覧）」
 * タグ絞り込みと全画面スワイプ閲覧に対応（端末内ローカル保存のみ）。
 */
export function PhotoAlbumSubPage({ onBack, onNotify }: PhotoAlbumSubPageProps) {
  const photos =
    useLiveQuery(
      async () => {
        const list = await db.mediaAssets.where('kind').equals('session_photo').toArray();
        return list;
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
  const [newestFirst, setNewestFirst] = useState(true);
  const [openSessionId, setOpenSessionId] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const filteredPhotos = useMemo(() => {
    const base =
      selectedTag === 'all'
        ? photos
        : photos.filter((p) => (p.label?.trim() || '実戦写真') === selectedTag);
    const dayKey = (p: MediaAssetRecord) =>
      sessionByMediaKey.get(p.ownerKey)?.dateKey ??
      new Date(p.createdAt).toISOString().slice(0, 10);
    const dir = newestFirst ? -1 : 1;
    return [...base].sort((a, b) => {
      const ka = dayKey(a);
      const kb = dayKey(b);
      if (ka !== kb) return ka < kb ? dir : -dir;
      return (a.createdAt - b.createdAt) * dir;
    });
  }, [photos, selectedTag, sessionByMediaKey, newestFirst]);

  const openSession = openSessionId
    ? sessions.find((s) => s.id === openSessionId) ?? null
    : null;

  const syncConfig = loadRepoSyncConfig();
  const isPhotoSyncActive = Boolean(
    syncConfig.enabled && syncConfig.syncPhotos && syncConfig.repo.trim() && syncConfig.token.trim()
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubPageHeader
        title="思い出ギャラリー"
        subtitle={`全 ${photos.length} 枚（${isPhotoSyncActive ? 'GitHub同期ON' : '端末内保存'}）`}
        onBack={onBack}
      />

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 pb-24 lg:px-6 lg:pb-8">
        <div className="mx-auto w-full max-w-[1040px] space-y-3">
          <button
            type="button"
            onClick={() => {
              setNewestFirst((v) => !v);
              setLightboxIndex(null);
            }}
            className="flex h-8 items-center gap-1 rounded-full border border-hairline bg-panel px-3 text-[11.5px] font-semibold text-chalk"
          >
            <ArrowDownUp className="h-3.5 w-3.5" />
            日付順：{newestFirst ? '新しい順' : '古い順'}
          </button>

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
                  onOpenSession={() => {
                    const s = sessionByMediaKey.get(item.ownerKey);
                    if (s) setOpenSessionId(s.id);
                  }}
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

      {openSession && (
        <Suspense fallback={null}>
          <SessionDetailModal
            session={openSession}
            onClose={() => setOpenSessionId(null)}
            onNotify={onNotify ?? (() => {})}
          />
        </Suspense>
      )}
    </div>
  );
}
