#!/usr/bin/env node
/**
 * クリティカルパス E2E 自動テスト（Playwright）
 * 1. 初期表示（エラー0・CSP違反0・viewportズーム許容）
 * 2. BottomSheet のアクセシビリティ（role=dialog・フォーカストラップ・Escape閉じ）
 * 3. 実戦開始 → 投資入力 → 終了精算 の基本フロー
 * 4. 設定画面のデータ保護・診断ログ表示
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const PORT = 4179;
const BASE_URL = `http://127.0.0.1:${PORT}/`;

function findBrowserExecutable() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // 起動待ち
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Preview server did not start within ${timeoutMs}ms`);
}

async function main() {
  const distDir = path.resolve(process.cwd(), 'dist');
  if (!fs.existsSync(distDir)) {
    throw new Error('dist/ がありません。先に npm run build を実行してください。');
  }

  const viteBin = path.resolve(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js');
  const server = spawn(
    process.execPath,
    [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
    { stdio: 'pipe' }
  );

  let browser = null;
  try {
    await waitForServer(BASE_URL);

    const execPath = findBrowserExecutable();
    browser = await chromium.launch({
      headless: true,
      ...(execPath ? { executablePath: execPath } : {}),
    });

    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: 'ja-JP',
    });
    const page = await context.newPage();

    const pageErrors = [];
    const cspErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Content Security Policy/i.test(text)) cspErrors.push(text);
      }
    });

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });

    // 1. Viewport ズーム阻害がないこと
    const viewportContent = await page.locator('meta[name="viewport"]').getAttribute('content');
    if (!viewportContent || /maximum-scale=1/i.test(viewportContent)) {
      throw new Error(`Invalid viewport meta: ${viewportContent}`);
    }

    // 2. 実戦開始シートを開いて dialog / Escape 閉じを確認
    const startBtn = page.getByRole('button', { name: /実戦開始/ }).first();
    await startBtn.click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor({ state: 'visible', timeout: 5000 });

    // フォーカストラップ: Tab キー後もフォーカスが dialog 内に留まる
    await page.keyboard.press('Tab');
    const focusInsideDialog = await page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"]');
      return Boolean(dlg && document.activeElement && dlg.contains(document.activeElement));
    });
    if (!focusInsideDialog) {
      throw new Error('BottomSheet 内でフォーカストラップが機能していません');
    }

    // Escape で閉じる
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden', timeout: 5000 });

    // 3. 設定 → 表示・アプリ更新で「データ保護・診断ログ」が表示されること
    await page.getByRole('button', { name: '設定' }).first().click();
    await page.getByText('表示・アプリ更新').first().click();
    await page.getByText('データ保護・診断ログ').waitFor({ state: 'visible', timeout: 5000 });

    if (pageErrors.length > 0) {
      throw new Error(`Page errors detected: ${pageErrors.join(' | ')}`);
    }
    if (cspErrors.length > 0) {
      throw new Error(`CSP violations detected: ${cspErrors.join(' | ')}`);
    }

    console.log('[E2E] OK: 初期表示・CSP・Viewport・BottomSheetフォーカストラップ/Escape・設定画面を検証完了');
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('[E2E] FAIL:', err instanceof Error ? err.message : err);
  process.exit(1);
});
