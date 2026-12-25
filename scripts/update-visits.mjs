import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GoogleGenAI } from '@google/genai';
import {
  getDefaultTargetMonths,
  getJstDateString,
  mergeVisitSchedule,
} from './catalog-update-lib.mjs';

const ROOT = process.cwd();
const VISITS_PATH = join(ROOT, 'data', 'visits.json');
const DEFAULT_MODELS = [
  'gemini-helium',
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
];
const FETCH_TIMEOUT_MS = 15000;

const OFFICIAL_PAGES = [
  { label: 'スロパチステーション公式', url: 'https://777.slopachi-station.com/' },
  { label: 'セブンズTV スケジュール', url: 'https://sevens-tv.net/schedule.html' },
  { label: 'セブンズTV 公式', url: 'https://sevens-tv.com/' },
];

const VISITS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      description: '確認できた来店スケジュールのみ。未確認・推測は絶対に含めないこと。',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          dateKey: { type: 'string', description: 'YYYY-MM-DD 形式' },
          media: { type: 'string', enum: ['slopachi', 'sevens'] },
          performers: {
            type: 'array',
            items: { type: 'string' },
            description: '演者名（1名以上）',
          },
          hallName: {
            type: 'string',
            description: '正式店舗名。公式未公開の場合は空文字 "" とする',
          },
          prefecture: { type: 'string', description: '都道府県（例: 東京都）' },
          area: { type: 'string', description: '市区町村（任意）' },
          note: { type: 'string', description: '補足メモ（任意）' },
        },
        required: ['dateKey', 'media', 'performers', 'hallName', 'prefecture'],
      },
    },
  },
  required: ['items'],
};

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    months: null,
    model: process.env.GEMINI_MODEL || '',
    summaryFile: null,
  };

  for (const arg of argv) {
    if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg.startsWith('--months=')) {
      opts.months = arg
        .slice('--months='.length)
        .split(',')
        .map((s) => s.trim())
        .filter((s) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s));
    } else if (arg.startsWith('--model=')) {
      opts.model = arg.slice('--model='.length).trim();
    } else if (arg.startsWith('--summary-file=')) {
      opts.summaryFile = arg.slice('--summary-file='.length).trim();
    }
  }

  if (!opts.months && process.env.TARGET_MONTHS) {
    opts.months = process.env.TARGET_MONTHS.split(',')
      .map((s) => s.trim())
      .filter((s) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s));
  }

  if (!opts.months || opts.months.length === 0) {
    opts.months = getDefaultTargetMonths();
  }

  return opts;
}

function writeGitHubOutput(key, value) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;
  appendFileSync(outputPath, `${key}=${value}\n`, 'utf-8');
}

function htmlToPlainText(html) {
  return String(html ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchPageExcerpt(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'slot-companion-visits-updater/1.0 (+https://github.com)',
        Accept: 'text/html,application/xhtml+xml,text/plain,*/*',
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    return htmlToPlainText(html).slice(0, 6000);
  } finally {
    clearTimeout(timer);
  }
}

async function collectOfficialPages() {
  const blocks = [];
  for (const page of OFFICIAL_PAGES) {
    try {
      const excerpt = await fetchPageExcerpt(page.url);
      if (excerpt) {
        blocks.push(`### ${page.label} (${page.url})\n${excerpt}`);
        console.log(`  [page] ${page.label}: ${excerpt.length} chars`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`  [page-warn] ${page.label} skipped: ${msg}`);
    }
  }
  return blocks.join('\n\n');
}

async function callWithFallback(models, fn) {
  let lastError = null;
  for (const model of models) {
    try {
      return await fn(model);
    } catch (err) {
      lastError = err;
      const status = err && typeof err === 'object' ? err.status || err.statusCode : null;
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`  [model-warn] ${model} failed (${status ?? 'error'}): ${msg}`);
      if (status === 429 || status === 503 || status === 404) {
        continue;
      }
      throw err;
    }
  }
  throw lastError ?? new Error('利用可能な Gemini モデルがありませんでした');
}

async function researchVisitsWithSearch(ai, models, targetMonths, todayJst, officialText) {
  const prompt = [
    `本日は ${todayJst}（日本時間）です。`,
    `対象月: ${targetMonths.join(', ')}`,
    'Google検索ツールを使って、以下の2媒体の全国来店スケジュールを調査し、確認できた予定を「日付・媒体・演者名・正式店舗名（未公開なら未公開）・都道府県・市区町村」の形式で列挙してください。',
    '',
    '1. スロパチステーション来店（slopachi）: いそまる・よしき・じゃんじゃん・れんじろう・るいべえ・じゅりそん 等',
    '   公式: https://777.slopachi-station.com/',
    '2. セブンズTV来店（sevens）: ワロス・司芭扶・ytr・ティナ 等',
    '   公式: https://sevens-tv.net/schedule.html / https://sevens-tv.com/',
    '',
    '【厳守事項】',
    '- 未確認の日程・演者・店舗名は絶対に捏造しないこと。',
    '- 店舗名が公式未公開の場合は必ず「未公開」と明記すること。',
    `- 対象月（${targetMonths.join(', ')}）以外の予定は含めないこと。`,
    '',
    '【公式ページ抜粋（参考）】',
    officialText || '（取得なし）',
  ].join('\n');

  try {
    return await callWithFallback(models, async (model) => {
      console.log(`  Calling Gemini with google_search: ${model}`);
      const interaction = await ai.interactions.create({
        model,
        input: prompt,
        tools: [{ type: 'google_search' }],
        store: false,
      });
      const text = interaction.output_text?.trim();
      if (!text) throw new Error(`Gemini (${model}) の検索結果が空でした`);
      return text;
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`  [search-warn] google_search step failed, continuing with page excerpts: ${msg}`);
    return '';
  }
}

async function extractStructuredVisits(ai, models, targetMonths, officialText, searchReport) {
  const prompt = [
    '以下の情報源から、対象月に該当する確実な来店スケジュールのみを抽出し、指定のJSONスキーマで出力してください。',
    '',
    `【対象月】${targetMonths.join(', ')}`,
    '※対象月以外の予定は絶対に出力しないこと。',
    '',
    '【厳守事項】',
    '- media は "slopachi"（スロパチステーション）または "sevens"（セブンズTV）のみ。',
    '- 未確認の日程・店舗名・演者名は絶対に捏造しないこと。',
    '- 店舗名が公式未公開の場合は hallName を空文字 "" にし、prefecture と area のみ設定すること。',
    '- 確実な予定が1件もない場合は { "items": [] } を返すこと。',
    '',
    '【Web検索調査結果】',
    searchReport || '（なし）',
    '',
    '【公式ページ抜粋】',
    officialText || '（なし）',
  ].join('\n');

  return callWithFallback(models, async (model) => {
    console.log(`  Calling Gemini structured output: ${model}`);
    const interaction = await ai.interactions.create({
      model,
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: VISITS_RESPONSE_SCHEMA,
      },
      store: false,
    });
    const text = interaction.output_text;
    if (!text?.trim()) {
      throw new Error(`Gemini (${model}) からの来店JSON出力が空でした`);
    }
    const parsed = JSON.parse(text);
    return Array.isArray(parsed.items) ? parsed.items : [];
  });
}

function formatSummaryMarkdown(beforeItems, afterItems, targetMonths) {
  const lines = [
    `## 来店スケジュール定期更新（対象月: ${targetMonths.join(', ')}）`,
    '',
    `- 更新前: **${beforeItems.length}件**`,
    `- 更新後: **${afterItems.length}件**`,
    '',
  ];
  return lines.join('\n');
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error('環境変数 GEMINI_API_KEY が設定されていません');
  }

  const models = opts.model
    ? [opts.model, ...DEFAULT_MODELS.filter((m) => m !== opts.model)]
    : DEFAULT_MODELS;
  const todayJst = getJstDateString();

  console.log(`Visits update date (JST): ${todayJst}`);
  console.log(`Target months: ${opts.months.join(', ')}`);
  console.log(`Model candidates: ${models.join(' -> ')}${opts.dryRun ? ' (dry-run)' : ''}`);

  const existingData = existsSync(VISITS_PATH)
    ? JSON.parse(readFileSync(VISITS_PATH, 'utf-8'))
    : { updatedAt: todayJst, items: [] };
  const beforeItems = Array.isArray(existingData.items) ? existingData.items : [];

  console.log('Step 1: Fetching official schedule pages (best effort)...');
  const officialText = await collectOfficialPages();

  const ai = new GoogleGenAI({ apiKey });

  console.log('Step 2: Researching nationwide visit schedules with Google Search grounding...');
  const searchReport = await researchVisitsWithSearch(
    ai,
    models,
    opts.months,
    todayJst,
    officialText
  );

  let rawCandidates = [];
  if (officialText.trim() || searchReport.trim()) {
    console.log('Step 3: Extracting structured visit entries...');
    rawCandidates = await extractStructuredVisits(
      ai,
      models,
      opts.months,
      officialText,
      searchReport
    );
    console.log(`Candidates returned by Gemini: ${rawCandidates.length}`);
  } else {
    console.warn('No official pages or search data collected. Pruning old months only.');
  }

  const merged = mergeVisitSchedule(existingData, rawCandidates, opts.months, todayJst);
  const changed = JSON.stringify(beforeItems) !== JSON.stringify(merged.items);

  const summaryMd = formatSummaryMarkdown(beforeItems, merged.items, opts.months);
  if (opts.summaryFile) {
    writeFileSync(opts.summaryFile, summaryMd, 'utf-8');
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summaryMd}\n`, 'utf-8');
  }
  writeGitHubOutput('visits_changed', changed ? 'true' : 'false');
  writeGitHubOutput('visits_count', String(merged.items.length));

  if (opts.dryRun) {
    console.log(`\n--- Dry-run summary (changed=${changed}) ---\n${summaryMd}`);
    return;
  }

  if (!changed) {
    console.log('No changes in visit schedule items.');
    return;
  }

  writeFileSync(VISITS_PATH, `${JSON.stringify(merged, null, 2)}\n`, 'utf-8');
  console.log(`Updated data/visits.json (${merged.items.length} items, updatedAt=${todayJst}).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
