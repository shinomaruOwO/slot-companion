import { lazy, Suspense, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowDownUp,
  Images,
  LayoutGrid,
  Loader2,
  NotebookText,
  RefreshCw,
  Rows3,
  Search,
  X,
} from 'lucide-react';
import { loadRepoSyncConfig } from '../../db/cloudSyncState';
import { db } from '../../db/database';
import type { MediaAssetRecord, SessionRecord } from '../../db/types';
import { resolveSessionMediaKey, updateMediaAssetLabel } from '../../db/repositories/mediaAssets';
import { useMediaAssetUrl } from '../../hooks/useMediaBlobUrl';
import { CompactSelect } from '../../components/CompactSelect';
import { ImageLightboxModal } from '../../components/ImageLightboxModal';
import { PHOTO_LABEL_PRESETS } from '../../components/SessionPhotoGallery';
import { SubPageHeader } from '../../components/SubPageHeader';

const SessionDetailModal = lazy(() =>
  import('../session/SessionDetailModal').then((m) => ({ default: m.SessionDetailModal }))
);

type AlbumViewMode = 'grid' | 'cards';
type AlbumGroupMode = 'month' | 'tag' | 'machine' | 'hall';

interface AlbumTileProps {
  item: MediaAssetRecord;
  session?: SessionRecord;
  onOpen: () => void;
}

function AlbumGridTile({ item, session, onOpen }: AlbumTileProps) {
  const { url, status, retry } = useMediaAssetUrl(item);
  const [imgLoaded, setImgLoaded] = useState(false);
  const label = item.label?.trim() || '実戦写真';
  const shortDate = session?.dateKey ? session.dateKey.slice(5).replace('-', '/') : '';

  return (
    <button
      type="button"
      onClick={status === 'error' ? retry : onOpen}
      aria-label={status === 'error' ? '写真を再取得する' : `${label}${shortDate ? ` (${shortDate})` : ''}`}
      className="group relative aspect-square w-full overflow-hidden rounded-[6px] bg-panel text-left active:opacity-80"
    >
      {url ? (
        <>
          {!imgLoaded && <div aria-hidden="true" className="skeleton-shimmer absolute inset-0" />}
          <img
            src={url}
            alt={label}
            loading="lazy"
            decoding="async"
            onLoad={() => setImgLoaded(true)}
            className={`h-full w-full object-cover ${imgLoaded ? 'img-fade-in opacity-100' : 'opacity-0'}`}
          />
        </>
      ) : status === 'error' ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-1 text-center text-[10px] text-pewter">
          <RefreshCw className="h-4 w-4 text-brass" />
          <span>再試行</span>
        </div>
      ) : (
        <div className="skeleton-shimmer flex h-full w-full items-center justify-center text-pewter">
          <Loader2 className="h-4 w-4 animate-spin text-brass/80" />
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-1 bg-gradient-to-t from-black/70 via-black/25 to-transparent px-1.5 pt-4 pb-1">
        <span className="truncate text-[10px] font-semibold text-white/95 drop-shadow-xs">
          {label}
        </span>
        {shortDate && (
          <span className="shrink-0 font-num text-[9.5px] font-medium text-white/80">
            {shortDate}
          </span>
        )}
      </div>
    </button>
  );
}

interface AlbumCardProps {
  item: MediaAssetRecord;
  session?: SessionRecord;
  onOpen: () => void;
  onOpenSession?: () => void;
}

function AlbumPhotoCard({ item, session, onOpen, onOpenSession }: AlbumCardProps) {
  const { url, status, retry } = useMediaAssetUrl(item);
  const [imgLoaded, setImgLoaded] = useState(false);
  const label = item.label?.trim() || '実戦写真';

  return (
    <div className="group flex flex-col overflow-hidden rounded-[12px] border border-hairline bg-panel text-left transition-colors active:border-brass/60">
      <button
        type="button"
        onClick={status === 'error' ? retry : onOpen}
        className="relative aspect-[4/3] w-full overflow-hidden bg-obsidian"
        aria-label={status === 'error' ? '写真を再取得する' : label}
      >
        {url ? (
          <>
            {!imgLoaded && <div aria-hidden="true" className="skeleton-shimmer absolute inset-0" />}
            <img
              src={url}
              alt={label}
              loading="lazy"
              decoding="async"
              onLoad={() => setImgLoaded(true)}
              className={`h-full w-full object-cover ${imgLoaded ? 'img-fade-in opacity-100' : 'opacity-0'}`}
            />
          </>
        ) : status === 'error' ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-2 text-center text-[11px] text-pewter">
            <RefreshCw className="h-4 w-4 text-brass" />
            <span>取得に失敗・タップで再試行</span>
          </div>
        ) : (
          <div className="skeleton-shimmer flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] text-pewter">
            <Loader2 className="h-4 w-4 animate-spin text-brass/80" />
            <span>{status === 'loading' ? 'GitHubから取得中...' : '未取得'}</span>
          </div>
        )}
        <span className="absolute top-1.5 left-1.5 max-w-[calc(100%-12px)] truncate rounded-[4px] border border-brass/40 bg-obsidian/85 px-1.5 py-0.5 text-[10px] font-bold text-brass backdrop-blur-xs">
          {label}
        </span>
      </button>
      <div className="min-w-0 px-2.5 py-2">
        <div className="truncate text-[12px] font-semibold text-chalk">
          {session?.machineName || '実戦メモ'}
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-1 text-[10.5px] text-pewter">
          <span className="font-num">{session?.dateKey ?? '—'}</span>
          {session?.hallSnapshot?.name && (
            <span className="truncate">{session.hallSnapshot.name}</span>
          )}
        </div>
        {session && onOpenSession && (
          <button
            type="button"
            onClick={onOpenSession}
            className="mt-2 flex h-9 w-full items-center justify-center gap-1 rounded-[8px] border border-brass/40 text-[11.5px] font-semibold text-brass active:bg-brass/18"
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

const GROUP_OPTIONS: { key: AlbumGroupMode; label: string }[] = [
  { key: 'month', label: '月別' },
  { key: 'tag', label: 'タグ別' },
  { key: 'machine', label: '機種別' },
  { key: 'hall', label: '店舗別' },
];

function formatMonthHeading(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return '日付不明';
  return `${y}年${m}月`;
}

/**
 * マイページから開く「思い出ギャラリー（全実戦写真一覧）」
 * iPhone「写真」風の月別3列グリッド・グループ切替・スワイプライトボックスに対応
 */
export function PhotoAlbumSubPage({ onBack, onNotify }: PhotoAlbumSubPageProps) {
  const photos =
    useLiveQuery(
      async () => db.mediaAssets.where('kind').equals('session_photo').toArray(),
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

  const [viewMode, setViewMode] = useState<AlbumViewMode>('grid');
  const [groupMode, setGroupMode] = useState<AlbumGroupMode>('month');
  const [selectedTag, setSelectedTag] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [newestFirst, setNewestFirst] = useState(true);
  const [openSessionId, setOpenSessionId] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const filteredPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = photos.filter((p) => {
      const label = p.label?.trim() || '実戦写真';
      if (selectedTag !== 'all' && label !== selectedTag) return false;
      if (!q) return true;
      const session = sessionByMediaKey.get(p.ownerKey);
      const haystack = [
        label,
        session?.machineName ?? '',
        session?.hallSnapshot?.name ?? '',
        session?.dateKey ?? new Date(p.createdAt).toISOString().slice(0, 10),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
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
  }, [photos, selectedTag, searchQuery, sessionByMediaKey, newestFirst]);

  const indexByPhotoId = useMemo(() => {
    const map = new Map<string, number>();
    filteredPhotos.forEach((p, idx) => {
      map.set(p.id, idx);
    });
    return map;
  }, [filteredPhotos]);

  const photoSections = useMemo(() => {
    const groups = new Map<string, { title: string; items: MediaAssetRecord[] }>();
    for (const p of filteredPhotos) {
      const session = sessionByMediaKey.get(p.ownerKey);
      const dateKey =
        session?.dateKey ?? new Date(p.createdAt).toISOString().slice(0, 10);

      let key = '';
      let title = '';
      if (groupMode === 'month') {
        key = dateKey.slice(0, 7);
        title = formatMonthHeading(key);
      } else if (groupMode === 'tag') {
        key = p.label?.trim() || '実戦写真';
        title = key;
      } else if (groupMode === 'machine') {
        key = session?.machineName?.trim() || '機種未設定';
        title = key;
      } else {
        key = session?.hallSnapshot?.name?.trim() || '店舗未設定';
        title = key;
      }

      const existing = groups.get(key);
      if (existing) {
        existing.items.push(p);
      } else {
        groups.set(key, { title, items: [p] });
      }
    }

    const list = Array.from(groups.values());
    if (groupMode !== 'month') {
      list.sort((a, b) => b.items.length - a.items.length);
    }
    return list;
  }, [filteredPhotos, groupMode, sessionByMediaKey]);

  const openSession = openSessionId
    ? sessions.find((s) => s.id === openSessionId) ?? null
    : null;

  const syncConfig = loadRepoSyncConfig();
  const isPhotoSyncActive = Boolean(
    syncConfig.enabled && syncConfig.syncPhotos && syncConfig.repo.trim() && syncConfig.token.trim()
  );

  const handleUpdateTagFromLightbox = async (item: MediaAssetRecord, nextLabel: string) => {
    await updateMediaAssetLabel(item.id, nextLabel);
    onNotify?.(`タグを「${nextLabel}」に変更しました`);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubPageHeader
        title="思い出ギャラリー"
        subtitle={`全 ${photos.length} 枚（${isPhotoSyncActive ? 'GitHub同期ON' : '端末内保存'}）`}
        onBack={onBack}
        maxWidthClass="max-w-[1040px]"
        rightSlot={
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'grid' ? 'cards' : 'grid'))}
            aria-label={viewMode === 'grid' ? '詳細カード表示に切替' : 'グリッド表示に切替'}
            className="hit-44 inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-panel px-2.5 text-[12px] font-semibold text-chalk shadow-xs active:bg-panel-raised"
          >
            {viewMode === 'grid' ? (
              <>
                <Rows3 className="h-3.5 w-3.5 text-brass" />
                <span>カード</span>
              </>
            ) : (
              <>
                <LayoutGrid className="h-3.5 w-3.5 text-brass" />
                <span>グリッド</span>
              </>
            )}
          </button>
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 pb-24 lg:px-6 lg:pb-8">
        <div className="mx-auto w-full max-w-[1040px] space-y-3">
          {/* 検索 & ソート・タグ絞り込み */}
          <div className="space-y-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-pewter"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setLightboxIndex(null);
                }}
                placeholder="機種名・店舗名・タグ・日付で検索"
                aria-label="思い出写真を検索"
                className="h-10 w-full rounded-[12px] border border-hairline bg-panel pr-9 pl-9 text-[13.5px] text-chalk placeholder:text-pewter/70 focus:border-brass focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setLightboxIndex(null);
                  }}
                  aria-label="検索をクリア"
                  className="hit-44 absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-pewter active:bg-panel-raised"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setNewestFirst((v) => !v);
                  setLightboxIndex(null);
                }}
                className="flex h-9 shrink-0 items-center gap-1.5 rounded-[9px] border border-hairline bg-panel px-3 text-[12px] font-semibold text-chalk active:bg-panel-raised"
              >
                <ArrowDownUp className="h-3.5 w-3.5 text-brass" />
                <span>{newestFirst ? '新しい順' : '古い順'}</span>
              </button>

              {tagCounts.length > 0 && (
                <CompactSelect
                  ariaLabel="写真タグで絞り込み"
                  value={selectedTag}
                  onChange={(val) => {
                    setSelectedTag(val);
                    setLightboxIndex(null);
                  }}
                  options={[
                    { value: 'all', label: `タグ: すべて (${photos.length})` },
                    ...tagCounts.map(([tag, count]) => ({
                      value: tag,
                      label: `${tag} (${count})`,
                    })),
                  ]}
                  className="h-9 min-w-[140px] flex-1 rounded-[9px] border-hairline bg-panel px-3 text-chalk sm:max-w-[240px]"
                  textClassName="text-[12px] font-semibold"
                />
              )}
            </div>

            {/* グループ化チップ */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {GROUP_OPTIONS.map(({ key, label }) => {
                const active = groupMode === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setGroupMode(key)}
                    className={`h-8 shrink-0 rounded-full px-3 text-[12px] font-semibold transition-colors ${
                      active
                        ? 'bg-brass text-on-brass'
                        : 'border border-hairline bg-panel text-pewter active:text-chalk'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredPhotos.length > 0 ? (
            <div className="space-y-5 pt-1">
              {photoSections.map((section) => (
                <section key={section.title} className="space-y-2">
                  <div className="flex items-baseline justify-between px-0.5">
                    <h2 className="text-[13.5px] font-bold tracking-tight text-chalk">
                      {section.title}
                    </h2>
                    <span className="font-num text-[11px] font-medium text-pewter">
                      {section.items.length}枚
                    </span>
                  </div>

                  {viewMode === 'grid' ? (
                    <div className="grid grid-cols-3 gap-1 sm:grid-cols-4 lg:grid-cols-6">
                      {section.items.map((item) => {
                        const flatIdx = indexByPhotoId.get(item.id) ?? 0;
                        return (
                          <AlbumGridTile
                            key={item.id}
                            item={item}
                            session={sessionByMediaKey.get(item.ownerKey)}
                            onOpen={() => setLightboxIndex(flatIdx)}
                          />
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                      {section.items.map((item) => {
                        const flatIdx = indexByPhotoId.get(item.id) ?? 0;
                        const session = sessionByMediaKey.get(item.ownerKey);
                        return (
                          <AlbumPhotoCard
                            key={item.id}
                            item={item}
                            session={session}
                            onOpen={() => setLightboxIndex(flatIdx)}
                            onOpenSession={
                              session ? () => setOpenSessionId(session.id) : undefined
                            }
                          />
                        );
                      })}
                    </div>
                  )}
                </section>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-[14px] border border-dashed border-hairline bg-panel/60 px-4 py-12 text-center">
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
        getSubtitle={(item) => {
          const s = sessionByMediaKey.get(item.ownerKey);
          if (!s) return new Date(item.createdAt).toLocaleDateString('ja-JP');
          return [s.dateKey, s.machineName, s.hallSnapshot?.name].filter(Boolean).join(' · ');
        }}
        onOpenSession={(item) => {
          const s = sessionByMediaKey.get(item.ownerKey);
          if (s) {
            setLightboxIndex(null);
            setOpenSessionId(s.id);
          } else {
            onNotify?.('紐づく実戦記録が見つかりませんでした');
          }
        }}
        onUpdateLabel={handleUpdateTagFromLightbox}
        labelPresets={PHOTO_LABEL_PRESETS}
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
