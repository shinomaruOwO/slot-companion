import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMachineCounterDefsForEdit,
  buildEditHallOptions,
  hasAnyCounterActivity,
  mergeMissingCounterDefsForEdit,
  resolveInitialHallSelectValue,
  resolveInitialMachinePickerTarget,
} from '../src/features/session/sessionEditHelpers';
import type { CatalogMachineEntry } from '../src/db/presetCatalog';
import type {
  HallPreset,
  MachineCounterDef,
  MachinePreset,
  SessionCounterItem,
} from '../src/db/types';

function makeHall(id: string, name: string, exchangeRateLabel = ''): HallPreset {
  return {
    id,
    name,
    exchangeRateType: 'none',
    exchangeRateLabel,
    replayMemo: '',
    createdAt: 1,
    updatedAt: 1,
  };
}

function makeMachine(overrides: Partial<MachinePreset> & { id: string; name: string }): MachinePreset {
  return {
    memo: '',
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

function makeCatalog(overrides: Partial<CatalogMachineEntry> & { catalogId: string; name: string }): CatalogMachineEntry {
  return {
    category: 'smart-at',
    aliases: [],
    memo: '',
    counterDefs: [],
    ...overrides,
  };
}

function makeCounterItem(overrides: Partial<SessionCounterItem> & { defId: string; label: string }): SessionCounterItem {
  return {
    kind: 'count',
    referenceText: '',
    count: 0,
    hits: 0,
    ...overrides,
  };
}

describe('sessionEditHelpers', () => {
  it('resolveInitialHallSelectValue と buildEditHallOptions が重複選択肢を生まない', () => {
    const halls = [makeHall('h1', '渋谷ホール', '46枚/1000円'), makeHall('h2', '新宿ホール')];

    // 既存店舗に一致する場合は実IDになり keep が重複しない
    const existingSession = {
      hallId: 'h1',
      hallSnapshot: { name: '渋谷ホール', exchangeRateLabel: '46枚/1000円', replayMemo: '' },
    };
    assert.equal(resolveInitialHallSelectValue(existingSession, halls), 'h1');
    const existingOpts = buildEditHallOptions(existingSession, halls);
    assert.equal(existingOpts.some((o) => o.value === 'keep'), false);
    assert.deepEqual(
      existingOpts.map((o) => o.value),
      ['none', 'h1', 'h2']
    );

    // 店舗未設定（空文字 / '店舗未設定'）は 'none' になり重複しない
    const unset1 = { hallId: null, hallSnapshot: { name: '', exchangeRateLabel: '', replayMemo: '' } };
    const unset2 = {
      hallId: null,
      hallSnapshot: { name: '店舗未設定', exchangeRateLabel: '', replayMemo: '' },
    };
    assert.equal(resolveInitialHallSelectValue(unset1, halls), 'none');
    assert.equal(resolveInitialHallSelectValue(unset2, halls), 'none');
    assert.equal(buildEditHallOptions(unset2, halls).some((o) => o.value === 'keep'), false);

    // 削除済み店舗スナップショットのみ 'keep' になる
    const deletedHallSession = {
      hallId: 'deleted-id',
      hallSnapshot: { name: '閉店ホール', exchangeRateLabel: '', replayMemo: '' },
    };
    assert.equal(resolveInitialHallSelectValue(deletedHallSession, halls), 'keep');
    const deletedOpts = buildEditHallOptions(deletedHallSession, halls);
    assert.equal(deletedOpts[0]?.value, 'keep');
    assert.equal(deletedOpts[0]?.label, '閉店ホール（現在）');
  });

  it('resolveInitialMachinePickerTarget がお気に入り・カタログ・自由入力・0件フォールバックを正しく解決する', () => {
    const machines = [
      makeMachine({ id: 'm1', name: 'モンキーターンV', isFavorite: true, catalogId: 'c1' }),
      makeMachine({ id: 'm2', name: '非お気に入り台', isFavorite: false, catalogId: 'c2' }),
    ];
    const catalog = [
      makeCatalog({ catalogId: 'c1', name: 'モンキーターンV' }),
      makeCatalog({ catalogId: 'c2', name: '非お気に入り台' }),
      makeCatalog({ catalogId: 'c3', name: 'スマスロ北斗の拳' }),
    ];

    assert.deepEqual(
      resolveInitialMachinePickerTarget({
        initialMachineId: 'm1',
        initialMachineName: 'モンキーターンV',
        machines,
        catalogItems: catalog,
      }),
      { itemKey: 'preset:m1', tab: 'favorites', customName: null }
    );

    // 非お気に入りかつカタログ一致は catalog タブへ
    assert.deepEqual(
      resolveInitialMachinePickerTarget({
        initialMachineId: 'm2',
        initialMachineName: '非お気に入り台',
        machines,
        catalogItems: catalog,
      }),
      { itemKey: 'catalog:c2', tab: 'catalog', customName: null }
    );

    // カタログのみの機種
    assert.deepEqual(
      resolveInitialMachinePickerTarget({
        initialMachineId: null,
        initialMachineName: 'スマスロ北斗の拳',
        machines,
        catalogItems: catalog,
      }),
      { itemKey: 'catalog:c3', tab: 'catalog', customName: null }
    );

    // 未登録の自由入力機種名
    assert.deepEqual(
      resolveInitialMachinePickerTarget({
        initialMachineId: null,
        initialMachineName: 'レトロ謎台',
        machines,
        catalogItems: catalog,
      }),
      { itemKey: '', tab: 'favorites', customName: 'レトロ謎台' }
    );

    // お気に入り0件時のフォールバック
    assert.deepEqual(
      resolveInitialMachinePickerTarget({
        initialMachineId: null,
        initialMachineName: '未知の台',
        machines: [],
        catalogItems: catalog,
      }),
      { itemKey: '', tab: 'catalog', customName: '未知の台' }
    );

    // 旧 machineId が残っていても名前が変わっていれば新しい名前優先
    assert.deepEqual(
      resolveInitialMachinePickerTarget({
        initialMachineId: 'm1',
        initialMachineName: 'スマスロ北斗の拳',
        machines,
        catalogItems: catalog,
      }),
      { itemKey: 'catalog:c3', tab: 'catalog', customName: null }
    );
  });

  it('applyMachineCounterDefsForEdit と mergeMissingCounterDefsForEdit が既存カウントを安全に扱う', () => {
    const nextDefs: MachineCounterDef[] = [
      { id: 'd1', label: '弱チェリー', kind: 'count', showPerGame: true, referenceText: '' },
      { id: 'd2', label: 'スイカ→CZ', kind: 'rate', denomLabel: 'スイカ', numerLabel: 'CZ', referenceText: '' },
    ];

    // カウント0のときは新機種定義へ差し替え
    const emptyItems = [makeCounterItem({ defId: 'old1', label: '旧小役', count: 0, hits: 0 })];
    assert.equal(hasAnyCounterActivity(emptyItems), false);
    const replaced = applyMachineCounterDefsForEdit(emptyItems, nextDefs);
    assert.equal(replaced.replaced, true);
    assert.deepEqual(
      replaced.items.map((i) => i.defId),
      ['d1', 'd2']
    );

    // カウント入力済みなら既存データを保護
    const activeItems = [makeCounterItem({ defId: 'd1', label: '弱チェリー', count: 12, hits: 0 })];
    assert.equal(hasAnyCounterActivity(activeItems), true);
    const kept = applyMachineCounterDefsForEdit(activeItems, nextDefs);
    assert.equal(kept.replaced, false);
    assert.equal(kept.items.length, 1);
    assert.equal(kept.items[0]?.count, 12);

    // 未登録項目のみ重複なく追加
    const merged = mergeMissingCounterDefsForEdit(activeItems, nextDefs);
    assert.equal(merged.length, 2);
    assert.equal(merged[0]?.count, 12);
    assert.equal(merged[1]?.defId, 'd2');
    assert.equal(merged[1]?.count, 0);
  });
});
