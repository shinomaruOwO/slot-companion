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

  console.log(
    `Built preset catalog: ${allMachines.length} machines (smart: ${groups.smart.length}, medal: ${groups.medal.length}, pachinko: ${groups.pachinko.length}) -> machines.json (${fullKb} KB) + group chunks`
  );
}

main();
