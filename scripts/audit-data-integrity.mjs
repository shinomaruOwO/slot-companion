import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const PRESETS_DIR = join(ROOT, 'data', 'presets');
const HALLS_DIR = join(ROOT, 'data', 'halls');
const NEWS_PATH = join(ROOT, 'data', 'news.json');
const VISITS_PATH = join(ROOT, 'data', 'visits.json');
const HALL_EVENTS_PATH = join(ROOT, 'data', 'hall-events.json');

const MIN_MACHINE_COUNT = 180;
const MIN_HALL_COUNT = 1000;
const MAX_HALL_DECREASE_RATIO = 0.05;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const HTTP_URL_RE = /^https?:\/\//;
const VALID_VISIT_MEDIA = new Set(['slopachi', 'sevens']);
const VALID_HALL_EVENT_KINDS = new Set(['coverage', 'anniversary', 'open']);

const allowDecrease =
  process.argv.includes('--allow-decrease') || process.env.ALLOW_DATA_DECREASE === '1';

function readJson(filePath, label) {
  if (!existsSync(filePath)) {
    throw new Error(`${label} が見つかりません: ${filePath}`);
  }
  return JSON.parse(readFileSync(filePath, 'utf-8'));
}

function runGit(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function tryReadGitJson(ref, relPath) {
  try {
    const raw = runGit(['show', `${ref}:${relPath}`]);
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function resolveBaselineRef() {
  try {
    const status = runGit(['status', '--porcelain', '--', 'data/']).trim();
    if (status.length > 0) {
      return 'HEAD';
    }
    runGit(['rev-parse', '--verify', 'HEAD~1']);
    return 'HEAD~1';
  } catch {
    return null;
  }
}

function countMachinesFromWorktree(errors) {
  const meta = readJson(join(PRESETS_DIR, 'meta.json'), 'data/presets/meta.json');
  if (!Array.isArray(meta.files) || meta.files.length === 0) {
    throw new Error('data/presets/meta.json に files 配列がありません');
  }
  let count = 0;
  for (const filename of meta.files) {
    const items = readJson(join(PRESETS_DIR, filename), `data/presets/${filename}`);
    if (!Array.isArray(items)) {
      throw new Error(`data/presets/${filename} が配列ではありません`);
    }
    for (const [idx, item] of items.entries()) {
      for (const key of ['chonborista', 'dmm']) {
        const url = item?.infoUrls?.[key];
        if (url !== undefined && !HTTP_URL_RE.test(String(url))) {
          errors.push(`data/presets/${filename}[${idx}]: infoUrls.${key} が http(s):// 形式ではありません`);
        }
      }
    }
    count += items.length;
  }
  return count;
}

function countMachinesFromGit(ref) {
  const meta = tryReadGitJson(ref, 'data/presets/meta.json');
  if (!meta || !Array.isArray(meta.files)) return null;
  let count = 0;
  for (const filename of meta.files) {
    const items = tryReadGitJson(ref, `data/presets/${filename}`);
    if (!Array.isArray(items)) return null;
    count += items.length;
  }
  return count;
}

function countHallsFromWorktree(errors) {
  const meta = readJson(join(HALLS_DIR, 'meta.json'), 'data/halls/meta.json');
  if (!Array.isArray(meta.files) || meta.files.length === 0) {
    throw new Error('data/halls/meta.json に files 配列がありません');
  }
  let count = 0;
  for (const filename of meta.files) {
    const items = readJson(join(HALLS_DIR, filename), `data/halls/${filename}`);
    if (!Array.isArray(items)) {
      throw new Error(`data/halls/${filename} が配列ではありません`);
    }
    for (const [idx, item] of items.entries()) {
      const pworldUrl = item?.infoUrls?.pworld;
      if (pworldUrl !== undefined && !HTTP_URL_RE.test(String(pworldUrl))) {
        errors.push(`data/halls/${filename}[${idx}]: infoUrls.pworld が http(s):// 形式ではありません`);
      }
    }
    count += items.length;
  }
  return count;
}

function countHallsFromGit(ref) {
  const meta = tryReadGitJson(ref, 'data/halls/meta.json');
  if (!meta || !Array.isArray(meta.files)) return null;
  let count = 0;
  for (const filename of meta.files) {
    const items = tryReadGitJson(ref, `data/halls/${filename}`);
    if (!Array.isArray(items)) return null;
    count += items.length;
  }
  return count;
}

function validateNews(errors) {
  const news = readJson(NEWS_PATH, 'data/news.json');
  if (!Array.isArray(news) || news.length === 0) {
    errors.push('data/news.json は1件以上の配列である必要があります');
    return 0;
  }
  const idSet = new Set();
  for (const [idx, issue] of news.entries()) {
    const label = `data/news.json[${idx}]`;
    if (!issue || typeof issue !== 'object') {
      errors.push(`${label}: オブジェクトではありません`);
      continue;
    }
    if (!issue.id || typeof issue.id !== 'string') {
      errors.push(`${label}: id が不正です`);
    } else if (idSet.has(issue.id)) {
      errors.push(`${label}: 重複した id (${issue.id})`);
    } else {
      idSet.add(issue.id);
    }
    if (!issue.date || !DATE_KEY_RE.test(issue.date)) {
      errors.push(`${label}: date が YYYY-MM-DD 形式ではありません (${String(issue.date)})`);
    }
    if (!issue.title || typeof issue.title !== 'string') {
      errors.push(`${label}: title が欠落しています`);
    }
    if (!Array.isArray(issue.sections)) {
      errors.push(`${label}: sections が配列ではありません`);
      continue;
    }
    for (const [sIdx, section] of issue.sections.entries()) {
      if (!section || !Array.isArray(section.items)) {
        errors.push(`${label}.sections[${sIdx}]: items が配列ではありません`);
        continue;
      }
      for (const [iIdx, item] of section.items.entries()) {
        if (item?.sourceUrl !== undefined && !HTTP_URL_RE.test(String(item.sourceUrl))) {
          errors.push(
            `${label}.sections[${sIdx}].items[${iIdx}]: sourceUrl が http(s):// 形式ではありません`
          );
        }
      }
    }
  }
  return news.length;
}

function validateVisits(errors) {
  const payload = readJson(VISITS_PATH, 'data/visits.json');
  if (!payload || typeof payload !== 'object') {
    errors.push('data/visits.json がオブジェクトではありません');
    return 0;
  }
  if (!payload.updatedAt || !DATE_KEY_RE.test(payload.updatedAt)) {
    errors.push(`data/visits.json: updatedAt が YYYY-MM-DD 形式ではありません (${String(payload.updatedAt)})`);
  }
  if (!Array.isArray(payload.items)) {
    errors.push('data/visits.json: items が配列ではありません');
    return 0;
  }
  const idSet = new Set();
  for (const [idx, item] of payload.items.entries()) {
    const label = `data/visits.json.items[${idx}]`;
    if (!item || typeof item !== 'object') {
      errors.push(`${label}: オブジェクトではありません`);
      continue;
    }
    if (!item.id || typeof item.id !== 'string') {
      errors.push(`${label}: id が欠落しています`);
    } else if (idSet.has(item.id)) {
      errors.push(`${label}: 重複した id (${item.id})`);
    } else {
      idSet.add(item.id);
    }
    if (!item.dateKey || !DATE_KEY_RE.test(item.dateKey)) {
      errors.push(`${label}: dateKey が YYYY-MM-DD 形式ではありません (${String(item.dateKey)})`);
    }
    if (!VALID_VISIT_MEDIA.has(item.media)) {
      errors.push(`${label}: 不正な media (${String(item.media)})`);
    }
    if (
      !Array.isArray(item.performers) ||
      item.performers.length === 0 ||
      item.performers.some((p) => typeof p !== 'string' || p.trim().length === 0)
    ) {
      errors.push(`${label}: performers は1件以上の非空文字列配列である必要があります`);
    }
    if (!item.prefecture || typeof item.prefecture !== 'string' || item.prefecture.trim().length === 0) {
      errors.push(`${label}: prefecture が欠落しています`);
    }
  }
  return payload.items.length;
}

function validateHallEvents(errors) {
  const payload = readJson(HALL_EVENTS_PATH, 'data/hall-events.json');
  if (!payload || typeof payload !== 'object') {
    errors.push('data/hall-events.json がオブジェクトではありません');
    return 0;
  }
  if (!payload.updatedAt || !DATE_KEY_RE.test(payload.updatedAt)) {
    errors.push(
      `data/hall-events.json: updatedAt が YYYY-MM-DD 形式ではありません (${String(payload.updatedAt)})`
    );
  }
  if (!Array.isArray(payload.items)) {
    errors.push('data/hall-events.json: items が配列ではありません');
    return 0;
  }
  const idSet = new Set();
  for (const [idx, item] of payload.items.entries()) {
    const label = `data/hall-events.json.items[${idx}]`;
    if (!item || typeof item !== 'object') {
      errors.push(`${label}: オブジェクトではありません`);
      continue;
    }
    if (!item.id || typeof item.id !== 'string') {
      errors.push(`${label}: id が欠落しています`);
    } else if (idSet.has(item.id)) {
      errors.push(`${label}: 重複した id (${item.id})`);
    } else {
      idSet.add(item.id);
    }
    if (!item.dateKey || !DATE_KEY_RE.test(item.dateKey)) {
      errors.push(`${label}: dateKey が YYYY-MM-DD 形式ではありません (${String(item.dateKey)})`);
    }
    if (!item.prefecture || typeof item.prefecture !== 'string' || item.prefecture.trim().length === 0) {
      errors.push(`${label}: prefecture が欠落しています`);
    }
    if (!item.hallName || typeof item.hallName !== 'string' || item.hallName.trim().length === 0) {
      errors.push(`${label}: hallName が欠落しています`);
    }
    if (!VALID_HALL_EVENT_KINDS.has(item.kind)) {
      errors.push(`${label}: 不正な kind (${String(item.kind)})`);
    }
    if (!item.title || typeof item.title !== 'string' || item.title.trim().length === 0) {
      errors.push(`${label}: title が欠落しています`);
    }
    if (item.sourceUrl !== undefined && !HTTP_URL_RE.test(String(item.sourceUrl))) {
      errors.push(`${label}: sourceUrl が http(s):// 形式ではありません`);
    }
  }
  return payload.items.length;
}

function main() {
  const errors = [];
  const machineCount = countMachinesFromWorktree(errors);
  const hallCount = countHallsFromWorktree(errors);

  if (machineCount < MIN_MACHINE_COUNT) {
    errors.push(`機種カタログ総数 (${machineCount}件) が最低基準 (${MIN_MACHINE_COUNT}件) を下回っています`);
  }
  if (hallCount < MIN_HALL_COUNT) {
    errors.push(`店舗カタログ総数 (${hallCount}店舗) が最低基準 (${MIN_HALL_COUNT}店舗) を下回っています`);
  }

  const baselineRef = allowDecrease ? null : resolveBaselineRef();
  if (baselineRef) {
    const prevMachines = countMachinesFromGit(baselineRef);
    if (prevMachines !== null && machineCount < prevMachines) {
      errors.push(
        `機種カタログ総数が ${baselineRef} (${prevMachines}件) から ${machineCount}件 へ減少しています（意図的な削除時は --allow-decrease を指定）`
      );
    }
    const prevHalls = countHallsFromGit(baselineRef);
    if (prevHalls !== null && prevHalls > 0) {
      const decreaseRatio = (prevHalls - hallCount) / prevHalls;
      if (decreaseRatio >= MAX_HALL_DECREASE_RATIO) {
        errors.push(
          `店舗カタログ総数が ${baselineRef} (${prevHalls}店舗) から ${hallCount}店舗 へ ${(decreaseRatio * 100).toFixed(1)}% 急減しています（上限5%未満）`
        );
      }
    }
  }

  const newsCount = validateNews(errors);
  const visitsCount = validateVisits(errors);
  const hallEventsCount = validateHallEvents(errors);

  if (errors.length > 0) {
    console.error('[data:audit] データ整合性・異常検知チェックに失敗しました:');
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `[data:audit] OK: 機種=${machineCount}件, 店舗=${hallCount}店舗, ニュース=${newsCount}号, 来店=${visitsCount}件, 店舗イベント=${hallEventsCount}件${
      baselineRef ? ` (比較基準: ${baselineRef})` : ''
    }`
  );
}

main();
