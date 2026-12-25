import { fetchStaticJson } from './fetchStaticJson';
import {
  canonicalizeHallName,
  isHallNameSet,
  normalizeCompareKey,
  sanitizeExternalHttpUrl,
} from './normalize';
import type { HallPreset, HallSpecialDayRule, SessionRecord } from './types';

export interface HallInfoUrls {
  dmm?: string;
  minpachi?: string;
  pworld?: string;
  officialX?: string;
}

export interface CatalogHallEntry {
  catalogId: string;
  name: string;
  aliases?: string[];
  prefecture: string;
  area: string;
  station?: string;
  exchangeRateLabel?: string;
  specialDayHints?: string[];
  anniversaryDate?: string; // MM-DD
  infoUrls?: HallInfoUrls;
  verifiedAt?: string;
}

export interface HallCatalogPayload {
  version: number;
  updatedAt: string;
  halls: CatalogHallEntry[];
}

export type HallEventKind = 'coverage' | 'anniversary' | 'open';

export interface HallEventItem {
  id: string;
  dateKey: string;
  prefecture: string;
  area?: string;
  hallCatalogId?: string;
  hallName: string;
  kind: HallEventKind;
  title: string;
  media?: string;
  note?: string;
  sourceUrl?: string;
}

export interface HallEventsPayload {
  updatedAt: string;
  items: HallEventItem[];
}

export interface UnlinkedHallGroup {
  key: string;
  displayName: string;
  hallNames: string[];
  preset: HallPreset | null;
  sessionCount: number;
  latestDateKey: string | null;
}

const VALID_EVENT_KINDS = new Set<HallEventKind>(['coverage', 'anniversary', 'open']);
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

let cachedCatalog: HallCatalogPayload | null = null;
let inflightCatalogFetch: Promise<HallCatalogPayload> | null = null;

let cachedEvents: HallEventsPayload | null = null;
let inflightEventsFetch: Promise<HallEventsPayload> | null = null;

export function getCachedHallCatalog(): HallCatalogPayload | null {
  return cachedCatalog;
}

export function clearHallCatalogCache(): void {
  cachedCatalog = null;
  inflightCatalogFetch = null;
}

export function getCachedHallEvents(): HallEventsPayload | null {
  return cachedEvents;
}

export function clearHallEventsCache(): void {
  cachedEvents = null;
  inflightEventsFetch = null;
}

export function sanitizeHallCatalogPayload(raw: unknown): HallCatalogPayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { version: 1, updatedAt: '', halls: [] };
  }
  const obj = raw as Record<string, unknown>;
  const version = typeof obj.version === 'number' ? obj.version : 1;
  const updatedAt = typeof obj.updatedAt === 'string' ? obj.updatedAt.trim() : '';
  if (!Array.isArray(obj.halls)) {
    return { version, updatedAt, halls: [] };
  }
  const seenIds = new Set<string>();
  const halls: CatalogHallEntry[] = [];
  for (const item of obj.halls) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const h = item as Record<string, unknown>;
    const catalogId = typeof h.catalogId === 'string' ? h.catalogId.trim() : '';
    const name = typeof h.name === 'string' ? h.name.trim() : '';
    const prefecture = typeof h.prefecture === 'string' ? h.prefecture.trim() : '';
    const area = typeof h.area === 'string' ? h.area.trim() : '';
    if (!catalogId || !name || !prefecture || !area || seenIds.has(catalogId)) continue;
    seenIds.add(catalogId);

    const aliases = Array.isArray(h.aliases)
      ? h.aliases
          .filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
          .map((a) => a.trim())
      : undefined;
    const specialDayHints = Array.isArray(h.specialDayHints)
      ? h.specialDayHints
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim())
      : undefined;
    const infoUrlsRaw =
      h.infoUrls && typeof h.infoUrls === 'object' && !Array.isArray(h.infoUrls)
        ? (h.infoUrls as Record<string, unknown>)
        : null;
    const infoUrls: HallInfoUrls | undefined = infoUrlsRaw
      ? {
          ...(typeof infoUrlsRaw.dmm === 'string' && infoUrlsRaw.dmm.trim()
            ? { dmm: infoUrlsRaw.dmm.trim() }
            : {}),
          ...(typeof infoUrlsRaw.minpachi === 'string' && infoUrlsRaw.minpachi.trim()
            ? { minpachi: infoUrlsRaw.minpachi.trim() }
            : {}),
          ...(typeof infoUrlsRaw.pworld === 'string' && infoUrlsRaw.pworld.trim()
            ? { pworld: infoUrlsRaw.pworld.trim() }
            : {}),
          ...(typeof infoUrlsRaw.officialX === 'string' && infoUrlsRaw.officialX.trim()
            ? { officialX: infoUrlsRaw.officialX.trim() }
            : {}),
        }
      : undefined;

    halls.push({
      catalogId,
      name,
      ...(aliases && aliases.length > 0 ? { aliases } : {}),
      prefecture,
      area,
      ...(typeof h.station === 'string' && h.station.trim() ? { station: h.station.trim() } : {}),
      ...(typeof h.exchangeRateLabel === 'string' && h.exchangeRateLabel.trim()
        ? { exchangeRateLabel: h.exchangeRateLabel.trim() }
        : {}),
      ...(specialDayHints && specialDayHints.length > 0 ? { specialDayHints } : {}),
      ...(typeof h.anniversaryDate === 'string' && h.anniversaryDate.trim()
        ? { anniversaryDate: h.anniversaryDate.trim() }
        : {}),
      ...(infoUrls && Object.keys(infoUrls).length > 0 ? { infoUrls } : {}),
      ...(typeof h.verifiedAt === 'string' && h.verifiedAt.trim()
        ? { verifiedAt: h.verifiedAt.trim() }
        : {}),
    });
  }
  return { version, updatedAt, halls };
}

export function sanitizeHallEventsPayload(raw: unknown): HallEventsPayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { updatedAt: '', items: [] };
  }
  const obj = raw as Record<string, unknown>;
  const updatedAt = typeof obj.updatedAt === 'string' ? obj.updatedAt.trim() : '';
  if (!Array.isArray(obj.items)) {
    return { updatedAt, items: [] };
  }
  const seenIds = new Set<string>();
  const items: HallEventItem[] = [];
  for (const entry of obj.items) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const ev = entry as Record<string, unknown>;
    const id = typeof ev.id === 'string' ? ev.id.trim() : '';
    const dateKey = typeof ev.dateKey === 'string' ? ev.dateKey.trim() : '';
    const prefecture = typeof ev.prefecture === 'string' ? ev.prefecture.trim() : '';
    const hallName = typeof ev.hallName === 'string' ? ev.hallName.trim() : '';
    const kind = typeof ev.kind === 'string' ? ev.kind.trim() : '';
    const title = typeof ev.title === 'string' ? ev.title.trim() : '';
    if (!id || seenIds.has(id)) continue;
    if (!DATE_KEY_RE.test(dateKey) || !VALID_EVENT_KINDS.has(kind as HallEventKind)) continue;
    if (!prefecture || !hallName || !title) continue;
    seenIds.add(id);
    items.push({
      id,
      dateKey,
      prefecture,
      ...(typeof ev.area === 'string' && ev.area.trim() ? { area: ev.area.trim() } : {}),
      ...(typeof ev.hallCatalogId === 'string' && ev.hallCatalogId.trim()
        ? { hallCatalogId: ev.hallCatalogId.trim() }
        : {}),
      hallName,
      kind: kind as HallEventKind,
      title,
      ...(typeof ev.media === 'string' && ev.media.trim() ? { media: ev.media.trim() } : {}),
      ...(typeof ev.note === 'string' && ev.note.trim() ? { note: ev.note.trim() } : {}),
      ...(typeof ev.sourceUrl === 'string' && ev.sourceUrl.trim()
        ? { sourceUrl: ev.sourceUrl.trim() }
        : {}),
    });
  }
  return { updatedAt, items };
}

export async function fetchHallCatalog(forceRefresh = false): Promise<HallCatalogPayload> {
  if (!forceRefresh && cachedCatalog) return cachedCatalog;
  if (!forceRefresh && inflightCatalogFetch) return inflightCatalogFetch;

  const task = (async () => {
    const raw = await fetchStaticJson('presets/halls.json', {
      bustCache: forceRefresh,
      errorLabel: '店舗一覧',
    });
    const sanitized = sanitizeHallCatalogPayload(raw);
    cachedCatalog = sanitized;
    return sanitized;
  })();

  inflightCatalogFetch = task;
  try {
    return await task;
  } finally {
    if (inflightCatalogFetch === task) {
      inflightCatalogFetch = null;
    }
  }
}

export async function fetchHallEvents(forceRefresh = false): Promise<HallEventsPayload> {
  if (!forceRefresh && cachedEvents) return cachedEvents;
  if (!forceRefresh && inflightEventsFetch) return inflightEventsFetch;

  const task = (async () => {
    const raw = await fetchStaticJson('presets/hall-events.json', {
      bustCache: forceRefresh,
      errorLabel: '店舗イベント',
    });
    const sanitized = sanitizeHallEventsPayload(raw);
    cachedEvents = sanitized;
    return sanitized;
  })();

  inflightEventsFetch = task;
  try {
    return await task;
  } finally {
    if (inflightEventsFetch === task) {
      inflightEventsFetch = null;
    }
  }
}

/**
 * 店舗名・catalogId からカタログ上の店舗を検索（別名一致にも対応）
 */
export function matchCatalogHall(
  hallName: string,
  catalog: readonly CatalogHallEntry[],
  catalogId?: string
): CatalogHallEntry | null {
  if (catalogId) {
    const byId = catalog.find((c) => c.catalogId === catalogId);
    if (byId) return byId;
  }
  const key = normalizeCompareKey(canonicalizeHallName(hallName));
  if (!key) return null;
  for (const entry of catalog) {
    if (normalizeCompareKey(entry.name) === key) return entry;
    if (entry.aliases?.some((a) => normalizeCompareKey(a) === key)) return entry;
  }
  return null;
}

/**
 * 自由記載で残っている未連携店舗（マイリスト登録済み＋実戦履歴）を抽出する
 * - 空欄・店舗未設定・ノリ打ち精算ダミーは対象外
 */
export function findUnlinkedHalls(
  halls: readonly HallPreset[],
  sessions: readonly SessionRecord[],
  catalog: readonly CatalogHallEntry[]
): UnlinkedHallGroup[] {
  const groups = new Map<string, UnlinkedHallGroup>();

  const ensureGroup = (rawName: string): UnlinkedHallGroup | null => {
    const trimmed = canonicalizeHallName(rawName);
    if (!isHallNameSet(trimmed)) return null;
    const key = normalizeCompareKey(trimmed);
    if (!key) return null;
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        displayName: trimmed,
        hallNames: [trimmed],
        preset: null,
        sessionCount: 0,
        latestDateKey: null,
      };
      groups.set(key, group);
    } else if (!group.hallNames.includes(trimmed)) {
      group.hallNames.push(trimmed);
    }
    return group;
  };

  const presetById = new Map<string, HallPreset>();
  for (const h of halls) {
    presetById.set(h.id, h);
    if (!isHallNameSet(h.name)) continue;
    if (matchCatalogHall(h.name, catalog, h.catalogId)) continue;
    const g = ensureGroup(h.name);
    if (g) {
      g.preset = h;
      g.displayName = h.name;
    }
  }

  for (const s of sessions) {
    if (s.status !== 'completed') continue;
    const rawName = s.hallSnapshot?.name ?? '';
    if (!isHallNameSet(rawName)) continue;
    const linkedPreset = s.hallId ? presetById.get(s.hallId) : undefined;
    if (linkedPreset && matchCatalogHall(linkedPreset.name, catalog, linkedPreset.catalogId)) {
      continue;
    }
    if (matchCatalogHall(rawName, catalog)) continue;
    const g = ensureGroup(linkedPreset?.name ?? rawName);
    if (!g) continue;
    if (linkedPreset && !g.preset) {
      g.preset = linkedPreset;
      g.displayName = linkedPreset.name;
    }
    g.sessionCount += 1;
    if (!g.latestDateKey || s.dateKey > g.latestDateKey) {
      g.latestDateKey = s.dateKey;
    }
  }

  return Array.from(groups.values()).sort((a, b) => {
    if (Boolean(a.preset) !== Boolean(b.preset)) return a.preset ? -1 : 1;
    if (b.sessionCount !== a.sessionCount) return b.sessionCount - a.sessionCount;
    return (b.latestDateKey ?? '').localeCompare(a.latestDateKey ?? '');
  });
}

export function formatHallMigrationMessage(
  fromName: string,
  toName: string,
  res: { updatedSessions: number; presetAction: 'updated' | 'merged' | 'none' }
): string {
  const details: string[] = [];
  if (res.presetAction === 'merged') details.push('既存店舗へ統合');
  else if (res.presetAction === 'updated') details.push('マイリスト更新');
  if (res.updatedSessions > 0) details.push(`実戦 ${res.updatedSessions}件`);
  const suffix = details.length > 0 ? `（${details.join('・')}）` : '';
  return `「${fromName}」を「${toName}」へ変更しました${suffix}`;
}

export function getHallEventKindLabel(kind: HallEventKind): string {
  if (kind === 'anniversary') return '周年';
  if (kind === 'open') return 'オープン';
  return '取材';
}

export function formatHallEventTitle(event: HallEventItem): string {
  const prefix = getHallEventKindLabel(event.kind);
  return event.media ? `${event.media}：${event.title}` : `【${prefix}】${event.title}`;
}

export function isHallRegisteredInMyList(
  hallName: string,
  halls: readonly HallPreset[],
  catalogId?: string
): boolean {
  if (catalogId && halls.some((h) => h.catalogId === catalogId)) {
    return true;
  }
  const key = normalizeCompareKey(canonicalizeHallName(hallName));
  if (!key) return false;
  return halls.some((h) => {
    const hKey = normalizeCompareKey(canonicalizeHallName(h.name));
    return Boolean(hKey) && (hKey === key || hKey.includes(key) || key.includes(hKey));
  });
}

export function findMatchingHallScheduledEvent(
  halls: readonly HallPreset[],
  event: HallEventItem
): { hallId: string; eventId: string } | null {
  const expectedTitleKey = normalizeCompareKey(formatHallEventTitle(event));
  const targetHallKey = normalizeCompareKey(canonicalizeHallName(event.hallName));
  for (const hall of halls) {
    const matchByCatalog = Boolean(event.hallCatalogId && hall.catalogId === event.hallCatalogId);
    const hallKey = normalizeCompareKey(canonicalizeHallName(hall.name));
    const matchByName =
      Boolean(targetHallKey) &&
      Boolean(hallKey) &&
      (hallKey === targetHallKey || hallKey.includes(targetHallKey) || targetHallKey.includes(hallKey));
    if (!matchByCatalog && !matchByName) continue;
    for (const ev of hall.scheduledEvents ?? []) {
      if (ev.dateKey === event.dateKey && normalizeCompareKey(ev.title) === expectedTitleKey) {
        return { hallId: hall.id, eventId: ev.id };
      }
    }
  }
  return null;
}

/**
 * カタログの特定日ヒント文字列（例: "6のつく日", "毎月20日", "ゾロ目"）を特定日ルールへ変換する
 */
export function parseSpecialDayHintsToRules(hints?: readonly string[]): HallSpecialDayRule[] {
  if (!hints || hints.length === 0) return [];
  const rules: HallSpecialDayRule[] = [];
  const seen = new Set<string>();
  const addRule = (rule: HallSpecialDayRule) => {
    const k = JSON.stringify(rule);
    if (!seen.has(k)) {
      seen.add(k);
      rules.push(rule);
    }
  };
  for (const raw of hints) {
    const s = raw.normalize('NFKC').trim();
    const digitMatch = s.match(/^([0-9])のつく日$/);
    if (digitMatch) {
      addRule({ type: 'digit', digit: Number(digitMatch[1]) });
      continue;
    }
    if (/ゾロ目/.test(s)) {
      addRule({ type: 'zorome' });
      continue;
    }
    const monthDayMatch = s.match(/^毎月([0-9]{1,2})日$/);
    if (monthDayMatch) {
      const day = Number(monthDayMatch[1]);
      if (day >= 1 && day <= 31) {
        addRule({ type: 'month_day', day });
      }
    }
  }
  return rules;
}

/**
 * 店舗の外部情報リンク（DMM・P-WORLD・みんパチ・公式X）を生成する
 * 個別URLが未設定の項目は店名ベースの検索URLへフォールバックする
 */
export function buildHallExternalLinks(
  entry: Pick<CatalogHallEntry, 'name' | 'infoUrls'>
): Array<{ label: string; url: string }> {
  const encodedName = encodeURIComponent(entry.name.trim());
  const dmmUrl =
    sanitizeExternalHttpUrl(entry.infoUrls?.dmm) ??
    `https://p-town.dmm.com/shops?keyword=${encodedName}`;
  const pworldUrl =
    sanitizeExternalHttpUrl(entry.infoUrls?.pworld) ??
    `https://www.google.com/search?q=${encodeURIComponent(`site:p-world.co.jp ${entry.name.trim()}`)}`;
  const minpachiUrl =
    sanitizeExternalHttpUrl(entry.infoUrls?.minpachi) ??
    `https://minpachi.com/?s=${encodedName}`;
  const officialXUrl = sanitizeExternalHttpUrl(entry.infoUrls?.officialX);

  const links: Array<{ label: string; url: string }> = [
    { label: 'DMM', url: dmmUrl },
    { label: 'P-WORLD', url: pworldUrl },
    { label: 'みんパチ', url: minpachiUrl },
  ];
  if (officialXUrl) {
    links.push({ label: '公式X', url: officialXUrl });
  }
  return links;
}
