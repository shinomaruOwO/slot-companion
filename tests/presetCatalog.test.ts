import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  diffMachineWithCatalogEntry,
  extractCatalogMakers,
  findMatchingCatalogEntry,
  getCatalogCategoryGroup,
  getCatalogCategoryLabel,
  getCatalogReleaseEra,
  isRecentNewMachine,
  normalizeMachineCategory,
  planCatalogSync,
  validateMachineCatalog,
  type CanonicalMachineCategory,
  type CatalogMachineEntry,
} from '../src/db/presetCatalog';
import { filterAndSortCatalogMachines } from '../src/db/catalogSearch';
import { normalizeBackupPayload, normalizeSearchKey, sortPresetsByOrder } from '../src/db/normalize';
import { buildMachineInfoUrl } from '../src/db/uiPrefs';
import type { BackupPayload, MachinePreset } from '../src/db/types';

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
    if (m.infoUrls?.chonborista !== undefined) {
      assert.ok(m.infoUrls.chonborista.startsWith('https://chonborista.com/'), `Invalid chonborista URL for ${m.catalogId}`);
    }
    if (m.infoUrls?.dmm !== undefined) {
      assert.ok(m.infoUrls.dmm.startsWith('https://p-town.dmm.com/machines/'), `Invalid DMM URL for ${m.catalogId}`);
    }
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

  // ガンゲイル・オンラインは実機仕様準拠のカウンター・クイックスペックを持つこと
  const ggo = catalog.machines.find((m) => m.catalogId === 'sao-ggo');
  assert.ok(ggo);
  assert.ok(ggo.counterDefs.some((d) => d.id === 'ggo-grenade-hit'));
  assert.ok(ggo.counterDefs.some((d) => d.id === 'ggo-heaven-mode'));
  assert.ok(ggo.counterDefs.every((d) => d.id !== 'ggo-rare-cz'));
  assert.ok(ggo.quickSpec?.settingHints?.some((h) => h.items.some((i) => i.trigger.includes('456枚OVER'))));
  assert.ok(ggo.quickSpec?.settingHints?.some((h) => h.items.some((i) => i.trigger.includes('レン＆フカ次郎'))));
});

test('3大分類・年代別（直近3ヶ月自動新台）・メーカー別・キーワード検索のフィルタリングが正しく動作すること', () => {
  const catalog = validateMachineCatalog(rawCatalog);
  const refDate = new Date('2026-12-13T00:00:00+09:00');

  const smarts = filterAndSortCatalogMachines(catalog.machines, { group: 'smart' });
  const medals = filterAndSortCatalogMachines(catalog.machines, { group: 'medal' });
  const pachinkos = filterAndSortCatalogMachines(catalog.machines, { group: 'pachinko' });

  assert.equal(smarts.length + medals.length + pachinkos.length, catalog.machines.length);
  assert.ok(smarts.every((m) => getCatalogCategoryGroup(m.category) === 'smart'));
  assert.ok(medals.every((m) => getCatalogCategoryGroup(m.category) === 'medal'));
  assert.ok(pachinkos.every((m) => getCatalogCategoryGroup(m.category) === 'pachinko'));

  const smartBts = filterAndSortCatalogMachines(catalog.machines, {
    group: 'smart',
    category: 'smart-bt',
  });
  assert.ok(smartBts.length >= 10);
  assert.ok(smartBts.every((m) => m.category === 'smart-bt'));

  // 直近3ヶ月自動新台判定（2026-12基準で 2026-10〜12 が新台、2026-09以前は対象外）
  assert.equal(isRecentNewMachine('2026-12', refDate), true);
  assert.equal(isRecentNewMachine('2026-10', refDate), true);
  assert.equal(isRecentNewMachine('2026-09', refDate), false);

  const newMachines = filterAndSortCatalogMachines(catalog.machines, {
    era: 'new',
    referenceDate: refDate,
  });
  assert.ok(newMachines.length > 0);
  assert.ok(newMachines.every((m) => isRecentNewMachine(m.releaseMonth, refDate)));

  // 年代別フィルター（2027年・2026年・2025年）
  assert.equal(getCatalogReleaseEra('2027-01'), '2027');
  assert.equal(getCatalogReleaseEra('2026-12'), '2026');
  const y2027 = filterAndSortCatalogMachines(catalog.machines, {
    era: '2027',
    referenceDate: refDate,
  });
  assert.ok(y2027.length > 0);
  assert.ok(y2027.every((m) => m.releaseMonth?.startsWith('2027-')));
  const y2026 = filterAndSortCatalogMachines(catalog.machines, {
    era: '2026',
    referenceDate: refDate,
  });
  assert.ok(y2026.length > 0);
  assert.ok(y2026.every((m) => m.releaseMonth?.startsWith('2026-')));
  const y2025 = filterAndSortCatalogMachines(catalog.machines, {
    era: '2025',
    referenceDate: refDate,
  });
  assert.ok(y2025.length > 0);
  assert.ok(y2025.every((m) => m.releaseMonth?.startsWith('2025-')));

  // メーカー別フィルター
  const makers = extractCatalogMakers(catalog.machines);
  assert.ok(makers.includes('サミー'));
  assert.ok(makers.includes('大都技研'));
  const sammyMachines = filterAndSortCatalogMachines(catalog.machines, {
    maker: 'サミー',
    referenceDate: refDate,
  });
  assert.ok(sammyMachines.length > 0);
  assert.ok(sammyMachines.every((m) => m.maker === 'サミー'));

  // 略称検索 + 大分類絞り込み
  const toaruPachinko = filterAndSortCatalogMachines(catalog.machines, {
    query: 'とある',
    group: 'pachinko',
  });
  assert.ok(toaruPachinko.some((m) => m.catalogId === 'e-toaru-index-3'));
  assert.ok(toaruPachinko.every((m) => getCatalogCategoryGroup(m.category) === 'pachinko'));

  const toaruSmart = filterAndSortCatalogMachines(catalog.machines, {
    query: 'とある',
    group: 'smart',
  });
  assert.ok(toaruSmart.some((m) => m.catalogId === 'toaru-index-2'));
  assert.ok(toaruSmart.every((m) => getCatalogCategoryGroup(m.category) === 'smart'));

  // タグ検索・導入月メタデータ
  const twin2 = catalog.machines.find((m) => m.catalogId === 'twin-angel-2');
  assert.equal(twin2?.releaseMonth, '2026-12');
  assert.ok(twin2?.tags?.includes('A+ART'));
  const dekaheso = filterAndSortCatalogMachines(catalog.machines, {
    query: 'デカヘソ',
    group: 'pachinko',
  });
  assert.ok(dekaheso.some((m) => m.catalogId === 'e-tokyo-ghoul'));

  // カタカナ・ひらがな・半角カナを区別せず検索できること
  assert.equal(normalizeSearchKey('ジャグラー'), normalizeSearchKey('じゃぐらー'));
  assert.equal(normalizeSearchKey('ｼﾞｬｸﾞﾗｰ'), normalizeSearchKey('じゃぐらー'));
  assert.equal(normalizeSearchKey('トアル'), normalizeSearchKey('とある'));

  const toaruKatakana = filterAndSortCatalogMachines(catalog.machines, {
    query: 'トアル',
    group: 'smart',
  });
  assert.ok(toaruKatakana.some((m) => m.catalogId === 'toaru-index-2'));

  const jugglerHiragana = filterAndSortCatalogMachines(catalog.machines, {
    query: 'じゃぐらー',
    group: 'medal',
  });
  assert.ok(jugglerHiragana.length >= 10);

  const dekahesoHiragana = filterAndSortCatalogMachines(catalog.machines, {
    query: 'でかへそ',
    group: 'pachinko',
  });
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

test('buildMachineInfoUrl がちょんぼりすた・DMM・Google検索および直リンクURLを正しく生成すること', () => {
  const directUrls = {
    chonborista: 'https://chonborista.com/slot/universal-slot/269375/',
    dmm: 'https://p-town.dmm.com/machines/5100',
  };
  assert.equal(
    buildMachineInfoUrl('スマスロ バジリスク～甲賀忍法帖～IV', 'chonborista', directUrls),
    'https://chonborista.com/slot/universal-slot/269375/'
  );
  assert.equal(
    buildMachineInfoUrl('スマスロ バジリスク～甲賀忍法帖～IV', 'chonborista', directUrls, 'chrome'),
    'googlechromes://chonborista.com/slot/universal-slot/269375/'
  );
  assert.equal(
    buildMachineInfoUrl('スマスロ バジリスク～甲賀忍法帖～IV', 'dmm', directUrls),
    'https://p-town.dmm.com/machines/5100'
  );
  assert.equal(
    buildMachineInfoUrl('スマスロ バジリスク～甲賀忍法帖～IV', 'dmm', directUrls, 'chrome'),
    'googlechromes://p-town.dmm.com/machines/5100'
  );
  assert.equal(
    buildMachineInfoUrl('スマスロ バジリスク～甲賀忍法帖～IV', 'chonborista'),
    `https://chonborista.com/?s=${encodeURIComponent('スマスロ バジリスク～甲賀忍法帖～IV')}`
  );
  assert.equal(
    buildMachineInfoUrl('スマスロ バジリスク～甲賀忍法帖～IV', 'dmm'),
    `https://p-town.dmm.com/machines/search?keyword=${encodeURIComponent('スマスロ バジリスク～甲賀忍法帖～IV')}`
  );
  assert.equal(
    buildMachineInfoUrl('  スマスロ北斗の拳  ', 'google'),
    `https://www.google.com/search?q=${encodeURIComponent('スマスロ北斗の拳 解析')}`
  );
  assert.equal(buildMachineInfoUrl('   ', 'chonborista'), 'https://chonborista.com/');
  assert.equal(buildMachineInfoUrl('   ', 'dmm'), 'https://p-town.dmm.com/');
  assert.equal(buildMachineInfoUrl('', 'google'), 'https://www.google.com/');
});

test('planCatalogSync が未編集・独自編集済み・旧データ・最新済み・未登録を正しく分類すること', () => {
  const catalogEntries: CatalogMachineEntry[] = [
    {
      catalogId: 'cat-a',
      category: 'smart-at',
      name: 'スマスロ 機種A',
      aliases: ['機種A略称'],
      memo: '最新メモA',
      counterDefs: [
        {
          id: 'def-a1',
          label: '弱チェリー',
          kind: 'count',
          icon: 'cherry',
          rarity: 'normal',
          showPerGame: true,
          referenceText: '最新解析値',
        },
        {
          id: 'def-a2',
          label: 'スイカ → CZ',
          kind: 'rate',
          icon: 'watermelon',
          rarity: 'normal',
          denomLabel: 'スイカ',
          numerLabel: '当選',
          referenceText: '設定6: 30%',
        },
      ],
    },
    {
      catalogId: 'cat-b',
      category: 'juggler',
      name: '機種B',
      aliases: [],
      memo: '最新メモB',
      counterDefs: [
        {
          id: 'def-b1',
          label: 'ブドウ',
          kind: 'count',
          icon: 'grape',
          rarity: 'normal',
          showPerGame: true,
          referenceText: '1/5.7',
        },
      ],
    },
    {
      catalogId: 'cat-c',
      category: 'smart-bt',
      name: '機種C',
      aliases: [],
      memo: '最新メモC',
      counterDefs: [],
    },
    {
      catalogId: 'cat-d',
      category: 'medal-normal',
      name: '機種D',
      aliases: [],
      memo: '最新メモD',
      counterDefs: [],
    },
  ];

  const myMachines: MachinePreset[] = [
    // 1. 未編集（catalogCustomized: false）かつ差分あり -> autoUpdate
    {
      id: 'm-auto',
      catalogId: 'cat-a',
      name: 'スマスロ 機種A',
      category: 'smart-at',
      memo: '旧メモA',
      counterDefs: [
        {
          id: 'def-a1',
          label: '弱チェリー',
          kind: 'count',
          icon: 'cherry',
          rarity: 'normal',
          showPerGame: true,
          referenceText: '旧解析値',
        },
      ],
      catalogCustomized: false,
      createdAt: 1000,
      updatedAt: 1000,
    },
    // 2. 独自編集済み（catalogCustomized: true）かつ差分あり -> needsConfirm (customized)
    {
      id: 'm-custom',
      catalogId: 'cat-b',
      name: '機種B',
      category: 'juggler',
      memo: '自分用メモB',
      counterDefs: catalogEntries[1].counterDefs,
      catalogCustomized: true,
      createdAt: 1000,
      updatedAt: 1000,
    },
    // 3. 旧データ（catalogCustomized: undefined）かつ略称マッチで差分あり -> needsConfirm (legacy)
    {
      id: 'm-legacy',
      name: '機種A略称',
      category: 'smart-slot',
      memo: '旧データメモ',
      counterDefs: [],
      createdAt: 1000,
      updatedAt: 1000,
    },
    // 4. すでに最新と完全一致 -> upToDateCount
    {
      id: 'm-uptodate',
      catalogId: 'cat-c',
      name: '機種C',
      category: 'smart-bt',
      memo: '最新メモC',
      counterDefs: [],
      catalogCustomized: false,
      createdAt: 1000,
      updatedAt: 1000,
    },
    // 5. カタログに存在しない独自登録機種 -> unmatchedCount
    {
      id: 'm-original',
      name: '完全オリジナル機種',
      category: 'smart-at',
      memo: '',
      counterDefs: [],
      createdAt: 1000,
      updatedAt: 1000,
    },
  ];

  // 略称マッチの単体確認
  assert.equal(findMatchingCatalogEntry(myMachines[2], catalogEntries)?.catalogId, 'cat-a');

  // 差分サマリーの単体確認
  const diffAuto = diffMachineWithCatalogEntry(myMachines[0], catalogEntries[0]);
  assert.deepEqual(diffAuto.changes, ['memo', 'counterDefs']);
  assert.deepEqual(diffAuto.summaryLabels, ['解析メモ', '判別項目 (1→2件)']);

  // 全体の同期計画
  const plan = planCatalogSync(myMachines, catalogEntries);
  assert.equal(plan.autoUpdate.length, 1);
  assert.equal(plan.autoUpdate[0].machine.id, 'm-auto');
  assert.equal(plan.autoUpdate[0].needsConfirmation, false);
  assert.equal(plan.autoUpdate[0].confirmationReason, null);

  assert.equal(plan.needsConfirm.length, 2);
  const customItem = plan.needsConfirm.find((c) => c.machine.id === 'm-custom');
  const legacyItem = plan.needsConfirm.find((c) => c.machine.id === 'm-legacy');
  assert.equal(customItem?.confirmationReason, 'customized');
  assert.deepEqual(customItem?.changes, ['memo']);
  assert.equal(legacyItem?.confirmationReason, 'legacy');
  assert.ok(legacyItem?.changes.includes('name'));
  assert.ok(legacyItem?.changes.includes('memo'));

  assert.equal(plan.upToDateCount, 1);
  assert.equal(plan.unmatchedCount, 1);
});

test('拡張 quickSpec（otome5 / monkey-turn-v）が正しくバリデーション・保持されること', () => {
  const catalog = validateMachineCatalog(rawCatalog);

  const otome5 = catalog.machines.find((m) => m.catalogId === 'otome5');
  assert.ok(otome5?.quickSpec);
  assert.equal(otome5.quickSpec.settingTable?.length, 6);
  assert.ok((otome5.quickSpec.tags?.length ?? 0) >= 3);
  assert.ok((otome5.quickSpec.aimPoints?.length ?? 0) >= 4);
  assert.ok((otome5.quickSpec.settingHints?.length ?? 0) >= 1);
  assert.ok((otome5.quickSpec.detailSections?.length ?? 0) >= 3);
  assert.equal(otome5.quickSpec.updatedAt, '2026-12-20');

  const monkey = catalog.machines.find((m) => m.catalogId === 'monkey-turn-v');
  assert.ok(monkey?.quickSpec);
  assert.equal(monkey.quickSpec.settingTable?.length, 5);
  assert.ok((monkey.quickSpec.tags?.length ?? 0) >= 3);
  assert.ok((monkey.quickSpec.aimPoints?.length ?? 0) >= 4);
  assert.ok((monkey.quickSpec.settingHints?.length ?? 0) >= 2);
  assert.ok((monkey.quickSpec.detailSections?.length ?? 0) >= 3);
  assert.equal(monkey.quickSpec.updatedAt, '2026-12-20');
});
