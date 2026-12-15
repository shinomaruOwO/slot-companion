import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GoogleGenAI } from '@google/genai';
import {
  buildGoogleNewsRssUrls,
  filterAndSanitizeNewMachines,
  formatUpdateSummaryMarkdown,
  getDefaultTargetMonths,
  getJstDateString,
  parseRssItems,
  prependCatalogAnnouncement,
} from './catalog-update-lib.mjs';

const ROOT = process.cwd();
const PRESETS_DIR = join(ROOT, 'data', 'presets');
const DEFAULT_MODELS = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
const FETCH_TIMEOUT_MS = 15000;

const EXTRA_RSS_FEEDS = [
  { label: 'ちょんぼりすた RSS', url: 'https://chonborista.com/feed/' },
];

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    machines: {
      type: 'array',
      description: '未登録の新台機種リスト。該当がなければ空配列。',
      items: {
        type: 'object',
        properties: {
          catalogId: {
            type: 'string',
            description: '一意のkebab-case英数字ID（例: l-hokuto-tensei-2, e-eva-17）',
          },
          category: {
            type: 'string',
            enum: [
              'smart-at',
              'smart-bt',
              'smart-a-art',
              'juggler',
              'medal-normal',
              'medal-at',
              'pachinko-middle',
              'pachinko-light',
              'pachinko-ama',
            ],
          },
          name: {
            type: 'string',
            description: '正式機種名（例: L アサルトリリィ、e Re:ゼロから始める異世界生活 鬼がかり2）',
          },
          aliases: {
            type: 'array',
            items: { type: 'string' },
            description: 'よく使われる略称・通称（2〜4件）',
          },
          maker: {
            type: 'string',
            description: 'メーカー名（例: サミー, SANKYO, 大都技研, 山佐, ユニバーサル, 京楽 等）',
          },
          releaseMonth: {
            type: 'string',
            description: '全国導入月（YYYY-MM 形式）',
          },
          tags: {
            type: 'array',
            items: { type: 'string' },
            description: '任意タグ（例: スマパチ, LT, BT, ボーナストリガー 等）',
          },
          memo: {
            type: 'string',
            description: '主要スペックや設定判別・ボーダー目安の簡潔な1〜2文メモ',
          },
          counterDefs: {
            type: 'array',
            description: '設定判別や実戦カウント用項目（1〜3件）。labelに「初当り」は絶対に含めないこと。',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                label: { type: 'string' },
                kind: { type: 'string', enum: ['count', 'rate'] },
                icon: {
                  type: 'string',
                  enum: [
                    'cherry',
                    'watermelon',
                    'bell',
                    'grape',
                    'replay',
                    'chance',
                    'seven',
                    'bar',
                    'cz',
                    'screen',
                    'star',
                    'trophy',
                    'miss',
                    'medal',
                  ],
                },
                rarity: { type: 'string', enum: ['normal', 'strong'] },
                showPerGame: { type: 'boolean' },
                denomLabel: { type: 'string' },
                numerLabel: { type: 'string' },
                referenceText: { type: 'string' },
              },
              required: ['id', 'label', 'kind', 'icon', 'rarity', 'referenceText'],
            },
          },
        },
        required: [
          'catalogId',
          'category',
          'name',
          'aliases',
          'maker',
          'releaseMonth',
          'memo',
          'counterDefs',
        ],
      },
    },
  },
  required: ['machines'],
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

function loadExistingCatalog() {
  const metaPath = join(PRESETS_DIR, 'meta.json');
  const meta = JSON.parse(readFileSync(metaPath, 'utf-8'));
  const byCategory = new Map();
  const allMachines = [];

  for (const filename of meta.files) {
    const filePath = join(PRESETS_DIR, filename);
    const items = JSON.parse(readFileSync(filePath, 'utf-8'));
    const category = filename.replace(/\.json$/, '');
    byCategory.set(category, { filePath, items });
    allMachines.push(...items);
  }

  return { metaPath, meta, byCategory, allMachines };
}

function writeGitHubOutput(key, value) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;
  appendFileSync(outputPath, `${key}=${value}\n`, 'utf-8');
}

async function fetchTextWithTimeout(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'slot-companion-catalog-updater/1.0 (+https://github.com)',
        Accept: 'application/rss+xml, application/xml, text/xml, text/plain, */*',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function collectNewsFeeds(targetMonths) {
  const sources = [...buildGoogleNewsRssUrls(targetMonths), ...EXTRA_RSS_FEEDS];
  const seenTitles = new Set();
  const collectedLines = [];

  for (const src of sources) {
    try {
      const xml = await fetchTextWithTimeout(src.url);
      const items = parseRssItems(xml, 25);
      let addedFromSrc = 0;
      for (const item of items) {
        if (seenTitles.has(item.title)) continue;
        seenTitles.add(item.title);
        const metaParts = [item.pubDate, item.source].filter(Boolean).join(' / ');
        const desc = item.description ? ` — ${item.description.slice(0, 180)}` : '';
        collectedLines.push(`- ${item.title}${metaParts ? ` [${metaParts}]` : ''}${desc}`);
        addedFromSrc += 1;
      }
      console.log(`  [feed] ${src.label}: ${addedFromSrc} items`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`  [feed-warn] ${src.label} skipped: ${msg}`);
    }
  }

  return collectedLines.join('\n');
}

async function extractStructuredCandidates(ai, models, targetMonths, feedText, existingNames) {
  const prompt = [
    'あなたは日本のパチスロ・パチンコ新台カタログの編集担当です。',
    '以下の最新ニュース・RSSフィード情報から、まだ既存カタログに登録されていない新台だけを抽出し、指定の JSON スキーマで出力してください。',
    '',
    `【対象導入月】${targetMonths.join(', ')}`,
    '※対象導入月以外の機種は出力しないでください。',
    '',
    '【既存カタログに登録済みの機種名（重複するため絶対に除外すること）】',
    existingNames.join(' / '),
    '',
    '【厳守ルール】',
    '- ニュース・RSS情報に根拠がある実在の新台のみを出力し、架空の機種や推測だけの機種は絶対に含めないこと。',
    '- メーカー名や導入月がニュース本文・一般的な公開情報から特定できる機種のみを出力すること。',
    '- category は以下の9種類のいずれかのみ：',
    '  smart-at（スマスロAT）, smart-bt（スマスロBT）, smart-a-art（スマスロA+ART・介入）,',
    '  juggler（ジャグラー）, medal-normal（メダルAタイプ・介入）, medal-at（メダルAT）,',
    '  pachinko-middle（ミドル・LT）, pachinko-light（ライトミドル）, pachinko-ama（甘デジ・遊パチ）',
    '- counterDefs の label に「初当り」という文字列は絶対に含めないこと（例：「AT初当り」「ボーナス初当り」は禁止）。',
    '- counterDefs は kind="count" の場合は showPerGame を指定し、kind="rate" の場合は denomLabel と numerLabel を指定すること。',
    '- 新規登録すべき未登録機種が1件もない場合は { "machines": [] } を返すこと。',
    '',
    '【収集した最新新台ニュース・RSS一覧】',
    feedText || '（フィード取得結果なし）',
  ].join('\n');

  let lastError = null;
  for (const model of models) {
    try {
      console.log(`  Calling Gemini model: ${model}`);
      const interaction = await ai.interactions.create({
        model,
        input: prompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RESPONSE_SCHEMA,
        },
        store: false,
      });

      const text = interaction.output_text;
      if (!text || !text.trim()) {
        throw new Error(`Gemini (${model}) からの構造化 JSON 出力が空でした`);
      }

      const parsed = JSON.parse(text);
      return Array.isArray(parsed.machines) ? parsed.machines : [];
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

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error('環境変数 GEMINI_API_KEY が設定されていません');
  }

  const models = opts.model
    ? [opts.model, ...DEFAULT_MODELS.filter((m) => m !== opts.model)]
    : DEFAULT_MODELS;

  console.log(`Target months: ${opts.months.join(', ')}`);
  console.log(`Model candidates: ${models.join(' -> ')}${opts.dryRun ? ' (dry-run)' : ''}`);

  const { metaPath, meta, byCategory, allMachines } = loadExistingCatalog();

  const recentExistingNames = allMachines
    .slice()
    .sort((a, b) => (b.releaseMonth || '0000-00').localeCompare(a.releaseMonth || '0000-00'))
    .slice(0, 250)
    .map((m) => m.name);

  console.log('Step 1: Collecting public RSS feeds for new machines...');
  const feedText = await collectNewsFeeds(opts.months);
  if (!feedText.trim()) {
    console.warn('No feed items were collected. Skipping update.');
    writeGitHubOutput('added_count', '0');
    return;
  }

  const ai = new GoogleGenAI({ apiKey });

  console.log('Step 2: Extracting structured catalog entries with Gemini (Free Tier compatible)...');
  const rawCandidates = await extractStructuredCandidates(
    ai,
    models,
    opts.months,
    feedText,
    recentExistingNames
  );
  console.log(`Candidates returned by Gemini: ${rawCandidates.length}`);

  const { added, skipped } = filterAndSanitizeNewMachines(rawCandidates, allMachines, opts.months);

  for (const s of skipped) {
    console.log(`  [skip] ${s.name}: ${s.reason}`);
  }

  if (added.length === 0) {
    console.log('No new machines to add.');
    writeGitHubOutput('added_count', '0');
    return;
  }

  console.log(`New machines to add: ${added.length}`);
  for (const m of added) {
    console.log(`  [add] ${m.releaseMonth} [${m.category}] ${m.name} (${m.maker}) -> ${m.catalogId}`);
  }

  const summaryMd = formatUpdateSummaryMarkdown(added, opts.months);
  if (opts.summaryFile) {
    writeFileSync(opts.summaryFile, summaryMd, 'utf-8');
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summaryMd}\n`, 'utf-8');
  }
  writeGitHubOutput('added_count', String(added.length));

  if (opts.dryRun) {
    console.log('\n--- Dry-run summary ---\n' + summaryMd);
    return;
  }

  const touchedCategories = new Set();
  for (const m of added) {
    const bucket = byCategory.get(m.category);
    if (!bucket) continue;
    bucket.items.unshift(m);
    touchedCategories.add(m.category);
  }

  for (const category of touchedCategories) {
    const bucket = byCategory.get(category);
    writeFileSync(bucket.filePath, `${JSON.stringify(bucket.items, null, 2)}\n`, 'utf-8');
  }

  const todayJst = getJstDateString();
  meta.updatedAt = todayJst;
  meta.announcements = prependCatalogAnnouncement(meta.announcements, added, todayJst);
  writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf-8');

  console.log(`Updated ${touchedCategories.size} category file(s) and meta.json (${meta.updatedAt}).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
