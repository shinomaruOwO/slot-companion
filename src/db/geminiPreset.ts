import type { CounterIconId, CounterRarity, MachineCounterDef } from './types';

const GEMINI_CONFIG_KEY = 'slot-companion:gemini-preset-config';
const FETCH_TIMEOUT_MS = 30000;

export const DEFAULT_GEMINI_MODEL = 'gemini-3.6-flash';

export const GEMINI_MODEL_OPTIONS = [
  { id: 'gemini-3.6-flash', label: 'gemini-3.6-flash（標準・推奨）' },
  { id: 'gemini-3.8-flash', label: 'gemini-3.8-flash（高精度）' },
  { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite（高速・軽量）' },
] as const;

export interface GeminiPresetConfig {
  apiKey: string;
  model: string;
}

export interface GroundingSource {
  title: string;
  url: string;
}

export interface GeneratedMachinePreset {
  name: string;
  memo: string;
  counterDefs: MachineCounterDef[];
  sources: GroundingSource[];
}

const VALID_ICONS = new Set<CounterIconId>([
  'cherry',
  'watermelon',
  'bell',
  'grape',
  'replay',
  'chance',
  'seven',
  'star',
  'trophy',
  'medal',
]);

export function loadGeminiPresetConfig(): GeminiPresetConfig {
  try {
    const raw = window.localStorage.getItem(GEMINI_CONFIG_KEY);
    if (!raw) return { apiKey: '', model: DEFAULT_GEMINI_MODEL };
    const parsed = JSON.parse(raw) as Partial<GeminiPresetConfig>;
    return {
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '',
      model:
        typeof parsed.model === 'string' && parsed.model.trim()
          ? parsed.model.trim()
          : DEFAULT_GEMINI_MODEL,
    };
  } catch {
    return { apiKey: '', model: DEFAULT_GEMINI_MODEL };
  }
}

export function saveGeminiPresetConfig(config: GeminiPresetConfig): void {
  try {
    window.localStorage.setItem(
      GEMINI_CONFIG_KEY,
      JSON.stringify({
        apiKey: config.apiKey.trim(),
        model: config.model.trim() || DEFAULT_GEMINI_MODEL,
      })
    );
  } catch {
    // localStorage 利用不可時は無視
  }
}

export function hasGeminiApiKey(): boolean {
  return loadGeminiPresetConfig().apiKey.length > 0;
}

function buildMachinePresetPrompt(query: string): string {
  return [
    'あなたはパチスロ・パチンコの設定判別データ作成アシスタントです。',
    '必ず Google 検索で最新の解析情報（P-WORLD、ちょんぼりすた、DMMぱちタウン、一撃、なな徹 等）を確認したうえで、指定機種の設定判別・小役カウンター用プリセットJSONを作成してください。',
    '',
    `対象機種（またはキーワード）: ${query.trim()}`,
    '',
    '出力ルール（厳守）:',
    '1. 説明文や前置きは一切書かず、JSONオブジェクトのみを出力すること。',
    '2. "name" は P-WORLD 等の正式機種名にすること。',
    '3. "memo" は設定判別の軸・注意点を日本語で1〜2文（120文字以内目安）に簡潔にまとめること。',
    '4. "counterDefs" は設定差が大きく実戦中に手動カウントする価値が高い要素を 2〜5 個に厳選すること（パチンコ機種で小役カウント不要な場合は空配列 [] でも可）。',
    '5. 各 counterDefs 要素の仕様:',
    '   - "label": 簡潔な項目名（例: "5枚役", "スイカ → CZ当選"）',
    '   - "kind": "count"（出現回数カウント）または "rate"（分子/分母の当選率カウント）',
    '   - "icon": "cherry" | "watermelon" | "bell" | "grape" | "replay" | "chance" | "seven" | "star" | "trophy" | "medal" のいずれか',
    '   - "rarity": "normal" または "strong"（AT直撃・上位CZ・強レア役などは "strong"）',
    '   - "showPerGame": kind が "count" のとき総G数から 1/xx を表示するなら true、直撃回数メモ等なら false',
    '   - "denomLabel": kind が "rate" のときの分母ラベル（例: "スイカ", "CZ初当り"）',
    '   - "numerLabel": kind が "rate" のときの分子ラベル（例: "当選", "発光"）',
    '   - "combineGroup": 複数項目を合算表示したい場合のみ共通グループ名（不要なら省略または空文字）',
    '   - "referenceText": 設定1〜6の参考解析値（例: "設定1: 1/38.1 / 2: 1/36.8 / ... / 6: 1/22.5"）',
    '',
    '出力JSONスキーマ:',
    '{',
    '  "name": "正式機種名",',
    '  "memo": "設定判別の要点メモ",',
    '  "counterDefs": [',
    '    {',
    '      "label": "項目名",',
    '      "kind": "count",',
    '      "icon": "bell",',
    '      "rarity": "normal",',
    '      "showPerGame": true,',
    '      "referenceText": "設定1: ... 〜 設定6: ..."',
    '    }',
    '  ]',
    '}',
  ].join('\n');
}

function extractJsonObjectText(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace < 0 || lastBrace <= firstBrace) {
    throw new Error('AIの応答からJSONデータを抽出できませんでした');
  }
  return candidate.slice(firstBrace, lastBrace + 1);
}

function makeCounterDefId(index: number): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ai-def-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Gemini のテキスト応答から GeneratedMachinePreset（sources除く）を安全にパース・正規化する
 */
export function parseGeminiMachinePresetText(
  rawText: string,
  fallbackName: string
): Omit<GeneratedMachinePreset, 'sources'> {
  const jsonText = extractJsonObjectText(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('AIの応答JSONの構文が不正でした。もう一度お試しください');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('AIの応答形式が不正です');
  }

  const record = parsed as Record<string, unknown>;
  const name =
    typeof record.name === 'string' && record.name.trim()
      ? record.name.trim()
      : fallbackName.trim();
  if (!name) {
    throw new Error('機種名を取得できませんでした');
  }

  const memo = typeof record.memo === 'string' ? record.memo.trim() : '';
  const rawDefs = Array.isArray(record.counterDefs) ? record.counterDefs : [];

  const counterDefs: MachineCounterDef[] = [];
  for (let i = 0; i < rawDefs.length && counterDefs.length < 10; i += 1) {
    const item = rawDefs[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const d = item as Record<string, unknown>;
    const label = typeof d.label === 'string' ? d.label.trim() : '';
    if (!label) continue;

    const kind = d.kind === 'rate' ? 'rate' : 'count';
    const rawIcon = typeof d.icon === 'string' ? (d.icon.trim() as CounterIconId) : undefined;
    const icon = rawIcon && VALID_ICONS.has(rawIcon) ? rawIcon : undefined;
    const rarity: CounterRarity = d.rarity === 'strong' ? 'strong' : 'normal';
    const combineGroup =
      typeof d.combineGroup === 'string' && d.combineGroup.trim()
        ? d.combineGroup.trim()
        : undefined;
    const referenceText = typeof d.referenceText === 'string' ? d.referenceText.trim() : '';

    if (kind === 'rate') {
      const denomLabel =
        typeof d.denomLabel === 'string' && d.denomLabel.trim() ? d.denomLabel.trim() : '試行';
      const numerLabel =
        typeof d.numerLabel === 'string' && d.numerLabel.trim() ? d.numerLabel.trim() : '当選';
      counterDefs.push({
        id: makeCounterDefId(i),
        label,
        kind: 'rate',
        icon,
        rarity,
        ...(combineGroup ? { combineGroup } : {}),
        denomLabel,
        numerLabel,
        referenceText,
      });
    } else {
      const showPerGame = typeof d.showPerGame === 'boolean' ? d.showPerGame : true;
      counterDefs.push({
        id: makeCounterDefId(i),
        label,
        kind: 'count',
        icon,
        rarity,
        ...(combineGroup ? { combineGroup } : {}),
        showPerGame,
        referenceText,
      });
    }
  }

  return { name, memo, counterDefs };
}

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
    groundingMetadata?: {
      groundingChunks?: Array<{
        web?: { uri?: string; title?: string };
      }>;
    };
  }>;
  error?: {
    message?: string;
    status?: string;
    code?: number;
  };
}

/**
 * Gemini API（Google検索グラウンディング有効）を使って Web から機種プリセットを自動取得する
 */
export async function fetchMachinePresetFromGemini(
  machineQuery: string,
  configOverride?: Partial<GeminiPresetConfig>
): Promise<GeneratedMachinePreset> {
  const query = machineQuery.trim();
  if (!query) {
    throw new Error('検索したい機種名を入力してください');
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('オフラインのためWebから取得できません');
  }

  const saved = loadGeminiPresetConfig();
  const apiKey = (configOverride?.apiKey ?? saved.apiKey).trim();
  const model = (configOverride?.model ?? saved.model).trim() || DEFAULT_GEMINI_MODEL;

  if (!apiKey) {
    throw new Error('Gemini APIキーが未設定です。設定画面から登録してください');
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: buildMachinePresetPrompt(query) }],
          },
        ],
        tools: [{ google_search: {} }],
        generationConfig: {
          temperature: 0.2,
        },
      }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`AI検索がタイムアウトしました（${Math.round(FETCH_TIMEOUT_MS / 1000)}秒）`);
    }
    throw new Error('Gemini APIとの通信に失敗しました。ネットワーク接続を確認してください');
  } finally {
    globalThis.clearTimeout(timer);
  }

  let data: GeminiGenerateContentResponse;
  try {
    data = (await res.json()) as GeminiGenerateContentResponse;
  } catch {
    throw new Error(`Gemini APIから不正な応答を受信しました（HTTP ${res.status}）`);
  }

  if (!res.ok) {
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      throw new Error(
        data.error?.message
          ? `APIキーまたはモデル設定エラー: ${data.error.message}`
          : 'Gemini APIキーが無効か権限がありません'
      );
    }
    if (res.status === 429) {
      throw new Error('Gemini APIの利用上限（レート制限）に達しました。少し待ってからお試しください');
    }
    throw new Error(data.error?.message || `Gemini APIエラー（HTTP ${res.status}）`);
  }

  const candidate = data.candidates?.[0];
  const rawText = (candidate?.content?.parts ?? [])
    .map((p) => (typeof p.text === 'string' ? p.text : ''))
    .join('\n')
    .trim();

  if (!rawText) {
    throw new Error('AIから機種情報を取得できませんでした。機種名を少し変えてお試しください');
  }

  const parsed = parseGeminiMachinePresetText(rawText, query);

  const sources: GroundingSource[] = [];
  const seenUrls = new Set<string>();
  for (const chunk of candidate?.groundingMetadata?.groundingChunks ?? []) {
    const uri = chunk.web?.uri?.trim();
    if (!uri || seenUrls.has(uri)) continue;
    if (!/^https?:\/\//i.test(uri)) continue;
    seenUrls.add(uri);
    sources.push({
      title: chunk.web?.title?.trim() || uri,
      url: uri,
    });
    if (sources.length >= 4) break;
  }

  return {
    ...parsed,
    sources,
  };
}
