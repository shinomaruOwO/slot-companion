import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveSessionMediaKey } from '../src/db/repositories/mediaAssets';

describe('resolveSessionMediaKey', () => {
  it('sessionId をトリムして session: プレフィックス付きのキーを返す', () => {
    assert.equal(resolveSessionMediaKey('  abc-123  '), 'session:abc-123');
  });

  it('空文字の場合は session:unknown を返す', () => {
    assert.equal(resolveSessionMediaKey(''), 'session:unknown');
    assert.equal(resolveSessionMediaKey('   '), 'session:unknown');
  });
});
