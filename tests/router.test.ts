import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSubRouteHash,
  clearForeignTabHash,
  parseHashRoute,
  resolveInitialTabFromHash,
} from '../src/app/router';

describe('app/router', () => {
  it('parseHashRoute は空文字や不正ハッシュを null として扱う', () => {
    assert.deepEqual(parseHashRoute(''), { tab: null, prefix: null, subPage: null, query: {} });
    assert.deepEqual(parseHashRoute('#/unknown/page'), {
      tab: null,
      prefix: null,
      subPage: null,
      query: {},
    });
    assert.deepEqual(parseHashRoute('#settings/sync'), {
      tab: null,
      prefix: null,
      subPage: null,
      query: {},
    });
  });

  it('parseHashRoute は mylist / settings / overlay とクエリを正しくパースする', () => {
    assert.deepEqual(parseHashRoute('#/settings/sync'), {
      tab: 'settings',
      prefix: 'settings',
      subPage: 'sync',
      query: {},
    });
    assert.deepEqual(parseHashRoute('#/mylist/catalog?id=mach-1&tab=detail'), {
      tab: 'halls',
      prefix: 'mylist',
      subPage: 'catalog',
      query: { id: 'mach-1', tab: 'detail' },
    });
    assert.deepEqual(parseHashRoute('#/overlay/news'), {
      tab: null,
      prefix: 'overlay',
      subPage: 'news',
      query: {},
    });
    assert.deepEqual(parseHashRoute('#/info/events'), {
      tab: 'info',
      prefix: 'info',
      subPage: 'events',
      query: {},
    });
  });

  it('resolveInitialTabFromHash は設定・マイリスト・情報・その他（home）を正しく解決する', () => {
    assert.equal(resolveInitialTabFromHash('#/settings/backup'), 'settings');
    assert.equal(resolveInitialTabFromHash('#/mylist/halls'), 'halls');
    assert.equal(resolveInitialTabFromHash('#/info/news'), 'info');
    assert.equal(resolveInitialTabFromHash('#/overlay/news'), 'home');
    assert.equal(resolveInitialTabFromHash(''), 'home');
  });

  it('buildSubRouteHash はサブ画面ハッシュとクエリを組み立てる', () => {
    assert.equal(buildSubRouteHash('settings', 'sync'), '#/settings/sync');
    assert.equal(
      buildSubRouteHash('mylist', 'catalog', { id: 'foo', empty: '' }),
      '#/mylist/catalog?id=foo'
    );
    assert.equal(buildSubRouteHash('overlay', 'changelog'), '#/overlay/changelog');
  });

  it('clearForeignTabHash は他タブのハッシュ残留のみを true にする', () => {
    assert.equal(clearForeignTabHash('home', '#/settings/sync'), true);
    assert.equal(clearForeignTabHash('home', '#/mylist/halls'), true);
    assert.equal(clearForeignTabHash('home', '#/info/news'), true);
    assert.equal(clearForeignTabHash('analytics', '#/overlay/news'), true);
    assert.equal(clearForeignTabHash('settings', '#/settings/sync'), false);
    assert.equal(clearForeignTabHash('halls', '#/mylist/halls'), false);
    assert.equal(clearForeignTabHash('info', '#/info/news'), false);
    assert.equal(clearForeignTabHash('home', ''), false);
  });
});
