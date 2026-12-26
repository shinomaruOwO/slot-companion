import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STORAGE_KEYS } from '../src/db/storageKeys';
import {
  applyUiStylePref,
  getUiStyleLabel,
  getUiStylePref,
  setUiStylePref,
} from '../src/db/uiPrefs';

describe('db/uiPrefs (UIスタイル設定)', () => {
  const originalLocalStorage = globalThis.localStorage;
  const originalDocument = globalThis.document;
  let store: Map<string, string>;
  let metaContent: string;
  let dataset: Record<string, string | undefined>;

  beforeEach(() => {
    store = new Map<string, string>();
    metaContent = '#000000';
    dataset = {};

    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, String(value));
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      },
    });

    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        documentElement: { dataset },
        querySelector: (selector: string) =>
          selector === 'meta[name="theme-color"]'
            ? {
                setAttribute: (name: string, value: string) => {
                  if (name === 'content') metaContent = value;
                },
              }
            : null,
      },
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: originalLocalStorage,
    });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: originalDocument,
    });
  });

  it('未保存時・不正な保存値はデフォルトの classic を返す', () => {
    assert.equal(getUiStylePref(), 'classic');
    store.set(STORAGE_KEYS.UI_STYLE_PREF, 'unknown-style');
    assert.equal(getUiStylePref(), 'classic');
  });

  it('setUiStylePref で各スタイルが保存・適用され、classic に戻せる', () => {
    assert.equal(setUiStylePref('liquid-glass'), 'liquid-glass');
    assert.equal(getUiStylePref(), 'liquid-glass');
    assert.equal(dataset.uiStyle, 'liquid-glass');
    assert.equal(metaContent, '#000000');

    assert.equal(setUiStylePref('m3-expressive'), 'm3-expressive');
    assert.equal(getUiStylePref(), 'm3-expressive');
    assert.equal(dataset.uiStyle, 'm3-expressive');
    assert.equal(metaContent, '#0E1117');

    assert.equal(setUiStylePref('classic'), 'classic');
    assert.equal(getUiStylePref(), 'classic');
    assert.equal(dataset.uiStyle, 'classic');
    assert.equal(metaContent, '#000000');
  });

  it('applyUiStylePref は保存済みの設定を dataset に反映する', () => {
    store.set(STORAGE_KEYS.UI_STYLE_PREF, 'm3-expressive');
    assert.equal(applyUiStylePref(), 'm3-expressive');
    assert.equal(dataset.uiStyle, 'm3-expressive');
  });

  it('getUiStyleLabel は表示用の日本語・スタイル名を返す', () => {
    assert.equal(getUiStyleLabel('classic'), '標準');
    assert.equal(getUiStyleLabel('liquid-glass'), 'Liquid Glass');
    assert.equal(getUiStyleLabel('m3-expressive'), 'M3 Expressive');
  });
});
