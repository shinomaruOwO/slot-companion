import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { SessionRecord } from '../src/db/types';
import { extractRecentMachinePicks } from '../src/domain/recentMachines';

function makeSession(overrides: Partial<SessionRecord> & { id: string }): SessionRecord {
  return {
    dateKey: '2026-12-28',
    status: 'completed',
    hallId: 'hall-1',
    hallSnapshot: {
      name: 'テストホール',
      exchangeRateLabel: '等価',
      replayMemo: '',
    },
    machineId: 'm-1',
    machineName: 'マイジャグラーVI',
    playStyle: 'solo',
    startedAt: 1000,
    endedAt: 2000,
    myInvestment: 5000,
    myRecovery: 10000,
    netProfit: 5000,
    investmentLogs: [],
    memo: '',
    updatedAt: 2000,
    ...overrides,
  };
}

describe('extractRecentMachinePicks', () => {
  it('完了済みの実戦から新しい順に重複除外して抽出する', () => {
    const sessions: SessionRecord[] = [
      makeSession({ id: '1', machineName: 'アイムジャグラーEX', startedAt: 1000 }),
      makeSession({ id: '2', machineName: 'モンキーターンV', startedAt: 3000, hallId: 'hall-2' }),
      makeSession({ id: '3', machineName: 'モンキーターン V', startedAt: 2500 }),
      makeSession({ id: '4', machineName: '北斗の拳', startedAt: 2000 }),
      makeSession({ id: '5', machineName: 'ヴァルヴレイヴ', startedAt: 1500 }),
    ];

    const picks = extractRecentMachinePicks(sessions, 3);
    assert.deepEqual(
      picks.map((p) => p.machineName),
      ['モンキーターンV', '北斗の拳', 'ヴァルヴレイヴ']
    );
    assert.equal(picks[0]?.hallId, 'hall-2');
  });

  it('進行中・空名・旧ノリ打ち精算行を除外する', () => {
    const sessions: SessionRecord[] = [
      makeSession({ id: '1', status: 'active', machineName: '稼働中マシン', startedAt: 9000 }),
      makeSession({ id: '2', machineName: '   ', startedAt: 8000 }),
      makeSession({ id: '3', machineName: 'ノリ打ち精算（2026-12-27）', startedAt: 7000 }),
      makeSession({ id: '4', machineName: 'からくりサーカス', startedAt: 5000 }),
    ];

    const picks = extractRecentMachinePicks(sessions, 3);
    assert.deepEqual(
      picks.map((p) => p.machineName),
      ['からくりサーカス']
    );
  });
});
