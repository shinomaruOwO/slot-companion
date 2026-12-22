import { type CanonicalMachineCategory, normalizeMachineCategory } from './catalogCategories';
import { STORAGE_KEYS } from './storageKeys';

const FETCH_TIMEOUT_MS = 10000;

export interface CatalogAnnouncementMachine {
  catalogId: string;
  name: string;
  category: CanonicalMachineCategory;
  maker?: string;
  releaseMonth?: string;
}

export interface CatalogAnnouncement {
  id: string;
  date: string;
  addedCount: number;
  machines: CatalogAnnouncementMachine[];
}

export type NewsletterCategory = 'new_machine' | 'analysis' | 'topic';

export interface NewsletterItem {
  headline: string;
  detail: string;
  catalogId?: string;
  /** 記事本文の追加段落（任意） */
  paragraphs?: string[];
  /** 記事内の表（任意） */
  table?: NewsletterTable;
  /** 元記事などの参照リンク（任意・http/https のみ） */
  sourceUrl?: string;
  sourceLabel?: string;
}

export interface NewsletterTable {
  caption?: string;
  headers: string[];
  rows: string[][];
}

export interface NewsletterSection {
  category: NewsletterCategory;
  title: string;
  items: NewsletterItem[];
}

export interface NewsletterIssue {
  id: string;
  date: string;
  title: string;
  summary: string;
  sections: NewsletterSection[];
}

export function sanitizeCatalogAnnouncements(raw: unknown): CatalogAnnouncement[] {
  if (!Array.isArray(raw)) return [];
  const list: CatalogAnnouncement[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const date = typeof obj.date === 'string' ? obj.date.trim() : '';
    if (!id || !date) continue;

    const machines: CatalogAnnouncementMachine[] = [];
    if (Array.isArray(obj.machines)) {
      for (const m of obj.machines) {
        if (!m || typeof m !== 'object' || Array.isArray(m)) continue;
        const mo = m as Record<string, unknown>;
        const name = typeof mo.name === 'string' ? mo.name.trim() : '';
        if (!name) continue;
        machines.push({
          catalogId: typeof mo.catalogId === 'string' ? mo.catalogId.trim() : '',
          name,
          category: normalizeMachineCategory(typeof mo.category === 'string' ? mo.category : ''),
          ...(typeof mo.maker === 'string' && mo.maker.trim() ? { maker: mo.maker.trim() } : {}),
          ...(typeof mo.releaseMonth === 'string' && mo.releaseMonth.trim()
            ? { releaseMonth: mo.releaseMonth.trim() }
            : {}),
        });
      }
    }

    const addedCount =
      typeof obj.addedCount === 'number' && obj.addedCount > 0 ? obj.addedCount : machines.length;
    if (addedCount <= 0) continue;

    list.push({ id, date, addedCount, machines });
  }
  return list;
}

export async function fetchCatalogAnnouncements(): Promise<CatalogAnnouncement[]> {
  const base =
    typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const url = `${normalizedBase}presets/index.json?t=${Date.now()}`;

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      cache: 'no-cache',
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const json: unknown = await res.json();
    if (!json || typeof json !== 'object' || Array.isArray(json)) return [];
    return sanitizeCatalogAnnouncements((json as Record<string, unknown>).announcements);
  } catch {
    return [];
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export function getLastSeenCatalogAnnouncementId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.LAST_SEEN_CATALOG_ANNOUNCEMENT_ID);
  } catch {
    return null;
  }
}

export function markCatalogAnnouncementSeen(id: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.LAST_SEEN_CATALOG_ANNOUNCEMENT_ID, id);
  } catch {
    // 無視
  }
}

export function hasUnreadCatalogAnnouncement(announcements: readonly CatalogAnnouncement[]): boolean {
  const latest = announcements[0];
  if (!latest) return false;
  return getLastSeenCatalogAnnouncementId() !== latest.id;
}

export function sanitizeNewsletters(raw: unknown): NewsletterIssue[] {
  if (!Array.isArray(raw)) return [];
  const validCategories = new Set<NewsletterCategory>(['new_machine', 'analysis', 'topic']);
  const issues: NewsletterIssue[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const date = typeof obj.date === 'string' ? obj.date.trim() : '';
    const title = typeof obj.title === 'string' ? obj.title.trim() : '';
    const summary = typeof obj.summary === 'string' ? obj.summary.trim() : '';
    if (!id || !date || !title) continue;

    const sections: NewsletterSection[] = [];
    if (Array.isArray(obj.sections)) {
      for (const sec of obj.sections) {
        if (!sec || typeof sec !== 'object' || Array.isArray(sec)) continue;
        const so = sec as Record<string, unknown>;
        const secTitle = typeof so.title === 'string' ? so.title.trim() : '';
        const rawCat = typeof so.category === 'string' ? so.category.trim() : 'topic';
        const category = validCategories.has(rawCat as NewsletterCategory)
          ? (rawCat as NewsletterCategory)
          : 'topic';
        if (!secTitle || !Array.isArray(so.items)) continue;
        const items: NewsletterItem[] = [];
        for (const it of so.items) {
          if (!it || typeof it !== 'object' || Array.isArray(it)) continue;
          const io = it as Record<string, unknown>;
          const headline = typeof io.headline === 'string' ? io.headline.trim() : '';
          const detail = typeof io.detail === 'string' ? io.detail.trim() : '';
          if (!headline || !detail) continue;
          const catalogId =
            typeof io.catalogId === 'string' && io.catalogId.trim()
              ? io.catalogId.trim()
              : undefined;
          const paragraphs = Array.isArray(io.paragraphs)
            ? io.paragraphs
                .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
                .map((p) => p.trim())
            : [];
          let table: NewsletterTable | undefined;
          if (io.table && typeof io.table === 'object' && !Array.isArray(io.table)) {
            const t = io.table as Record<string, unknown>;
            const headers = Array.isArray(t.headers)
              ? t.headers.filter((h): h is string => typeof h === 'string')
              : [];
            const rows = Array.isArray(t.rows)
              ? t.rows
                  .filter((r): r is unknown[] => Array.isArray(r))
                  .map((r) => r.map((c) => (typeof c === 'string' ? c : String(c ?? ''))))
              : [];
            if (headers.length > 0 && rows.length > 0) {
              const caption =
                typeof t.caption === 'string' && t.caption.trim() ? t.caption.trim() : undefined;
              table = { headers, rows, ...(caption ? { caption } : {}) };
            }
          }
          const sourceUrl =
            typeof io.sourceUrl === 'string' && /^https?:\/\//i.test(io.sourceUrl.trim())
              ? io.sourceUrl.trim()
              : undefined;
          const sourceLabel =
            typeof io.sourceLabel === 'string' && io.sourceLabel.trim()
              ? io.sourceLabel.trim()
              : undefined;
          items.push({
            headline,
            detail,
            ...(catalogId ? { catalogId } : {}),
            ...(paragraphs.length > 0 ? { paragraphs } : {}),
            ...(table ? { table } : {}),
            ...(sourceUrl ? { sourceUrl, ...(sourceLabel ? { sourceLabel } : {}) } : {}),
          });
        }
        if (items.length > 0) {
          sections.push({ category, title: secTitle, items });
        }
      }
    }
    issues.push({ id, date, title, summary, sections });
  }
  return issues;
}

export async function fetchNewsletters(): Promise<NewsletterIssue[]> {
  const base =
    typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const url = `${normalizedBase}presets/news.json?t=${Date.now()}`;

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      cache: 'no-cache',
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const json: unknown = await res.json();
    if (!json || typeof json !== 'object' || Array.isArray(json)) return [];
    return sanitizeNewsletters((json as Record<string, unknown>).issues);
  } catch {
    return [];
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export function getLastSeenNewsletterId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.LAST_SEEN_NEWSLETTER_ID);
  } catch {
    return null;
  }
}

export function markNewsletterSeen(id: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.LAST_SEEN_NEWSLETTER_ID, id);
  } catch {
    // 無視
  }
}

export function hasUnreadNewsletter(issues: readonly NewsletterIssue[]): boolean {
  const latest = issues[0];
  if (!latest) return false;
  return getLastSeenNewsletterId() !== latest.id;
}
