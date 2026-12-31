import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalizeHallName,
  canonicalizeMachineName,
  normalizeBackupPayload,
  normalizeCompareKey,
  normalizeSearchKey,
  resolveExchangeMedalsPerThousand,
  sanitizeExternalHttpUrl,
} from '../src/db/normalize';
import type { BackupPayload, HallPreset, MachinePreset, SessionRecord } from '../src/db/types';

function makeHall(overrides: Partial<HallPreset> = {}): HallPreset {
  return {
    id: 'h1',
    name: 'テストホール',
    exchangeRateLabel: '5.5枚交換',
    exchangeRate: null,
    replayMemo: '',
    createdAt: 1000,
    updatedAt: 2000,
    ...overrides,
  };
}

function makeMachine(overrides: Partial<MachinePreset> = {}): MachinePreset {
  return {
    id: 'm1',
    name: 'モンキーターンV',
    memo: '',
    counterDefs: [],
    createdAt: 1000,
    updatedAt: 2000,
    ...overrides,
  };
}

function makeSession(overrides: Partial<SessionRecord> = {}): SessionRecord {
  return {
    id: 's1',
    status: 'completed',
    dateKey: '2026-12-20',
    startedAt: 1700000000000,
    endedAt: 1700003600000,
    hallId: null,
    hallSnapshot: {
      name: 'テストホール',
      exchangeRateLabel: '5.5枚交換',
      exchangeRate: null,
      replayMemo: '',
    },
    machineId: null,
    machineName: 'モンキーターンV',
    playStyle: 'solo',
    investmentLogs: [],
    myInvestment: 10000,
    myRecovery: 20000,
    netProfit: 10000,
    groupSettlement: null,
    memo: '',
    updatedAt: 2000,
    ...overrides,
  };
}

describe('normalize helpers', () => {
  it('normalizeCompareKey / normalizeSearchKey が全角・空白・大小文字揺れを正規化する', () => {
    assert.equal(normalizeCompareKey('  ＡＢＣ　123  '), normalizeCompareKey('abc 123'));
    assert.equal(normalizeSearchKey('モンキー・ターン'), normalizeSearchKey('もんきーたーん'));
  });

  it('canonicalizeHallName / canonicalizeMachineName が前後空白を除去する', () => {
    assert.equal(canonicalizeHallName('  アイランド秋葉原店  '), 'アイランド秋葉原店');
    assert.equal(canonicalizeMachineName('  スマスロ北斗の拳 '), 'スマスロ北斗の拳');
  });

  it('resolveExchangeMedalsPerThousand が構造化レートまたはラベルから交換率を解決する', () => {
    assert.equal(
      resolveExchangeMedalsPerThousand({
        exchangeRateType: 'non_equal',
        loanMedals: 46,
        exchangeMedals: 50,
        exchangeRateLabel: '',
      }),
      50
    );
    assert.equal(
      resolveExchangeMedalsPerThousand({
        exchangeRateType: 'non_equal',
        exchangeRateLabel: '5.6枚交換',
      }),
      56
    );
    assert.equal(
      resolveExchangeMedalsPerThousand({
        exchangeRateType: 'none',
        exchangeRateLabel: '',
      }),
      null
    );
  });

  it('normalizeBackupPayload が重複店舗・機種を統合し、セッションID紐付けと冪等性を満たす', () => {
    const payload: BackupPayload = {
      app: 'slot-companion',
      schemaVersion: 6,
      exportedAt: '2026-12-22T00:00:00.000Z',
      data: {
        halls: [
          makeHall({ id: 'h-old', name: 'テストホール', updatedAt: 1000 }),
          makeHall({ id: 'h-new', name: ' テストホール ', updatedAt: 3000 }),
        ],
        machines: [
          makeMachine({ id: 'm-old', name: 'モンキーターンV', updatedAt: 1000 }),
          makeMachine({ id: 'm-new', name: 'モンキーターンＶ', updatedAt: 3000 }),
        ],
        members: [],
        sessions: [
          makeSession({
            id: 's1',
            hallId: 'h-old',
            machineId: 'm-old',
            hallSnapshot: {
              name: 'テストホール',
              exchangeRateLabel: '',
              exchangeRate: null,
              replayMemo: '',
            },
            machineName: 'モンキーターンV',
          }),
        ],
        counterRecords: [],
        dayGroupSettlements: [],
        machineRankings: [],
        tombstones: [],
      },
    };

    const first = normalizeBackupPayload(payload);
    assert.equal(first.changed, true);
    assert.equal(first.removedHalls, 1);
    assert.equal(first.removedMachines, 1);
    assert.equal(first.payload.data.halls.length, 1);
    assert.equal(first.payload.data.machines?.length, 1);
    assert.equal(first.payload.data.sessions[0]?.hallId, 'h-new');
    assert.equal(first.payload.data.sessions[0]?.machineId, 'm-new');
    assert.ok((first.payload.data.tombstones?.length ?? 0) >= 2);

    const second = normalizeBackupPayload(first.payload);
    assert.equal(second.changed, false);
    assert.equal(second.removedHalls, 0);
    assert.equal(second.removedMachines, 0);
  });

  it('normalizeBackupPayload が孤児 mediaAssets を除外し、ラベルをトリムして冪等性を保つ', () => {
    const payload: BackupPayload = {
      app: 'slot-companion',
      schemaVersion: 6,
      exportedAt: '2026-12-22T00:00:00.000Z',
      data: {
        halls: [],
        sessions: [makeSession({ id: 's-valid', hallId: null, machineId: null })],
        counterRecords: [],
        mediaAssets: [
          {
            id: 'm-valid',
            ownerKey: 'session:s-valid',
            kind: 'session_photo',
            label: '  ',
            mimeType: 'image/webp',
            width: 100,
            height: 100,
            sizeBytes: 120,
            sortOrder: 0,
            remotePath: '  ',
            createdAt: 1000,
            updatedAt: 2000,
          },
          {
            id: 'm-orphan',
            ownerKey: 'session:deleted-session',
            kind: 'session_photo',
            label: '孤児',
            mimeType: 'image/webp',
            width: 100,
            height: 100,
            sizeBytes: 120,
            sortOrder: 1,
            createdAt: 1000,
            updatedAt: 2000,
          },
        ],
      },
    };

    const first = normalizeBackupPayload(payload);
    assert.equal(first.changed, true);
    assert.equal(first.payload.data.mediaAssets?.length, 1);
    assert.equal(first.payload.data.mediaAssets?.[0]?.label, '実戦写真');
    assert.equal(first.payload.data.mediaAssets?.[0]?.remotePath, undefined);

    const second = normalizeBackupPayload(first.payload);
    assert.equal(second.changed, false);
  });

  it('normalizeBackupPayload は総合ランキングを最大10件・年代別を最大5件で保持する', () => {
    const makeItems = (count: number) =>
      Array.from({ length: count }, (_, idx) => ({
        id: `item-${idx + 1}`,
        machineName: `テスト機種${idx + 1}`,
        comment: '',
      }));

    const payload: BackupPayload = {
      app: 'slot-companion',
      schemaVersion: 6,
      exportedAt: '2026-12-26T00:00:00.000Z',
      data: {
        halls: [],
        sessions: [],
        counterRecords: [],
        machineRankings: [
          {
            id: 'slot:all',
            mediaKind: 'slot',
            era: 'all',
            items: makeItems(11),
            updatedAt: 1000,
          },
          {
            id: 'slot:2026',
            mediaKind: 'slot',
            era: '2026',
            items: makeItems(7),
            updatedAt: 1000,
          },
        ],
      },
    };

    const res = normalizeBackupPayload(payload);
    const allList = res.payload.data.machineRankings?.find((r) => r.id === 'slot:all');
    const yearList = res.payload.data.machineRankings?.find((r) => r.id === 'slot:2026');
    assert.equal(allList?.items.length, 10);
    assert.equal(yearList?.items.length, 5);
  });

  it('normalizeBackupPayload は MachinePreset.tier を3段階(S/A/B)で保持し、旧CはBへ移行、不正値は除外する', () => {
    const payload: BackupPayload = {
      app: 'slot-companion',
      schemaVersion: 6,
      exportedAt: '2026-12-26T00:00:00.000Z',
      data: {
        halls: [],
        machines: [
          makeMachine({ id: 'm-s', name: '機種S', tier: 'S' }),
          makeMachine({ id: 'm-a', name: '機種A', tier: 'A' }),
          makeMachine({ id: 'm-b', name: '機種B', tier: 'B' }),
          makeMachine({
            id: 'm-c',
            name: '機種C',
            tier: 'C' as unknown as MachinePreset['tier'],
          }),
          makeMachine({
            id: 'm-bad',
            name: '機種不正',
            tier: 'INVALID' as unknown as MachinePreset['tier'],
          }),
        ],
        sessions: [],
        counterRecords: [],
      },
    };

    const res = normalizeBackupPayload(payload);
    const byId = new Map((res.payload.data.machines ?? []).map((m) => [m.id, m]));
    assert.equal(byId.get('m-s')?.tier, 'S');
    assert.equal(byId.get('m-a')?.tier, 'A');
    assert.equal(byId.get('m-b')?.tier, 'B');
    assert.equal(byId.get('m-c')?.tier, 'B');
    assert.equal(byId.get('m-bad')?.tier, undefined);
  });

  it('normalizeBackupPayload は carryInUsedMedals を持込枚数の範囲で保持・正規化し冪等性を保つ', () => {
    const payload: BackupPayload = {
      app: 'slot-companion',
      schemaVersion: 6,
      exportedAt: '2026-12-31T12:00:00.000Z',
      data: {
        halls: [],
        sessions: [
          makeSession({
            id: 's-used-ok',
            hallId: null,
            machineId: null,
            carryInMedals: 457,
            carryInUsedMedals: 200,
          }),
          makeSession({
            id: 's-used-over',
            hallId: null,
            machineId: null,
            carryInMedals: 300,
            carryInUsedMedals: 999,
          }),
          makeSession({
            id: 's-used-orphan',
            hallId: null,
            machineId: null,
            carryInMedals: null,
            carryInUsedMedals: 100,
          }),
        ],
        counterRecords: [],
      },
    };

    const first = normalizeBackupPayload(payload);
    const byId = new Map(first.payload.data.sessions.map((s) => [s.id, s]));
    assert.equal(byId.get('s-used-ok')?.carryInUsedMedals, 200);
    assert.equal(byId.get('s-used-over')?.carryInUsedMedals, 300);
    assert.equal(byId.get('s-used-orphan')?.carryInUsedMedals, undefined);

    const second = normalizeBackupPayload(first.payload);
    assert.equal(second.changed, false);
  });

  it('sanitizeExternalHttpUrl が http/https のみ許可し不正スキームを拒否する', () => {
    assert.equal(
      sanitizeExternalHttpUrl('  https://p-town.dmm.com/shops/tokyo/123  '),
      'https://p-town.dmm.com/shops/tokyo/123'
    );
    assert.equal(sanitizeExternalHttpUrl('http://example.com'), 'http://example.com');
    assert.equal(sanitizeExternalHttpUrl('javascript:alert(1)'), undefined);
    assert.equal(sanitizeExternalHttpUrl('data:text/html,<script>'), undefined);
    assert.equal(sanitizeExternalHttpUrl('   '), undefined);
    assert.equal(sanitizeExternalHttpUrl(undefined), undefined);
  });
});
