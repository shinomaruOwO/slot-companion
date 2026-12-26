import type { MediaAssetRecord, SessionRecord } from '../../db/types';

export type AlbumGroupMode = 'month' | 'tag' | 'machine' | 'hall';

export interface AlbumPhotoSection {
  title: string;
  items: MediaAssetRecord[];
}

export function formatMonthHeading(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return '日付不明';
  return `${y}年${m}月`;
}

function resolvePhotoDateKey(
  photo: MediaAssetRecord,
  sessionByMediaKey: ReadonlyMap<string, SessionRecord>
): string {
  return (
    sessionByMediaKey.get(photo.ownerKey)?.dateKey ??
    new Date(photo.createdAt).toISOString().slice(0, 10)
  );
}

/**
 * 思い出ギャラリーの写真絞り込み＆日付順ソート（純粋関数）
 * newestFirst: true なら新しい日付・新しい作成時刻が先頭、false なら古い順
 */
export function filterAndSortAlbumPhotos(
  photos: readonly MediaAssetRecord[],
  sessionByMediaKey: ReadonlyMap<string, SessionRecord>,
  options: {
    selectedTag: string;
    searchQuery: string;
    newestFirst: boolean;
  }
): MediaAssetRecord[] {
  const q = options.searchQuery.trim().toLowerCase();
  const base = photos.filter((p) => {
    const label = p.label?.trim() || '実戦写真';
    if (options.selectedTag !== 'all' && label !== options.selectedTag) return false;
    if (!q) return true;
    const session = sessionByMediaKey.get(p.ownerKey);
    const haystack = [
      label,
      session?.machineName ?? '',
      session?.hallSnapshot?.name ?? '',
      resolvePhotoDateKey(p, sessionByMediaKey),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  const dir = options.newestFirst ? -1 : 1;
  return [...base].sort((a, b) => {
    const ka = resolvePhotoDateKey(a, sessionByMediaKey);
    const kb = resolvePhotoDateKey(b, sessionByMediaKey);
    if (ka !== kb) return ka.localeCompare(kb) * dir;
    if (a.createdAt !== b.createdAt) return (a.createdAt - b.createdAt) * dir;
    return (a.sortOrder - b.sortOrder) * dir;
  });
}

export function groupAlbumPhotos(
  filteredPhotos: readonly MediaAssetRecord[],
  sessionByMediaKey: ReadonlyMap<string, SessionRecord>,
  groupMode: AlbumGroupMode
): AlbumPhotoSection[] {
  const groups = new Map<string, AlbumPhotoSection>();
  for (const p of filteredPhotos) {
    const session = sessionByMediaKey.get(p.ownerKey);
    const dateKey = resolvePhotoDateKey(p, sessionByMediaKey);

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
}
