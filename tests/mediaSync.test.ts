import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  base64ToBlob,
  blobToBase64,
  buildGitHubFolderUrl,
  buildRemoteMediaPath,
  encodeUtf8ToBase64,
  mediaExtFromMimeType,
  resolveMediaDir,
} from '../src/db/githubApi';
import { saveRepoSyncConfig, syncWithGitHubRepo } from '../src/db/cloudSync';
import { db } from '../src/db/database';
import { getLocalMediaByteSize } from '../src/db/mediaBinary';
import { ensureMediaAssetBlob, prefetchUncachedMediaAssets } from '../src/db/mediaSync';
import { updateMediaAssetLabel } from '../src/db/repositories/mediaAssets';
import { saveLocalTombstones } from '../src/db/syncMerge';
import type { BackupPayload, MediaAssetRecord, SessionRecord } from '../src/db/types';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function createMemoryTable<T extends { id: string }>(
  initial: T[] = [],
  onWriteValidate?: (item: T) => void
) {
  const map = new Map<string, T>();
  for (const item of initial) map.set(item.id, item);
  return {
    map,
    async toArray(): Promise<T[]> {
      return Array.from(map.values());
    },
    async get(id: string): Promise<T | undefined> {
      return map.get(id);
    },
    async bulkGet(ids: string[]): Promise<Array<T | undefined>> {
      return ids.map((id) => map.get(id));
    },
    async put(item: T): Promise<void> {
      onWriteValidate?.(item);
      map.set(item.id, item);
    },
    async bulkPut(items: T[]): Promise<void> {
      for (const item of items) {
        onWriteValidate?.(item);
        map.set(item.id, item);
      }
    },
    async bulkDelete(ids: string[]): Promise<void> {
      for (const id of ids) map.delete(id);
    },
    async update(id: string, patch: Partial<T>): Promise<number> {
      const current = map.get(id);
      if (!current) return 0;
      const merged = { ...current, ...patch };
      onWriteValidate?.(merged);
      map.set(id, merged);
      return 1;
    },
  };
}

function makeSession(id = 's1'): SessionRecord {
  return {
    id,
    status: 'completed',
    dateKey: '2026-12-20',
    startedAt: 1700000000000,
    endedAt: 1700003600000,
    hallId: null,
    hallSnapshot: {
      name: 'テストホール',
      exchangeRateType: 'equal',
      loanMedals: 50,
      exchangeMedals: 50,
      exchangeRateLabel: '等価（50枚貸し）',
      replayMemo: '',
    },
    machineId: null,
    machineName: 'モンキーターンV',
    playStyle: 'solo',
    myInvestment: 10000,
    investmentLogs: [],
    myRecovery: 20000,
    groupSettlement: null,
    netProfit: 10000,
    memo: '',
    createdAt: 1700000000000,
    updatedAt: 2000,
  };
}

function makePayload(overrides?: Partial<BackupPayload['data']>): BackupPayload {
  return {
    app: 'slot-companion',
    schemaVersion: 6,
    exportedAt: '2026-12-22T00:00:00.000Z',
    data: {
      halls: [],
      machines: [],
      members: [],
      sessions: [makeSession('s1')],
      counterRecords: [],
      dayGroupSettlements: [],
      machineRankings: [],
      mediaAssets: [],
      tombstones: [],
      ...overrides,
    },
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('githubApi media path & binary helpers', () => {
  it('resolveMediaDir が設定ファイルパスから適切な media ディレクトリを解決する', () => {
    assert.equal(resolveMediaDir('slot-companion-data.json'), 'media');
    assert.equal(resolveMediaDir('data/slot.json'), 'data/media');
    assert.equal(resolveMediaDir('/nested/dir/backup.json/'), 'nested/dir/media');
  });

  it('mediaExtFromMimeType が拡張子を判定する', () => {
    assert.equal(mediaExtFromMimeType('image/webp'), 'webp');
    assert.equal(mediaExtFromMimeType('image/webp; codecs=vp8'), 'webp');
    assert.equal(mediaExtFromMimeType('image/png'), 'png');
    assert.equal(mediaExtFromMimeType('image/gif'), 'gif');
    assert.equal(mediaExtFromMimeType('image/jpeg'), 'jpg');
  });

  it('buildRemoteMediaPath が UTC 年月とサニタイズ済み ID を使う', () => {
    const ts = Date.parse('2026-12-31T23:30:00.000Z');
    const path = buildRemoteMediaPath('data/slot.json', {
      id: 'photo:1/a b',
      mimeType: 'image/webp',
      createdAt: ts,
    });
    assert.equal(path, 'data/media/2026-12/photo_1_a_b.webp');
  });

  it('buildGitHubFolderUrl が正しいフォルダURLを組み立てる', () => {
    assert.equal(
      buildGitHubFolderUrl('user/repo', 'main', 'data/media'),
      'https://github.com/user/repo/tree/main/data/media'
    );
    assert.equal(buildGitHubFolderUrl('invalid', 'main', 'media'), null);
  });

  it('blobToBase64 と base64ToBlob がバイナリを完全往復変換する', async () => {
    const original = new Uint8Array([0, 1, 2, 127, 128, 254, 255, 42]);
    const b64 = await blobToBase64(new Blob([original], { type: 'image/webp' }));
    const restored = base64ToBlob(b64, 'image/webp');
    assert.equal(restored.type, 'image/webp');
    const restoredBytes = new Uint8Array(await restored.arrayBuffer());
    assert.deepEqual(restoredBytes, original);
  });
});

interface TestDbHarness {
  halls: ReturnType<typeof createMemoryTable<{ id: string }>>;
  machines: ReturnType<typeof createMemoryTable<{ id: string }>>;
  members: ReturnType<typeof createMemoryTable<{ id: string }>>;
  sessions: ReturnType<typeof createMemoryTable<SessionRecord>>;
  counterRecords: ReturnType<typeof createMemoryTable<{ id: string }>>;
  dayGroupSettlements: ReturnType<typeof createMemoryTable<{ id: string }>>;
  machineRankings: ReturnType<typeof createMemoryTable<{ id: string }>>;
  mediaAssets: ReturnType<typeof createMemoryTable<MediaAssetRecord>>;
}

async function withMockEnv(
  seed: {
    sessions?: SessionRecord[];
    mediaAssets?: MediaAssetRecord[];
  },
  fetchHandler: (url: string, init?: RequestInit) => Promise<Response>,
  run: (harness: TestDbHarness) => Promise<void>
): Promise<void> {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevFetch = globalThis.fetch;
  const prevDbProps = {
    halls: db.halls,
    machines: db.machines,
    members: db.members,
    sessions: db.sessions,
    counterRecords: db.counterRecords,
    dayGroupSettlements: db.dayGroupSettlements,
    machineRankings: db.machineRankings,
    mediaAssets: db.mediaAssets,
    transaction: db.transaction,
  };

  const storage = createMemoryStorage();
  const fakeWindow = {
    localStorage: storage,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  const harness: TestDbHarness = {
    halls: createMemoryTable(),
    machines: createMemoryTable(),
    members: createMemoryTable(),
    sessions: createMemoryTable(seed.sessions ?? []),
    counterRecords: createMemoryTable(),
    dayGroupSettlements: createMemoryTable(),
    machineRankings: createMemoryTable(),
    mediaAssets: createMemoryTable(seed.mediaAssets ?? [], (item) => {
      // WebKit の IndexedDB Blob 再保存バグを厳格にエミュレート：
      // 書き込み時に壊れた Blob（非 null の blob）が渡されたら即エラーにする
      if (item.blob instanceof Blob && (item.blob as Blob & { __webkitBroken?: boolean }).__webkitBroken) {
        throw new Error('UnknownError: Error preparing Blob/File data to be stored in object store');
      }
    }),
  };

  Object.defineProperty(globalThis, 'window', { value: fakeWindow, configurable: true });
  globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) =>
    fetchHandler(typeof input === 'string' ? input : input.toString(), init);
  Object.assign(db, harness, {
    transaction: async (...args: unknown[]) => {
      const fn = args[args.length - 1];
      if (typeof fn === 'function') {
        return await (fn as () => Promise<unknown>)();
      }
      return undefined;
    },
  });

  try {
    await run(harness);
  } finally {
    Object.defineProperty(globalThis, 'window', { value: prevWindow, configurable: true });
    globalThis.fetch = prevFetch;
    Object.assign(db, prevDbProps);
  }
}

describe('syncWithGitHubRepo media Git Data API integration', () => {
  it('新規写真のアップロードを1コミットに集約し、remotePath/remoteSha を保存後、2回目は noop になる', async () => {
    const createdAt = Date.parse('2026-12-20T05:00:00.000Z');
    const localPhoto: MediaAssetRecord = {
      id: 'p1',
      ownerKey: 'session:s1',
      kind: 'session_photo',
      label: '虹トロ',
      mimeType: 'image/webp',
      blob: new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/webp' }),
      width: 100,
      height: 100,
      sizeBytes: 4,
      sortOrder: 0,
      createdAt,
      updatedAt: 5000,
    };

    let remotePayload = makePayload();
    let remoteJsonSha = 'json-sha-0';
    let commitCount = 0;
    let blobSeq = 0;
    let lastTreeBody: { tree: Array<{ path: string; sha: string | null }> } | null = null;

    await withMockEnv(
      { sessions: [makeSession('s1')], mediaAssets: [localPhoto] },
      async (url, init) => {
        const method = init?.method ?? 'GET';
        if (method === 'GET' && url.includes('/contents/slot-companion-data.json')) {
          return jsonResponse({
            sha: remoteJsonSha,
            content: encodeUtf8ToBase64(JSON.stringify(remotePayload)),
            encoding: 'base64',
          });
        }
        if (method === 'GET' && url.includes('/git/ref/heads/main')) {
          return jsonResponse({ object: { sha: 'head-commit-1' } });
        }
        if (method === 'GET' && url.includes('/git/commits/head-commit-1')) {
          return jsonResponse({ tree: { sha: 'base-tree-1' } });
        }
        if (method === 'POST' && url.endsWith('/git/blobs')) {
          blobSeq += 1;
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            encoding?: string;
            content?: string;
          };
          if (body.encoding === 'utf-8' && body.content) {
            remotePayload = JSON.parse(body.content) as BackupPayload;
            remoteJsonSha = `json-sha-${blobSeq}`;
            return jsonResponse({ sha: remoteJsonSha });
          }
          return jsonResponse({ sha: `photo-sha-${blobSeq}` });
        }
        if (method === 'POST' && url.endsWith('/git/trees')) {
          lastTreeBody = JSON.parse(String(init?.body ?? '{}')) as {
            tree: Array<{ path: string; sha: string | null }>;
          };
          return jsonResponse({ sha: 'new-tree-1' });
        }
        if (method === 'POST' && url.endsWith('/git/commits')) {
          commitCount += 1;
          return jsonResponse({ sha: 'new-commit-1' });
        }
        if (method === 'PATCH' && url.includes('/git/refs/heads/main')) {
          return jsonResponse({ object: { sha: 'new-commit-1' } });
        }
        throw new Error(`Unexpected fetch: ${method} ${url}`);
      },
      async (harness) => {
        const cfg = {
          enabled: true,
          repo: 'owner/repo',
          branch: 'main',
          filePath: 'slot-companion-data.json',
          token: 'github_pat_test',
          autoSync: true,
          syncPhotos: true,
          lastSha: null,
          lastSyncedAt: null,
          lastDirection: null,
          lastSummary: null,
          lastError: null,
        };
        saveRepoSyncConfig(cfg);

        const first = await syncWithGitHubRepo('manual', cfg);
        assert.equal(first.ok, true);
        assert.equal(first.uploadedPhotosCount, 1);
        assert.equal(first.deletedPhotosCount, 0);
        assert.equal(commitCount, 1);
        assert.ok(lastTreeBody?.tree.some((e) => e.path === 'media/2026-12/p1.webp'));
        assert.ok(lastTreeBody?.tree.some((e) => e.path === 'slot-companion-data.json'));

        const savedLocal = harness.mediaAssets.map.get('p1');
        assert.equal(savedLocal?.remotePath, 'media/2026-12/p1.webp');
        assert.equal(savedLocal?.remoteSha, 'photo-sha-1');
        // updatedAt は変更しない
        assert.equal(savedLocal?.updatedAt, 5000);

        // 2回目は差分なし（noop）で再コミットしない
        const second = await syncWithGitHubRepo('manual', cfg);
        assert.equal(second.ok, true);
        assert.equal(second.direction, 'noop');
        assert.equal(commitCount, 1);
      }
    );
  });

  it('削除トゥームストーン時はツリー実在パスのみ sha: null で削除し、422競合時はリトライする', async () => {
    const remoteMeta = {
      id: 'p-exists',
      ownerKey: 'session:s1',
      kind: 'session_photo' as const,
      label: '削除1',
      mimeType: 'image/webp',
      width: 100,
      height: 100,
      sizeBytes: 10,
      sortOrder: 0,
      remotePath: 'media/2026-12/p-exists.webp',
      remoteSha: 'sha-exists',
      createdAt: Date.parse('2026-12-20T05:00:00.000Z'),
      updatedAt: 1000,
    };
    const remoteMissingMeta = {
      ...remoteMeta,
      id: 'p-missing',
      remotePath: 'media/2026-12/p-missing.webp',
      remoteSha: 'sha-missing',
    };

    let remotePayload = makePayload({ mediaAssets: [remoteMeta, remoteMissingMeta] });
    let pendingRemotePayload: BackupPayload | null = null;
    let patchAttempts = 0;
    const deletedPathsSent: string[] = [];

    await withMockEnv(
      { sessions: [makeSession('s1')], mediaAssets: [] },
      async (url, init) => {
        const method = init?.method ?? 'GET';
        if (method === 'GET' && url.includes('/contents/slot-companion-data.json')) {
          return jsonResponse({
            sha: 'json-sha-0',
            content: encodeUtf8ToBase64(JSON.stringify(remotePayload)),
            encoding: 'base64',
          });
        }
        if (method === 'GET' && url.includes('/git/ref/heads/main')) {
          return jsonResponse({ object: { sha: 'head-commit' } });
        }
        if (method === 'GET' && url.includes('/git/commits/head-commit')) {
          return jsonResponse({ tree: { sha: 'base-tree' } });
        }
        if (method === 'GET' && url.includes('/git/trees/base-tree?recursive=1')) {
          return jsonResponse({
            tree: [
              { path: 'slot-companion-data.json', type: 'blob' },
              { path: 'media/2026-12/p-exists.webp', type: 'blob' },
            ],
            truncated: false,
          });
        }
        if (method === 'POST' && url.endsWith('/git/blobs')) {
          const body = JSON.parse(String(init?.body ?? '{}')) as { content?: string };
          if (body.content) pendingRemotePayload = JSON.parse(body.content) as BackupPayload;
          return jsonResponse({ sha: 'json-sha-new' });
        }
        if (method === 'POST' && url.endsWith('/git/trees')) {
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            tree: Array<{ path: string; sha: string | null }>;
          };
          for (const entry of body.tree) {
            if (entry.sha === null) deletedPathsSent.push(entry.path);
          }
          return jsonResponse({ sha: 'tree-after-del' });
        }
        if (method === 'POST' && url.endsWith('/git/commits')) {
          return jsonResponse({ sha: 'commit-after-del' });
        }
        if (method === 'PATCH' && url.includes('/git/refs/heads/main')) {
          patchAttempts += 1;
          if (patchAttempts === 1) {
            pendingRemotePayload = null;
            return jsonResponse({ message: 'Update is not a fast forward' }, 422);
          }
          if (pendingRemotePayload) remotePayload = pendingRemotePayload;
          return jsonResponse({ object: { sha: 'commit-after-del' } });
        }
        throw new Error(`Unexpected fetch: ${method} ${url}`);
      },
      async () => {
        const now = Date.now();
        saveLocalTombstones([
          { entity: 'mediaAssets', key: 'p-exists', deletedAt: now },
          { entity: 'mediaAssets', key: 'p-missing', deletedAt: now },
        ]);
        const cfg = {
          enabled: true,
          repo: 'owner/repo',
          branch: 'main',
          filePath: 'slot-companion-data.json',
          token: 'github_pat_test',
          autoSync: true,
          syncPhotos: true,
          lastSha: null,
          lastSyncedAt: null,
          lastDirection: null,
          lastSummary: null,
          lastError: null,
        };
        saveRepoSyncConfig(cfg);

        const res = await syncWithGitHubRepo('manual', cfg);
        assert.equal(res.ok, true);
        assert.equal(patchAttempts, 2);
        assert.equal(res.deletedPhotosCount, 1);
        assert.ok(deletedPathsSent.includes('media/2026-12/p-exists.webp'));
        assert.equal(deletedPathsSent.includes('media/2026-12/p-missing.webp'), false);
      }
    );
  });

  it('syncPhotos: false の端末ではリモート写真メタデータとファイルを一切削除しない', async () => {
    const remotePhoto = {
      id: 'p-remote',
      ownerKey: 'session:s1',
      kind: 'session_photo' as const,
      label: '残す写真',
      mimeType: 'image/webp',
      width: 100,
      height: 100,
      sizeBytes: 10,
      sortOrder: 0,
      remotePath: 'media/2026-12/p-remote.webp',
      remoteSha: 'sha-remote',
      createdAt: Date.parse('2026-12-20T05:00:00.000Z'),
      updatedAt: 1000,
    };
    const remotePayload = makePayload({ mediaAssets: [remotePhoto] });
    let gitWriteCalled = false;

    await withMockEnv(
      { sessions: [makeSession('s1')], mediaAssets: [] },
      async (url, init) => {
        const method = init?.method ?? 'GET';
        if (method === 'GET' && url.includes('/contents/slot-companion-data.json')) {
          return jsonResponse({
            sha: 'json-sha-0',
            content: encodeUtf8ToBase64(JSON.stringify(remotePayload)),
            encoding: 'base64',
          });
        }
        gitWriteCalled = true;
        throw new Error(`Unexpected write: ${method} ${url}`);
      },
      async () => {
        saveLocalTombstones([{ entity: 'mediaAssets', key: 'p-remote', deletedAt: Date.now() }]);
        const cfg = {
          enabled: true,
          repo: 'owner/repo',
          branch: 'main',
          filePath: 'slot-companion-data.json',
          token: 'github_pat_test',
          autoSync: true,
          syncPhotos: false,
          lastSha: null,
          lastSyncedAt: null,
          lastDirection: null,
          lastSummary: null,
          lastError: null,
        };
        saveRepoSyncConfig(cfg);

        const res = await syncWithGitHubRepo('manual', cfg);
        assert.equal(res.ok, true);
        assert.equal(res.direction, 'noop');
        assert.equal(gitWriteCalled, false);
      }
    );
  });

  it('0バイトの破損ローカルBlobはアップロードせず、リモート参照がある破損キャッシュは再取得で修復する', async () => {
    const brokenPending: MediaAssetRecord = {
      id: 'p-broken-empty',
      ownerKey: 'session:s1',
      kind: 'session_photo',
      label: '破損未送信',
      mimeType: 'image/webp',
      blob: new Blob([], { type: 'image/webp' }),
      width: 100,
      height: 100,
      sizeBytes: 0,
      sortOrder: 0,
      createdAt: Date.parse('2026-12-20T05:00:00.000Z'),
      updatedAt: 5000,
    };
    const brokenCachedSynced: MediaAssetRecord = {
      id: 'p-corrupt-cache',
      ownerKey: 'session:s1',
      kind: 'session_photo',
      label: 'キャッシュ破損',
      mimeType: 'image/webp',
      blob: new Blob([], { type: 'image/webp' }),
      width: 100,
      height: 100,
      sizeBytes: 0,
      sortOrder: 1,
      remotePath: 'media/2026-12/p-corrupt-cache.webp',
      remoteSha: 'sha-valid-remote',
      createdAt: Date.parse('2026-12-20T05:00:00.000Z'),
      updatedAt: 4000,
    };
    const validBytes = new Uint8Array([10, 20, 30, 40, 50]);
    const validBase64 = await blobToBase64(new Blob([validBytes], { type: 'image/webp' }));
    let blobUploadCount = 0;

    const remotePayload = makePayload({
      mediaAssets: [
        {
          id: 'p-corrupt-cache',
          ownerKey: 'session:s1',
          kind: 'session_photo',
          label: 'キャッシュ破損',
          mimeType: 'image/webp',
          width: 100,
          height: 100,
          sizeBytes: validBytes.length,
          sortOrder: 1,
          remotePath: 'media/2026-12/p-corrupt-cache.webp',
          remoteSha: 'sha-valid-remote',
          createdAt: Date.parse('2026-12-20T05:00:00.000Z'),
          updatedAt: 4000,
        },
      ],
    });

    await withMockEnv(
      { sessions: [makeSession('s1')], mediaAssets: [brokenPending, brokenCachedSynced] },
      async (url, init) => {
        const method = init?.method ?? 'GET';
        if (method === 'GET' && url.includes('/contents/slot-companion-data.json')) {
          return jsonResponse({
            sha: 'json-sha-0',
            content: encodeUtf8ToBase64(JSON.stringify(remotePayload)),
            encoding: 'base64',
          });
        }
        if (method === 'GET' && url.includes('/git/blobs/sha-valid-remote')) {
          return jsonResponse({ content: validBase64, encoding: 'base64' });
        }
        if (method === 'POST' && url.endsWith('/git/blobs')) {
          blobUploadCount += 1;
          return jsonResponse({ sha: 'unexpected-upload' });
        }
        if (method === 'PUT' && url.includes('/contents/slot-companion-data.json')) {
          return jsonResponse({ content: { sha: 'json-sha-1' } });
        }
        throw new Error(`Unexpected fetch: ${method} ${url}`);
      },
      async (harness) => {
        const cfg = {
          enabled: true,
          repo: 'owner/repo',
          branch: 'main',
          filePath: 'slot-companion-data.json',
          token: 'github_pat_test',
          autoSync: true,
          syncPhotos: true,
          lastSha: null,
          lastSyncedAt: null,
          lastDirection: null,
          lastSummary: null,
          lastError: null,
        };
        saveRepoSyncConfig(cfg);

        const syncRes = await syncWithGitHubRepo('manual', cfg);
        assert.equal(syncRes.ok, true);
        assert.equal(syncRes.uploadedPhotosCount, 0);
        assert.equal(blobUploadCount, 0);

        // 0バイトキャッシュは未取得扱いとなり、prefetchUncachedMediaAssets で自動修復される
        const prefetchRes = await prefetchUncachedMediaAssets();
        assert.equal(prefetchRes.total, 1);
        assert.equal(prefetchRes.downloaded, 1);
        assert.equal(prefetchRes.failed, 0);

        const repaired = harness.mediaAssets.map.get('p-corrupt-cache');
        assert.ok(repaired);
        assert.equal(getLocalMediaByteSize(repaired), validBytes.length);
        assert.equal(repaired.blob, null);

        // forceRefresh=true でキャッシュがあってもリモートから再取得できる
        const forced = await ensureMediaAssetBlob(repaired, { forceRefresh: true });
        assert.equal(forced.size, validBytes.length);
      }
    );
  });

  it('WebKit破損Blobが混在していてもタグ変更・双方向同期・未送信アップロード・再取得修復がすべて成功する', async () => {
    const brokenBlob = new Blob([new Uint8Array([9, 9, 9])], { type: 'image/jpeg' }) as Blob & {
      __webkitBroken?: boolean;
    };
    brokenBlob.__webkitBroken = true;
    brokenBlob.arrayBuffer = () =>
      Promise.reject(new Error('NotReadableError: Blob file missing on disk'));

    const corruptSynced: MediaAssetRecord = {
      id: 'p-webkit-corrupt',
      ownerKey: 'session:s1',
      kind: 'session_photo',
      label: '旧タグ',
      mimeType: 'image/jpeg',
      blob: brokenBlob,
      width: 400,
      height: 300,
      sizeBytes: 3,
      sortOrder: 0,
      remotePath: 'media/2026-12/p-webkit-corrupt.jpg',
      remoteSha: 'sha-webkit-remote',
      createdAt: Date.parse('2026-12-20T05:00:00.000Z'),
      updatedAt: 2000,
    };

    const healthyPending: MediaAssetRecord = {
      id: 'p-healthy-pending',
      ownerKey: 'session:s1',
      kind: 'session_photo',
      label: '確定画面',
      mimeType: 'image/webp',
      blob: new Blob([new Uint8Array([1, 2, 3, 4, 5, 6])], { type: 'image/webp' }),
      width: 400,
      height: 300,
      sizeBytes: 6,
      sortOrder: 1,
      createdAt: Date.parse('2026-12-20T06:00:00.000Z'),
      updatedAt: 3000,
    };

    const repairedBytes = new Uint8Array([77, 88, 99, 11]);
    const repairedBase64 = await blobToBase64(new Blob([repairedBytes], { type: 'image/jpeg' }));

    let remotePayload = makePayload({
      mediaAssets: [
        {
          id: 'p-webkit-corrupt',
          ownerKey: 'session:s1',
          kind: 'session_photo',
          label: '旧タグ',
          mimeType: 'image/jpeg',
          width: 400,
          height: 300,
          sizeBytes: 3,
          sortOrder: 0,
          remotePath: 'media/2026-12/p-webkit-corrupt.jpg',
          remoteSha: 'sha-webkit-remote',
          createdAt: Date.parse('2026-12-20T05:00:00.000Z'),
          updatedAt: 2000,
        },
      ],
    });
    let blobSeq = 0;

    await withMockEnv(
      { sessions: [makeSession('s1')], mediaAssets: [corruptSynced, healthyPending] },
      async (url, init) => {
        const method = init?.method ?? 'GET';
        if (method === 'GET' && url.includes('/contents/slot-companion-data.json')) {
          return jsonResponse({
            sha: 'json-sha-0',
            content: encodeUtf8ToBase64(JSON.stringify(remotePayload)),
            encoding: 'base64',
          });
        }
        if (method === 'GET' && url.includes('/git/ref/heads/main')) {
          return jsonResponse({ object: { sha: 'head-1' } });
        }
        if (method === 'GET' && url.includes('/git/commits/head-1')) {
          return jsonResponse({ tree: { sha: 'tree-1' } });
        }
        if (method === 'POST' && url.endsWith('/git/blobs')) {
          blobSeq += 1;
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            encoding?: string;
            content?: string;
          };
          if (body.encoding === 'utf-8' && body.content) {
            remotePayload = JSON.parse(body.content) as BackupPayload;
            return jsonResponse({ sha: `json-sha-${blobSeq}` });
          }
          return jsonResponse({ sha: `uploaded-sha-${blobSeq}` });
        }
        if (method === 'POST' && url.endsWith('/git/trees')) {
          return jsonResponse({ sha: 'tree-2' });
        }
        if (method === 'POST' && url.endsWith('/git/commits')) {
          return jsonResponse({ sha: 'commit-2' });
        }
        if (method === 'PATCH' && url.includes('/git/refs/heads/main')) {
          return jsonResponse({ object: { sha: 'commit-2' } });
        }
        if (method === 'GET' && url.includes('/git/blobs/sha-webkit-remote')) {
          return jsonResponse({ content: repairedBase64, encoding: 'base64' });
        }
        throw new Error(`Unexpected fetch: ${method} ${url}`);
      },
      async (harness) => {
        const cfg = {
          enabled: true,
          repo: 'owner/repo',
          branch: 'main',
          filePath: 'slot-companion-data.json',
          token: 'github_pat_test',
          autoSync: true,
          syncPhotos: true,
          lastSha: null,
          lastSyncedAt: null,
          lastDirection: null,
          lastSummary: null,
          lastError: null,
        };
        saveRepoSyncConfig(cfg);

        // 1. 破損 Blob を持つ写真でもタグ変更が例外にならず成功し、blob が浄化される
        await updateMediaAssetLabel('p-webkit-corrupt', 'トロフィー・プレート');
        const afterTag = harness.mediaAssets.map.get('p-webkit-corrupt');
        assert.equal(afterTag?.label, 'トロフィー・プレート');
        assert.equal(afterTag?.blob, null);
        assert.equal(afterTag?.bytes, null);

        // 2. 双方向同期でエラーにならず、未送信の正常写真がアップロード＆ArrayBuffer化される
        const syncRes = await syncWithGitHubRepo('manual', cfg);
        assert.equal(syncRes.ok, true);
        assert.equal(syncRes.uploadedPhotosCount, 1);
        const uploadedLocal = harness.mediaAssets.map.get('p-healthy-pending');
        assert.equal(uploadedLocal?.blob, null);
        assert.equal(getLocalMediaByteSize(uploadedLocal), 6);
        assert.ok(uploadedLocal?.remoteSha);

        // 3. 浄化された破損キャッシュ写真が GitHub から自動再取得され ArrayBuffer で修復される
        const prefetchRes = await prefetchUncachedMediaAssets();
        assert.equal(prefetchRes.total, 1);
        assert.equal(prefetchRes.downloaded, 1);
        const repaired = harness.mediaAssets.map.get('p-webkit-corrupt');
        assert.equal(getLocalMediaByteSize(repaired), repairedBytes.length);
        assert.equal(repaired?.blob, null);
        assert.equal(repaired?.label, 'トロフィー・プレート');
      }
    );
  });
});
