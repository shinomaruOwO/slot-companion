import { type CanonicalMachineCategory, normalizeMachineCategory } from './catalogCategories';
import { fetchStaticJson } from './fetchStaticJson';
import { readStorageItem, writeStorageItem } from './storage';
import { STORAGE_KEYS } from './storageKeys';

/** ニュース日付（YYYY-MM-DD 等）を「12/25号」形式の短い表記に変換する */
export function formatNewsShortDate(raw: string | null | undefined): string {
  if (!raw) return '新台・解析';
  const match = raw.match(/(\d{1,2})[-./](\d{1,2})$/);
  if (match) {
    return `${Number(match[1])}/${Number(match[2])}号`;
  }
  return raw;
}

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
  try {
    const json = await fetchStaticJson('presets/index.json', {
      bustCache: true,
      cacheMode: 'no-cache',
      errorLabel: 'お知らせ',
    });
    if (!json || typeof json !== 'object' || Array.isArray(json)) return [];
    return sanitizeCatalogAnnouncements((json as Record<string, unknown>).announcements);
  } catch {
    return [];
  }
}

function getLastSeenCatalogAnnouncementId(): string | null {
  return readStorageItem(STORAGE_KEYS.LAST_SEEN_CATALOG_ANNOUNCEMENT_ID);
}

export function markCatalogAnnouncementSeen(id: string): void {
  writeStorageItem(STORAGE_KEYS.LAST_SEEN_CATALOG_ANNOUNCEMENT_ID, id);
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
  try {
    const json = await fetchStaticJson('presets/news.json', {
      bustCache: true,
      cacheMode: 'no-cache',
      errorLabel: 'ニュース',
    });
    if (!json || typeof json !== 'object' || Array.isArray(json)) return [];
    return sanitizeNewsletters((json as Record<string, unknown>).issues);
  } catch {
    return [];
  }
}

function getLastSeenNewsletterId(): string | null {
  return readStorageItem(STORAGE_KEYS.LAST_SEEN_NEWSLETTER_ID);
}

export function markNewsletterSeen(id: string): void {
  writeStorageItem(STORAGE_KEYS.LAST_SEEN_NEWSLETTER_ID, id);
}

export function hasUnreadNewsletter(issues: readonly NewsletterIssue[]): boolean {
  const latest = issues[0];
  if (!latest) return false;
  return getLastSeenNewsletterId() !== latest.id;
}
