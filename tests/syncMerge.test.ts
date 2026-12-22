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

  it('重複した店舗・機種をJSONレベルで1件へ統合し2回目は差分ゼロになる', () => {
    const local = emptyPayload();
    const remote = emptyPayload();

    // ローカルには情報量が少ない重複店舗（スペース差）と機種（全角/半角ローマ数字差）
    local.data.halls = [
      {
        id: 'hall-local-thin',
        name: 'アイランド 秋葉原店',
        exchangeRateType: 'none',
        exchangeRateLabel: '',
        replayMemo: '',
        createdAt: 1000,
        updatedAt: 2000,
      },
    ];
    local.data.machines = [
      {
        id: 'machine-local',
        name: 'スマスロモンキーターンⅤ',
        memo: 'メモA',
        counterDefs: [],
        createdAt: 1000,
        updatedAt: 2000,
      },
    ];

    // リモートJSONには情報量が豊富な同店舗（46枚貸し 52枚交換）と実戦データ
    remote.data.halls = [
      {
        id: 'hall-remote-rich',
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
        hallId: 'hall-local-thin',
        hallSnapshot: {
          name: 'アイランド 秋葉原店',
          exchangeRateLabel: '5.6枚',
          replayMemo: '',
        },
        machineName: 'スマスロモンキーターンV',
        updatedAt: 3000,
      }),
    ];

    const first = reconcilePayloads(local, remote);
    assert.equal(first.localChanged, true);
    assert.equal(first.remoteChanged, true);
    assert.equal(first.mergedPayload.schemaVersion, 6);

    // 店舗が情報量の多い1件（hall-remote-rich）に統合されている
    assert.equal(first.mergedPayload.data.halls.length, 1);
    const mergedHall = first.mergedPayload.data.halls[0];
    assert.equal(mergedHall.id, 'hall-remote-rich');
    assert.equal(mergedHall.name, 'アイランド秋葉原店');
    assert.equal(mergedHall.exchangeRateType, 'non_equal');
    assert.equal(mergedHall.loanMedals, 46);
    assert.equal(mergedHall.exchangeMedals, 52);
    assert.equal(mergedHall.exchangeRateLabel, '46枚貸し52枚回収');
    assert.equal(mergedHall.replayMemo, '貯メダル上限あり');

    // 統合されて消えた重複IDはトゥームストーンに記録されている
    assert.equal(
      first.mergedPayload.data.tombstones?.some(
        (t) => t.entity === 'halls' && t.key === 'hall-local-thin'
      ),
      true
    );

    // 実戦レコードも統合先IDと最新の店舗情報へ更新されている
    const mergedSession = first.mergedPayload.data.sessions[0];
    assert.equal(mergedSession.hallId, 'hall-remote-rich');
    assert.equal(mergedSession.hallSnapshot.name, 'アイランド秋葉原店');
    assert.equal(mergedSession.hallSnapshot.exchangeRateLabel, '46枚貸し52枚回収');
    assert.equal(mergedSession.machineId, 'machine-local');

    // 2回目の同期ではローカル・リモートともに差分ゼロ（冪等）で無限コミットにならない
    const second = reconcilePayloads(first.mergedPayload, first.remotePayload);
    assert.equal(second.localChanged, false);
    assert.equal(second.remoteChanged, false);
  });

  it('年代別マイランキング（スロット・パチンコ）が双方向マージされ最大5件に正規化される', () => {
    const local = emptyPayload();
    const remote = emptyPayload();

    local.data.machineRankings = [
      {
        id: 'slot:2026',
        mediaKind: 'slot',
        era: '2026',
        items: [
          { id: 'r1', machineName: 'L戦国乙女5', comment: '演出神' },
          { id: 'r2', machineName: 'スマスロ 攻殻機動隊', comment: '' },
        ],
        updatedAt: 2000,
      },
    ];
    remote.data.machineRankings = [
      {
        id: 'slot:2026',
        mediaKind: 'slot',
        era: '2026',
        items: [{ id: 'r-old', machineName: '古いデータ', comment: '' }],
        updatedAt: 1000,
      },
      {
        id: 'pachinko:2026',
        mediaKind: 'pachinko',
        era: '2026',
        items: [
          { id: 'p1', machineName: 'eリコリス・リコイル', comment: 'LT最高' },
          { id: 'p2', machineName: '機種2', comment: '' },
          { id: 'p3', machineName: '機種3', comment: '' },
          { id: 'p4', machineName: '機種4', comment: '' },
          { id: 'p5', machineName: '機種5', comment: '' },
          { id: 'p6', machineName: '6件目は切り捨て', comment: '' },
        ],
        updatedAt: 3000,
      },
    ];

    const res = reconcilePayloads(local, remote);
    assert.equal(res.localChanged, true);
    assert.equal(res.remoteChanged, true);

    const slot2026 = res.mergedPayload.data.machineRankings?.find((r) => r.id === 'slot:2026');
    assert.equal(slot2026?.items.length, 2);
    assert.equal(slot2026?.items[0].machineName, 'L戦国乙女5');

    const pachi2026 = res.mergedPayload.data.machineRankings?.find((r) => r.id === 'pachinko:2026');
    assert.equal(pachi2026?.items.length, 5);
    assert.equal(pachi2026?.items[0].machineName, 'eリコリス・リコイル');
  });

  it('トゥームストーンが1000件を超えても deletedAt が新しい削除記録を優先保持する', () => {
    const local = emptyPayload();
    const remote = emptyPayload();
    const now = Date.now();

    // 古いセッション系トゥームストーンを1005件作成し、先頭アルファベットの最新削除を1件混ぜる
    local.data.tombstones = [
      ...Array.from({ length: 1005 }, (_, i) => ({
        entity: 'sessions' as const,
        key: `old-${String(i).padStart(4, '0')}`,
        deletedAt: now - 10_000 - i,
      })),
      {
        entity: 'counterRecords' as const,
        key: 'aaa-newest',
        deletedAt: now,
      },
    ];

    const res = reconcilePayloads(local, remote);
    const kept = res.mergedPayload.data.tombstones ?? [];
    assert.equal(kept.length, 1000);
    assert.equal(
      kept.some((t) => t.entity === 'counterRecords' && t.key === 'aaa-newest'),
      true
    );
  });

  it('ローカルactiveと同IDのcompletedセッションがリモートにある場合、リモート側から消えない', () => {
    const local = emptyPayload();
    const remote = emptyPayload();
    local.data.sessions = [makeSession({ id: 's-same', status: 'active', updatedAt: 1000 })];
    remote.data.sessions = [makeSession({ id: 's-same', status: 'completed', updatedAt: 2000 })];

    const res = reconcilePayloads(local, remote);
    assert.equal(res.mergedPayload.data.sessions.find((s) => s.id === 's-same')?.status, 'active');
    assert.equal(res.remotePayload.data.sessions.find((s) => s.id === 's-same')?.status, 'completed');
  });

  it('mediaAssets の双方向マージ・リモート参照保持・削除トゥームストーン・冪等性が動作する', () => {
    const local = emptyPayload();
    const remote = emptyPayload();
    local.data.sessions = [makeSession({ id: 's1', status: 'completed', updatedAt: 1000 })];
    remote.data.sessions = [makeSession({ id: 's1', status: 'completed', updatedAt: 1000 })];

    local.data.mediaAssets = [
      {
        id: 'm1',
        ownerKey: 'session:s1',
        kind: 'session_photo',
        label: '新タグ',
        mimeType: 'image/webp',
        width: 100,
        height: 100,
        sizeBytes: 200,
        sortOrder: 0,
        createdAt: 1000,
        updatedAt: 5000,
      },
      {
        id: 'm-del',
        ownerKey: 'session:s1',
        kind: 'session_photo',
        label: '消される',
        mimeType: 'image/webp',
        width: 100,
        height: 100,
        sizeBytes: 200,
        sortOrder: 1,
        createdAt: 1000,
        updatedAt: 1000,
      },
    ];
    remote.data.mediaAssets = [
      {
        id: 'm1',
        ownerKey: 'session:s1',
        kind: 'session_photo',
        label: '旧タグ',
        mimeType: 'image/webp',
        width: 100,
        height: 100,
        sizeBytes: 200,
        sortOrder: 0,
        remotePath: 'media/2026-12/m1.webp',
        remoteSha: 'sha-m1',
        createdAt: 1000,
        updatedAt: 2000,
      },
      {
        id: 'm-remote-only',
        ownerKey: 'session:s1',
        kind: 'session_photo',
        label: 'リモートのみ',
        mimeType: 'image/webp',
        width: 100,
        height: 100,
        sizeBytes: 200,
        sortOrder: 2,
        remotePath: 'media/2026-12/m-remote-only.webp',
        remoteSha: 'sha-r',
        createdAt: 1000,
        updatedAt: 3000,
      },
    ];
    remote.data.tombstones = [{ entity: 'mediaAssets', key: 'm-del', deletedAt: 4000 }];

    const first = reconcilePayloads(local, remote);
    assert.equal(first.localChanged, true);
    assert.equal(first.remoteChanged, true);
    assert.equal(first.mergedPayload.data.mediaAssets?.length, 2);

    const m1 = first.mergedPayload.data.mediaAssets?.find((m) => m.id === 'm1');
    assert.equal(m1?.label, '新タグ');
    assert.equal(m1?.remotePath, 'media/2026-12/m1.webp');
    assert.equal(m1?.remoteSha, 'sha-m1');
    assert.equal(
      first.mergedPayload.data.mediaAssets?.some((m) => m.id === 'm-del'),
      false
    );

    const second = reconcilePayloads(first.mergedPayload, first.remotePayload);
    assert.equal(second.localChanged, false);
    assert.equal(second.remoteChanged, false);
  });

  it('進行中セッションの写真はローカル保護され、includeMediaAssets: false ではリモート写真を温存する', () => {
    const local = emptyPayload();
    const remote = emptyPayload();
    local.data.sessions = [makeSession({ id: 's-act', status: 'active', updatedAt: 1000 })];
    local.data.mediaAssets = [
      {
        id: 'm-act',
        ownerKey: 'session:s-act',
        kind: 'session_photo',
        label: '進行中写真',
        mimeType: 'image/webp',
        width: 100,
        height: 100,
        sizeBytes: 200,
        sortOrder: 0,
        createdAt: 1000,
        updatedAt: 1000,
      },
    ];
    remote.data.sessions = [makeSession({ id: 's-done', status: 'completed', updatedAt: 1000 })];
    remote.data.mediaAssets = [
      {
        id: 'm-done',
        ownerKey: 'session:s-done',
        kind: 'session_photo',
        label: '完了写真',
        mimeType: 'image/webp',
        width: 100,
        height: 100,
        sizeBytes: 200,
        sortOrder: 0,
        remotePath: 'media/2026-12/m-done.webp',
        remoteSha: 'sha-done',
        createdAt: 1000,
        updatedAt: 1000,
      },
    ];

    const resOn = reconcilePayloads(local, remote);
    assert.equal(
      resOn.mergedPayload.data.mediaAssets?.some((m) => m.id === 'm-act'),
      true
    );
    assert.equal(
      resOn.remotePayload.data.mediaAssets?.some((m) => m.id === 'm-act'),
      false
    );

    local.data.tombstones = [{ entity: 'mediaAssets', key: 'm-done', deletedAt: 9999 }];
    const resOff = reconcilePayloads(local, remote, { includeMediaAssets: false });
    assert.equal(
      resOff.remotePayload.data.mediaAssets?.some((m) => m.id === 'm-done'),
      true
    );
    assert.equal(
      resOff.remotePayload.data.tombstones?.some(
        (t) => t.entity === 'mediaAssets' && t.key === 'm-done'
      ),
      false
    );
  });
});
