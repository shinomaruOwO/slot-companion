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
  assert.equal(getCatalogCategoryGroup('normal'), 'slot');
  assert.equal(getCatalogCategoryGroup('medal-at'), 'slot');
  assert.equal(getCatalogCategoryGroup('pachinko-middle'), 'pachinko');
  assert.equal(getCatalogCategoryGroup('pachinko-light'), 'pachinko');
  assert.equal(getCatalogCategoryGroup('pachinko-ama'), 'pachinko');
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
});
