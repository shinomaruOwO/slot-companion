import assert from 'node:assert/strict';
import test from 'node:test';
import { getTokenExpirationWarning } from '../src/db/cloudSync.ts';
import { formatBytes, isQuotaExceededError } from '../src/db/storageHealth.ts';

test('getTokenExpirationWarning は有効期限切れ・14日以内・余裕ありを正しく判定する', () => {
  const base = Date.parse('2026-12-16T00:00:00Z');

  assert.equal(getTokenExpirationWarning(null, base), null);
  assert.equal(getTokenExpirationWarning('2027-02-01 00:00:00 UTC', base), null);

  const soon = getTokenExpirationWarning('2026-12-25 00:00:00 UTC', base);
  assert.ok(soon);
  assert.equal(soon.level, 'soon');
  assert.equal(soon.daysRemaining, 9);

  const expired = getTokenExpirationWarning('2026-12-15 23:59:59 UTC', base);
  assert.ok(expired);
  assert.equal(expired.level, 'expired');
});

test('isQuotaExceededError と formatBytes が境界値を正しく処理する', () => {
  const err = new Error('Storage quota exceeded');
  err.name = 'QuotaExceededError';
  assert.equal(isQuotaExceededError(err), true);
  assert.equal(isQuotaExceededError(new Error('network error')), false);
  assert.equal(isQuotaExceededError(null), false);

  assert.equal(formatBytes(null), '不明');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB');
});
