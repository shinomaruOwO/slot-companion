import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ROOT = process.cwd();

const FETCH_TIMEOUT_MS = 12000;
const CONCURRENCY = 5;
const REQUEST_GAP_MS = 100;

const SOFT_404_RE = /404|not\s*found|見つかりません|お探しのページ|エラーが発生|ページが存在しません/i;
const TOP_OR_LIST_PATH_RE = /^\/(?:|machines\/?|shops\/?|slot\/?|pachinko\/?|404(?:\.html?)?)$/i;

const MACHINE_PREFIX_RE =
  /^(?:スマスロ|パチスロ|スロット|パチンコ|デジハネ|フィーバー|新世紀|ぱちんこ|ぱちスロ|回胴式遊技機|[LSPe]|CR|PA|PF|Pフィーバー|eフィーバー)+/i;

function parseArgs(argv) {
  const opts = {
    all: false,
    warnMismatch: false,
    scope: new Set(['presets', 'halls', 'news', 'events']),
    reportPath: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--all') opts.all = true;
    else if (arg === '--warn-mismatch') opts.warnMismatch = true;
    else if (arg === '--scope' && argv[i + 1]) {
      opts.scope = new Set(
        argv[i + 1]
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      );
      i += 1;
    } else if (arg === '--report' && argv[i + 1]) {
      opts.reportPath = argv[i + 1];
      i += 1;
    }
  }
  return opts;
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf-8'));
}

function runGit(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function tryReadGitJson(ref, relPath) {
  try {
    return JSON.parse(runGit(['show', `${ref}:${relPath}`]));
  } catch {
    return null;
  }
}

function resolveBaselineRef() {
  try {
    const status = runGit(['status', '--porcelain', '--', 'data/']).trim();
    if (status.length > 0) return 'HEAD';
    runGit(['rev-parse', '--verify', 'HEAD~1']);
    return 'HEAD~1';
  } catch {
    return null;
  }
}

function collectUrlsFromPresets(readFn, scopeLabel) {
  const entries = [];
  const meta = readFn('data/presets/meta.json');
  if (!meta || !Array.isArray(meta.files)) return entries;
  for (const filename of meta.files) {
    const rel = `data/presets/${filename}`;
    const items = readFn(rel);
    if (!Array.isArray(items)) continue;
    for (const m of items) {
      if (!m?.infoUrls) continue;
      for (const key of ['chonborista', 'dmm']) {
        const url = typeof m.infoUrls[key] === 'string' ? m.infoUrls[key].trim() : '';
        if (!url) continue;
        entries.push({
          scope: 'presets',
          file: rel,
          id: m.catalogId,
          name: m.name,
          aliases: Array.isArray(m.aliases) ? m.aliases : [],
          key,
          url,
          checkTitle: true,
          sourceLabel: `${scopeLabel}:${m.name}(${key})`,
        });
      }
    }
  }
  return entries;
}

function collectUrlsFromHalls(readFn, scopeLabel) {
  const entries = [];
  const meta = readFn('data/halls/meta.json');
  if (!meta || !Array.isArray(meta.files)) return entries;
  for (const filename of meta.files) {
    const rel = `data/halls/${filename}`;
    const items = readFn(rel);
    if (!Array.isArray(items)) continue;
    for (const h of items) {
      const url = typeof h?.infoUrls?.pworld === 'string' ? h.infoUrls.pworld.trim() : '';
      if (!url) continue;
      entries.push({
        scope: 'halls',
        file: rel,
        id: h.catalogId,
        name: h.name,
        aliases: Array.isArray(h.aliases) ? h.aliases : [],
        key: 'pworld',
        url,
        checkTitle: true,
        sourceLabel: `${scopeLabel}:${h.name}(pworld)`,
      });
    }
  }
  return entries;
}

function collectUrlsFromNews(readFn, scopeLabel) {
  const entries = [];
  const news = readFn('data/news.json');
  if (!Array.isArray(news)) return entries;
  for (const issue of news) {
    for (const section of issue?.sections ?? []) {
      for (const item of section?.items ?? []) {
        const url = typeof item?.sourceUrl === 'string' ? item.sourceUrl.trim() : '';
        if (!url) continue;
        entries.push({
          scope: 'news',
          file: 'data/news.json',
          id: issue.id,
          name: item.headline || issue.title || '',
          aliases: [],
          key: 'sourceUrl',
          url,
          checkTitle: false,
          sourceLabel: `${scopeLabel}:${issue.id}`,
        });
      }
    }
  }
  return entries;
}

function collectUrlsFromEvents(readFn, scopeLabel) {
  const entries = [];
  const payload = readFn('data/hall-events.json');
  for (const ev of payload?.items ?? []) {
    const url = typeof ev?.sourceUrl === 'string' ? ev.sourceUrl.trim() : '';
    if (!url) continue;
    entries.push({
      scope: 'events',
      file: 'data/hall-events.json',
      id: ev.id,
      name: `${ev.hallName || ''} ${ev.title || ''}`.trim(),
      aliases: [],
      key: 'sourceUrl',
      url,
      checkTitle: false,
      sourceLabel: `${scopeLabel}:${ev.id}`,
    });
  }
  return entries;
}

function collectAllTargets(scopeSet, readFn) {
  const all = [];
  if (scopeSet.has('presets')) all.push(...collectUrlsFromPresets(readFn, 'presets'));
  if (scopeSet.has('halls')) all.push(...collectUrlsFromHalls(readFn, 'halls'));
  if (scopeSet.has('news')) all.push(...collectUrlsFromNews(readFn, 'news'));
  if (scopeSet.has('events')) all.push(...collectUrlsFromEvents(readFn, 'events'));
  return all;
}

function normalizeText(str) {
  return String(str || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s　・･:：.．\-－〜~()（）【】『』「」☆★!！?？/／,，、。]/g, '');
}

function buildTitleTokens(name, aliases) {
  const candidates = [name, ...(aliases ?? [])].filter(Boolean);
  const tokens = new Set();
  for (const raw of candidates) {
    const cleaned = String(raw).normalize('NFKC').trim();
    const stripped = cleaned.replace(MACHINE_PREFIX_RE, '').trim();
    for (const variant of [cleaned, stripped]) {
      const norm = normalizeText(variant);
      if (norm.length >= 2) {
        tokens.add(norm);
        // 括弧やサブタイトルを除いた前半4文字・3文字も補助トークンに追加
        const head = norm.slice(0, Math.min(6, norm.length));
        if (head.length >= 3) tokens.add(head);
        if (norm.length >= 4) tokens.add(norm.slice(0, 4));
      }
      // スペース・記号区切りの単語も2文字以上なら追加
      for (const part of variant.split(/[\s　・\-－/／()（）【】『』「」]+/)) {
        const pNorm = normalizeText(part);
        if (pNorm.length >= 3) tokens.add(pNorm);
      }
    }
  }
  return Array.from(tokens);
}

function decodeHtmlBuffer(buf, contentType) {
  const ctLower = String(contentType || '').toLowerCase();
  let encoding = 'utf-8';
  if (ctLower.includes('shift_jis') || ctLower.includes('shift-jis') || ctLower.includes('sjis')) {
    encoding = 'shift_jis';
  } else if (ctLower.includes('euc-jp')) {
    encoding = 'euc-jp';
  } else {
    const headLatin = new TextDecoder('latin1').decode(buf.subarray(0, 8192));
    if (/charset=["']?(?:shift_jis|shift-jis|sjis|x-sjis)/i.test(headLatin)) {
      encoding = 'shift_jis';
    } else if (/charset=["']?(?:x-)?euc-jp/i.test(headLatin)) {
      encoding = 'euc-jp';
    }
  }
  try {
    return new TextDecoder(encoding).decode(buf);
  } catch {
    return new TextDecoder('utf-8').decode(buf);
  }
}

function extractTitle(html) {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match) return '';
  return match[1]
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchWithRetry(url) {
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'ja,en-US;q=0.9,en;q=0.8',
        },
      });
      const buf = new Uint8Array(await res.arrayBuffer());
      clearTimeout(timer);
      return { ok: res.ok, status: res.status, finalUrl: res.url, buf, contentType: res.headers.get('content-type') };
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 300));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('fetch failed');
}

async function checkEntry(entry) {
  try {
    const res = await fetchWithRetry(entry.url);
    if (!res.ok) {
      return { ...entry, status: 'error', httpStatus: res.status, reason: `HTTP ${res.status}`, finalUrl: res.finalUrl };
    }

    const finalParsed = new URL(res.finalUrl);
    if (TOP_OR_LIST_PATH_RE.test(finalParsed.pathname)) {
      return {
        ...entry,
        status: 'error',
        httpStatus: res.status,
        reason: `トップ/一覧ページへリダイレクト (${res.finalUrl})`,
        finalUrl: res.finalUrl,
      };
    }

    const html = decodeHtmlBuffer(res.buf, res.contentType);
    const title = extractTitle(html);
    if (!title) {
      return {
        ...entry,
        status: 'error',
        httpStatus: res.status,
        reason: 'HTML <title> が空または取得不可',
        finalUrl: res.finalUrl,
      };
    }

    if (SOFT_404_RE.test(title)) {
      return {
        ...entry,
        status: 'error',
        httpStatus: res.status,
        title,
        reason: `ソフト404タイトル検出 (${title})`,
        finalUrl: res.finalUrl,
      };
    }

    if (entry.checkTitle) {
      const normTitle = normalizeText(title);
      const tokens = buildTitleTokens(entry.name, entry.aliases);
      const matched = tokens.some((t) => normTitle.includes(t));
      if (!matched) {
        return {
          ...entry,
          status: 'mismatch',
          httpStatus: res.status,
          title,
          reason: `タイトルに対象名の特徴語が見つかりません (${title})`,
          finalUrl: res.finalUrl,
        };
      }
    }

    return { ...entry, status: 'ok', httpStatus: res.status, title, finalUrl: res.finalUrl };
  } catch (err) {
    return {
      ...entry,
      status: 'error',
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}

async function runPool(items, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function next() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx]);
      if (idx % 50 === 49) {
        console.log(`[urls:check] 進捗: ${idx + 1} / ${items.length}`);
      }
      await new Promise((r) => setTimeout(r, REQUEST_GAP_MS));
    }
  }
  const workers = Array.from({ length: Math.min(CONCURRENCY, items.length) }, () => next());
  await Promise.all(workers);
  return results;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const readWorktree = (rel) => {
    const p = join(ROOT, rel);
    return existsSync(p) ? readJson(p) : null;
  };

  let targets = collectAllTargets(opts.scope, readWorktree);

  if (!opts.all) {
    const baselineRef = resolveBaselineRef();
    if (baselineRef) {
      const baselineTargets = collectAllTargets(opts.scope, (rel) => tryReadGitJson(baselineRef, rel));
      const baselineUrlSet = new Set(baselineTargets.map((t) => `${t.scope}:${t.id}:${t.key}:${t.url}`));
      targets = targets.filter((t) => !baselineUrlSet.has(`${t.scope}:${t.id}:${t.key}:${t.url}`));
    }
    console.log(`[urls:check] 差分モード: 新規・変更URL ${targets.length}件を検証します`);
  } else {
    console.log(`[urls:check] 全件モード: 合計 ${targets.length}件を検証します`);
  }

  if (targets.length === 0) {
    console.log('[urls:check] OK: 検証対象の新規・変更URLはありません');
    return;
  }

  const results = await runPool(targets, checkEntry);
  const errors = results.filter((r) => r.status === 'error');
  const mismatches = results.filter((r) => r.status === 'mismatch');
  const okCount = results.filter((r) => r.status === 'ok').length;

  console.log(`[urls:check] 結果: OK=${okCount}件, ERROR=${errors.length}件, MISMATCH=${mismatches.length}件`);

  for (const r of errors) {
    console.error(`  [ERROR] ${r.sourceLabel} -> ${r.url} | ${r.reason}`);
  }
  for (const r of mismatches) {
    console.warn(`  [MISMATCH] ${r.sourceLabel} -> ${r.url} | ${r.reason}`);
  }

  if (opts.reportPath) {
    mkdirSync(dirname(opts.reportPath), { recursive: true });
    writeFileSync(
      opts.reportPath,
      `${JSON.stringify({ total: results.length, ok: okCount, errors, mismatches }, null, 2)}\n`,
      'utf-8'
    );
    console.log(`[urls:check] 詳細レポートを保存しました: ${opts.reportPath}`);
  }

  if (errors.length > 0 || (!opts.warnMismatch && mismatches.length > 0)) {
    process.exit(1);
  }
}

main();
