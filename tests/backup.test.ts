import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateBackupJson } from '../src/db/backup';
import { LATEST_CHANGELOG } from '../src/data/changelog';
import {
  LATEST_CHANGELOG_TITLE,
  LATEST_CHANGELOG_VERSION,
} from '../src/data/changelogMeta';

function makeValidBackup() {
  return {
    app: 'slot-companion',
    schemaVersion: 6,
    exportedAt: '2026-12-22T00:00:00.000Z',
    data: {
      halls: [],
      machines: [],
      members: [],
      sessions: [],
      counterRecords: [],
      dayGroupSettlements: [],
      machineRankings: [],
      tombstones: [],
    },
  };
}

describe('backup.validateBackupJson', () => {
  it('正常なバックアップJSONを受け入れる', () => {
    const res = validateBackupJson(JSON.stringify(makeValidBackup()));
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.payload.app, 'slot-companion');
      assert.equal(res.payload.schemaVersion, 6);
    }
  });

  it('オプショナル配列が省略された旧形式バックアップも受け入れる', () => {
    const legacy = {
      app: 'slot-companion',
      schemaVersion: 2,
      exportedAt: '2025-01-01T00:00:00.000Z',
      data: {
        halls: [],
        sessions: [],
        counterRecords: [],
      },
    };
    const res = validateBackupJson(JSON.stringify(legacy));
    assert.equal(res.ok, true);
  });

  it('不正なJSON文字列を拒否する', () => {
    const res = validateBackupJson('{ broken json');
    assert.equal(res.ok, false);
  });

  it('app識別子不一致やdata必須配列欠落を拒否する', () => {
    const badApp = { ...makeValidBackup(), app: 'other-app' };
    assert.equal(validateBackupJson(JSON.stringify(badApp)).ok, false);

    const missingSessions = {
      app: 'slot-companion',
      schemaVersion: 6,
      exportedAt: '2026-12-22T00:00:00.000Z',
      data: {
        halls: [],
        counterRecords: [],
      },
    };
    assert.equal(validateBackupJson(JSON.stringify(missingSessions)).ok, false);
  });

  it('hallSnapshotが破損したセッションを拒否する', () => {
    const bad = makeValidBackup();
    (bad.data.sessions as unknown[]).push({ id: 's1', hallSnapshot: null });
    const res = validateBackupJson(JSON.stringify(bad));
    assert.equal(res.ok, false);
  });

  it('dateKeyが欠落したdayGroupSettlementsを拒否する', () => {
    const bad = makeValidBackup();
    (bad.data.dayGroupSettlements as unknown[]).push({ id: 'g1', dateKey: '' });
    const res = validateBackupJson(JSON.stringify(bad));
    assert.equal(res.ok, false);
  });

  it('形式不正なtombstonesを拒否する', () => {
    const bad = makeValidBackup();
    (bad.data.tombstones as unknown[]).push({ entity: 'halls', key: 'h1', deletedAt: 'bad' });
    const res = validateBackupJson(JSON.stringify(bad));
    assert.equal(res.ok, false);
  });

  it('正常・異常なmediaAssetsを適切に検証する', () => {
    const okPayload = {
      ...makeValidBackup(),
      data: {
        ...makeValidBackup().data,
        mediaAssets: [
          {
            id: 'm1',
            ownerKey: 'session:s1',
            kind: 'session_photo',
            label: '確定画面',
            mimeType: 'image/webp',
            width: 1200,
            height: 900,
            sizeBytes: 12345,
            sortOrder: 0,
            createdAt: 1000,
            updatedAt: 2000,
          },
        ],
      },
    };
    assert.equal(validateBackupJson(JSON.stringify(okPayload)).ok, true);

    const badPayload = {
      ...makeValidBackup(),
      data: {
        ...makeValidBackup().data,
        mediaAssets: [{ id: 'm1', ownerKey: 'session:s1', kind: 'invalid', mimeType: 'image/webp' }],
      },
    };
    assert.equal(validateBackupJson(JSON.stringify(badPayload)).ok, false);
  });

  it('changelogMeta の最新バージョンとタイトルが changelog.ts と一致する', () => {
    assert.equal(LATEST_CHANGELOG_VERSION, LATEST_CHANGELOG.version);
    assert.equal(LATEST_CHANGELOG_TITLE, LATEST_CHANGELOG.title);
  });
});
