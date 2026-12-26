import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildHallExternalLinks,
  findUnlinkedHalls,
  formatHallEventTitle,
  formatHallMigrationMessage,
  isHallNameUnlinked,
  matchCatalogHall,
  parseSpecialDayHintsToRules,
  planHallCatalogAutoSync,
  sanitizeHallCatalogPayload,
  sanitizeHallEventsPayload,
  type CatalogHallEntry,
} from '../src/db/hallCatalog.ts';
import { isHallNameSet } from '../src/db/normalize.ts';
import { STORAGE_KEYS } from '../src/db/storageKeys.ts';
import {
  DEFAULT_ACTIVITY_AREAS,
  formatActivityAreasSummary,
  getActivityAreas,
  getMyNickname,
  setActivityAreas,
  setMyNickname,
  setVisitPrefectureFilter,
} from '../src/db/uiPrefs.ts';
import type { HallPreset, SessionRecord } from '../src/db/types.ts';

function installMockStorage() {
  const store = new Map<string, string>();
  const mock = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
  };
  (globalThis as Record<string, unknown>).localStorage = mock;
  return { store, mock };
}

const SAMPLE_HALL_CATALOG: CatalogHallEntry[] = [
  {
    catalogId: 'hall-tokyo-island-akihabara',
    name: 'アイランド秋葉原店',
    aliases: ['アイランド秋葉原', '秋葉原アイランド'],
    prefecture: '東京都',
    area: '千代田区・秋葉原',
    specialDayHints: ['6のつく日', '毎月20日'],
  },
  {
    catalogId: 'hall-saitama-rakuen-omiya',
    name: '楽園大宮店',
    aliases: ['楽園大宮'],
    prefecture: '埼玉県',
    area: 'さいたま市大宮区',
    specialDayHints: ['1のつく日', '毎月11日', 'ゾロ目'],
  },
];

function makeHall(overrides: Partial<HallPreset>): HallPreset {
  return {
    id: overrides.id ?? 'h-1',
    catalogId: overrides.catalogId,
    prefecture: overrides.prefecture,
    area: overrides.area,
    name: overrides.name ?? '',
    exchangeRateType: overrides.exchangeRateType ?? 'none',
    exchangeRateLabel: overrides.exchangeRateLabel ?? '',
    replayMemo: overrides.replayMemo ?? '',
    createdAt: 1,
    updatedAt: 1,
  };
}

function makeSession(overrides: Partial<SessionRecord>): SessionRecord {
  return {
    id: overrides.id ?? 's-1',
    status: 'completed',
    dateKey: overrides.dateKey ?? '2026-12-20',
    startedAt: 1,
    endedAt: 2,
    hallId: overrides.hallId ?? null,
    hallSnapshot: {
      name: overrides.hallSnapshot?.name ?? '',
      exchangeRateLabel: '',
      replayMemo: '',
    },
    machineId: null,
    machineName: 'マイジャグラーVI',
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

test('isHallNameSet は空欄・店舗未設定・ノリ打ち精算ダミーを除外する', () => {
  assert.equal(isHallNameSet(''), false);
  assert.equal(isHallNameSet('   '), false);
  assert.equal(isHallNameSet('店舗未設定'), false);
  assert.equal(isHallNameSet('未設定'), false);
  assert.equal(isHallNameSet('ノリ打ち精算のみ'), false);
  assert.equal(isHallNameSet('アイランド秋葉原店'), true);
  assert.equal(isHallNameSet('近所のホールA'), true);
});

test('matchCatalogHall は catalogId・正式名・別名で一致判定する', () => {
  assert.equal(
    matchCatalogHall('アイランド秋葉原', SAMPLE_HALL_CATALOG)?.catalogId,
    'hall-tokyo-island-akihabara'
  );
  assert.equal(
    matchCatalogHall('カスタム名', SAMPLE_HALL_CATALOG, 'hall-saitama-rakuen-omiya')?.catalogId,
    'hall-saitama-rakuen-omiya'
  );
  assert.equal(matchCatalogHall('未登録店舗X', SAMPLE_HALL_CATALOG), null);
});

test('findUnlinkedHalls は未連携店舗のみを抽出し未設定やカタログ連携済みを除外する', () => {
  const halls: HallPreset[] = [
    makeHall({ id: 'h-linked', catalogId: 'hall-tokyo-island-akihabara', name: '秋葉原アイランド' }),
    makeHall({ id: 'h-unlinked', name: '自由記載ホールA' }),
    makeHall({ id: 'h-unset', name: '店舗未設定' }),
  ];

  const sessions: SessionRecord[] = [
    makeSession({ id: 's-1', hallId: 'h-linked', hallSnapshot: { name: '秋葉原アイランド', exchangeRateLabel: '', replayMemo: '' }, dateKey: '2026-12-10' }),
    makeSession({ id: 's-2', hallSnapshot: { name: '楽園大宮', exchangeRateLabel: '', replayMemo: '' }, dateKey: '2026-12-11' }),
    makeSession({ id: 's-3', hallSnapshot: { name: '店舗未設定', exchangeRateLabel: '', replayMemo: '' }, dateKey: '2026-12-12' }),
    makeSession({ id: 's-4', hallSnapshot: { name: 'ノリ打ち精算のみ', exchangeRateLabel: '', replayMemo: '' }, dateKey: '2026-12-13' }),
    makeSession({ id: 's-5', hallId: 'h-unlinked', hallSnapshot: { name: '自由記載ホールA', exchangeRateLabel: '', replayMemo: '' }, dateKey: '2026-12-14' }),
    makeSession({ id: 's-6', hallSnapshot: { name: '過去実戦ホールB', exchangeRateLabel: '', replayMemo: '' }, dateKey: '2026-12-20' }),
  ];

  const groups = findUnlinkedHalls(halls, sessions, SAMPLE_HALL_CATALOG);
  assert.equal(groups.length, 2);
  assert.equal(groups[0]?.displayName, '自由記載ホールA');
  assert.equal(groups[0]?.preset?.id, 'h-unlinked');
  assert.equal(groups[0]?.sessionCount, 1);
  assert.equal(groups[1]?.displayName, '過去実戦ホールB');
  assert.equal(groups[1]?.preset, null);
  assert.equal(groups[1]?.sessionCount, 1);
});

test('parseSpecialDayHintsToRules と formatHallEventTitle / sanitize 系ヘルパーが正しく動作する', () => {
  const rules = parseSpecialDayHintsToRules(['6のつく日', '毎月20日', 'ゾロ目']);
  assert.deepEqual(rules, [
    { type: 'digit', digit: 6 },
    { type: 'month_day', day: 20 },
    { type: 'zorome' },
  ]);

  const title = formatHallEventTitle({
    id: 'ev-1',
    dateKey: '2026-12-26',
    prefecture: '東京都',
    hallName: 'アイランド秋葉原店',
    kind: 'coverage',
    title: '6のつく日取材',
    media: 'DMMぱちタウン',
  });
  assert.equal(title, 'DMMぱちタウン：6のつく日取材');

  const catalog = sanitizeHallCatalogPayload({
    version: 1,
    updatedAt: '2026-12-25',
    halls: [
      { catalogId: 'h1', name: '店舗1', prefecture: '東京都', area: '新宿区' },
      { catalogId: 'h1', name: '重複ID', prefecture: '東京都', area: '新宿区' },
      { catalogId: '', name: 'IDなし', prefecture: '東京都', area: '新宿区' },
    ],
  });
  assert.equal(catalog.halls.length, 1);

  const events = sanitizeHallEventsPayload({
    updatedAt: '2026-12-25',
    items: [
      {
        id: 'e1',
        dateKey: '2026-12-26',
        prefecture: '東京都',
        hallName: '店舗1',
        kind: 'open',
        title: 'リニューアル',
      },
      {
        id: 'e2',
        dateKey: 'invalid-date',
        prefecture: '東京都',
        hallName: '店舗1',
        kind: 'open',
        title: '不正日付',
      },
    ],
  });
  assert.equal(events.items.length, 1);

  assert.equal(
    formatHallMigrationMessage('旧店名', '新店名', { updatedSessions: 3, presetAction: 'updated' }),
    '「旧店名」を「新店名」へ変更しました（マイページ更新・実戦 3件）'
  );
});

test('活動エリアとニックネーム設定が localStorage に保存・移行される', () => {
  const { store } = installMockStorage();

  // 未設定時はデフォルト関東3都県
  assert.deepEqual(getActivityAreas(), [...DEFAULT_ACTIVITY_AREAS]);
  assert.equal(formatActivityAreasSummary(getActivityAreas()), '東京・神奈川・埼玉');

  // 旧 VISIT_PREFECTURE_FILTER からのフォールバック
  setVisitPrefectureFilter('千葉県');
  assert.deepEqual(getActivityAreas(), ['千葉県']);

  // 複数エリア保存
  setActivityAreas(['東京都', '埼玉県', '東京都']);
  assert.deepEqual(getActivityAreas(), ['東京都', '埼玉県']);
  assert.equal(formatActivityAreasSummary([]), '全国すべて');

  // ニックネーム（前後空白トリム・24文字制限）
  setMyNickname('  しのまるテストユーザーあいうえおかきくけこさしすせそ  ');
  assert.equal(getMyNickname().length, 24);
  assert.equal(store.has(STORAGE_KEYS.MY_NICKNAME), true);

  setMyNickname('');
  assert.equal(getMyNickname(), '');
});

test('buildHallExternalLinks は P-WORLD 直リンクがある場合のみリンクを返す', () => {
  assert.deepEqual(buildHallExternalLinks({}), []);
  assert.deepEqual(buildHallExternalLinks({ infoUrls: { pworld: 'javascript:alert(1)' } }), []);

  const directLinks = buildHallExternalLinks({
    infoUrls: {
      pworld: 'https://www.p-world.co.jp/tokyo/island-akihabara.htm',
    },
  });
  assert.deepEqual(directLinks, [
    { label: 'P-WORLD', url: 'https://www.p-world.co.jp/tokyo/island-akihabara.htm' },
  ]);
});

test('planHallCatalogAutoSync は自由入力店舗の catalogId・都道府県・エリアのみ自動補完対象にする', () => {
  const catalog: CatalogHallEntry[] = [
    {
      catalogId: 'hall-kanagawa-asahi3nakahara',
      name: 'アサヒ3武蔵中原店',
      prefecture: '神奈川県',
      area: '川崎市中原区',
    },
    {
      catalogId: 'hall-tokyo-island-akihabara',
      name: 'アイランド秋葉原店',
      prefecture: '東京都',
      area: '千代田区・秋葉原',
    },
  ];
  const halls: HallPreset[] = [
    {
      id: 'h1',
      name: 'アサヒ3武蔵中原店',
      exchangeRateType: 'equal',
      replayMemo: '',
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: 'h2',
      catalogId: 'hall-tokyo-island-akihabara',
      prefecture: '東京都',
      area: '千代田区・秋葉原',
      name: 'アイランド秋葉原店',
      exchangeRateType: 'equal',
      replayMemo: '',
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: 'h3',
      name: 'カタログ未掲載ホール',
      exchangeRateType: 'none',
      replayMemo: '',
      createdAt: 1,
      updatedAt: 1,
    },
  ];

  const updates = planHallCatalogAutoSync(halls, catalog);
  assert.deepEqual(updates, [
    {
      hallId: 'h1',
      catalogId: 'hall-kanagawa-asahi3nakahara',
      prefecture: '神奈川県',
      area: '川崎市中原区',
    },
  ]);
});

test('isHallNameUnlinked は未設定・カタログ一致（別名含む）を除外し未連携店舗のみ true を返す', () => {
  assert.equal(isHallNameUnlinked('', SAMPLE_HALL_CATALOG), false);
  assert.equal(isHallNameUnlinked('店舗未設定', SAMPLE_HALL_CATALOG), false);
  assert.equal(isHallNameUnlinked('アイランド秋葉原店', SAMPLE_HALL_CATALOG), false);
  assert.equal(isHallNameUnlinked('秋葉原アイランド', SAMPLE_HALL_CATALOG), false);
  assert.equal(isHallNameUnlinked('未連携のローカル店舗', SAMPLE_HALL_CATALOG), true);
});
