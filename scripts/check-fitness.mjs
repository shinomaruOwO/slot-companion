#!/usr/bin/env node
/**
 * アーキテクチャ・品質フィットネス関数（Fitness Functions）
 * 1. 循環依存（Circular Import）ゼロ
 * 2. Robert C. Martin 外部依存数 Ce <= 20
 * 3. TypeScript 回避記法（any / @ts-ignore / @ts-expect-error）ゼロ
 * 4. XSS危険API（dangerouslySetInnerHTML / innerHTML）ゼロ
 * 5. target="_blank" の noopener 漏れゼロ
 * 6. index.html に maximum-scale=1.0 が再混入していないこと & CSP が設定されていること
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');
const MAX_FAN_OUT_CE = 20;

function walk(dir) {
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) result.push(full);
  }
  return result;
}

const files = walk(SRC_DIR);
const failures = [];
const importGraph = new Map();

for (const file of files) {
  const rel = path.relative(SRC_DIR, file).replace(/\\/g, '/');
  const content = fs.readFileSync(file, 'utf8');

  if (/\b(:\s*any\b|as\s+any\b|<any>)/.test(content)) {
    failures.push(`[TypeSafety] ${rel}: 'any' の使用が検出されました`);
  }
  if (/@ts-ignore|@ts-expect-error/.test(content)) {
    failures.push(`[TypeSafety] ${rel}: @ts-ignore / @ts-expect-error が検出されました`);
  }
  if (/dangerouslySetInnerHTML|\.innerHTML\s*=/.test(content)) {
    failures.push(`[Security] ${rel}: XSS危険API（dangerouslySetInnerHTML/innerHTML）が検出されました`);
  }
  const blankMatches = content.match(/<a[^>]*target=["']_blank["'][^>]*>/g) || [];
  for (const m of blankMatches) {
    if (!/noopener/.test(m)) {
      failures.push(`[Security] ${rel}: target="_blank" に rel="noopener" がありません`);
    }
  }

  const deps = [];
  const importRe = /(?:import|export)[\s\S]*?from\s+['"]([^'"]+)['"]/g;
  for (const match of content.matchAll(importRe)) {
    const spec = match[1];
    if (spec?.startsWith('.')) {
      const base = path.resolve(path.dirname(file), spec);
      const candidates = [
        `${base}.ts`,
        `${base}.tsx`,
        path.join(base, 'index.ts'),
        path.join(base, 'index.tsx'),
      ];
      const resolved = candidates.find((c) => fs.existsSync(c));
      if (resolved) {
        deps.push(path.relative(SRC_DIR, resolved).replace(/\\/g, '/'));
      }
    }
  }
  const uniqueDeps = [...new Set(deps)];
  importGraph.set(rel, uniqueDeps);

  if (uniqueDeps.length > MAX_FAN_OUT_CE) {
    failures.push(
      `[Architecture] ${rel}: 外部依存数 Ce=${uniqueDeps.length} が上限 (${MAX_FAN_OUT_CE}) を超過しています`
    );
  }
}

// 循環依存チェック
const visited = new Set();
const recStack = new Set();
function dfs(node, trail) {
  visited.add(node);
  recStack.add(node);
  for (const next of importGraph.get(node) ?? []) {
    if (!visited.has(next)) {
      dfs(next, [...trail, next]);
    } else if (recStack.has(next)) {
      const idx = trail.indexOf(next);
      failures.push(`[Architecture] 循環依存を検出: ${trail.slice(idx).concat(next).join(' -> ')}`);
    }
  }
  recStack.delete(node);
}
for (const node of importGraph.keys()) {
  if (!visited.has(node)) dfs(node, [node]);
}

// index.html の A11y / CSP チェック
const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
if (/maximum-scale\s*=\s*1(\.0)?|user-scalable\s*=\s*(no|0)/i.test(indexHtml)) {
  failures.push('[A11y] index.html の viewport にピンチズーム阻害設定が含まれています');
}
if (!/http-equiv=["']Content-Security-Policy["']/i.test(indexHtml)) {
  failures.push('[Security] index.html に Content-Security-Policy メタタグが設定されていません');
}

if (failures.length > 0) {
  console.error(`FAIL: アーキテクチャ・品質フィットネス関数で ${failures.length} 件の違反を検出しました:`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(
  `[Fitness] OK: ${files.length} ファイルを検証（循環依存0件 / 全ファイル Ce<=${MAX_FAN_OUT_CE} / any 0件 / XSS危険API 0件 / CSP・A11y OK）`
);
