import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterCatalogMachines,
  getCatalogCategoryGroup,
  getCatalogCategoryLabel,
  validateMachineCatalog,
  type CatalogMachineCategory,
} from '../src/db/presetCatalog';
import { normalizeBackupPayload, sortPresetsByOrder } from '../src/db/normalize';
import type { BackupPayload } from '../src/db/types';

const catalogPath = join(process.cwd(), 'public', 'presets', 'machines.json');
const rawCatalog = JSON.parse(readFileSync(catalogPath, 'utf-8')) as unknown;

test('machines.json が正常にバリデーションされ重複がないこと', () => {
  const catalog = validateMachineCatalog(rawCatalog);
  assert.ok(catalog.machines.length >= 50, `Expected >= 50 machines, got ${catalog.machines.length}`);

  const idSet = new Set<string>();
  const nameSet = new Set<string>();
  for (const m of catalog.machines) {
    assert.ok(!idSet.has(m.catalogId), `Duplicate catalogId: ${m.catalogId}`);
    assert.ok(!nameSet.has(m.name), `Duplicate machine name: ${m.name}`);
    idSet.add(m.catalogId);
    nameSet.add(m.name);
  }
});

test('全サブカテゴリーに機種が存在し、大分類との対応が正しいこと', () => {
  const catalog = validateMachineCatalog(rawCatalog);
  const expectedCategories: CatalogMachineCategory[] = [
    'smart-slot',
    'juggler',
    'normal',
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

  assert.equal(getCatalogCategoryGroup('smart-slot'), 'slot');
  assert.equal(getCatalogCategoryGroup('juggler'), 'slot');
  assert.equal(getCatalogCategoryGroup('normal'), 'slot');
  assert.equal(getCatalogCategoryGroup('medal-at'), 'slot');
  assert.equal(getCatalogCategoryGroup('pachinko-middle'), 'pachinko');
  assert.equal(getCatalogCategoryGroup('pachinko-light'), 'pachinko');
  assert.equal(getCatalogCategoryGroup('pachinko-ama'), 'pachinko');

  const jugglers = catalog.machines.filter((m) => m.category === 'juggler');
  assert.ok(jugglers.length >= 10, `Expected >= 10 jugglers, got ${jugglers.length}`);
  assert.ok(catalog.machines.some((m) => m.catalogId === 'twin-angel-2'));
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

test('2段階カテゴリー＋キーワード検索のフィルタリングが正しく動作すること', () => {
  const catalog = validateMachineCatalog(rawCatalog);
  const slots = filterCatalogMachines(catalog.machines, '', 'slot', 'all');
  const pachinkos = filterCatalogMachines(catalog.machines, '', 'pachinko', 'all');

  assert.equal(slots.length + pachinkos.length, catalog.machines.length);
  assert.ok(slots.every((m) => getCatalogCategoryGroup(m.category) === 'slot'));
  assert.ok(pachinkos.every((m) => getCatalogCategoryGroup(m.category) === 'pachinko'));

  const pachinkoAma = filterCatalogMachines(catalog.machines, '', 'pachinko', 'pachinko-ama');
  assert.ok(pachinkoAma.length > 0);
  assert.ok(pachinkoAma.every((m) => m.category === 'pachinko-ama'));

  // 略称検索 + 大分類絞り込み
  const toaruPachinko = filterCatalogMachines(catalog.machines, 'とある', 'pachinko', 'all');
  assert.ok(toaruPachinko.some((m) => m.catalogId === 'e-toaru-index-3'));
  assert.ok(toaruPachinko.every((m) => getCatalogCategoryGroup(m.category) === 'pachinko'));

  const toaruSlot = filterCatalogMachines(catalog.machines, 'とある', 'slot', 'all');
  assert.ok(toaruSlot.some((m) => m.catalogId === 'toaru-index-2'));
  assert.ok(toaruSlot.every((m) => getCatalogCategoryGroup(m.category) === 'slot'));

  // タグ検索・導入月メタデータ
  const twin2 = catalog.machines.find((m) => m.catalogId === 'twin-angel-2');
  assert.equal(twin2?.releaseMonth, '2026-12');
  assert.ok(twin2?.tags?.includes('A+ART'));
  const dekaheso = filterCatalogMachines(catalog.machines, 'デカヘソ', 'pachinko', 'all');
  assert.ok(dekaheso.some((m) => m.catalogId === 'e-tokyo-ghoul'));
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
