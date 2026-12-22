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

