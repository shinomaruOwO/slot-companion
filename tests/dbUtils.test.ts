import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getBackupReminderDays,
  getDaysSinceLastBackup,
  getLastBackupAt,
  recordLastBackupNow,
  setBackupReminderDays,
} from '../src/db/backupReminder.ts';
import {
  formatNewsShortDate,
  hasUnreadCatalogAnnouncement,
  hasUnreadNewsletter,
  markCatalogAnnouncementSeen,
  markNewsletterSeen,
} from '../src/db/catalogNews.ts';
import { formatCatalogMigrationMessage } from '../src/db/catalogSync.ts';
import {
  extractMedalsFromLegacyLabel,
  formatStructuredExchangeRateLabel,
  normalizeExchangeRateFields,
  resolveExchangeMedalsPerThousand,
} from '../src/db/exchangeRate.ts';
import {
  readStorageItem,
  removeStorageItem,
  writeStorageItem,
} from '../src/db/storage.ts';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };
}

function withMockStorage(fn: () => void) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const mock = createMemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    value: mock,
    configurable: true,
    writable: true,
  });
  try {
    fn();
  } finally {
    if (descriptor) {
      Object.defineProperty(globalThis, 'localStorage', descriptor);
    } else {
      delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  }
}

test('storage helpers: read / write / remove と例外吸収が正しく動作する', () => {
  withMockStorage(() => {
    assert.equal(readStorageItem('k1'), null);
    writeStorageItem('k1', 'value');
    assert.equal(readStorageItem('k1'), 'value');
    removeStorageItem('k1');
    assert.equal(readStorageItem('k1'), null);
  });

  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    },
    configurable: true,
    writable: true,
  });
  try {
    assert.equal(readStorageItem('k1'), null);
    assert.doesNotThrow(() => writeStorageItem('k1', 'v'));
    assert.doesNotThrow(() => removeStorageItem('k1'));
  } finally {
    if (descriptor) {
      Object.defineProperty(globalThis, 'localStorage', descriptor);
    } else {
      delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  }
});

test('backupReminder: リマインド日数・最終保存日・経過日数が正しく動作する', () => {
  withMockStorage(() => {
    assert.equal(getLastBackupAt(), null);
    assert.equal(getDaysSinceLastBackup(), null);
    assert.equal(getBackupReminderDays(), 14);

    setBackupReminderDays(-5);
    assert.equal(getBackupReminderDays(), 0);
    setBackupReminderDays(7);
    assert.equal(getBackupReminderDays(), 7);

    const iso = recordLastBackupNow();
    assert.equal(getLastBackupAt(), iso);
    assert.equal(getDaysSinceLastBackup(), 0);
  });
});

test('catalogNews: formatNewsShortDate と既読管理が正しく動作する', () => {
  assert.equal(formatNewsShortDate(null), '新台・解析');
  assert.equal(formatNewsShortDate('2026-12-25'), '12/25号');
  assert.equal(formatNewsShortDate('2026/01/05'), '1/5号');
  assert.equal(formatNewsShortDate('最新号'), '最新号');

  withMockStorage(() => {
    const ann = [{ id: 'a-1', date: '2026-12-25', addedCount: 2, machines: [] }];
    assert.equal(hasUnreadCatalogAnnouncement(ann), true);
    markCatalogAnnouncementSeen('a-1');
    assert.equal(hasUnreadCatalogAnnouncement(ann), false);

    const news = [{ id: 'n-1', date: '2026-12-25', title: '見出し', summary: '', sections: [] }];
    assert.equal(hasUnreadNewsletter(news), true);
    markNewsletterSeen('n-1');
    assert.equal(hasUnreadNewsletter(news), false);
  });
});

test('exchangeRate: 構造化レートとラベル生成が正しく動作する', () => {
  assert.equal(formatStructuredExchangeRateLabel('equal', 46, 46), '等価（46枚貸し）');
  assert.equal(formatStructuredExchangeRateLabel('non_equal', 46, 51), '46枚貸し51枚回収');
  assert.equal(formatStructuredExchangeRateLabel('none', null, null), '');
  assert.deepEqual(extractMedalsFromLegacyLabel('46/52'), { loanMedals: 46, exchangeMedals: 52 });
  assert.equal(
    normalizeExchangeRateFields({ exchangeRateType: '5.6' }).exchangeRateLabel,
    '非等価'
  );
  assert.equal(resolveExchangeMedalsPerThousand({ exchangeMedals: 52 }), 52);
  assert.equal(resolveExchangeMedalsPerThousand({ exchangeRateType: 'equal', loanMedals: 46 }), 46);
});

test('catalogSync: formatCatalogMigrationMessage が変更内訳を正しく整形する', () => {
  assert.equal(
    formatCatalogMigrationMessage('自由台', 'スマスロ モンキーターンV', {
      updatedSessions: 3,
      updatedRankings: 1,
      updatedPreset: true,
      mergedPreset: false,
    }),
    '「自由台」を「スマスロ モンキーターンV」に変更しました（実戦3件・ランキング1件・マイリスト更新）'
  );
  assert.equal(
    formatCatalogMigrationMessage('自由台', 'マイジャグラーV', {
      updatedSessions: 2,
      updatedRankings: 0,
      updatedPreset: false,
      mergedPreset: true,
    }),
    '「自由台」を「マイジャグラーV」に変更しました（実戦2件・マイリスト統合）'
  );
  assert.equal(
    formatCatalogMigrationMessage('自由台', '北斗の拳', {
      updatedSessions: 0,
      updatedRankings: 0,
      updatedPreset: false,
      mergedPreset: false,
    }),
    '「自由台」を「北斗の拳」に変更しました'
  );
});
