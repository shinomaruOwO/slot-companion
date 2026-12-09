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
});
