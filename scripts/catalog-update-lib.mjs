export const VALID_CATEGORIES = new Set([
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

export const VALID_ICONS = new Set([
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
]);

/**
 * src/db/normalize.ts の normalizeCompareKey と同一ロジック
 */
export function normalizeCompareKey(name) {
  return String(name ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s　・･:：.．\-－〜~()（）【】『』「」☆★!！?？/／]/g, '');
}

/**
 * 基準日（デフォルトは現在JST）から対象月配列（当月・翌月）を返す
 */
export function getDefaultTargetMonths(now = new Date()) {
  const jstMs = now.getTime() + 9 * 60 * 60 * 1000;
  const jst = new Date(jstMs);
  const year = jst.getUTCFullYear();
  const month = jst.getUTCMonth(); // 0-based

  const formatYm = (y, m0) => {
    const d = new Date(Date.UTC(y, m0, 1));
    const yy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    return `${yy}-${mm}`;
  };

  return [formatYm(year, month), formatYm(year, month + 1)];
}

/**
 * JST の YYYY-MM-DD を返す
 */
export function getJstDateString(now = new Date()) {
  const jstMs = now.getTime() + 9 * 60 * 60 * 1000;
  const jst = new Date(jstMs);
  const y = jst.getUTCFullYear();
  const m = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(jst.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function slugifyCatalogId(rawId, fallbackPrefix = 'machine') {
  const cleaned = String(rawId ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || `${fallbackPrefix}-${Date.now().toString(36)}`;
}

function buildFallbackCounterDefs(catalogId, category) {
  if (category.startsWith('pachinko-')) {
    return [
      {
        id: `${catalogId}-rush`,
        label: 'RUSH / LT突入',
        kind: 'rate',
        icon: 'trophy',
        rarity: 'normal',
        denomLabel: '初当り',
        numerLabel: '突入',
        referenceText: 'RUSH・LT突入率を記録',
      },
    ];
  }
  if (category === 'juggler' || category === 'medal-normal') {
    return [
      {
        id: `${catalogId}-grape`,
        label: 'ブドウ / ベル',
        kind: 'count',
        icon: 'grape',
        rarity: 'normal',
        showPerGame: true,
        referenceText: '通常時のメイン小役カウント',
      },
      {
        id: `${catalogId}-reg`,
        label: 'REG',
        kind: 'count',
        icon: 'star',
        rarity: 'strong',
        showPerGame: true,
        referenceText: '設定差の大きいREG出現率を確認',
      },
    ];
  }
  return [
    {
      id: `${catalogId}-rare-cz`,
      label: 'レア役 → CZ当選',
      kind: 'rate',
      icon: 'chance',
      rarity: 'normal',
      denomLabel: 'レア役',
      numerLabel: 'CZ当選',
      referenceText: 'レア役からのCZ当選率を記録',
    },
    {
      id: `${catalogId}-hint`,
      label: '終了画面・トロフィー示唆',
      kind: 'count',
      icon: 'trophy',
      rarity: 'normal',
      showPerGame: false,
      referenceText: '終了画面やトロフィー示唆の出現回数メモ',
    },
  ];
}

export function sanitizeCounterDefs(rawDefs, catalogId, category) {
  const defs = [];
  const usedDefIds = new Set();

  if (Array.isArray(rawDefs)) {
    for (let i = 0; i < rawDefs.length; i += 1) {
      const item = rawDefs[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;

      const label = typeof item.label === 'string' ? item.label.trim() : '';
      if (!label) continue;
      // 初当り系カウンターはビルドスクリプトおよびテストで禁止されているため除外
      if (/初当り/.test(label)) continue;

      const rawId = typeof item.id === 'string' && item.id.trim()
        ? slugifyCatalogId(item.id, `${catalogId}-def`)
        : `${catalogId}-def-${i + 1}`;
      let id = rawId;
      let suffix = 2;
      while (usedDefIds.has(id)) {
        id = `${rawId}-${suffix}`;
        suffix += 1;
      }
      usedDefIds.add(id);

      const kind = item.kind === 'rate' ? 'rate' : 'count';
      const rawIcon = typeof item.icon === 'string' ? item.icon.trim() : '';
      const icon = VALID_ICONS.has(rawIcon) ? rawIcon : kind === 'rate' ? 'chance' : 'star';
      const rarity = item.rarity === 'strong' ? 'strong' : 'normal';
      const referenceText =
        typeof item.referenceText === 'string' ? item.referenceText.trim() : '';

      if (kind === 'rate') {
        defs.push({
          id,
          label,
          kind: 'rate',
          icon,
          rarity,
          denomLabel:
            typeof item.denomLabel === 'string' && item.denomLabel.trim()
              ? item.denomLabel.trim()
              : '試行',
          numerLabel:
            typeof item.numerLabel === 'string' && item.numerLabel.trim()
              ? item.numerLabel.trim()
              : '当選',
          referenceText,
        });
      } else {
        defs.push({
          id,
          label,
          kind: 'count',
          icon,
          rarity,
          showPerGame: typeof item.showPerGame === 'boolean' ? item.showPerGame : true,
          referenceText,
        });
      }
    }
  }

  return defs.length > 0 ? defs : buildFallbackCounterDefs(catalogId, category);
}

/**
 * 既存カタログと候補リストを照合し、安全な新規追加エントリのみ抽出する
 */
export function filterAndSanitizeNewMachines(rawCandidates, existingMachines, allowedMonths = null) {
  const existingIds = new Set();
  const existingNameKeys = new Set();

  for (const m of existingMachines) {
    if (m.catalogId) existingIds.add(m.catalogId);
    if (m.name) existingNameKeys.add(normalizeCompareKey(m.name));
    if (Array.isArray(m.aliases)) {
      for (const alias of m.aliases) {
        const key = normalizeCompareKey(alias);
        if (key) existingNameKeys.add(key);
      }
    }
  }

  const allowedMonthSet =
    Array.isArray(allowedMonths) && allowedMonths.length > 0 ? new Set(allowedMonths) : null;

  const added = [];
  const skipped = [];

  for (const raw of Array.isArray(rawCandidates) ? rawCandidates : []) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;

    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    const maker = typeof raw.maker === 'string' ? raw.maker.trim() : '';
    const category = typeof raw.category === 'string' ? raw.category.trim() : '';
    const releaseMonth = typeof raw.releaseMonth === 'string' ? raw.releaseMonth.trim() : '';

    if (!name || !maker) {
      skipped.push({ name: name || '(不明)', reason: '機種名またはメーカー名が欠落' });
      continue;
    }
    if (!VALID_CATEGORIES.has(category)) {
      skipped.push({ name, reason: `不正なカテゴリー: ${category}` });
      continue;
    }
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(releaseMonth)) {
      skipped.push({ name, reason: `不正な導入月: ${releaseMonth}` });
      continue;
    }
    if (allowedMonthSet && !allowedMonthSet.has(releaseMonth)) {
      skipped.push({ name, reason: `対象外の導入月: ${releaseMonth}` });
      continue;
    }

    const nameKey = normalizeCompareKey(name);
    if (!nameKey || existingNameKeys.has(nameKey)) {
      skipped.push({ name, reason: '既存カタログと機種名が重複' });
      continue;
    }

    const catalogId = slugifyCatalogId(raw.catalogId, category);
    if (existingIds.has(catalogId)) {
      skipped.push({ name, reason: `既存カタログと catalogId が重複 (${catalogId})` });
      continue;
    }

    const aliases = Array.isArray(raw.aliases)
      ? Array.from(
          new Set(
            raw.aliases
              .filter((a) => typeof a === 'string' && a.trim().length > 0)
              .map((a) => a.trim())
              .filter((a) => normalizeCompareKey(a) !== nameKey)
          )
        )
      : [];

    const tags = Array.isArray(raw.tags)
      ? Array.from(
          new Set(
            raw.tags
              .filter((t) => typeof t === 'string' && t.trim().length > 0)
              .map((t) => t.trim())
          )
        )
      : [];

    const memo =
      typeof raw.memo === 'string' && raw.memo.trim()
        ? raw.memo.trim()
        : `${maker}の新台。主要スペックや判別要素をメモ。`;

    const counterDefs = sanitizeCounterDefs(raw.counterDefs, catalogId, category);

    const infoUrls = sanitizeInfoUrls(raw.infoUrls);
    const quickSpec = sanitizeQuickSpec(raw.quickSpec);

    const entry = {
      catalogId,
      category,
      name,
      aliases,
      maker,
      releaseMonth,
      ...(tags.length > 0 ? { tags } : {}),
      ...(infoUrls ? { infoUrls } : {}),
      ...(quickSpec ? { quickSpec } : {}),
      memo,
      counterDefs,
    };

    existingIds.add(catalogId);
    existingNameKeys.add(nameKey);
    added.push(entry);
  }

  return { added, skipped };
}

export function sanitizeInfoUrls(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const chonborista =
    typeof raw.chonborista === 'string' &&
    raw.chonborista.trim().startsWith('https://chonborista.com/')
      ? raw.chonborista.trim()
      : undefined;
  const dmm =
    typeof raw.dmm === 'string' && raw.dmm.trim().startsWith('https://p-town.dmm.com/machines/')
      ? raw.dmm.trim()
      : undefined;
  if (!chonborista && !dmm) return undefined;
  return {
    ...(chonborista ? { chonborista } : {}),
    ...(dmm ? { dmm } : {}),
  };
}

export function sanitizeQuickSpec(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const pick = (v) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  const specType = pick(raw.specType);
  const coinPrice = pick(raw.coinPrice);
  const firstHit = pick(raw.firstHit);
  const payoutOrBorder = pick(raw.payoutOrBorder);
  const ceilingAndQuit = pick(raw.ceilingAndQuit);
  const keyMetrics = Array.isArray(raw.keyMetrics)
    ? raw.keyMetrics
        .filter((k) => typeof k === 'string' && k.trim().length > 0)
        .map((k) => k.trim())
        .slice(0, 6)
    : [];
  if (
    !specType &&
    !coinPrice &&
    !firstHit &&
    !payoutOrBorder &&
    !ceilingAndQuit &&
    keyMetrics.length === 0
  ) {
    return undefined;
  }
  return {
    ...(specType ? { specType } : {}),
    ...(coinPrice ? { coinPrice } : {}),
    ...(firstHit ? { firstHit } : {}),
    ...(payoutOrBorder ? { payoutOrBorder } : {}),
    ...(ceilingAndQuit ? { ceilingAndQuit } : {}),
    ...(keyMetrics.length > 0 ? { keyMetrics } : {}),
  };
}

/**
 * Markdown 形式の更新サマリーを生成（PR本文・Step Summary用）
 */
export function formatUpdateSummaryMarkdown(added, targetMonths) {
  const lines = [
    `## 共通カタログ 新台自動追加（対象月: ${targetMonths.join(', ')}）`,
    '',
    `新規追加: **${added.length}機種**`,
    '',
    '| 導入月 | カテゴリー | 機種名 | メーカー | catalogId |',
    '| :--- | :--- | :--- | :--- | :--- |',
  ];

  for (const m of added) {
    lines.push(`| ${m.releaseMonth} | \`${m.category}\` | ${m.name} | ${m.maker} | \`${m.catalogId}\` |`);
  }

  lines.push(
    '',
    '### 確認ポイント',
    '- 機種名・メーカー・導入月に誤りがないか',
    '- カテゴリー分類や判別項目（`counterDefs`）に不自然な点がないか',
    '- 問題なければこのままマージすると GitHub Pages へ自動デプロイされます'
  );

  return lines.join('\n');
}

function decodeXmlEntities(text) {
  return String(text ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * RSS 2.0 XML から記事のタイトル・日付・概要を抽出する
 */
export function parseRssItems(xml, maxItems = 25) {
  const items = [];
  const itemRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  for (const match of String(xml ?? '').matchAll(itemRegex)) {
    if (items.length >= maxItems) break;
    const block = match[1];
    const pick = (tag) => {
      const m = block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
      return m ? decodeXmlEntities(m[1]) : '';
    };
    const title = pick('title');
    if (!title) continue;
    const pubDate = pick('pubDate');
    const description = pick('description');
    const source = pick('source');
    items.push({ title, pubDate, description, source });
  }

  return items;
}

/**
 * meta.json に保存する「新台追加のお知らせ」エントリを生成し、先頭に追記する（最大10件保持）
 */
export function prependCatalogAnnouncement(existingAnnouncements, added, dateStr) {
  const prev = Array.isArray(existingAnnouncements) ? existingAnnouncements : [];
  const idSuffix = Date.now().toString(36).slice(-4);
  const entry = {
    id: `${dateStr}-${added.length}-${idSuffix}`,
    date: dateStr,
    addedCount: added.length,
    machines: added.map((m) => ({
      catalogId: m.catalogId,
      name: m.name,
      category: m.category,
      maker: m.maker,
      releaseMonth: m.releaseMonth,
    })),
  };
  return [entry, ...prev].slice(0, 10);
}

/**
 * 対象月配列（YYYY-MM）から Google News RSS 検索URL一覧を生成する
 */
export function buildGoogleNewsRssUrls(targetMonths) {
  const urls = [];
  for (const ym of targetMonths) {
    const [year, monthStr] = ym.split('-');
    const month = Number(monthStr);
    const queries = [
      `スマスロ パチスロ 新台 ${year}年${month}月 導入`,
      `パチンコ スマパチ 新台 ${year}年${month}月 導入`,
    ];
    for (const q of queries) {
      const encoded = encodeURIComponent(q);
      urls.push({
        label: `${ym} (${q})`,
        url: `https://news.google.com/rss/search?q=${encoded}&hl=ja&gl=JP&ceid=JP:ja`,
      });
    }
  }
  return urls;
}

const VALID_NEWS_CATEGORIES = new Set(['new_machine', 'analysis', 'topic']);
const VALID_VISIT_MEDIA = new Set(['slopachi', 'sevens']);

function sanitizeHttpUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.href;
  } catch {
    return '';
  }
}

/**
 * NewsletterIssue の生JSONを検証・正規化する。
 * 必須項目（title / summary / 1件以上の有効セクション）が欠ける場合は null を返す。
 */
export function sanitizeNewsletterIssue(rawIssue, validCatalogIds, dateStr) {
  if (!rawIssue || typeof rawIssue !== 'object' || Array.isArray(rawIssue)) return null;

  const fallbackDate = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr ?? ''))
    ? String(dateStr)
    : getJstDateString();
  const rawDate = typeof rawIssue.date === 'string' ? rawIssue.date.trim() : '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : fallbackDate;

  const rawId = typeof rawIssue.id === 'string' ? rawIssue.id.trim() : '';
  const id = rawId || `news-${date}`;

  const title = typeof rawIssue.title === 'string' ? rawIssue.title.trim() : '';
  const summary = typeof rawIssue.summary === 'string' ? rawIssue.summary.trim() : '';
  if (!title || !summary) return null;

  const catalogIdSet = validCatalogIds instanceof Set ? validCatalogIds : new Set();
  const sections = [];

  for (const rawSection of Array.isArray(rawIssue.sections) ? rawIssue.sections : []) {
    if (!rawSection || typeof rawSection !== 'object' || Array.isArray(rawSection)) continue;
    const category = typeof rawSection.category === 'string' ? rawSection.category.trim() : '';
    const sectionTitle = typeof rawSection.title === 'string' ? rawSection.title.trim() : '';
    if (!VALID_NEWS_CATEGORIES.has(category) || !sectionTitle) continue;

    const items = [];
    for (const rawItem of Array.isArray(rawSection.items) ? rawSection.items : []) {
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) continue;
      const headline = typeof rawItem.headline === 'string' ? rawItem.headline.trim() : '';
      const detail = typeof rawItem.detail === 'string' ? rawItem.detail.trim() : '';
      if (!headline || !detail) continue;

      const rawCatalogId = typeof rawItem.catalogId === 'string' ? rawItem.catalogId.trim() : '';
      const catalogId = rawCatalogId && catalogIdSet.has(rawCatalogId) ? rawCatalogId : undefined;

      const paragraphs = Array.isArray(rawItem.paragraphs)
        ? rawItem.paragraphs
            .filter((p) => typeof p === 'string' && p.trim().length > 0)
            .map((p) => p.trim())
        : [];

      let table;
      if (rawItem.table && typeof rawItem.table === 'object' && !Array.isArray(rawItem.table)) {
        const headers = Array.isArray(rawItem.table.headers)
          ? rawItem.table.headers
              .filter((h) => typeof h === 'string' && h.trim().length > 0)
              .map((h) => h.trim())
          : [];
        const rows = Array.isArray(rawItem.table.rows)
          ? rawItem.table.rows
              .filter((r) => Array.isArray(r) && r.length > 0)
              .map((r) => r.map((cell) => String(cell ?? '').trim() || '-'))
          : [];
        if (headers.length > 0 && rows.length > 0) {
          const caption =
            typeof rawItem.table.caption === 'string' && rawItem.table.caption.trim()
              ? rawItem.table.caption.trim()
              : undefined;
          table = {
            ...(caption ? { caption } : {}),
            headers,
            rows,
          };
        }
      }

      const validUrl = sanitizeHttpUrl(rawItem.sourceUrl);
      const sourceUrl =
        validUrl || `https://www.google.com/search?q=${encodeURIComponent(headline)}`;
      const rawSourceLabel =
        typeof rawItem.sourceLabel === 'string' ? rawItem.sourceLabel.trim() : '';
      const sourceLabel = rawSourceLabel || '関連記事を検索する';

      items.push({
        headline,
        detail,
        ...(catalogId ? { catalogId } : {}),
        ...(paragraphs.length > 0 ? { paragraphs } : {}),
        ...(table ? { table } : {}),
        sourceUrl,
        sourceLabel,
      });
    }

    if (items.length > 0) {
      sections.push({
        category,
        title: sectionTitle,
        items,
      });
    }
  }

  if (sections.length === 0) return null;

  return {
    id,
    date,
    title,
    summary,
    sections,
  };
}

/**
 * 既存ニュースレター配列に最新号をマージする（同日差し替え・先頭追加・件数上限）
 */
export function mergeNewsletterIssues(existingIssues, newIssue, maxIssues = 20) {
  const prev = Array.isArray(existingIssues) ? existingIssues : [];
  if (!newIssue) return prev.slice(0, maxIssues);

  const filtered = prev.filter((issue) => issue && issue.date !== newIssue.date);
  return [newIssue, ...filtered].slice(0, maxIssues);
}

function buildVisitDedupeKey(item) {
  const sortedPerformers = [...item.performers]
    .map((p) => normalizeCompareKey(p))
    .filter(Boolean)
    .sort()
    .join(',');
  return `${item.dateKey}|${item.media}|${sortedPerformers}|${normalizeCompareKey(item.prefecture)}`;
}

function normalizeVisitCandidate(raw, allowedMonthSet) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

  const dateKey = typeof raw.dateKey === 'string' ? raw.dateKey.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  if (allowedMonthSet && !allowedMonthSet.has(dateKey.slice(0, 7))) return null;

  const media = typeof raw.media === 'string' ? raw.media.trim() : '';
  if (!VALID_VISIT_MEDIA.has(media)) return null;

  const prefecture = typeof raw.prefecture === 'string' ? raw.prefecture.trim() : '';
  if (!prefecture) return null;

  const performers = Array.isArray(raw.performers)
    ? Array.from(
        new Set(
          raw.performers
            .filter((p) => typeof p === 'string' && p.trim().length > 0)
            .map((p) => p.trim())
        )
      )
    : [];
  if (performers.length === 0) return null;

  const hallName = typeof raw.hallName === 'string' ? raw.hallName.trim() : '';
  const area = typeof raw.area === 'string' && raw.area.trim() ? raw.area.trim() : undefined;
  const note = typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim() : undefined;
  const rawId = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
  const fallbackId = `${media}-${dateKey}-${performers.join('-')}-${hallName || prefecture}`;
  const id = slugifyCatalogId(rawId || fallbackId, `${media}-${dateKey}`);

  return {
    id,
    dateKey,
    media,
    performers,
    hallName,
    prefecture,
    ...(area ? { area } : {}),
    ...(note ? { note } : {}),
  };
}

/**
 * 既存の来店スケジュールと新規候補をマージし、対象月フィルタ・重複排除・ソートを行う
 */
export function mergeVisitSchedule(existingData, rawCandidates, allowedMonths, updatedAt) {
  const allowedMonthSet =
    Array.isArray(allowedMonths) && allowedMonths.length > 0 ? new Set(allowedMonths) : null;
  const existingItems =
    existingData && typeof existingData === 'object' && Array.isArray(existingData.items)
      ? existingData.items
      : [];

  const mergedByKey = new Map();

  const upsert = (item) => {
    const key = buildVisitDedupeKey(item);
    const prev = mergedByKey.get(key);
    if (!prev) {
      mergedByKey.set(key, item);
      return;
    }

    // 同一キーで片方に店舗名があり片方が空なら、店舗名ありを優先して補完する
    const pickHall = prev.hallName || item.hallName;
    const base = !prev.hallName && item.hallName ? item : prev;
    mergedByKey.set(key, {
      ...base,
      hallName: pickHall,
      ...(base.area || prev.area || item.area ? { area: base.area || prev.area || item.area } : {}),
      ...(base.note || prev.note || item.note ? { note: base.note || prev.note || item.note } : {}),
    });
  };

  for (const raw of existingItems) {
    const normalized = normalizeVisitCandidate(raw, allowedMonthSet);
    if (normalized) upsert(normalized);
  }
  for (const raw of Array.isArray(rawCandidates) ? rawCandidates : []) {
    const normalized = normalizeVisitCandidate(raw, allowedMonthSet);
    if (normalized) upsert(normalized);
  }

  const usedIds = new Set();
  const dedupedItems = [];
  for (const item of mergedByKey.values()) {
    let id = item.id;
    let suffix = 2;
    while (usedIds.has(id)) {
      id = `${item.id}-${suffix}`;
      suffix += 1;
    }
    usedIds.add(id);
    dedupedItems.push({ ...item, id });
  }

  dedupedItems.sort(
    (a, b) =>
      a.dateKey.localeCompare(b.dateKey) ||
      a.prefecture.localeCompare(b.prefecture, 'ja') ||
      a.media.localeCompare(b.media) ||
      a.id.localeCompare(b.id)
  );

  const safeUpdatedAt = /^\d{4}-\d{2}-\d{2}$/.test(String(updatedAt ?? ''))
    ? String(updatedAt)
    : getJstDateString();

  return {
    updatedAt: safeUpdatedAt,
    items: dedupedItems,
  };
}

