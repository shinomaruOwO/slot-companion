import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GoogleGenAI } from '@google/genai';
import {
  getDefaultTargetMonths,
  getJstDateString,
  mergeNewsletterIssues,
  parseRssItems,
  sanitizeNewsletterIssue,
} from './catalog-update-lib.mjs';

const ROOT = process.cwd();
const PRESETS_DIR = join(ROOT, 'data', 'presets');
const NEWS_PATH = join(ROOT, 'data', 'news.json');
const DEFAULT_MODELS = [
  'gemini-helium',
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
];
const FETCH_TIMEOUT_MS = 15000;

const NEWS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string', description: '例: news-YYYY-MM-DD' },
    date: { type: 'string', description: 'YYYY-MM-DD 形式' },
    title: {
      type: 'string',
      description: '目玉機種や注目トピックがひと目で伝わる特集見出し',
    },
    summary: { type: 'string', description: 'この号の概要（1〜2文）' },
    sections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          category: {
            type: 'string',
            enum: ['new_machine', 'analysis', 'topic'],
          },
          title: { type: 'string', description: 'セクション見出し' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                headline: { type: 'string', description: '簡潔な記事見出し' },
                detail: { type: 'string', description: '客観的な要約・リード文' },
                catalogId: {
                  type: 'string',
                  description: '既存カタログと完全一致する catalogId（該当なしは省略）',
                },
                paragraphs: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '重要トピック・設定差速報の補足段落（2〜4段落程度）',
                },
                table: {
                  type: 'object',
                  properties: {
                    caption: { type: 'string' },
                    headers: { type: 'array', items: { type: 'string' } },
                    rows: {
                      type: 'array',
                      items: { type: 'array', items: { type: 'string' } },
                    },
                  },
                  required: ['headers', 'rows'],
                },
                sourceUrl: {
                  type: 'string',
                  description: '参照元URL（http/https。捏造禁止・不明なら省略または検索URL）',
                },
                sourceLabel: {
                  type: 'string',
                  description: '例: 元記事を見る（ちょんぼりすた）',
                },
              },
              required: ['headline', 'detail'],
            },
          },
        },
        required: ['category', 'title', 'items'],
      },
    },
  },
  required: ['title', 'summary', 'sections'],
};

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    model: process.env.GEMINI_MODEL || '',
    summaryFile: null,
  };

  for (const arg of argv) {
    if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg.startsWith('--model=')) {
      opts.model = arg.slice('--model='.length).trim();
    } else if (arg.startsWith('--summary-file=')) {
      opts.summaryFile = arg.slice('--summary-file='.length).trim();
    }
  }

  return opts;
}

function writeGitHubOutput(key, value) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;
  appendFileSync(outputPath, `${key}=${value}\n`, 'utf-8');
}

function loadCatalogContext() {
  const metaPath = join(PRESETS_DIR, 'meta.json');
  const meta = JSON.parse(readFileSync(metaPath, 'utf-8'));
  const allMachines = [];
  const validCatalogIds = new Set();

  for (const filename of meta.files) {
    const filePath = join(PRESETS_DIR, filename);
    const items = JSON.parse(readFileSync(filePath, 'utf-8'));
    if (!Array.isArray(items)) continue;
    for (const m of items) {
      if (m?.catalogId) validCatalogIds.add(m.catalogId);
      if (m?.catalogId && m?.name) allMachines.push(m);
    }
  }

  const recentMachines = allMachines
    .filter((m) => !String(m.category || '').startsWith('pachinko-'))
    .sort((a, b) => (b.releaseMonth || '0000-00').localeCompare(a.releaseMonth || '0000-00'))
    .slice(0, 80)
    .map((m) => `${m.catalogId}: ${m.name} (${m.releaseMonth || ''})`);

  return { metaPath, meta, validCatalogIds, recentMachines };
}

async function fetchTextWithTimeout(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'slot-companion-news-updater/1.0 (+https://github.com)',
        Accept: 'application/rss+xml, application/xml, text/xml, text/plain, */*',
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function collectRssDigest(targetMonths) {
  const sources = [];
  for (const ym of targetMonths) {
    const [year, monthStr] = ym.split('-');
    const month = Number(monthStr);
    const q1 = `スマスロ パチスロ 新台 ${year}年${month}月 導入`;
    const q2 = `スマスロ 設定差 解析 最新`;
    sources.push({
      label: `${ym} 新台`,
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(q1)}&hl=ja&gl=JP&ceid=JP:ja`,
    });
    sources.push({
      label: `${ym} 解析`,
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(q2)}&hl=ja&gl=JP&ceid=JP:ja`,
    });
  }
  sources.push({ label: 'ちょんぼりすた RSS', url: 'https://chonborista.com/feed/' });

  const seenTitles = new Set();
  const lines = [];

  for (const src of sources) {
    try {
      const xml = await fetchTextWithTimeout(src.url);
      const items = parseRssItems(xml, 20);
      let added = 0;
      for (const item of items) {
        if (seenTitles.has(item.title)) continue;
        seenTitles.add(item.title);
        const metaParts = [item.pubDate, item.source].filter(Boolean).join(' / ');
        const desc = item.description ? ` — ${item.description.slice(0, 200)}` : '';
        lines.push(`- ${item.title}${metaParts ? ` [${metaParts}]` : ''}${desc}`);
        added += 1;
      }
      console.log(`  [feed] ${src.label}: ${added} items`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`  [feed-warn] ${src.label} skipped: ${msg}`);
    }
  }

  return lines.join('\n');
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

async function researchLatestSlotNews(ai, models, targetMonths, todayJst, rssDigest) {
  const prompt = [
    `本日は ${todayJst}（日本時間）です。`,
    `対象導入月: ${targetMonths.join(', ')}`,
    'Google検索ツールを使って、日本のパチスロ・スマスロに関する以下の最新情報を客観的な事実・数値ベースで調査し、出典URLと合わせて箇条書きで整理してください。',
    '',
    '1. 今週・来月のスマスロ/パチスロ新台導入予定（機種名・メーカー・導入予定日・主なスペック）',
    '2. 直近3ヶ月以内または話題の既存スマスロ/パチスロ機種の最新解析（設定差・確定演出・AT終了画面・突破率・特殊モード等）',
    '3. メーカー公式発表・検定通過・業界トピック',
    '',
    '【厳守事項】',
    '- 未確認の数値・URLは絶対に捏造せず、確認できた事実・数値・URLのみ記載すること。',
    '- アプリ機能やシステム変更の話は一切含めないこと。',
    '',
    '【参考RSSダイジェスト】',
    rssDigest || '（RSS取得結果なし）',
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
      if (!text) throw new Error(`Gemini (${model}) の検索レポートが空でした`);
      return text;
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`  [search-warn] google_search step failed, continuing with RSS only: ${msg}`);
    return '';
  }
}

async function generateStructuredIssue(
  ai,
  models,
  todayJst,
  targetMonths,
  rssDigest,
  searchReport,
  recentMachines,
  previousTitle
) {
  const prompt = [
    'あなたは日本のパチスロ情報ニュースレター「パチスロニュース」の編集担当です。',
    '以下の調査結果（RSS + Web検索レポート）のみを根拠に、指定のJSONスキーマで最新号を1号作成してください。',
    '',
    `【発行日】${todayJst}`,
    `【対象月】${targetMonths.join(', ')}`,
    previousTitle ? `【前号タイトル（重複回避）】${previousTitle}` : '',
    '',
    '【記述トーン・掲載ルール（厳守）】',
    '- 掲載するのはパチスロ界の新情報（新台導入予定・公式発表・最新解析で判明した設定差や確定演出・業界トピック）のみ。',
    '- アプリの機能追加・UI変更・不具合修正・カタログ整備完了報告などのパッチノート的内容は絶対に記載しない。',
    '- 客観的な事実・数値・仕様のみを簡潔に記載し、「全ツッパ推奨」「即ヤメ厳禁」「絶対続行」「状況を見て押し引き」など主観的な立ち回りアドバイス表現は使わない。',
    '- 不明・未発表の数値は捏造せず省略するか、表内では "-" とする。',
    '- sourceUrl は調査結果に実在する http/https URL を優先し、URLの捏造は絶対にしない（不明なら省略可）。',
    '- title は事務的な日付タイトルではなく、目玉機種や注目トピックがひと目で伝わる特集見出しにする。',
    '- 折りたたみ前の見出し（headline）だけで何の機種・何の情報か分かるように簡潔に書く。',
    '- 重要トピック・設定差速報は paragraphs（2〜4段落）および必要に応じて table を盛り込む。',
    '- catalogId は下記の登録済みリストと完全一致する場合のみ設定する。',
    '',
    '【登録済みスロット機種（catalogId: 機種名）】',
    recentMachines.join('\n'),
    '',
    '【Web検索リサーチ結果】',
    searchReport || '（なし）',
    '',
    '【RSSダイジェスト】',
    rssDigest || '（なし）',
  ]
    .filter(Boolean)
    .join('\n');

  return callWithFallback(models, async (model) => {
    console.log(`  Calling Gemini structured output: ${model}`);
    const interaction = await ai.interactions.create({
      model,
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: NEWS_RESPONSE_SCHEMA,
      },
      store: false,
    });
    const text = interaction.output_text;
    if (!text?.trim()) {
      throw new Error(`Gemini (${model}) からのニュース JSON 出力が空でした`);
    }
    return JSON.parse(text);
  });
}

function formatSummaryMarkdown(issue) {
  const itemCount = issue.sections.reduce((acc, s) => acc + s.items.length, 0);
  const lines = [
    `## パチスロニュース自動更新 (${issue.date})`,
    '',
    `- **タイトル**: ${issue.title}`,
    `- **セクション数**: ${issue.sections.length} / **記事数**: ${itemCount}`,
    '',
  ];
  for (const s of issue.sections) {
    lines.push(`### ${s.title} (\`${s.category}\`)`);
    for (const item of s.items) {
      lines.push(`- ${item.headline}`);
    }
    lines.push('');
  }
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
  const targetMonths = getDefaultTargetMonths();

  console.log(`News update date (JST): ${todayJst}`);
  console.log(`Target months: ${targetMonths.join(', ')}`);
  console.log(`Model candidates: ${models.join(' -> ')}${opts.dryRun ? ' (dry-run)' : ''}`);

  const { metaPath, meta, validCatalogIds, recentMachines } = loadCatalogContext();
  const existingIssues = existsSync(NEWS_PATH)
    ? JSON.parse(readFileSync(NEWS_PATH, 'utf-8'))
    : [];
  const previousTitle = Array.isArray(existingIssues) ? existingIssues[0]?.title || '' : '';

  console.log('Step 1: Collecting RSS feeds...');
  const rssDigest = await collectRssDigest(targetMonths);

  const ai = new GoogleGenAI({ apiKey });

  console.log('Step 2: Researching latest slot news with Google Search grounding...');
  const searchReport = await researchLatestSlotNews(ai, models, targetMonths, todayJst, rssDigest);

  if (!rssDigest.trim() && !searchReport.trim()) {
    console.warn('No RSS or search data collected. Skipping news update.');
    writeGitHubOutput('news_updated', 'false');
    return;
  }

  console.log('Step 3: Generating structured NewsletterIssue...');
  const rawIssue = await generateStructuredIssue(
    ai,
    models,
    todayJst,
    targetMonths,
    rssDigest,
    searchReport,
    recentMachines,
    previousTitle
  );

  const sanitized = sanitizeNewsletterIssue(rawIssue, validCatalogIds, todayJst);
  if (!sanitized) {
    console.warn('Generated newsletter issue did not pass validation. Skipping update.');
    writeGitHubOutput('news_updated', 'false');
    return;
  }

  const summaryMd = formatSummaryMarkdown(sanitized);
  if (opts.summaryFile) {
    writeFileSync(opts.summaryFile, summaryMd, 'utf-8');
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summaryMd}\n`, 'utf-8');
  }

  if (opts.dryRun) {
    writeGitHubOutput('news_updated', 'true');
    console.log(`\n--- Dry-run summary ---\n${summaryMd}`);
    return;
  }

  const merged = mergeNewsletterIssues(existingIssues, sanitized, 20);
  writeFileSync(NEWS_PATH, `${JSON.stringify(merged, null, 2)}\n`, 'utf-8');

  meta.updatedAt = todayJst;
  writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf-8');

  writeGitHubOutput('news_updated', 'true');
  console.log(`Updated data/news.json (${merged.length} issues) and meta.json (${todayJst}).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
