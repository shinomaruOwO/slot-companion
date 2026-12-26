/**
 * IndexedDB v8 `appMeta` テーブルへの型安全な読み書きヘルパー
 *
 * Node.js テスト環境など IndexedDB が存在しない環境でも安全にフォールバックする。
 */

import { db } from './database';

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

export async function getAppMeta<T>(key: string, guard?: (v: unknown) => v is T): Promise<T | null> {
  if (!hasIndexedDb()) return null;
  try {
    const row = await db.appMeta.get(key);
    if (!row) return null;
    if (guard) {
      return guard(row.value) ? row.value : null;
    }
    return row.value as T;
  } catch {
    return null;
  }
}

export async function setAppMeta(key: string, value: unknown): Promise<boolean> {
  if (!hasIndexedDb()) return false;
  try {
    await db.appMeta.put({
      key,
      value,
      updatedAt: Date.now(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function deleteAppMeta(key: string): Promise<boolean> {
  if (!hasIndexedDb()) return false;
  try {
    await db.appMeta.delete(key);
    return true;
  } catch {
    return false;
  }
}
