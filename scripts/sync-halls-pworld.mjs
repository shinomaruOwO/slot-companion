import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const HALLS_DIR = join(process.cwd(), 'data', 'halls');
const isApply = process.argv.includes('--apply');
const MIN_FETCH_RATIO = 0.8;

const PREFS = [
  { slug: 'tokyo', label: '東京都', file: 'tokyo.json' },
  { slug: 'kanagawa', label: '神奈川県', file: 'kanagawa.json' },
  { slug: 'saitama', label: '埼玉県', file: 'saitama.json' },
];

function getJstTodayKey() {
  const jstMs = Date.now() + 9 * 60 * 60 * 1000;
  const d = new Date(jstMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function normalizeKey(name) {
  return String(name || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s　・･:：.．\-－〜~()（）【】『』「」☆★!！?？/／]/g, '');
}

function decodeHtml(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, '')
    .trim();
}

function extractArea(address, prefecture) {
  let rest = address.trim();
  if (rest.startsWith(prefecture)) {
    rest = rest.slice(prefecture.length).trim();
  }
  const seirei = rest.match(/^((?:横浜市|川崎市|相模原市|さいたま市)[^\s\d０-９]+?区)/);
  if (seirei) return seirei[1];
  const city = rest.match(/^([^\s\d０-９]+?[区市町村])/);
  if (city) return city[1];
  const gun = rest.match(/^([^\s\d０-９]+?郡[^\s\d０-９]+?[町村])/);
  if (gun) return gun[1];
  return rest.slice(0, 12) || prefecture;
}

function extractSlotRateLabel(ratesHtml) {
  const spans = [...ratesHtml.matchAll(/<span[^>]*data-type="s"[^>]*>([^<]+)<\/span>/gi)].map((m) =>
    decodeHtml(m[1])
  );
  for (const s of spans) {
    const m = s.match(/1000円\/(\d+)枚/);
    if (m) {
      const n = Number(m[1]);
      if (n >= 40 && n <= 60) return `${n}枚貸`;
    }
  }
  return undefined;
}

function parsePageHalls(html, prefLabel, prefSlug, todayKey) {
  const items = [];
  const blocks = html.split('<div class="hallList-item js-hallList-item">').slice(1);
  for (const block of blocks) {
    const linkMatch = block.match(
      /<h2 class="hallList-item-name">\s*<a[^>]*href=["']?([^"'\s>]+)["']?[^>]*>([\s\S]*?)<\/a>/i
    );
    if (!linkMatch) continue;
    const href = linkMatch[1];
    const name = decodeHtml(linkMatch[2]);
    if (!name) continue;

    const slugMatch = href.match(/\/([^/]+)\.htm/i);
    const hallSlug = slugMatch ? slugMatch[1].toLowerCase().replace(/[^a-z0-9_-]/g, '-') : '';
    if (!hallSlug) continue;
    const pworldUrl = /^https?:\/\//i.test(href)
      ? href
      : `https://www.p-world.co.jp${href.startsWith('/') ? '' : '/'}${href}`;

    const addrMatch = block.match(
      /<p class="hallList-item-address[^"]*">([\s\S]*?)<a class="hallList-item-nearhall"/i
    );
    const address = addrMatch ? decodeHtml(addrMatch[1]) : '';
    const area = extractArea(address, prefLabel);

    const ratesMatch = block.match(/<p class="hallList-item-rates">([\s\S]*?)<\/p>/i);
    const rateLabel = ratesMatch ? extractSlotRateLabel(ratesMatch[1]) : undefined;

    items.push({
      catalogId: `hall-${prefSlug}-${hallSlug}`,
      name,
      prefecture: prefLabel,
      area,
      ...(rateLabel ? { exchangeRateLabel: rateLabel } : {}),
      infoUrls: { pworld: pworldUrl },
      verifiedAt: todayKey,
    });
  }
  return items;
}

async function fetchPrefHalls(pref, todayKey) {
  const firstUrl = `https://www.p-world.co.jp/${pref.slug}/halls`;
  const firstRes = await fetch(firstUrl);
  if (!firstRes.ok) throw new Error(`${pref.slug} page 1 HTTP ${firstRes.status}`);
  const firstHtml = await firstRes.text();

  const totalMatch = firstHtml.match(/全\s*([\d,]+)\s*件/);
  const totalCount = totalMatch ? Number(totalMatch[1].replace(/,/g, '')) : 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / 50));
  console.log(`[${pref.label}] P-WORLD公開件数=${totalCount}, ページ数=${totalPages}`);

  const all = [...parsePageHalls(firstHtml, pref.label, pref.slug, todayKey)];

  for (let page = 2; page <= totalPages; page += 1) {
    await new Promise((r) => setTimeout(r, 120));
    const url = `https://www.p-world.co.jp/${pref.slug}/halls?page=${page}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`[${pref.label}] page ${page} HTTP ${res.status}`);
    }
    const html = await res.text();
    all.push(...parsePageHalls(html, pref.label, pref.slug, todayKey));
  }
  return all;
}

async function main() {
  const todayKey = getJstTodayKey();
  console.log(
    `[halls:sync] 実行日=${todayKey} モード=${isApply ? 'APPLY（ファイル更新）' : 'DRY-RUN（確認のみ）'}`
  );

  const pendingWrites = [];

  for (const pref of PREFS) {
    const filePath = join(HALLS_DIR, pref.file);
    const existing = JSON.parse(readFileSync(filePath, 'utf-8'));

    const existingByKey = new Map();
    const existingIds = new Set();
    for (const h of existing) {
      existingIds.add(h.catalogId);
      existingByKey.set(normalizeKey(h.name), h);
      for (const alias of h.aliases ?? []) {
        existingByKey.set(normalizeKey(alias), h);
      }
    }

    const fetched = await fetchPrefHalls(pref, todayKey);
    if (existing.length > 0 && fetched.length < existing.length * MIN_FETCH_RATIO) {
      throw new Error(
        `[${pref.label}] 取得件数 (${fetched.length}件) が既存 (${existing.length}件) の80%未満のため中断しました`
      );
    }

    const fetchedKeys = new Set(fetched.map((item) => normalizeKey(item.name)));
    let updatedCount = 0;
    const addedNames = [];

    for (const item of fetched) {
      const key = normalizeKey(item.name);
      const matched = existingByKey.get(key);
      if (matched) {
        matched.verifiedAt = todayKey;
        matched.infoUrls = { pworld: item.infoUrls.pworld };
        updatedCount += 1;
        continue;
      }

      let candidateId = item.catalogId;
      if (existingIds.has(candidateId)) {
        let idx = 2;
        while (existingIds.has(`${candidateId}-${idx}`)) idx += 1;
        candidateId = `${candidateId}-${idx}`;
      }

      const newEntry = { ...item, catalogId: candidateId };
      existing.push(newEntry);
      existingIds.add(candidateId);
      existingByKey.set(key, newEntry);
      addedNames.push(`${newEntry.name} (${newEntry.area})`);
    }

    const missingCandidates = [];
    for (const h of existing) {
      const keys = [normalizeKey(h.name), ...(h.aliases ?? []).map(normalizeKey)];
      if (!keys.some((k) => fetchedKeys.has(k))) {
        missingCandidates.push(`${h.name} (${h.area})`);
      }
    }

    console.log(
      `[${pref.label}] 確認=${updatedCount}件, 新規追加=${addedNames.length}件, 未掲載(閉店/改名候補)=${missingCandidates.length}件`
    );
    if (addedNames.length > 0) {
      console.log(`  + 新規追加: ${addedNames.slice(0, 15).join(', ')}${addedNames.length > 15 ? ' ...' : ''}`);
    }
    if (missingCandidates.length > 0) {
      console.log(
        `  ? 閉店/改名候補(自動削除なし): ${missingCandidates.slice(0, 15).join(', ')}${
          missingCandidates.length > 15 ? ' ...' : ''
        }`
      );
    }

    pendingWrites.push({ filePath, data: existing });
  }

  if (isApply) {
    for (const w of pendingWrites) {
      writeFileSync(w.filePath, `${JSON.stringify(w.data, null, 2)}\n`, 'utf-8');
    }
    const metaPath = join(HALLS_DIR, 'meta.json');
    const meta = JSON.parse(readFileSync(metaPath, 'utf-8'));
    meta.updatedAt = todayKey;
    writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf-8');
    console.log(`[halls:sync] ファイルを更新しました (meta.updatedAt=${todayKey})`);
  } else {
    console.log('[halls:sync] DRY-RUN のためファイルは変更していません（反映するには --apply を付与）');
  }
}

main().catch((err) => {
  console.error('[halls:sync] エラー:', err instanceof Error ? err.message : err);
  process.exit(1);
});
