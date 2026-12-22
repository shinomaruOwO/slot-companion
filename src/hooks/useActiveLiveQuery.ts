import { useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';

/**
 * 画面がアクティブな間だけ Dexie を購読し、非表示タブでの不要な全件クエリ・再集計を抑制する。
 * 非表示中は最後に取得した値を保持するため、タブ復帰時のちらつきを防ぎつつ最新値へ追従する。
 */
export function useActiveLiveQuery<T>(
  querier: () => Promise<T> | T,
  deps: readonly unknown[],
  isActive: boolean
): T | undefined {
  const lastValueRef = useRef<T | undefined>(undefined);
  const liveValue = useLiveQuery(
    () => (isActive ? querier() : undefined),
    [...deps, isActive]
  );
  if (isActive && liveValue !== undefined) {
    lastValueRef.current = liveValue;
  }
  return isActive ? (liveValue ?? lastValueRef.current) : lastValueRef.current;
}
