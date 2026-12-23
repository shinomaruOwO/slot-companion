import { normalizeCompareKey } from './normalize';
import { STORAGE_KEYS } from './storageKeys';
import type { HallPreset } from './types';

const FETCH_TIMEOUT_MS = 10000;

export type VisitMediaKind = 'slopachi' | 'sevens';

export interface VisitScheduleItem {
  id: string;
  dateKey: string;
  media: VisitMediaKind;
  performers: string[];
  hallName: string;
  prefecture: string;
  area?: string;
  note?: string;
}

export interface VisitSchedulePayload {
  updatedAt: string;
  items: VisitScheduleItem[];
}

export const PREFECTURE_ORDER: readonly string[] = [
  '北海道',
  '青森県',
  '岩手県',
  '宮城県',
  '秋田県',
  '山形県',
  '福島県',
  '茨城県',
  '栃木県',
  '群馬県',
  '埼玉県',
  '千葉県',
  '東京都',
  '神奈川県',
  '新潟県',
  '富山県',
  '石川県',
  '福井県',
  '山梨県',
  '長野県',
  '岐阜県',
  '静岡県',
  '愛知県',
  '三重県',
  '滋賀県',
  '京都府',
  '大阪府',
  '兵庫県',
  '奈良県',
  '和歌山県',
  '鳥取県',
  '島根県',
  '岡山県',
  '広島県',
  '山口県',
  '徳島県',
  '香川県',
  '愛媛県',
  '高知県',
  '福岡県',
  '佐賀県',
  '長崎県',
  '熊本県',
  '大分県',
  '宮崎県',
  '鹿児島県',
  '沖縄県',
] as const;

const PREFECTURE_INDEX = new Map<string, number>(
  PREFECTURE_ORDER.map((pref, idx) => [pref, idx])
);

const VALID_MEDIA = new Set<VisitMediaKind>(['slopachi', 'sevens']);
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

let cachedSchedule: VisitSchedulePayload | null = null;
let memoryValidated = false;
let inflightFetch: Promise<VisitSchedulePayload> | null = null;

function readCachedVisitScheduleFromStorage(): VisitSchedulePayload | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.VISIT_SCHEDULE_CACHE);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    const sanitized = sanitizeVisitSchedule(parsed);
    return sanitized.items.length > 0 || sanitized.updatedAt.length > 0 ? sanitized : null;
  } catch {
    return null;
  }
}

function writeCachedVisitScheduleToStorage(payload: VisitSchedulePayload): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEYS.VISIT_SCHEDULE_CACHE, JSON.stringify(payload));
  } catch {
    // ストレージ容量超過やプライベートモードでの例外は無視
  }
}

export function getCachedVisitSchedule(): VisitSchedulePayload | null {
  if (cachedSchedule) return cachedSchedule;
  const restored = readCachedVisitScheduleFromStorage();
  if (restored) {
    cachedSchedule = restored;
  }
  return restored;
}

export function clearVisitScheduleCache(): void {
  cachedSchedule = null;
  memoryValidated = false;
  inflightFetch = null;
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEYS.VISIT_SCHEDULE_CACHE);
  } catch {
    // 無視
  }
}

export function sanitizeVisitSchedule(raw: unknown): VisitSchedulePayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { updatedAt: '', items: [] };
  }
  const obj = raw as Record<string, unknown>;
  const updatedAt = typeof obj.updatedAt === 'string' ? obj.updatedAt.trim() : '';
  if (!Array.isArray(obj.items)) {
    return { updatedAt, items: [] };
  }

  const seenIds = new Set<string>();
  const items: VisitScheduleItem[] = [];
  for (const entry of obj.items) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const item = entry as Record<string, unknown>;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    const dateKey = typeof item.dateKey === 'string' ? item.dateKey.trim() : '';
    const rawMedia = typeof item.media === 'string' ? item.media.trim() : '';
    const prefecture = typeof item.prefecture === 'string' ? item.prefecture.trim() : '';
    const hallName = typeof item.hallName === 'string' ? item.hallName.trim() : '';
    const performers = Array.isArray(item.performers)
      ? item.performers
          .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
          .map((p) => p.trim())
      : [];

    if (!id || seenIds.has(id)) continue;
    if (!DATE_KEY_RE.test(dateKey)) continue;
    if (!VALID_MEDIA.has(rawMedia as VisitMediaKind)) continue;
    if (performers.length === 0 || !prefecture) continue;

    const area = typeof item.area === 'string' && item.area.trim() ? item.area.trim() : undefined;
    const note = typeof item.note === 'string' && item.note.trim() ? item.note.trim() : undefined;

    seenIds.add(id);
    items.push({
      id,
      dateKey,
      media: rawMedia as VisitMediaKind,
      performers,
      hallName,
      prefecture,
      ...(area ? { area } : {}),
      ...(note ? { note } : {}),
    });
  }

  items.sort(
    (a, b) =>
      a.dateKey.localeCompare(b.dateKey) ||
      (PREFECTURE_INDEX.get(a.prefecture) ?? 999) - (PREFECTURE_INDEX.get(b.prefecture) ?? 999) ||
      a.media.localeCompare(b.media) ||
      a.id.localeCompare(b.id)
  );

  return { updatedAt, items };
}

export async function fetchVisitSchedule(forceReload = false): Promise<VisitSchedulePayload> {
  if (!forceReload && cachedSchedule && memoryValidated) {
    return cachedSchedule;
  }
  if (!forceReload && inflightFetch) {
    return inflightFetch;
  }

  const base =
    typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const url = forceReload
    ? `${normalizedBase}presets/visits.json?t=${Date.now()}`
    : `${normalizedBase}presets/visits.json`;

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  const request = (async () => {
    try {
      const res = await fetch(url, {
        cache: forceReload ? 'no-cache' : 'default',
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`来店スケジュールの読み込みに失敗しました（HTTP ${res.status}）`);
      }
      const json: unknown = await res.json();
      const payload = sanitizeVisitSchedule(json);
      cachedSchedule = payload;
      memoryValidated = true;
      writeCachedVisitScheduleToStorage(payload);
      return payload;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('来店スケジュールの読み込みがタイムアウトしました');
      }
      throw err instanceof Error ? err : new Error('来店スケジュールの読み込みに失敗しました');
    } finally {
      globalThis.clearTimeout(timer);
    }
  })();

  if (!forceReload) {
    inflightFetch = request;
  }

  try {
    return await request;
  } finally {
    if (inflightFetch === request) {
      inflightFetch = null;
    }
  }
}

export function extractVisitPrefectures(items: readonly VisitScheduleItem[]): string[] {
  const set = new Set<string>();
  for (const item of items) {
    if (item.prefecture) set.add(item.prefecture);
  }
  return Array.from(set).sort((a, b) => {
    const ia = PREFECTURE_INDEX.get(a) ?? 999;
    const ib = PREFECTURE_INDEX.get(b) ?? 999;
    if (ia !== ib) return ia - ib;
    return a.localeCompare(b, 'ja');
  });
}

export function groupVisitsByDateForMonth(
  items: readonly VisitScheduleItem[],
  year: number,
  monthIndex: number,
  options?: {
    media?: 'all' | VisitMediaKind;
    prefecture?: string;
    minDateKey?: string;
  }
): Array<{ dateKey: string; items: VisitScheduleItem[] }> {
  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`;
  const media = options?.media ?? 'all';
  const prefecture = options?.prefecture ?? 'all';
  const minDateKey = options?.minDateKey;

  const grouped = new Map<string, VisitScheduleItem[]>();
  for (const item of items) {
    if (!item.dateKey.startsWith(monthPrefix)) continue;
    if (minDateKey && item.dateKey < minDateKey) continue;
    if (media !== 'all' && item.media !== media) continue;
    if (prefecture !== 'all' && item.prefecture !== prefecture) continue;
    const bucket = grouped.get(item.dateKey);
    if (bucket) bucket.push(item);
    else grouped.set(item.dateKey, [item]);
  }

  return Array.from(grouped.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([dateKey, list]) => ({ dateKey, items: list }));
}

export function formatVisitEventTitle(
  item: Pick<VisitScheduleItem, 'media' | 'performers'>
): string {
  const label = item.media === 'slopachi' ? 'スロパチステーション来店' : 'セブンズTV来店';
  const performers = item.performers.map((p) => p.trim()).filter(Boolean);
  return performers.length > 0 ? `${label}（${performers.join('・')}）` : label;
}

export function resolveVisitTargetHallName(
  visit: Pick<VisitScheduleItem, 'hallName' | 'prefecture' | 'area'>
): string {
  const direct = visit.hallName.trim();
  if (direct) return direct;
  return `${visit.prefecture}${visit.area ?? ''}`.trim();
}

export function findMatchingScheduledEvent(
  halls: readonly HallPreset[],
  visit: VisitScheduleItem
): { hallId: string; eventId: string } | null {
  const expectedTitleKey = normalizeCompareKey(formatVisitEventTitle(visit));
  const targetHallKey = normalizeCompareKey(resolveVisitTargetHallName(visit));

  // 優先1: 店舗名キー・日付・タイトルキーの完全一致
  if (targetHallKey) {
    for (const hall of halls) {
      if (normalizeCompareKey(hall.name) !== targetHallKey) continue;
      for (const ev of hall.scheduledEvents ?? []) {
        if (ev.dateKey === visit.dateKey && normalizeCompareKey(ev.title) === expectedTitleKey) {
          return { hallId: hall.id, eventId: ev.id };
        }
      }
    }
  }

  // 優先2: 店舗名の相互包含一致（または店舗名キーが空）かつ日付・タイトルキー一致
  for (const hall of halls) {
    const hallKey = normalizeCompareKey(hall.name);
    const nameMatches =
      !targetHallKey ||
      (Boolean(hallKey) &&
        (hallKey.includes(targetHallKey) || targetHallKey.includes(hallKey)));
    if (!nameMatches) continue;
    for (const ev of hall.scheduledEvents ?? []) {
      if (ev.dateKey === visit.dateKey && normalizeCompareKey(ev.title) === expectedTitleKey) {
        return { hallId: hall.id, eventId: ev.id };
      }
    }
  }

  return null;
}
