import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GoogleGenAI } from '@google/genai';
import {
  filterAndSanitizeNewMachines,
  formatUpdateSummaryMarkdown,
  getDefaultTargetMonths,
  getJstDateString,
} from './catalog-update-lib.mjs';

const ROOT = process.cwd();
const PRESETS_DIR = join(ROOT, 'data', 'presets');
const DEFAULT_MODEL = 'gemini-4-hydrogen';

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
    model: process.env.GEMINI_MODEL || DEFAULT_MODEL,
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
      opts.model = arg.slice('--model='.length).trim() || DEFAULT_MODEL;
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

async function researchNewMachines(ai, model, targetMonths) {
  const prompt = [
    `日本のパチスロ・パチンコ業界における ${targetMonths.join(' および ')} に全国導入予定・導入済みの主要新台を Google 検索で徹底的に調査してください。`,
    '',
    '【調査対象】',
    '- パチスロ（スマスロ AT / スマスロ BT / スマスロ A+ART・介入 / ジャグラー / メダル Aタイプ / メダルAT）',
    '- パチンコ（ミドル・LT / ライトミドル / 甘デジ・遊パチ）',
    '- 情報源は P-WORLD、DMMぱちタウン、ちょんぼりすた、一撃、メーカー公式発表など信頼できる情報のみを採用し、噂段階や導入月未定の台は除外してください。',
    '',
    '【各機種について箇条書きで整理してほしい項目】',
    '1. 正式機種名・よくある略称',
    '2. メーカー名',
    '3. 全国導入月（YYYY-MM）',
    '4. 種別（スマスロAT / スマスロBT / スマスロA+ART / ジャグラー / メダルAタイプ / メダルAT / パチンコミドル・LT / ライトミドル / 甘デジ）',
    '5. 主要スペック・判別ポイントやボーダー目安',
    '6. 実戦中にカウントしやすい判別項目（レア役確率、CZ当選率、終了画面・トロフィー示唆、RUSH/LT突入率など）',
  ].join('\n');

  const interaction = await ai.interactions.create({
    model,
    input: prompt,
    tools: [{ type: 'google_search' }],
    store: false,
  });

  const text = interaction.output_text;
  if (!text || !text.trim()) {
    throw new Error('Gemini からの調査結果が空でした');
  }
  return text;
}

async function extractStructuredCandidates(ai, model, targetMonths, researchText, existingNames) {
  const prompt = [
    '以下の新台調査レポートから、まだ既存カタログに登録されていない新台だけを抽出し、指定の JSON スキーマで出力してください。',
    '',
    `【対象導入月】${targetMonths.join(', ')}`,
    '※対象導入月以外の機種は出力しないでください。',
    '',
    '【既存カタログに登録済みの機種名（これらは重複するため絶対に除外すること）】',
    existingNames.join(' / '),
    '',
    '【厳守ルール】',
    '- 確実に導入月が判明している実在機種のみを出力し、推測や架空の機種は絶対に含めないこと。',
    '- category は以下の9種類のいずれかのみ：',
    '  smart-at, smart-bt, smart-a-art, juggler, medal-normal, medal-at, pachinko-middle, pachinko-light, pachinko-ama',
    '- counterDefs の label に「初当り」という文字列は絶対に含めないこと（例：「AT初当り」「ボーナス初当り」は禁止）。',
    '- counterDefs は kind="count" の場合は showPerGame を指定し、kind="rate" の場合は denomLabel と numerLabel を指定すること。',
    '- 新規登録すべき未登録機種が1件もない場合は { "machines": [] } を返すこと。',
    '',
    '【新台調査レポート】',
    researchText,
  ].join('\n');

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
    throw new Error('Gemini からの構造化 JSON 出力が空でした');
  }

  const parsed = JSON.parse(text);
  return Array.isArray(parsed.machines) ? parsed.machines : [];
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error('環境変数 GEMINI_API_KEY が設定されていません');
  }

  console.log(`Target months: ${opts.months.join(', ')}`);
  console.log(`Model: ${opts.model}${opts.dryRun ? ' (dry-run)' : ''}`);

  const { metaPath, meta, byCategory, allMachines } = loadExistingCatalog();

  // プロンプト軽量化のため、直近〜今後の機種名を中心に一覧化（最大250件）
  const recentExistingNames = allMachines
    .slice()
    .sort((a, b) => (b.releaseMonth || '0000-00').localeCompare(a.releaseMonth || '0000-00'))
    .slice(0, 250)
    .map((m) => m.name);

  const ai = new GoogleGenAI({ apiKey });

  console.log('Step 1: Researching new machines with Google Search grounding...');
  const researchText = await researchNewMachines(ai, opts.model, opts.months);

  console.log('Step 2: Extracting structured catalog entries...');
  const rawCandidates = await extractStructuredCandidates(
    ai,
    opts.model,
    opts.months,
    researchText,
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

  // カテゴリ別JSONの先頭に追加して保存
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

  meta.updatedAt = getJstDateString();
  writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf-8');

  console.log(`Updated ${touchedCategories.size} category file(s) and meta.json (${meta.updatedAt}).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
