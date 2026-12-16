#!/usr/bin/env node
/**
 * パフォーマンス予算ゲート（Fitness Function）
 * ビルド成果物のメインJSチャンク gzip サイズが予算（170 KB）以内であることを検証する。
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const DIST_ASSETS = path.resolve(process.cwd(), 'dist', 'assets');
const MAIN_JS_GZIP_BUDGET_KB = 170;
const MAIN_CSS_GZIP_BUDGET_KB = 25;

if (!fs.existsSync(DIST_ASSETS)) {
  console.error('ERROR: dist/assets が見つかりません。先に npm run build を実行してください。');
  process.exit(1);
}

const files = fs.readdirSync(DIST_ASSETS);
const mainJs = files.find((f) => /^index-.*\.js$/.test(f));
const mainCss = files.find((f) => /^index-.*\.css$/.test(f));

if (!mainJs) {
  console.error('ERROR: メインJSバンドル (index-*.js) が見つかりません。');
  process.exit(1);
}

function gzipSizeKb(filePath) {
  const buf = fs.readFileSync(filePath);
  const gz = zlib.gzipSync(buf, { level: 9 });
  return { rawKb: buf.length / 1024, gzipKb: gz.length / 1024 };
}

const jsSize = gzipSizeKb(path.join(DIST_ASSETS, mainJs));
let failed = false;

console.log(
  `[Budget] Main JS (${mainJs}): raw ${jsSize.rawKb.toFixed(2)} KB / gzip ${jsSize.gzipKb.toFixed(2)} KB (budget <= ${MAIN_JS_GZIP_BUDGET_KB} KB)`
);
if (jsSize.gzipKb > MAIN_JS_GZIP_BUDGET_KB) {
  console.error(
    `FAIL: メインJSのgzipサイズ (${jsSize.gzipKb.toFixed(2)} KB) が予算 (${MAIN_JS_GZIP_BUDGET_KB} KB) を超過しました。`
  );
  failed = true;
}

if (mainCss) {
  const cssSize = gzipSizeKb(path.join(DIST_ASSETS, mainCss));
  console.log(
    `[Budget] Main CSS (${mainCss}): raw ${cssSize.rawKb.toFixed(2)} KB / gzip ${cssSize.gzipKb.toFixed(2)} KB (budget <= ${MAIN_CSS_GZIP_BUDGET_KB} KB)`
  );
  if (cssSize.gzipKb > MAIN_CSS_GZIP_BUDGET_KB) {
    console.error(
      `FAIL: メインCSSのgzipサイズ (${cssSize.gzipKb.toFixed(2)} KB) が予算 (${MAIN_CSS_GZIP_BUDGET_KB} KB) を超過しました。`
    );
    failed = true;
  }
}

if (failed) {
  process.exit(1);
}
console.log('[Budget] OK: すべてのパフォーマンス予算を満たしています。');
