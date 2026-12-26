import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const PRESETS_DIR = join(ROOT, 'data', 'presets');
const OUTPUT_DIR = join(ROOT, 'public', 'presets');

const VALID_CATEGORIES = new Set([
  'smart-at',
  'smart-bt',
  'smart-a-art',
  'juggler',
  'medal-normal',
  'medal-at',
  'pachinko-middle',
  'pachinko-light',
  'pachinko-ama',
]);

function getGroup(category) {
  if (category.startsWith('pachinko-')) return 'pachinko';
  if (category.startsWith('smart-')) return 'smart';
  return 'medal';
}

function main() {
  const metaPath = join(PRESETS_DIR, 'meta.json');
  const meta = JSON.parse(readFileSync(metaPath, 'utf-8'));

  if (!Array.isArray(meta.files) || meta.files.length === 0) {
    throw new Error('data/presets/meta.json に files 配列がありません');
  }

  const allMachines = [];
  const idSet = new Set();
  const nameSet = new Set();

  for (const filename of meta.files) {
    const filePath = join(PRESETS_DIR, filename);
    const items = JSON.parse(readFileSync(filePath, 'utf-8'));
    if (!Array.isArray(items)) {
      throw new Error(`${filename} は配列ではありません`);
    }

    for (const item of items) {
      if (!item.catalogId || !item.name) {
        throw new Error(`${filename} に catalogId または name が欠落した項目があります`);
      }
      if (!VALID_CATEGORIES.has(item.category)) {
        throw new Error(`${filename}: 不正な category "${item.category}" (${item.catalogId})`);
      }
      if (idSet.has(item.catalogId)) {
        throw new Error(`重複する catalogId: ${item.catalogId}`);
      }
      if (nameSet.has(item.name)) {
        throw new Error(`重複する機種名: ${item.name}`);
      }
      if (Array.isArray(item.counterDefs)) {
        for (const def of item.counterDefs) {
          if (typeof def.label === 'string' && /初当り/.test(def.label)) {
            throw new Error(`初当り系カウンターは禁止です (${item.catalogId}: ${def.label})`);
          }
        }
      }
      idSet.add(item.catalogId);
      nameSet.add(item.name);
      allMachines.push(item);
    }
  }

  // 導入月の降順でソート（同月は元の並びを維持）
  allMachines.sort((a, b) => {
    const ma = a.releaseMonth || '0000-00';
    const mb = b.releaseMonth || '0000-00';
    if (ma === mb) return 0;
    return mb.localeCompare(ma);
  });

  mkdirSync(OUTPUT_DIR, { recursive: true });

  // 1. グループ別チャンクJSON（minify）
  const groups = { smart: [], medal: [], pachinko: [] };
  const makerSet = new Set();
  for (const m of allMachines) {
    groups[getGroup(m.category)].push(m);
    if (m.maker) makerSet.add(m.maker);
  }

  for (const [groupKey, list] of Object.entries(groups)) {
    const chunkPayload = {
      version: meta.version,
      updatedAt: meta.updatedAt,
      group: groupKey,
      machines: list,
    };
    writeFileSync(join(OUTPUT_DIR, `${groupKey}.json`), JSON.stringify(chunkPayload), 'utf-8');
  }

  // 2. マニフェスト index.json
  const announcements = Array.isArray(meta.announcements) ? meta.announcements.slice(0, 10) : [];
  const indexPayload = {
    version: meta.version,
    updatedAt: meta.updatedAt,
    totalCount: allMachines.length,
    groups: {
      smart: { file: 'smart.json', count: groups.smart.length },
      medal: { file: 'medal.json', count: groups.medal.length },
      pachinko: { file: 'pachinko.json', count: groups.pachinko.length },
    },
    makers: Array.from(makerSet).sort((a, b) => {
      if (a === 'その他') return 1;
      if (b === 'その他') return -1;
      return a.localeCompare(b, 'ja');
    }),
    announcements,
  };
  writeFileSync(join(OUTPUT_DIR, 'index.json'), JSON.stringify(indexPayload), 'utf-8');

  // 3. 互換用結合ファイル machines.json（minify）
  const fullPayload = {
    version: meta.version,
    updatedAt: meta.updatedAt,
    machines: allMachines,
  };
  writeFileSync(join(OUTPUT_DIR, 'machines.json'), JSON.stringify(fullPayload), 'utf-8');

  const fullKb = (Buffer.byteLength(JSON.stringify(fullPayload), 'utf-8') / 1024).toFixed(1);

  // 4. 週刊パチスロニュースレター（data/news.json が存在する場合）
  const newsSrcPath = join(ROOT, 'data', 'news.json');
  if (existsSync(newsSrcPath)) {
    const newsList = JSON.parse(readFileSync(newsSrcPath, 'utf-8'));
    if (Array.isArray(newsList)) {
      writeFileSync(
        join(OUTPUT_DIR, 'news.json'),
        JSON.stringify({ updatedAt: meta.updatedAt, issues: newsList }),
        'utf-8'
      );
    }
  }

  // 5. 来店スケジュール（data/visits.json が存在する場合）
  const visitsSrcPath = join(ROOT, 'data', 'visits.json');
  let visitsCount = 0;
  if (existsSync(visitsSrcPath)) {
    const rawVisits = JSON.parse(readFileSync(visitsSrcPath, 'utf-8'));
    if (!rawVisits || typeof rawVisits !== 'object' || !Array.isArray(rawVisits.items)) {
      throw new Error('data/visits.json に items 配列がありません');
    }
    const visitIdSet = new Set();
    const validVisitMedia = new Set(['slopachi', 'sevens']);
    const normalizedItems = [];
    for (const item of rawVisits.items) {
      if (!item || typeof item !== 'object') {
        throw new Error('data/visits.json に不正な項目があります');
      }
      const id = typeof item.id === 'string' ? item.id.trim() : '';
      const dateKey = typeof item.dateKey === 'string' ? item.dateKey.trim() : '';
      const media = typeof item.media === 'string' ? item.media.trim() : '';
      const prefecture = typeof item.prefecture === 'string' ? item.prefecture.trim() : '';
      const hallName = typeof item.hallName === 'string' ? item.hallName.trim() : '';
      const performers = Array.isArray(item.performers)
        ? item.performers
            .filter((p) => typeof p === 'string' && p.trim().length > 0)
            .map((p) => p.trim())
        : [];
      if (!id) throw new Error('data/visits.json に id 欠落の項目があります');
      if (visitIdSet.has(id)) throw new Error(`data/visits.json: 重複する id "${id}"`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
        throw new Error(`data/visits.json: 不正な dateKey "${dateKey}" (${id})`);
      }
      if (!validVisitMedia.has(media)) {
        throw new Error(`data/visits.json: 不正な media "${media}" (${id})`);
      }
      if (performers.length === 0) {
        throw new Error(`data/visits.json: performers が空です (${id})`);
      }
      if (!prefecture) {
        throw new Error(`data/visits.json: prefecture が空です (${id})`);
      }
      const area = typeof item.area === 'string' && item.area.trim() ? item.area.trim() : undefined;
      const note = typeof item.note === 'string' && item.note.trim() ? item.note.trim() : undefined;
      visitIdSet.add(id);
      normalizedItems.push({
        id,
        dateKey,
        media,
        performers,
        hallName,
        prefecture,
        ...(area ? { area } : {}),
        ...(note ? { note } : {}),
      });
    }
    normalizedItems.sort(
      (a, b) =>
        a.dateKey.localeCompare(b.dateKey) ||
        a.prefecture.localeCompare(b.prefecture, 'ja') ||
        a.media.localeCompare(b.media) ||
        a.id.localeCompare(b.id)
    );
    const updatedAt =
      typeof rawVisits.updatedAt === 'string' && rawVisits.updatedAt.trim()
        ? rawVisits.updatedAt.trim()
        : meta.updatedAt;
    writeFileSync(
      join(OUTPUT_DIR, 'visits.json'),
      JSON.stringify({ updatedAt, items: normalizedItems }),
      'utf-8'
    );
    visitsCount = normalizedItems.length;
  }

  // 6. 店舗カタログ（data/halls/meta.json が存在する場合）
  const hallsDir = join(ROOT, 'data', 'halls');
  const hallsMetaPath = join(hallsDir, 'meta.json');
  let hallsCount = 0;
  if (existsSync(hallsMetaPath)) {
    const hallsMeta = JSON.parse(readFileSync(hallsMetaPath, 'utf-8'));
    if (!Array.isArray(hallsMeta.files) || hallsMeta.files.length === 0) {
      throw new Error('data/halls/meta.json に files 配列がありません');
    }
    const allHalls = [];
    const hallIdSet = new Set();
    const hallNameSet = new Set();
    const prefCounts = {};
    for (const filename of hallsMeta.files) {
      const filePath = join(hallsDir, filename);
      const list = JSON.parse(readFileSync(filePath, 'utf-8'));
      if (!Array.isArray(list)) {
        throw new Error(`data/halls/${filename} は配列ではありません`);
      }
      for (const entry of list) {
        if (!entry.catalogId || !entry.name || !entry.prefecture || !entry.area) {
          throw new Error(
            `data/halls/${filename}: catalogId / name / prefecture / area のいずれかが欠落しています (${entry.catalogId ?? entry.name ?? 'unknown'})`
          );
        }
        if (hallIdSet.has(entry.catalogId)) {
          throw new Error(`data/halls/${filename}: 重複する catalogId "${entry.catalogId}"`);
        }
        const hallPrefNameKey = `${entry.prefecture}:${entry.name}`;
        if (hallNameSet.has(hallPrefNameKey)) {
          throw new Error(`data/halls/${filename}: 重複する店舗名 "${entry.name}"`);
        }
        hallIdSet.add(entry.catalogId);
        hallNameSet.add(hallPrefNameKey);
        prefCounts[entry.prefecture] = (prefCounts[entry.prefecture] ?? 0) + 1;
        allHalls.push(entry);
      }
    }
    writeFileSync(
      join(OUTPUT_DIR, 'halls.json'),
      JSON.stringify({
        version: hallsMeta.version ?? 1,
        updatedAt: hallsMeta.updatedAt ?? meta.updatedAt,
        halls: allHalls,
      }),
      'utf-8'
    );
    writeFileSync(
      join(OUTPUT_DIR, 'halls-index.json'),
      JSON.stringify({
        version: hallsMeta.version ?? 1,
        updatedAt: hallsMeta.updatedAt ?? meta.updatedAt,
        totalCount: allHalls.length,
        prefectures: prefCounts,
      }),
      'utf-8'
    );
    hallsCount = allHalls.length;
  }

  // 7. 店舗イベント（data/hall-events.json が存在する場合）
  const hallEventsPath = join(ROOT, 'data', 'hall-events.json');
  let hallEventsCount = 0;
  if (existsSync(hallEventsPath)) {
    const rawEvents = JSON.parse(readFileSync(hallEventsPath, 'utf-8'));
    if (!rawEvents || typeof rawEvents !== 'object' || !Array.isArray(rawEvents.items)) {
      throw new Error('data/hall-events.json に items 配列がありません');
    }
    const evIdSet = new Set();
    const validKinds = new Set(['coverage', 'anniversary', 'open']);
    const normalizedEvents = [];
    for (const ev of rawEvents.items) {
      if (!ev || typeof ev !== 'object') {
        throw new Error('data/hall-events.json に不正な項目があります');
      }
      const id = typeof ev.id === 'string' ? ev.id.trim() : '';
      const dateKey = typeof ev.dateKey === 'string' ? ev.dateKey.trim() : '';
      const prefecture = typeof ev.prefecture === 'string' ? ev.prefecture.trim() : '';
      const hallName = typeof ev.hallName === 'string' ? ev.hallName.trim() : '';
      const kind = typeof ev.kind === 'string' ? ev.kind.trim() : '';
      const title = typeof ev.title === 'string' ? ev.title.trim() : '';
      if (!id || evIdSet.has(id)) {
        throw new Error(`data/hall-events.json: 不正または重複 id "${id}"`);
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
        throw new Error(`data/hall-events.json: 不正な dateKey "${dateKey}" (${id})`);
      }
      if (!validKinds.has(kind)) {
        throw new Error(`data/hall-events.json: 不正な kind "${kind}" (${id})`);
      }
      if (!prefecture || !hallName || !title) {
        throw new Error(`data/hall-events.json: prefecture / hallName / title 欠落 (${id})`);
      }
      evIdSet.add(id);
      normalizedEvents.push({
        id,
        dateKey,
        prefecture,
        ...(typeof ev.area === 'string' && ev.area.trim() ? { area: ev.area.trim() } : {}),
        ...(typeof ev.hallCatalogId === 'string' && ev.hallCatalogId.trim()
          ? { hallCatalogId: ev.hallCatalogId.trim() }
          : {}),
        hallName,
        kind,
        title,
        ...(typeof ev.media === 'string' && ev.media.trim() ? { media: ev.media.trim() } : {}),
        ...(typeof ev.note === 'string' && ev.note.trim() ? { note: ev.note.trim() } : {}),
        ...(typeof ev.sourceUrl === 'string' && ev.sourceUrl.trim()
          ? { sourceUrl: ev.sourceUrl.trim() }
          : {}),
      });
    }
    normalizedEvents.sort(
      (a, b) =>
        a.dateKey.localeCompare(b.dateKey) ||
        a.prefecture.localeCompare(b.prefecture, 'ja') ||
        a.hallName.localeCompare(b.hallName, 'ja') ||
        a.id.localeCompare(b.id)
    );
    writeFileSync(
      join(OUTPUT_DIR, 'hall-events.json'),
      JSON.stringify({
        updatedAt:
          typeof rawEvents.updatedAt === 'string' && rawEvents.updatedAt.trim()
            ? rawEvents.updatedAt.trim()
            : meta.updatedAt,
        items: normalizedEvents,
      }),
      'utf-8'
    );
    hallEventsCount = normalizedEvents.length;
  }

  console.log(
    `Built preset catalog: ${allMachines.length} machines (smart: ${groups.smart.length}, medal: ${groups.medal.length}, pachinko: ${groups.pachinko.length}) -> machines.json (${fullKb} KB) + group chunks, visits: ${visitsCount}, halls: ${hallsCount}, hallEvents: ${hallEventsCount}`
  );
}

main();
