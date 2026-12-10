import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { BackupPayload, SessionRecord } from '../src/db/types';
import { reconcilePayloads } from '../src/db/syncMerge';

function emptyPayload(): BackupPayload {
  return {
    app: 'slot-companion',
    schemaVersion: 3,
    exportedAt: '2026-04-01T00:00:00.000Z',
    data: {
      halls: [],
      machines: [],
      sessions: [],
      counterRecords: [],
      dayGroupSettlements: [],
      tombstones: [],
    },
  };
}

function makeSession(overrides: Partial<SessionRecord>): SessionRecord {
  return {
    id: overrides.id ?? 's1',
    status: overrides.status ?? 'completed',
    dateKey: overrides.dateKey ?? '2026-04-01',
    startedAt: 1000,
    endedAt: 2000,
    hallId: null,
    hallSnapshot: { name: 'A店', exchangeRateLabel: '等価', replayMemo: '' },
    machineName: overrides.machineName ?? '北斗の拳',
    playStyle: 'solo',
    myInvestment: 10000,
    investmentLogs: [],
    myRecovery: 20000,
    groupSettlement: null,
    netProfit: 10000,
    memo: '',
    createdAt: 1000,
    updatedAt: overrides.updatedAt ?? 1000,
    ...overrides,
  };
}

describe('syncMerge.reconcilePayloads', () => {
  it('updatedAt が新しいレコードを優先して双方向マージする', () => {
    const local = emptyPayload();
    const remote = emptyPayload();

    local.data.sessions = [
      makeSession({ id: 's1', machineName: '旧機種名', updatedAt: 1000 }),
      makeSession({ id: 's-local-only', machineName: 'ローカル追加', updatedAt: 2000 }),
    ];
    remote.data.sessions = [
      makeSession({ id: 's1', machineName: '新機種名', updatedAt: 3000 }),
      makeSession({ id: 's-remote-only', machineName: 'リモート追加', updatedAt: 2500 }),
    ];

    const res = reconcilePayloads(local, remote);
    assert.equal(res.localChanged, true);
    assert.equal(res.remoteChanged, true);
    assert.equal(res.mergedPayload.data.sessions.length, 3);

    const s1 = res.mergedPayload.data.sessions.find((s) => s.id === 's1');
    assert.equal(s1?.machineName, '新機種名');
  });

  it('削除トゥームストーンが対象レコードより新しい場合は削除を採用する', () => {
    const local = emptyPayload();
    const remote = emptyPayload();

    local.data.sessions = [makeSession({ id: 's-del', updatedAt: 1000 })];
    remote.data.tombstones = [{ entity: 'sessions', key: 's-del', deletedAt: 2000 }];

    const res = reconcilePayloads(local, remote);
    assert.equal(res.mergedPayload.data.sessions.length, 0);
    assert.equal(res.localChanged, true);
  });

  it('進行中（active）のローカル実戦セッションはリモートの削除・上書きから保護される', () => {
    const local = emptyPayload();
    const remote = emptyPayload();

    local.data.sessions = [
      makeSession({ id: 's-active', status: 'active', updatedAt: 1000, myInvestment: 15000 }),
    ];
    remote.data.tombstones = [{ entity: 'sessions', key: 's-active', deletedAt: 5000 }];

    const res = reconcilePayloads(local, remote);
    assert.equal(res.mergedPayload.data.sessions.length, 1);
    assert.equal(res.mergedPayload.data.sessions[0].id, 's-active');
    assert.equal(res.mergedPayload.data.sessions[0].status, 'active');
    // リモート送信ペイロードには進行中セッションを含めない
    assert.equal(res.remotePayload.data.sessions.length, 0);
    assert.equal(res.remoteChanged, false);
  });

  it('メンバープリセットが双方向マージおよび削除トゥームストーンで同期される', () => {
    const local = emptyPayload();
    const remote = emptyPayload();

    local.data.members = [
      { id: 'mem-1', name: 'たかし旧', memo: '', createdAt: 100, updatedAt: 1000 },
      { id: 'mem-del', name: '削除対象', memo: '', createdAt: 100, updatedAt: 1000 },
    ];
    remote.data.members = [
      { id: 'mem-1', name: 'たかし新', memo: 'PayPay', createdAt: 100, updatedAt: 2000 },
      { id: 'mem-2', name: 'けんじ', memo: '', createdAt: 100, updatedAt: 1500 },
    ];
    remote.data.tombstones = [{ entity: 'members', key: 'mem-del', deletedAt: 3000 }];

    const res = reconcilePayloads(local, remote);
    assert.equal(res.localChanged, true);
    assert.equal(res.mergedPayload.data.members?.length, 2);
    assert.equal(
      res.mergedPayload.data.members?.find((m) => m.id === 'mem-1')?.name,
      'たかし新'
    );
    assert.equal(
      res.mergedPayload.data.members?.some((m) => m.id === 'mem-del'),
      false
    );
  });

  it('重複したアイランド秋葉原と非正式機種名をJSONレベルで1件の正式名称・固定IDへ統合し2回目は差分ゼロになる', () => {
    const local = emptyPayload();
    const remote = emptyPayload();

    // ローカルにはシードIDの旧名称「アイランド秋葉原」と「モンキーターンV」
    local.data.halls = [
      {
        id: 'seed-hall-island-akihabara',
        name: 'アイランド秋葉原',
        exchangeRateType: 'none',
        exchangeRateLabel: '',
        replayMemo: '',
        createdAt: 1000,
        updatedAt: 2000,
      },
    ];
    local.data.machines = [
      {
        id: 'seed-machine-monkey-turn-v',
        name: 'モンキーターンV',
        memo: 'メモA',
        counterDefs: [],
        createdAt: 1000,
        updatedAt: 2000,
      },
    ];

    // リモートJSONには別ランダムIDの「アイランド秋葉原店」（46枚貸し 52枚交換）と実戦データ
    remote.data.halls = [
      {
        id: 'legacy-uuid-island',
        name: 'アイランド秋葉原店',
        exchangeRateType: 'custom' as unknown as 'non_equal',
        exchangeRateLabel: '46枚貸し 52枚交換',
        replayMemo: '貯メダル上限あり',
        createdAt: 900,
        updatedAt: 3000,
      },
    ];
    remote.data.sessions = [
      makeSession({
        id: 's-akiba-1',
        hallId: 'legacy-uuid-island',
        hallSnapshot: {
          name: 'アイランド秋葉原',
          exchangeRateLabel: '5.6枚',
          replayMemo: '',
        },
        machineName: 'マギアレコード',
        updatedAt: 3000,
      }),
    ];

    const first = reconcilePayloads(local, remote);
    assert.equal(first.localChanged, true);
    assert.equal(first.remoteChanged, true);
    assert.equal(first.mergedPayload.schemaVersion, 5);

    // 店舗が1件の固定ID「seed-hall-island-akihabara」＆正式名称「アイランド秋葉原店」に統合されている
    assert.equal(first.mergedPayload.data.halls.length, 1);
    const mergedHall = first.mergedPayload.data.halls[0];
    assert.equal(mergedHall.id, 'seed-hall-island-akihabara');
    assert.equal(mergedHall.name, 'アイランド秋葉原店');
    assert.equal(mergedHall.exchangeRateType, 'non_equal');
    assert.equal(mergedHall.loanMedals, 46);
    assert.equal(mergedHall.exchangeMedals, 52);
    assert.equal(mergedHall.exchangeRateLabel, '46枚貸し52枚回収');
    assert.equal(mergedHall.replayMemo, '貯メダル上限あり');

    // 旧ランダムIDはトゥームストーンに記録されている
    assert.equal(
      first.mergedPayload.data.tombstones?.some(
        (t) => t.entity === 'halls' && t.key === 'legacy-uuid-island'
      ),
      true
    );

    // 機種と実戦レコードも正式名称・統合先IDに書き換わっている
    assert.equal(first.mergedPayload.data.machines?.[0].name, 'スマスロモンキーターンV');
    const mergedSession = first.mergedPayload.data.sessions[0];
    assert.equal(mergedSession.hallId, 'seed-hall-island-akihabara');
    assert.equal(mergedSession.hallSnapshot.name, 'アイランド秋葉原店');
    assert.equal(mergedSession.hallSnapshot.exchangeRateLabel, '46枚貸し52枚回収');
    assert.equal(
      mergedSession.machineName,
      'スマスロ マギアレコード 魔法少女まどか☆マギカ外伝'
    );

    // 2回目の同期ではローカル・リモートともに差分ゼロ（冪等）で無限コミットにならない
    const second = reconcilePayloads(first.mergedPayload, first.remotePayload);
    assert.equal(second.localChanged, false);
    assert.equal(second.remoteChanged, false);
  });
});
