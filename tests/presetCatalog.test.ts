import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractCatalogMakers,
  filterCatalogMachines,
  getCatalogCategoryGroup,
  getCatalogCategoryLabel,
  isRecentNewMachine,
  normalizeMachineCategory,
  validateMachineCatalog,
  type CanonicalMachineCategory,
} from '../src/db/presetCatalog';
import { normalizeBackupPayload, normalizeSearchKey, sortPresetsByOrder } from '../src/db/normalize';
import { buildMachineInfoUrl, getMachineInfoSiteLabel } from '../src/db/uiPrefs';
import type { BackupPayload } from '../src/db/types';

const catalogPath = join(process.cwd(), 'public', 'presets', 'machines.json');
const rawCatalog = JSON.parse(readFileSync(catalogPath, 'utf-8')) as unknown;

test('machines.json が正常にバリデーションされ重複がないこと', () => {
  const catalog = validateMachineCatalog(rawCatalog);
  assert.ok(catalog.machines.length >= 150, `Expected >= 150 machines, got ${catalog.machines.length}`);

  const idSet = new Set<string>();
  const nameSet = new Set<string>();
  for (const m of catalog.machines) {
    assert.ok(!idSet.has(m.catalogId), `Duplicate catalogId: ${m.catalogId}`);
    assert.ok(!nameSet.has(m.name), `Duplicate machine name: ${m.name}`);
    assert.ok(m.maker && m.maker.length > 0, `Missing maker for ${m.catalogId}`);
    assert.ok(m.releaseMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(m.releaseMonth), `Missing releaseMonth for ${m.catalogId}`);
    idSet.add(m.catalogId);
    nameSet.add(m.name);
  }
});

test('全サブカテゴリーに機種が存在し、スマスロ・メダル機・パチンコの大分類との対応が正しいこと', () => {
  const catalog = validateMachineCatalog(rawCatalog);
  const expectedCategories: CanonicalMachineCategory[] = [
    'smart-at',
    'smart-bt',
    'smart-a-art',
    'juggler',
    'medal-normal',
    'medal-at',
    'pachinko-middle',
    'pachinko-light',
    'pachinko-ama',
  ];

  for (const cat of expectedCategories) {
    const items = catalog.machines.filter((m) => m.category === cat);
    assert.ok(items.length > 0, `Category ${cat} should have at least 1 machine`);
    assert.ok(getCatalogCategoryLabel(cat).length > 0);
  }

  assert.equal(getCatalogCategoryGroup('smart-at'), 'smart');
  assert.equal(getCatalogCategoryGroup('smart-bt'), 'smart');
  assert.equal(getCatalogCategoryGroup('smart-a-art'), 'smart');
  assert.equal(getCatalogCategoryGroup('juggler'), 'medal');
  assert.equal(getCatalogCategoryGroup('medal-normal'), 'medal');
  assert.equal(getCatalogCategoryGroup('medal-at'), 'medal');
  assert.equal(getCatalogCategoryGroup('pachinko-middle'), 'pachinko');
  assert.equal(getCatalogCategoryGroup('pachinko-light'), 'pachinko');
  assert.equal(getCatalogCategoryGroup('pachinko-ama'), 'pachinko');

  // 旧カテゴリー互換
  assert.equal(normalizeMachineCategory('smart-slot'), 'smart-at');
  assert.equal(normalizeMachineCategory('normal'), 'medal-normal');
  assert.equal(getCatalogCategoryGroup('smart-slot'), 'smart');
  assert.equal(getCatalogCategoryGroup('normal'), 'medal');

  const jugglers = catalog.machines.filter((m) => m.category === 'juggler');
  assert.ok(jugglers.length >= 10, `Expected >= 10 jugglers, got ${jugglers.length}`);
  assert.ok(catalog.machines.some((m) => m.catalogId === 'twin-angel-2'));
  assert.ok(catalog.machines.some((m) => m.catalogId === 'hanabi-smart'));
  assert.ok(catalog.machines.some((m) => m.catalogId === 'assault-lily'));

  // 初当り系は履歴タブ管理のためカウンターボタンに含めない
  for (const m of catalog.machines) {
    for (const d of m.counterDefs) {
      assert.ok(!/初当り/.test(d.label), `Unexpected first-hit counter in ${m.catalogId}: ${d.label}`);
    }
  }

  // カバネリ海門決戦は「カバネチャンス目」（美馬ではない）
  const kaimon = catalog.machines.find((m) => m.catalogId === 'kabaneri-kaimon');
  assert.ok(kaimon);
  assert.ok(kaimon.counterDefs.some((d) => d.label.includes('カバネチャンス目')));
  assert.ok(kaimon.counterDefs.every((d) => !d.label.includes('美馬')));
});

test('3大分類・年代別（直近3ヶ月自動新台）・メーカー別・キーワード検索のフィルタリングが正しく動作すること', () => {
  const catalog = validateMachineCatalog(rawCatalog);
  const refDate = new Date('2026-12-13T00:00:00+09:00');

  const smarts = filterCatalogMachines(catalog.machines, '', 'smart', 'all');
  const medals = filterCatalogMachines(catalog.machines, '', 'medal', 'all');
  const pachinkos = filterCatalogMachines(catalog.machines, '', 'pachinko', 'all');

  assert.equal(smarts.length + medals.length + pachinkos.length, catalog.machines.length);
  assert.ok(smarts.every((m) => getCatalogCategoryGroup(m.category) === 'smart'));
  assert.ok(medals.every((m) => getCatalogCategoryGroup(m.category) === 'medal'));
  assert.ok(pachinkos.every((m) => getCatalogCategoryGroup(m.category) === 'pachinko'));

  const smartBts = filterCatalogMachines(catalog.machines, '', 'smart', 'smart-bt');
  assert.ok(smartBts.length >= 10);
  assert.ok(smartBts.every((m) => m.category === 'smart-bt'));

  // 直近3ヶ月自動新台判定（2026-12基準で 2026-10〜12 が新台、2026-09以前は対象外）
  assert.equal(isRecentNewMachine('2026-12', refDate), true);
  assert.equal(isRecentNewMachine('2026-10', refDate), true);
  assert.equal(isRecentNewMachine('2026-09', refDate), false);

  const newMachines = filterCatalogMachines(catalog.machines, '', 'all', 'all', 'new', 'all', refDate);
  assert.ok(newMachines.length > 0);
  assert.ok(newMachines.every((m) => isRecentNewMachine(m.releaseMonth, refDate)));

  // 年代別フィルター
  const y2025 = filterCatalogMachines(catalog.machines, '', 'all', 'all', '2025', 'all', refDate);
  assert.ok(y2025.length > 0);
  assert.ok(y2025.every((m) => m.releaseMonth?.startsWith('2025-')));

  // メーカー別フィルター
  const makers = extractCatalogMakers(catalog.machines);
  assert.ok(makers.includes('サミー'));
  assert.ok(makers.includes('大都技研'));
  const sammyMachines = filterCatalogMachines(catalog.machines, '', 'all', 'all', 'all', 'サミー', refDate);
  assert.ok(sammyMachines.length > 0);
  assert.ok(sammyMachines.every((m) => m.maker === 'サミー'));

  // 略称検索 + 大分類絞り込み
  const toaruPachinko = filterCatalogMachines(catalog.machines, 'とある', 'pachinko', 'all');
  assert.ok(toaruPachinko.some((m) => m.catalogId === 'e-toaru-index-3'));
  assert.ok(toaruPachinko.every((m) => getCatalogCategoryGroup(m.category) === 'pachinko'));

  const toaruSmart = filterCatalogMachines(catalog.machines, 'とある', 'smart', 'all');
  assert.ok(toaruSmart.some((m) => m.catalogId === 'toaru-index-2'));
  assert.ok(toaruSmart.every((m) => getCatalogCategoryGroup(m.category) === 'smart'));

  // タグ検索・導入月メタデータ
  const twin2 = catalog.machines.find((m) => m.catalogId === 'twin-angel-2');
  assert.equal(twin2?.releaseMonth, '2026-12');
  assert.ok(twin2?.tags?.includes('A+ART'));
  const dekaheso = filterCatalogMachines(catalog.machines, 'デカヘソ', 'pachinko', 'all');
  assert.ok(dekaheso.some((m) => m.catalogId === 'e-tokyo-ghoul'));

  // カタカナ・ひらがな・半角カナを区別せず検索できること
  assert.equal(normalizeSearchKey('ジャグラー'), normalizeSearchKey('じゃぐらー'));
  assert.equal(normalizeSearchKey('ｼﾞｬｸﾞﾗｰ'), normalizeSearchKey('じゃぐらー'));
  assert.equal(normalizeSearchKey('トアル'), normalizeSearchKey('とある'));

  const toaruKatakana = filterCatalogMachines(catalog.machines, 'トアル', 'smart', 'all');
  assert.ok(toaruKatakana.some((m) => m.catalogId === 'toaru-index-2'));

  const jugglerHiragana = filterCatalogMachines(catalog.machines, 'じゃぐらー', 'medal', 'all');
  assert.ok(jugglerHiragana.length >= 10);

  const dekahesoHiragana = filterCatalogMachines(catalog.machines, 'でかへそ', 'pachinko', 'all');
  assert.ok(dekahesoHiragana.some((m) => m.catalogId === 'e-tokyo-ghoul'));
});

test('normalizeBackupPayload が catalogId・category・sortOrder・machineCategory・最新tombstones を保持すること', () => {
  const tombstones = Array.from({ length: 1005 }, (_, i) => ({
    entity: 'sessions' as const,
    key: `s-${String(i).padStart(4, '0')}`,
    deletedAt: i < 5 ? 100 + i : 10000 + i,
  }));

  const payload: BackupPayload = {
    app: 'slot-companion',
    schemaVersion: 5,
    exportedAt: '2026-12-13T00:00:00.000Z',
    data: {
      halls: [
        {
          id: 'h1',
          name: 'テスト店',
          exchangeRateType: 'equal',
          loanMedals: 46,
          exchangeMedals: 46,
          exchangeRateLabel: '等価（46枚貸し）',
          replayMemo: '',
          sortOrder: 0,
          createdAt: 1000,
          updatedAt: 1000,
        },
      ],
      machines: [
        {
          id: 'm1',
          catalogId: 'twin-angel-2',
          name: 'スマスロ 快盗天使ツインエンジェル2',
          category: 'smart-slot',
          memo: 'テスト',
          counterDefs: [],
          sortOrder: 1,
          createdAt: 1000,
          updatedAt: 1000,
        },
      ],
      members: [],
      sessions: [
        {
          id: 'ses1',
          status: 'completed',
          dateKey: '2026-12-13',
          startedAt: 1000,
          endedAt: 2000,
          hallId: 'h1',
          hallSnapshot: {
            name: 'テスト店',
            exchangeRateType: 'equal',
            loanMedals: 46,
            exchangeMedals: 46,
            exchangeRateLabel: '等価（46枚貸し）',
            replayMemo: '',
          },
          machineId: 'm1',
          machineName: 'スマスロ 快盗天使ツインエンジェル2',
          playStyle: 'solo',
          myInvestment: 10000,
          investmentLogs: [],
          myRecovery: 20000,
          groupSettlement: null,
          netProfit: 10000,
          memo: '',
          createdAt: 1000,
          updatedAt: 2000,
        },
      ],
      counterRecords: [],
      dayGroupSettlements: [],
      tombstones,
    },
  };

  const first = normalizeBackupPayload(payload, 5000);
  const m1 = first.payload.data.machines?.[0];
  assert.equal(m1?.catalogId, 'twin-angel-2');
  assert.equal(m1?.category, 'smart-slot');
  assert.equal(m1?.sortOrder, 1);

  const ses1 = first.payload.data.sessions[0];
  assert.equal(ses1.machineCategory, 'smart-slot');

  // 2回目は冪等（changed: false）
  const second = normalizeBackupPayload(first.payload, 6000);
  assert.equal(second.changed, false);

  // tombstones は古い5件 (s-0000〜s-0004) が落ち、新しい1000件が残ること
  const kept = first.payload.data.tombstones ?? [];
  assert.equal(kept.length, 1000);
  assert.ok(!kept.some((t) => t.key === 's-0000'));
  assert.ok(kept.some((t) => t.key === 's-1004'));
});

test('sortPresetsByOrder が任意順（sortOrder）を優先し未設定項目は更新日降順になること', () => {
  const items = [
    { id: 'unranked-old', updatedAt: 100 },
    { id: 'rank-2', sortOrder: 2, updatedAt: 50 },
    { id: 'unranked-new', updatedAt: 300 },
    { id: 'rank-0', sortOrder: 0, updatedAt: 10 },
    { id: 'rank-1', sortOrder: 1, updatedAt: 20 },
  ];
  const sorted = sortPresetsByOrder(items);
  assert.deepEqual(
    sorted.map((x) => x.id),
    ['rank-0', 'rank-1', 'rank-2', 'unranked-new', 'unranked-old']
  );
});

test('buildMachineInfoUrl がちょんぼりすた・DMMぱちタウンの検索URLを正しく生成すること', () => {
  assert.equal(getMachineInfoSiteLabel('chonborista'), 'ちょんぼりすた');
  assert.equal(getMachineInfoSiteLabel('dmm'), 'DMMぱちタウン');

  assert.equal(
    buildMachineInfoUrl('スマスロ バジリスク～甲賀忍法帖～IV', 'chonborista'),
    `https://chonborista.com/?s=${encodeURIComponent('スマスロ バジリスク～甲賀忍法帖～IV')}`
  );
  assert.equal(
    buildMachineInfoUrl('  スマスロ北斗の拳  ', 'dmm'),
    `https://www.google.com/search?q=${encodeURIComponent('site:p-town.dmm.com/machines スマスロ北斗の拳')}`
  );
  assert.equal(buildMachineInfoUrl('   ', 'chonborista'), 'https://chonborista.com/');
  assert.equal(buildMachineInfoUrl('', 'dmm'), 'https://p-town.dmm.com/machines');
});
