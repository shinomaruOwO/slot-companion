#!/usr/bin/env node
/**
 * クリティカルパス E2E 自動テスト（Playwright）
 * 1. 初期表示（エラー0・CSP違反0・viewportズーム許容）
 * 2. 実戦開始（手動入力） → 投資入力（+5,000円） → 終了精算（BottomSheet フォーカストラップ & 回収入力） → ホーム反映
 * 3. データ画面・設定画面（ストレージ・ローカル診断ログ）遷移
 * 4. BottomSheet の Escape 閉じ確認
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
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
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

async function assertNoHorizontalOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  if (metrics.scrollWidth > metrics.clientWidth) {
    throw new Error(
      `[LAY-01] ${label} で横オーバーフローが発生しています: scrollWidth=${metrics.scrollWidth} > clientWidth=${metrics.clientWidth}`
    );
  }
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
    await assertNoHorizontalOverflow(page, '初期ホーム');

    // 1. Viewport ズーム阻害がないこと
    const viewportContent = await page.locator('meta[name="viewport"]').getAttribute('content');
    if (!viewportContent || /maximum-scale=1/i.test(viewportContent)) {
      throw new Error(`Invalid viewport meta: ${viewportContent}`);
    }

    // 2. 年月ピッカー（BottomSheet）の dialog / フォーカストラップ / Escape 閉じを確認
    await page.getByRole('button', { name: '年月を選択' }).click();
    const pickerDialog = page.getByRole('dialog');
    await pickerDialog.waitFor({ state: 'visible', timeout: 5000 });
    await page.keyboard.press('Tab');
    const focusInsideDialog = await page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"]');
      return Boolean(dlg && document.activeElement && dlg.contains(document.activeElement));
    });
    if (!focusInsideDialog) {
      throw new Error('BottomSheet 内でフォーカストラップが機能していません');
    }
    await page.keyboard.press('Escape');
    await pickerDialog.waitFor({ state: 'hidden', timeout: 5000 });

    // 2.5. 実戦追加シート（ManualSessionSheet）の左右入力欄の上端が揃っていること
    await page.getByRole('button', { name: 'この日に実戦を追加' }).locator('visible=true').first().click();
    const manualDialog = page.getByRole('dialog', { name: '実戦を追加' });
    await manualDialog.waitFor({ state: 'visible', timeout: 5000 });
    const manualAlign = await manualDialog.evaluate(() => {
      const invest = document.querySelector('#manual-invest');
      const recovery = document.querySelector('#manual-recovery');
      const carryIn = document.querySelector('#manual-carry-in-medals');
      const recoveryMedals = document.querySelector('#manual-recovery-medals');
      return {
        investTop: invest ? invest.getBoundingClientRect().top : -1,
        recoveryTop: recovery ? recovery.getBoundingClientRect().top : -1,
        carryInTop: carryIn ? carryIn.getBoundingClientRect().top : -1,
        recoveryMedalsTop: recoveryMedals ? recoveryMedals.getBoundingClientRect().top : -1,
      };
    });
    if (Math.abs(manualAlign.investTop - manualAlign.recoveryTop) > 1.5) {
      throw new Error(
        `実戦追加の投資・回収入力欄が縦にズレています: invest=${manualAlign.investTop}, recovery=${manualAlign.recoveryTop}`
      );
    }
    if (Math.abs(manualAlign.carryInTop - manualAlign.recoveryMedalsTop) > 1.5) {
      throw new Error(
        `実戦追加の持込・回収メダル入力欄が縦にズレています: carryIn=${manualAlign.carryInTop}, recoveryMedals=${manualAlign.recoveryMedalsTop}`
      );
    }
    await manualDialog.getByRole('button', { name: '閉じる' }).click();
    await manualDialog.waitFor({ state: 'hidden', timeout: 5000 });

    // 3. 実戦開始（検索→カタログ機種選択） → 投資入力 → 終了精算 → ホーム反映
    await page
      .getByRole('navigation', { name: 'メインナビゲーション' })
      .locator('button', { hasText: '実戦' })
      .click();
    const startDialog = page.getByRole('dialog', { name: '実戦を開始' });
    await startDialog.waitFor({ state: 'visible', timeout: 5000 });

    await startDialog.getByRole('button', { name: '機種名で検索' }).click();
    const machineSearchInput = startDialog.locator('input[type="text"]').first();
    const boxBeforeSearch = await machineSearchInput.evaluate((el) => {
      const parent = el.parentElement;
      const icon = parent?.querySelector('svg');
      return {
        parentHeight: parent ? parent.getBoundingClientRect().height : 0,
        inputCenterY: el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2,
        iconCenterY: icon ? icon.getBoundingClientRect().top + icon.getBoundingClientRect().height / 2 : 0,
      };
    });
    await machineSearchInput.fill('マイジャグラーVI');
    const clearSearchBtn = startDialog.getByRole('button', { name: '検索をクリア' });
    await clearSearchBtn.waitFor({ state: 'visible', timeout: 5000 });
    const afterSearchMetrics = await machineSearchInput.evaluate((el) => {
      const parent = el.parentElement;
      const icon = parent?.querySelector('svg');
      const clearBtn = parent?.querySelector('button[aria-label="検索をクリア"]');
      return {
        parentHeight: parent ? parent.getBoundingClientRect().height : 0,
        inputCenterY: el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2,
        iconCenterY: icon ? icon.getBoundingClientRect().top + icon.getBoundingClientRect().height / 2 : 0,
        clearPosition: clearBtn ? window.getComputedStyle(clearBtn).position : '',
      };
    });
    if (afterSearchMetrics.clearPosition !== 'absolute') {
      throw new Error(`検索クリアボタンの position が absolute ではありません: ${afterSearchMetrics.clearPosition}`);
    }
    if (Math.abs(afterSearchMetrics.parentHeight - boxBeforeSearch.parentHeight) > 2) {
      throw new Error(
        `検索入力後に検索欄ラッパーの高さが変化しました: ${boxBeforeSearch.parentHeight} -> ${afterSearchMetrics.parentHeight}`
      );
    }
    if (Math.abs(afterSearchMetrics.iconCenterY - afterSearchMetrics.inputCenterY) > 2) {
      throw new Error(
        `検索アイコンの縦中心が入力欄からずれています: icon=${afterSearchMetrics.iconCenterY}, input=${afterSearchMetrics.inputCenterY}`
      );
    }
    await startDialog.getByRole('button', { name: /マイジャグラーVI/ }).first().click();
    await startDialog.getByRole('button', { name: '「マイジャグラーVI」で実戦を開始' }).click();

    // 実戦中画面でヘッダー統合設定シートが開閉でき、現金 +5,000円を追加できること
    await page.getByRole('button', { name: '稼働設定・機種や店舗を変更' }).click();
    const configDialog = page.getByRole('dialog', { name: '稼働設定・変更' });
    await configDialog.waitFor({ state: 'visible', timeout: 5000 });
    await page.keyboard.press('Escape');
    await configDialog.waitFor({ state: 'hidden', timeout: 5000 });

    const add5kBtn = page.getByRole('button', { name: '現金 5,000円追加' });
    await add5kBtn.waitFor({ state: 'visible', timeout: 5000 });
    await add5kBtn.click();
    // [FEED-01] 押下直後に視覚レシート +¥5,000 が表示されること
    await page.getByText('+¥5,000').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.getByText('¥5,000').first().waitFor({ state: 'visible', timeout: 5000 });
    await assertNoHorizontalOverflow(page, '実戦中');

    // [SAF-01] 一時退避ボタンでホームへ戻っても実戦は継続し、下部「実戦中」で復帰できること
    await page.getByRole('button', { name: 'ホームへ一時退避（実戦は継続）' }).click();
    const toastStatus = page.getByRole('status').filter({ hasText: '実戦は継続' }).first();
    await toastStatus.waitFor({ state: 'visible', timeout: 5000 });
    const toastBox = await toastStatus.boundingBox();
    if (!toastBox || toastBox.y < 400) {
      throw new Error(`Toast が上部ヘッダー付近に表示されています: y=${toastBox?.y ?? -1}`);
    }
    const activeNavBtn = page
      .getByRole('navigation', { name: 'メインナビゲーション' })
      .getByRole('button', { name: /実戦中/ });
    await activeNavBtn.waitFor({ state: 'visible', timeout: 5000 });
    await activeNavBtn.click();
    await page.getByRole('button', { name: '台移動' }).waitFor({ state: 'visible', timeout: 5000 });
    const legacyFinishCount = await page.getByRole('button', { name: '実戦終了' }).count();
    if (legacyFinishCount > 0) {
      throw new Error('稼働中画面に廃止された「実戦終了」ボタンが残っています');
    }

    // カレンダー画面へ戻り、「この日の収支を確定」から回収 12,000円を入力して記録
    await page.getByRole('button', { name: 'ホームへ一時退避（実戦は継続）' }).click();
    await page.getByRole('button', { name: 'この日の収支を確定' }).click();
    const finishDialog = page.getByRole('dialog', { name: '実戦を終了' });
    await finishDialog.waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('#finish-recovery').fill('12000');
    await finishDialog.getByRole('button', { name: '実戦を記録', exact: true }).click();
    await finishDialog.waitFor({ state: 'hidden', timeout: 5000 });

    // ホーム画面に戻って記録が表示されること（PC用hiddenリストを除き可視要素を検証）
    await page.getByText('マイジャグラーVI').locator('visible=true').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.getByText('+¥7,000').locator('visible=true').first().waitFor({ state: 'visible', timeout: 5000 });
    await assertNoHorizontalOverflow(page, 'ホーム記録後');

    // [SAF-02 / OOUX-01] 実戦詳細 → 関連アクション確認 → 編集 → 未保存変更時に確認バーが出て誤離脱しないこと
    await page.getByText('マイジャグラーVI').locator('visible=true').first().click();
    const editCheckDetail = page.getByRole('dialog', { name: 'マイジャグラーVI' });
    await editCheckDetail.waitFor({ state: 'visible', timeout: 5000 });
    await editCheckDetail.getByRole('button', { name: 'この台で実戦' }).waitFor({ state: 'visible', timeout: 5000 });
    await editCheckDetail.getByRole('button', { name: '機種成績' }).waitFor({ state: 'visible', timeout: 5000 });
    await editCheckDetail.getByRole('button', { name: '編集する' }).click();
    const editDialog = page.getByRole('dialog', { name: '実戦記録を編集' });
    await editDialog.waitFor({ state: 'visible', timeout: 5000 });
    await editDialog.locator('textarea').fill('未保存ガードテスト');
    await editDialog.getByRole('button', { name: '戻る' }).first().click();
    await editDialog.getByText('未保存の変更があります').waitFor({ state: 'visible', timeout: 5000 });
    await editDialog.getByRole('button', { name: '破棄して戻る' }).click();
    await editDialog.waitFor({ state: 'hidden', timeout: 5000 });
    await editCheckDetail.getByRole('button', { name: '閉じる' }).click();
    await editCheckDetail.waitFor({ state: 'hidden', timeout: 5000 });

    // 3.2. 複数台移動（持ち玉移動 → 2台目本日総投資表示 → 持ち玉キープ待機 → 換金確定 → ノリ打ち一括換金精算）
    await page
      .getByRole('navigation', { name: 'メインナビゲーション' })
      .locator('button', { hasText: '実戦' })
      .click();
    await startDialog.waitFor({ state: 'visible', timeout: 5000 });
    // [CTX-01] 1件記録後は「最近打った台」クイック選択が表示されること
    await startDialog.getByText('最近打った台（タップで即選択）').waitFor({ state: 'visible', timeout: 5000 });
    await startDialog.getByRole('button', { name: 'ノリ', exact: true }).click();
    await startDialog.getByRole('button', { name: '機種名で検索' }).click();
    await startDialog.locator('input[type="text"]').first().fill('モンキーターンV');
    await startDialog.getByRole('button', { name: /モンキーターンV/ }).first().click();
    await startDialog.getByRole('button', { name: /で実戦を開始/ }).click();

    // 2台目開始直後: 1台目の5,000円が「本日総投資」としてすぐ見えていること
    await page.getByText('本日総投資').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.getByRole('button', { name: '現金 10,000円追加' }).click();
    // 1台目5,000円 + 2台目10,000円 = ¥15,000 が本日総投資として表示されること
    await page.getByText('¥15,000').first().waitFor({ state: 'visible', timeout: 5000 });

    // 投資セルタップで「本日の投資・稼働タイムライン」シートが開くこと
    await page.getByRole('button', { name: '本日総投資・稼働タイムラインを開く' }).click();
    const progressDialog = page.getByRole('dialog', { name: '本日の投資・稼働タイムライン' });
    await progressDialog.waitFor({ state: 'visible', timeout: 5000 });
    await progressDialog.getByText('ノリ打ち共有用に途中経過をコピー').waitFor({ state: 'visible', timeout: 5000 });
    await progressDialog.getByRole('button', { name: '閉じる' }).click();
    await progressDialog.waitFor({ state: 'hidden', timeout: 5000 });

    // ヘッダー「台移動」ボタンから 500枚 を入力し、離席・キープボタンが無く「500枚で次の台を選ぶ」専用になっていること
    await page.getByRole('button', { name: '台移動' }).click();
    const moveDialog = page.getByRole('dialog', { name: '台移動（持ち玉で移動）' });
    await moveDialog.waitFor({ state: 'visible', timeout: 5000 });
    await moveDialog.locator('#finish-medals').fill('500');
    const legacyKeepCount = await moveDialog.getByRole('button', { name: /キープして一旦待機/ }).count();
    if (legacyKeepCount > 0) {
      throw new Error('台移動シートに廃止された「キープして一旦待機」ボタンが残っています');
    }
    await moveDialog.getByRole('button', { name: /500枚で次の台を選ぶ/ }).click();
    await moveDialog.waitFor({ state: 'hidden', timeout: 5000 });
    // 次の台選択シートを閉じるとホームに「持ち玉 500枚 キープ中」カードが出て確定できること
    const nextStartDialog = page.getByRole('dialog', { name: '実戦を開始' });
    await nextStartDialog.waitFor({ state: 'visible', timeout: 5000 });
    await page.keyboard.press('Escape');
    await nextStartDialog.waitFor({ state: 'hidden', timeout: 5000 });

    // ホーム画面に「持ち玉 500枚 キープ中」カードが出て、そこから「換金・貯メダル確定」で確定できること
    await page.getByText('持ち玉 500枚 キープ中').locator('visible=true').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.getByRole('button', { name: '換金・貯メダル確定' }).locator('visible=true').first().click();
    const settleCarryDialog = page.getByRole('dialog', { name: 'キープ中の持ち玉を確定' });
    await settleCarryDialog.waitFor({ state: 'visible', timeout: 5000 });
    await settleCarryDialog.getByRole('button', { name: 'この内容で確定する' }).click();
    await settleCarryDialog.waitFor({ state: 'hidden', timeout: 5000 });

    // ノリ打ち精算シートを開き「一括換金」タブが正しく計算・表示されること
    await page.getByRole('button', { name: /ノリ精算/ }).locator('visible=true').first().click();
    const groupDialog = page.getByRole('dialog', { name: 'この日のノリ打ちをまとめて精算' });
    await groupDialog.waitFor({ state: 'visible', timeout: 5000 });
    await groupDialog.getByRole('button', { name: '一括換金', exact: true }).click();
    await groupDialog.getByText('自分の本日総投資').waitFor({ state: 'visible', timeout: 5000 });
    await groupDialog.getByRole('button', { name: '閉じる' }).click();
    await groupDialog.waitFor({ state: 'hidden', timeout: 5000 });

    // 3.5. 実戦詳細から写真を追加 → インラインタグ選択 → 思い出ギャラリーで正しく描画＆ライトボックス表示されること
    await page.getByText('マイジャグラーVI').locator('visible=true').first().click();
    const detailDialog = page.getByRole('dialog', { name: 'マイジャグラーVI' });
    await detailDialog.waitFor({ state: 'visible', timeout: 5000 });

    const png1x1Base64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const photoInput = detailDialog.locator('input[type="file"]');
    await photoInput.setInputFiles([
      {
        name: 'test-photo-1.png',
        mimeType: 'image/png',
        buffer: Buffer.from(png1x1Base64, 'base64'),
      },
      {
        name: 'test-photo-2.png',
        mimeType: 'image/png',
        buffer: Buffer.from(png1x1Base64, 'base64'),
      },
    ]);

    // 二重 BottomSheet ではなくインラインのタグ選択パネルが開くこと
    const openDialogCount = await page.getByRole('dialog').count();
    if (openDialogCount !== 1) {
      throw new Error(`写真追加後に二重ダイアログが発生しています: count=${openDialogCount}`);
    }
    const tagPanel = detailDialog.getByRole('region', { name: '写真のタグを選択' });
    await tagPanel.waitFor({ state: 'visible', timeout: 5000 });
    await tagPanel.getByText('写真 1 / 2 のタグを選択').waitFor({ state: 'visible', timeout: 5000 });
    await tagPanel.getByRole('button', { name: '確定画面', exact: true }).click();
    // 1枚目のタグ設定後、自動で2枚目の選択へ進むこと
    await tagPanel.getByText('写真 2 / 2 のタグを選択').waitFor({ state: 'visible', timeout: 5000 });
    await tagPanel.getByRole('button', { name: 'AT終了画面', exact: true }).click();
    await tagPanel.waitFor({ state: 'hidden', timeout: 5000 });

    // 実戦詳細内のサムネイル画像がグレーのまま固まらず実際にロード完了していること
    await page.waitForFunction(
      () => {
        const imgs = Array.from(document.querySelectorAll('[role="dialog"] img'));
        return imgs.length >= 2 && imgs.every((img) => img.complete && img.naturalWidth > 0);
      },
      { timeout: 5000 }
    );
    await detailDialog.getByRole('button', { name: '閉じる' }).click();
    await detailDialog.waitFor({ state: 'hidden', timeout: 5000 });

    // 4. データ画面へ遷移して表示エラーがなく、スロット専業時はパチンコ媒体切替が隠れ、詳細アコーディオンが開くこと
    await page.getByRole('navigation', { name: 'メインナビゲーション' }).getByRole('button', { name: 'データ' }).click();
    await page.getByText('内訳データ').first().waitFor({ state: 'visible', timeout: 5000 });
    await assertNoHorizontalOverflow(page, 'データ');
    const pachinkoFilterCount = await page.getByRole('button', { name: 'パチンコ', exact: true }).count();
    if (pachinkoFilterCount !== 0) {
      throw new Error('スロット専業状態で「パチンコ」切替ボタンが表示されています');
    }
    await page.getByRole('button', { name: /平均・稼働日数・最高\/最低を見る/ }).click();
    await page.getByText('1台最高').first().waitFor({ state: 'visible', timeout: 5000 });

    // 4.5. [INF-01 / NAV-02] 情報タブが1段3タブ（イベント/ニュース/新台）であり二重タブがないこと・絞込折りたたみ・再タップ復帰
    const infoNavBtn = page.getByRole('navigation', { name: 'メインナビゲーション' }).getByRole('button', { name: '情報' });
    await infoNavBtn.click();
    await assertNoHorizontalOverflow(page, '情報');
    const infoTabList = page.getByRole('tablist', { name: '情報カテゴリ' });
    await infoTabList.waitFor({ state: 'visible', timeout: 5000 });
    await infoTabList.getByRole('tab', { name: 'イベント' }).waitFor({ state: 'visible', timeout: 5000 });
    await infoTabList.getByRole('tab', { name: 'ニュース' }).waitFor({ state: 'visible', timeout: 5000 });
    await infoTabList.getByRole('tab', { name: '新台' }).waitFor({ state: 'visible', timeout: 5000 });

    // イベント候補の絞り込みボトムシートが開閉できること
    await page.getByRole('button', { name: 'イベントを絞り込み' }).click();
    const filterSheet = page.getByRole('dialog', { name: 'イベント絞り込み' });
    await filterSheet.waitFor({ state: 'visible', timeout: 5000 });
    await filterSheet.getByPlaceholder('店名・エリア・取材名・演者名で検索').waitFor({ state: 'visible', timeout: 5000 });
    await page.keyboard.press('Escape');
    await filterSheet.waitFor({ state: 'hidden', timeout: 5000 });

    // ニュースタブへ切替 → 二重タブ（パチスロニュース/新台追加履歴セグメント）が存在しないこと＆再タップ先頭戻り
    await infoTabList.getByRole('tab', { name: 'ニュース' }).click();
    const dupNewsTabCount = await page.getByRole('button', { name: '新台追加履歴', exact: true }).count();
    if (dupNewsTabCount !== 0) {
      throw new Error('[INF-01] 情報タブ内に二重の「新台追加履歴」切替が残っています');
    }
    const infoScrolled = await page.evaluate(() => {
      const scrollers = Array.from(document.querySelectorAll('.overflow-y-auto')).filter((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && el.scrollHeight > el.clientHeight + 20;
      });
      const target = scrollers[scrollers.length - 1];
      if (!target) return false;
      target.scrollTop = 220;
      return target.scrollTop > 100;
    });
    if (infoScrolled) {
      await infoNavBtn.click();
      await page.waitForFunction(
        () => {
          const scrollers = Array.from(document.querySelectorAll('.overflow-y-auto')).filter((el) => {
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0 && el.scrollHeight > el.clientHeight + 20;
          });
          const target = scrollers[scrollers.length - 1];
          return !target || target.scrollTop <= 2;
        },
        { timeout: 5000 }
      );
    }

    // 5. [MYP-01 / LAY-02] マイページ統合ハブ（上部同期・更新ボタン・外観切替・3セクション1階層直通）を検証
    const myPageNavBtn = page.getByRole('navigation', { name: 'メインナビゲーション' }).getByRole('button', { name: 'マイページ' });
    await myPageNavBtn.click();
    await page.getByText('マイデータ管理').locator('visible=true').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.getByText('コレクション').locator('visible=true').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.getByText('データ保全・アプリ設定').locator('visible=true').first().waitFor({ state: 'visible', timeout: 5000 });
    await assertNoHorizontalOverflow(page, 'マイページ');

    // 上部の「更新」ボタンがすぐ押せること＆タップで最新確認通知が出ること
    const quickUpdateBtn = page.getByRole('button', { name: /アプリと最新データを確認・更新|新しいバージョンへ今すぐ更新/ }).first();
    await quickUpdateBtn.waitFor({ state: 'visible', timeout: 5000 });
    await quickUpdateBtn.click();
    await page.getByRole('status').filter({ hasText: /最新版|オフライン|新しいバージョン/ }).first().waitFor({ state: 'visible', timeout: 6000 });

    // 1階層直通で「更新履歴（パッチノート）」へ入り、戻るで直接マイページへ復帰すること
    await page.getByText('更新履歴（パッチノート）').locator('visible=true').first().click();
    await page.getByText('バージョンをタップすると詳細を開きます').waitFor({ state: 'visible', timeout: 5000 });
    const v4Toggle = page.getByRole('button', { name: /v4\.x/ }).first();
    await v4Toggle.waitFor({ state: 'visible', timeout: 5000 });
    if ((await v4Toggle.getAttribute('aria-expanded')) !== 'false') {
      throw new Error('更新履歴の過去シリーズ（v4.x）が初期状態で折りたたまれていません');
    }
    await page.getByRole('button', { name: '戻る' }).first().click();
    await page.getByText('データ保全・アプリ設定').locator('visible=true').first().waitFor({ state: 'visible', timeout: 5000 });

    // 1階層直通で「ストレージ・実戦写真」へ入り、戻るで直接マイページへ復帰すること
    await page.getByText('ストレージ・実戦写真').locator('visible=true').first().click();
    await page.getByText('ローカル診断ログ').waitFor({ state: 'visible', timeout: 5000 });
    await page.getByRole('button', { name: '戻る' }).first().click();
    await page.getByText('データ保全・アプリ設定').locator('visible=true').first().waitFor({ state: 'visible', timeout: 5000 });

    // 6. [LAY-02 / NAV-02] マイページ1列リスト行幅 → 思い出ギャラリー & マイ店舗（再タップ復帰） & マイランキング確認
    const myHallRowBox = await page
      .getByRole('button', { name: /マイ店舗/ })
      .locator('visible=true')
      .first()
      .boundingBox();
    if (!myHallRowBox || myHallRowBox.width < 320) {
      throw new Error(`[LAY-02] マイページの1列リスト行幅が不足しています: ${myHallRowBox?.width ?? 0}`);
    }
    await page.getByText('マイ店舗').locator('visible=true').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.getByText('マイ機種').locator('visible=true').first().waitFor({ state: 'visible', timeout: 5000 });

    await page.getByRole('button', { name: /ギャラリー/ }).locator('visible=true').first().click();
    await page.getByText('全 2 枚').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.waitForFunction(
      () => {
        const imgs = Array.from(
          document.querySelectorAll('img[alt="確定画面"], img[alt="AT終了画面"]')
        );
        return (
          imgs.length >= 2 &&
          imgs.every(
            (img) =>
              img.complete &&
              img.naturalWidth > 0 &&
              window.getComputedStyle(img).opacity === '1'
          )
        );
      },
      { timeout: 5000 }
    );
    await page.locator('img[alt="確定画面"]').first().click();
    const lightbox = page.getByRole('dialog', { name: '確定画面' });
    await lightbox.waitFor({ state: 'visible', timeout: 5000 });
    await lightbox.getByRole('button', { name: '閉じる' }).click();
    await lightbox.waitFor({ state: 'hidden', timeout: 5000 });
    await page.getByRole('button', { name: '戻る' }).first().click();

    await page.getByText('マイ店舗').locator('visible=true').first().click();
    await page.getByRole('button', { name: '店舗一覧から追加' }).waitFor({ state: 'visible', timeout: 5000 });
    const hallCardMetrics = await page.evaluate(() => {
      const items = Array.from(document.querySelectorAll('li[data-reorder-item-id]'));
      return items.map((el) => {
        const rect = el.getBoundingClientRect();
        return { width: rect.width, height: rect.height };
      });
    });
    if (hallCardMetrics.length >= 2) {
      const firstWidth = hallCardMetrics[0].width;
      for (const m of hallCardMetrics) {
        if (Math.abs(m.width - firstWidth) > 1) {
          throw new Error(`マイ店舗カードの横幅が揃っていません: ${firstWidth} vs ${m.width}`);
        }
        if (m.height < 61) {
          throw new Error(`マイ店舗カードの最小高さが不足しています: ${m.height}`);
        }
      }
    }
    // [NAV-02] サブ画面中に「マイページ」タブ再タップでトップへ復帰（Pop-to-Root）すること
    await myPageNavBtn.click();
    await page.getByText('マイデータ管理').locator('visible=true').first().waitFor({ state: 'visible', timeout: 5000 });

    await page.getByText('マイランキング').first().click();
    await page.getByText('0 / 10 枠').waitFor({ state: 'visible', timeout: 5000 });
    await page.getByText('10位を選ぶ').waitFor({ state: 'visible', timeout: 5000 });

    // [NAV-02] カレンダー戻り＆再タップ先頭スクロール確認
    const homeNavBtn = page.getByRole('navigation', { name: 'メインナビゲーション' }).getByRole('button', { name: 'カレンダー' });
    await homeNavBtn.click();
    await assertNoHorizontalOverflow(page, 'カレンダー復帰');
    const homeScrolled = await page.evaluate(() => {
      const scrollers = Array.from(document.querySelectorAll('.overflow-y-auto')).filter((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && el.scrollHeight > el.clientHeight + 20;
      });
      const target = scrollers[scrollers.length - 1];
      if (!target) return false;
      target.scrollTop = 200;
      return target.scrollTop > 100;
    });
    if (homeScrolled) {
      await homeNavBtn.click();
      await page.waitForFunction(
        () => {
          const scrollers = Array.from(document.querySelectorAll('.overflow-y-auto')).filter((el) => {
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0 && el.scrollHeight > el.clientHeight + 20;
          });
          const target = scrollers[scrollers.length - 1];
          return !target || target.scrollTop <= 2;
        },
        { timeout: 5000 }
      );
    }

    if (pageErrors.length > 0) {
      throw new Error(`Page errors detected: ${pageErrors.join(' | ')}`);
    }
    if (cspErrors.length > 0) {
      throw new Error(`CSP violations detected: ${cspErrors.join(' | ')}`);
    }

    console.log(
      '[E2E] OK: 初期表示・CSP・Viewport・BottomSheet・実戦記録・データ・設定/更新履歴・マイページ/総合TOP10を検証完了'
    );
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('[E2E] FAIL:', err instanceof Error ? err.message : err);
  process.exit(1);
});
