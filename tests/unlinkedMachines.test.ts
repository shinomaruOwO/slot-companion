import assert from 'node:assert/strict';
import test from 'node:test';
import { isMachineNameSet } from '../src/db/normalize.ts';
import {
  findUnlinkedMachines,
  isMachineNameUnlinked,
  type CatalogMachineEntry,
} from '../src/db/presetCatalog.ts';
import type { MachinePreset, MachineRankingList, SessionRecord } from '../src/db/types.ts';

const SAMPLE_CATALOG: CatalogMachineEntry[] = [
  {
    catalogId: 'smaslo-monkey-v',
    category: 'smart-at',
    name: 'スマスロ モンキーターンV',
    aliases: ['モンキーターン5', 'モンキーV'],
    memo: '',
    counterDefs: [],
  },
  {
    catalogId: 'my-juggler-5',
    category: 'juggler',
    name: 'マイジャグラーV',
    aliases: ['マイジャグ5'],
    memo: '',
    counterDefs: [],
  },
];

function makeSession(overrides: Partial<SessionRecord>): SessionRecord {
  return {
    id: overrides.id ?? 's-1',
    status: 'completed',
    dateKey: overrides.dateKey ?? '2026-12-20',
    startedAt: 1,
    endedAt: 2,
    hallId: null,
    hallSnapshot: { name: 'テスト店', exchangeRateLabel: '等価', medalsPer1000Yen: 50, roundingUnit: 500 },
    machineId: overrides.machineId ?? null,
    machineName: overrides.machineName ?? '',
    playStyle: 'solo',
    myInvestment: 1000,
    investmentLogs: [],
    myRecovery: 0,
    groupSettlement: null,
    netProfit: -1000,
    memo: '',
    createdAt: 1,
    updatedAt: 1,
  };
}

function makePreset(overrides: Partial<MachinePreset>): MachinePreset {
  return {
    id: overrides.id ?? 'm-1',
    catalogId: overrides.catalogId,
    name: overrides.name ?? '',
    memo: '',
    counterDefs: [],
    createdAt: 1,
    updatedAt: 1,
  };
}

test('isMachineNameSet は未登録・空欄・精算ダミーを除外する', () => {
  assert.equal(isMachineNameSet(''), false);
  assert.equal(isMachineNameSet('   '), false);
  assert.equal(isMachineNameSet('機種名未登録'), false);
  assert.equal(isMachineNameSet('未設定'), false);
  assert.equal(isMachineNameSet('ノリ打ち精算のみ'), false);
  assert.equal(isMachineNameSet('マイジャグラーV'), true);
  assert.equal(isMachineNameSet('近所の独自台'), true);
});

test('isMachineNameUnlinked はカタログ一致・別名一致・未登録・未読込を正しく判定する', () => {
  assert.equal(isMachineNameUnlinked('自由記載の台', []), false);
  assert.equal(isMachineNameUnlinked('機種名未登録', SAMPLE_CATALOG), false);
  assert.equal(isMachineNameUnlinked('', SAMPLE_CATALOG), false);
  assert.equal(isMachineNameUnlinked('スマスロ モンキーターンV', SAMPLE_CATALOG), false);
  assert.equal(isMachineNameUnlinked('モンキー5', SAMPLE_CATALOG), true);
  assert.equal(isMachineNameUnlinked('モンキーV', SAMPLE_CATALOG), false);
  assert.equal(
    isMachineNameUnlinked('カスタム表記', SAMPLE_CATALOG, {
      catalogId: 'smaslo-monkey-v',
      name: 'カスタム表記',
    }),
    false
  );
  assert.equal(isMachineNameUnlinked('自由記載の台', SAMPLE_CATALOG), true);
});

test('findUnlinkedMachines は未連携のみを集約・ソートし未登録やカタログ一致を除外する', () => {
  const machines: MachinePreset[] = [
    makePreset({ id: 'p-linked', catalogId: 'my-juggler-5', name: '旧マイジャグ表記' }),
    makePreset({ id: 'p-unlinked', name: '独自スマスロA' }),
    makePreset({ id: 'p-unset', name: '機種名未登録' }),
  ];

  const sessions: SessionRecord[] = [
    makeSession({ id: 's-1', machineId: 'p-linked', machineName: '旧マイジャグ表記', dateKey: '2026-12-10' }),
    makeSession({ id: 's-2', machineName: 'モンキーターン5', dateKey: '2026-12-11' }),
    makeSession({ id: 's-3', machineName: '機種名未登録', dateKey: '2026-12-12' }),
    makeSession({ id: 's-4', machineName: 'ノリ打ち精算のみ', dateKey: '2026-12-13' }),
    makeSession({ id: 's-5', machineId: 'p-unlinked', machineName: '独自スマスロA', dateKey: '2026-12-14' }),
    makeSession({ id: 's-6', machineName: '自由記載X', dateKey: '2026-12-15' }),
    makeSession({ id: 's-7', machineName: ' 自由記載x ', dateKey: '2026-12-18' }),
    makeSession({ id: 's-8', machineName: '自由記載Y', dateKey: '2026-12-20' }),
  ];

  const rankings: MachineRankingList[] = [
    {
      id: 'slot:2026',
      mediaKind: 'slot',
      era: '2026',
      updatedAt: 1,
      items: [
        { id: 'r-1', machineName: '自由記載Y', comment: '' },
        { id: 'r-2', catalogId: 'smaslo-monkey-v', machineName: '別表記モンキー', comment: '' },
      ],
    },
  ];

  assert.deepEqual(
    findUnlinkedMachines({ machines, sessions, rankings, catalogMachines: [] }),
    []
  );

  const result = findUnlinkedMachines({ machines, sessions, rankings, catalogMachines: SAMPLE_CATALOG });
  assert.equal(result.length, 3);

  // 1番目: マイリスト登録あり優先
  assert.equal(result[0]?.displayName, '独自スマスロA');
  assert.equal(result[0]?.preset?.id, 'p-unlinked');
  assert.equal(result[0]?.sessionCount, 1);

  // 2番目: 実戦件数降順（表記ゆれ集約）
  assert.equal(result[1]?.displayName, '自由記載X');
  assert.equal(result[1]?.sessionCount, 2);
  assert.equal(result[1]?.latestDateKey, '2026-12-18');
  assert.deepEqual(result[1]?.machineNames.sort(), ['自由記載X', '自由記載x']);

  // 3番目: 実戦1件・ランキング1件
  assert.equal(result[2]?.displayName, '自由記載Y');
  assert.equal(result[2]?.sessionCount, 1);
  assert.equal(result[2]?.rankingItemCount, 1);
});
