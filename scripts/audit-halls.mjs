import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const HALLS_DIR = join(ROOT, 'data', 'halls');
const VISITS_PATH = join(ROOT, 'data', 'visits.json');
const HALL_EVENTS_PATH = join(ROOT, 'data', 'hall-events.json');
const TARGET_PREFECTURES = new Set(['東京都', '神奈川県', '埼玉県']);
const STALE_DAYS = 90;

function normalizeKey(name) {
  return String(name || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s　・･:：.．\-－〜~()（）【】『』「」☆★!！?？/／]/g, '');
}

function main() {
  const metaPath = join(HALLS_DIR, 'meta.json');
  if (!existsSync(metaPath)) {
    console.error('[halls:audit] data/halls/meta.json が見つかりません');
    process.exit(1);
  }

  const meta = JSON.parse(readFileSync(metaPath, 'utf-8'));
  const allHalls = [];
  const prefCounts = new Map();
  const idSet = new Set();
  const nameSet = new Set();
  const knownKeys = new Set();
  const missingFields = [];
  const duplicates = [];
  const staleHalls = [];

  const nowMs = Date.now();
  const staleThresholdMs = STALE_DAYS * 24 * 60 * 60 * 1000;

  for (const filename of meta.files ?? []) {
    const filePath = join(HALLS_DIR, filename);
    if (!existsSync(filePath)) {
      console.error(`[halls:audit] ファイルが見つかりません: ${filename}`);
      process.exit(1);
    }
    const entries = JSON.parse(readFileSync(filePath, 'utf-8'));
    for (const h of entries) {
      allHalls.push(h);
      prefCounts.set(h.prefecture, (prefCounts.get(h.prefecture) ?? 0) + 1);

      if (!h.catalogId || !h.name || !h.prefecture || !h.area || !h.verifiedAt) {
        missingFields.push(`${filename}: ${h.catalogId ?? h.name ?? 'unknown'}`);
      }
      if (idSet.has(h.catalogId)) {
        duplicates.push(`重複ID: ${h.catalogId}`);
      }
      const prefNameKey = `${h.prefecture}:${h.name}`;
      if (nameSet.has(prefNameKey)) {
        duplicates.push(`重複店舗名: ${h.prefecture} ${h.name}`);
      }
      idSet.add(h.catalogId);
      nameSet.add(prefNameKey);
      knownKeys.add(normalizeKey(h.name));
      for (const alias of h.aliases ?? []) {
        knownKeys.add(normalizeKey(alias));
      }

      if (h.verifiedAt) {
        const ts = Date.parse(`${h.verifiedAt}T00:00:00Z`);
        if (!Number.isFinite(ts) || nowMs - ts > staleThresholdMs) {
          staleHalls.push(`${h.prefecture} ${h.name} (verifiedAt: ${h.verifiedAt})`);
        }
      }
    }
  }

  console.log('=== 店舗カタログ監査レポート (data/halls) ===');
  console.log(`総掲載店舗数: ${allHalls.length}店舗 (updatedAt: ${meta.updatedAt})`);
  for (const [pref, count] of prefCounts.entries()) {
    console.log(`  - ${pref}: ${count}店舗`);
  }

  if (missingFields.length > 0) {
    console.log(`\n[要確認] 必須項目欠落 (${missingFields.length}件):`);
    for (const msg of missingFields) console.log(`  * ${msg}`);
  } else {
    console.log('\n[OK] 必須項目欠落: 0件');
  }

  if (duplicates.length > 0) {
    console.log(`\n[エラー] 重複定義 (${duplicates.length}件):`);
    for (const msg of duplicates) console.log(`  * ${msg}`);
  } else {
    console.log('[OK] 重複定義: 0件');
  }

  if (staleHalls.length > 0) {
    console.log(`\n[注意] 確認日から${STALE_DAYS}日以上経過 (${staleHalls.length}件):`);
    for (const msg of staleHalls) console.log(`  * ${msg}`);
  } else {
    console.log(`[OK] 確認日から${STALE_DAYS}日以上経過の店舗: 0件`);
  }

  // data/visits.json の関東3都県における未掲載店舗候補
  if (existsSync(VISITS_PATH)) {
    const visits = JSON.parse(readFileSync(VISITS_PATH, 'utf-8'));
    const uncatalogedVisits = [];
    const seenUncataloged = new Set();
    for (const item of visits.items ?? []) {
      if (!TARGET_PREFECTURES.has(item.prefecture)) continue;
      const hallName = (item.hallName || '').trim();
      if (!hallName) continue;
      const key = normalizeKey(hallName);
      if (!knownKeys.has(key) && !seenUncataloged.has(`${item.prefecture}:${key}`)) {
        seenUncataloged.add(`${item.prefecture}:${key}`);
        uncatalogedVisits.push(`${item.prefecture} ${hallName}${item.area ? ` (${item.area})` : ''}`);
      }
    }
    if (uncatalogedVisits.length > 0) {
      console.log(`\n[候補] data/visits.json に登場する未掲載の関東店舗 (${uncatalogedVisits.length}件):`);
      for (const msg of uncatalogedVisits) console.log(`  * ${msg}`);
    } else {
      console.log('\n[OK] data/visits.json の関東3都県店舗はすべてカタログ掲載済みです');
    }
  }

  // data/hall-events.json の件数確認＆未掲載の関東店舗候補
  if (existsSync(HALL_EVENTS_PATH)) {
    const events = JSON.parse(readFileSync(HALL_EVENTS_PATH, 'utf-8'));
    console.log(
      `\n店舗イベント (data/hall-events.json): ${(events.items ?? []).length}件 (updatedAt: ${events.updatedAt})`
    );
    const uncatalogedEvents = [];
    const seenEventHalls = new Set();
    for (const item of events.items ?? []) {
      if (!TARGET_PREFECTURES.has(item.prefecture)) continue;
      const hallName = (item.hallName || '').trim();
      if (!hallName) continue;
      const key = normalizeKey(hallName);
      if (
        !idSet.has(item.hallCatalogId) &&
        !knownKeys.has(key) &&
        !seenEventHalls.has(`${item.prefecture}:${key}`)
      ) {
        seenEventHalls.add(`${item.prefecture}:${key}`);
        uncatalogedEvents.push(
          `${item.prefecture} ${hallName}${item.area ? ` (${item.area})` : ''}`
        );
      }
    }
    if (uncatalogedEvents.length > 0) {
      console.log(
        `[候補] data/hall-events.json に登場する未掲載の関東店舗 (${uncatalogedEvents.length}件):`
      );
      for (const msg of uncatalogedEvents) console.log(`  * ${msg}`);
    } else {
      console.log('[OK] data/hall-events.json の関東3都県店舗はすべてカタログ掲載済みです');
    }
  }

  if (missingFields.length > 0 || duplicates.length > 0) {
    process.exit(1);
  }
}

main();
