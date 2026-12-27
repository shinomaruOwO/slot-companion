import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { checkForAppUpdate } from '../src/pwa/updater';

const originalNavigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

function stubNavigator(value: Record<string, unknown>) {
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value,
  });
}

afterEach(() => {
  if (originalNavigatorDescriptor) {
    Object.defineProperty(globalThis, 'navigator', originalNavigatorDescriptor);
  }
});

describe('checkForAppUpdate', () => {
  it('オフライン時は offline を返す', async () => {
    stubNavigator({ onLine: false });
    const res = await checkForAppUpdate();
    assert.equal(res.status, 'offline');
  });

  it('Service Worker 非対応時は unsupported を返す', async () => {
    stubNavigator({ onLine: true });
    const res = await checkForAppUpdate();
    assert.equal(res.status, 'unsupported');
  });

  it('waiting 中の SW がある場合は update_ready を返す', async () => {
    stubNavigator({
      onLine: true,
      serviceWorker: {
        controller: {},
        getRegistrations: async () => [
          {
            waiting: {},
            installing: null,
            update: async () => {},
            addEventListener: () => {},
            removeEventListener: () => {},
          },
        ],
      },
    });
    const res = await checkForAppUpdate();
    assert.equal(res.status, 'update_ready');
  });

  it('登録済み SW が空の場合は up_to_date を返す', async () => {
    stubNavigator({
      onLine: true,
      serviceWorker: {
        controller: {},
        getRegistrations: async () => [],
      },
    });
    const res = await checkForAppUpdate();
    assert.equal(res.status, 'up_to_date');
  });
});
