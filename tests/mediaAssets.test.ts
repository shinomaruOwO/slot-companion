import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hasValidMediaBlob, resolveSessionMediaKey } from '../src/db/repositories/mediaAssets';
import type { MediaAssetRecord, SessionRecord } from '../src/db/types';
import {
  filterAndSortAlbumPhotos,
  formatMonthHeading,
  groupAlbumPhotos,
} from '../src/features/home/photoAlbumUtils';
import { isImageFileCandidate } from '../src/utils/imageCompress';

function makeSession(id: string, dateKey: string, machineName: string, hallName: string): SessionRecord {
  return {
    id,
    status: 'completed',
    dateKey,
    startedAt: 1000,
    endedAt: 2000,
    hallId: null,
    hallSnapshot: { name: hallName, exchangeRateLabel: '等価', replayMemo: '' },
    machineName,
    playStyle: 'solo',
    myInvestment: 10000,
    investmentLogs: [],
    myRecovery: 20000,
    groupSettlement: null,
    netProfit: 10000,
    memo: '',
    createdAt: 1000,
    updatedAt: 1000,
  };
}

function makePhoto(overrides: Partial<MediaAssetRecord> & { id: string; ownerKey: string }): MediaAssetRecord {
  return {
    kind: 'session_photo',
    label: '確定画面',
    mimeType: 'image/webp',
    width: 100,
    height: 100,
    sizeBytes: 128,
    sortOrder: 0,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

describe('mediaAssets helpers', () => {
  it('resolveSessionMediaKey が sessionId を正規化する', () => {
    assert.equal(resolveSessionMediaKey('  abc-123  '), 'session:abc-123');
    assert.equal(resolveSessionMediaKey(''), 'session:unknown');
    assert.equal(resolveSessionMediaKey('   '), 'session:unknown');
  });

  it('hasValidMediaBlob が 0バイトBlob や null を無効と判定し有効Blobのみ通す', () => {
    assert.equal(hasValidMediaBlob(null), false);
    assert.equal(hasValidMediaBlob(undefined), false);
    assert.equal(hasValidMediaBlob(new Blob([], { type: 'image/webp' })), false);
    assert.equal(hasValidMediaBlob(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' })), true);
  });

  it('isImageFileCandidate が標準MIMEおよびiOS空MIMEの画像拡張子を許可し非画像を拒否する', () => {
    assert.equal(isImageFileCandidate({ type: 'image/jpeg', name: 'a.jpg' }), true);
    assert.equal(isImageFileCandidate({ type: 'image/heic', name: 'IMG_0001.HEIC' }), true);
    assert.equal(isImageFileCandidate({ type: '', name: 'IMG_0001.HEIC' }), true);
    assert.equal(isImageFileCandidate({ type: 'application/octet-stream', name: 'photo.JPG' }), true);
    assert.equal(isImageFileCandidate({ type: '', name: 'memo.pdf' }), false);
    assert.equal(isImageFileCandidate({ type: 'text/plain', name: 'photo.jpg' }), false);
  });
});

describe('photoAlbumUtils', () => {
  const sAug = makeSession('s-aug', '2026-08-02', 'モンキーターンV', 'A店');
  const sSep = makeSession('s-sep', '2026-09-20', '北斗の拳', 'B店');
  const sOct = makeSession('s-oct', '2026-10-05', 'モンキーターンV', 'A店');
  const sessionMap = new Map<string, SessionRecord>([
    [resolveSessionMediaKey(sAug.id), sAug],
    [resolveSessionMediaKey(sSep.id), sSep],
    [resolveSessionMediaKey(sOct.id), sOct],
  ]);

  const photos: MediaAssetRecord[] = [
    makePhoto({ id: 'p-aug-1', ownerKey: 'session:s-aug', label: '確定画面', createdAt: 100, sortOrder: 0 }),
    makePhoto({ id: 'p-aug-2', ownerKey: 'session:s-aug', label: '確定画面', createdAt: 200, sortOrder: 1 }),
    makePhoto({ id: 'p-sep', ownerKey: 'session:s-sep', label: '枚数オーバー', createdAt: 300, sortOrder: 0 }),
    makePhoto({ id: 'p-oct', ownerKey: 'session:s-oct', label: 'AT終了画面', createdAt: 400, sortOrder: 0 }),
  ];

  it('newestFirst=true で新しい月・新しい日付が先頭（降順）になり、false で古い順（昇順）になる', () => {
    const newest = filterAndSortAlbumPhotos(photos, sessionMap, {
      selectedTag: 'all',
      searchQuery: '',
      newestFirst: true,
    });
    assert.deepEqual(
      newest.map((p) => p.id),
      ['p-oct', 'p-sep', 'p-aug-2', 'p-aug-1']
    );

    const sectionsNewest = groupAlbumPhotos(newest, sessionMap, 'month');
    assert.deepEqual(
      sectionsNewest.map((s) => s.title),
      ['2026年10月', '2026年9月', '2026年8月']
    );

    const oldest = filterAndSortAlbumPhotos(photos, sessionMap, {
      selectedTag: 'all',
      searchQuery: '',
      newestFirst: false,
    });
    assert.deepEqual(
      oldest.map((p) => p.id),
      ['p-aug-1', 'p-aug-2', 'p-sep', 'p-oct']
    );

    const sectionsOldest = groupAlbumPhotos(oldest, sessionMap, 'month');
    assert.deepEqual(
      sectionsOldest.map((s) => s.title),
      ['2026年8月', '2026年9月', '2026年10月']
    );
  });

  it('タグ・キーワード絞り込みと機種別グルーピングが正しく動作する', () => {
    const filtered = filterAndSortAlbumPhotos(photos, sessionMap, {
      selectedTag: '確定画面',
      searchQuery: 'モンキー',
      newestFirst: true,
    });
    assert.deepEqual(
      filtered.map((p) => p.id),
      ['p-aug-2', 'p-aug-1']
    );

    const allNewest = filterAndSortAlbumPhotos(photos, sessionMap, {
      selectedTag: 'all',
      searchQuery: '',
      newestFirst: true,
    });
    const byMachine = groupAlbumPhotos(allNewest, sessionMap, 'machine');
    assert.equal(byMachine[0]?.title, 'モンキーターンV');
    assert.equal(byMachine[0]?.items.length, 3);
    assert.equal(formatMonthHeading('2026-08'), '2026年8月');
    assert.equal(formatMonthHeading('invalid'), '日付不明');
  });
});
