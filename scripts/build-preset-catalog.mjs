import { readFileSync, writeFileSync } from 'node:fs';
import { join, basename } from 'node:path';

const rootDir = process.cwd();
const srcDir = join(rootDir, 'data', 'presets');
const outFile = join(rootDir, 'public', 'presets', 'machines.json');

const VALID_CATEGORIES = new Set([
  'smart-slot',
  'juggler',
  'normal',
  'medal-at',
  'pachinko-middle',
  'pachinko-light',
  'pachinko-ama',
]);

const FORBIDDEN_FIRST_HIT_RE = /(AT初当り|CZ初当り|ST初当り|初当り（|ボーナス初当り|大当り初当り)/;
const RELEASE_MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const metaPath = join(srcDir, 'meta.json');
const meta = JSON.parse(readFileSync(metaPath, 'utf8'));

if (!meta || typeof meta !== 'object' || !Array.isArray(meta.files)) {
  throw new Error('data/presets/meta.json に files 配列がありません');
}

const machines = [];
const seenIds = new Set();
const seenNames = new Set();

for (const file of meta.files) {
  const filePath = join(srcDir, file);
  const expectedCategory = basename(file, '.json');
  const entries = JSON.parse(readFileSync(filePath, 'utf8'));
  if (!Array.isArray(entries)) {
    throw new Error(`${file} は配列である必要があります`);
  }

  for (const m of entries) {
    if (!m || typeof m !== 'object') {
      throw new Error(`${file} に不正な要素があります`);
    }
    if (typeof m.catalogId !== 'string' || !m.catalogId.trim()) {
      throw new Error(`${file} に catalogId が空の機種があります`);
    }
    if (seenIds.has(m.catalogId)) {
      throw new Error(`catalogId が重複しています: ${m.catalogId}`);
    }
    seenIds.add(m.catalogId);

    if (typeof m.name !== 'string' || !m.name.trim()) {
      throw new Error(`${file} (${m.catalogId}) の name が空です`);
    }
    if (seenNames.has(m.name)) {
      throw new Error(`機種名が重複しています: ${m.name}`);
    }
    seenNames.add(m.name);

    if (!VALID_CATEGORIES.has(m.category)) {
      throw new Error(`${file} (${m.catalogId}) の category が不正です: ${m.category}`);
    }
    if (VALID_CATEGORIES.has(expectedCategory) && m.category !== expectedCategory) {
      throw new Error(
        `${file} (${m.catalogId}) の category (${m.category}) がファイル名 (${expectedCategory}) と一致しません`
      );
    }

    if (m.releaseMonth !== undefined && !RELEASE_MONTH_RE.test(String(m.releaseMonth))) {
      throw new Error(
        `${file} (${m.catalogId}) の releaseMonth が YYYY-MM 形式ではありません: ${m.releaseMonth}`
      );
    }
    if (
      m.tags !== undefined &&
      (!Array.isArray(m.tags) || m.tags.some((t) => typeof t !== 'string' || !t.trim()))
    ) {
      throw new Error(`${file} (${m.catalogId}) の tags は空でない文字列配列である必要があります`);
    }

    if (!Array.isArray(m.counterDefs) || m.counterDefs.length === 0) {
      throw new Error(`${file} (${m.catalogId}) に counterDefs が1件以上必要です`);
    }

    const seenDefIds = new Set();
    for (const def of m.counterDefs) {
      if (!def || typeof def !== 'object' || typeof def.id !== 'string' || !def.id.trim()) {
        throw new Error(`${file} (${m.catalogId}) に不正な counterDef があります`);
      }
      if (seenDefIds.has(def.id)) {
        throw new Error(`${file} (${m.catalogId}) で counterDef.id が重複しています: ${def.id}`);
      }
      seenDefIds.add(def.id);
      if (typeof def.label === 'string' && FORBIDDEN_FIRST_HIT_RE.test(def.label)) {
        throw new Error(
          `${file} (${m.catalogId}) に初当り系ボタンが含まれています: ${def.label}`
        );
      }
    }

    machines.push(m);
  }
}

const payload = {
  version: typeof meta.version === 'number' ? meta.version : 2,
  updatedAt: typeof meta.updatedAt === 'string' ? meta.updatedAt : '',
  machines,
};

writeFileSync(outFile, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
console.log(`Built ${outFile} (${machines.length} machines from ${meta.files.length} files)`);
