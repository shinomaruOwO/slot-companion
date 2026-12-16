import { useEffect, useMemo, useState } from 'react';
import { toDateKey } from '../features/session/calculations';

/**
 * PWA常駐時に日付をまたいでも「今日」が古い日付のままにならないよう、
 * 画面復帰（visibilitychange / focus）と午前0時タイマーで自動更新するフック。
 */
export function useTodayDate(): { today: Date; todayDateKey: string } {
  const [todayDateKey, setTodayDateKey] = useState(() => toDateKey(new Date()));

  useEffect(() => {
    const syncToday = () => {
      const nextKey = toDateKey(new Date());
      setTodayDateKey((prev) => (prev === nextKey ? prev : nextKey));
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncToday();
      }
    };

    // 次の午前0時0分1秒にチェックするタイマー
    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      0,
      0,
      1,
      0
    );
    const delayMs = Math.max(1000, nextMidnight.getTime() - now.getTime());
    const timer = window.setTimeout(syncToday, delayMs);

    window.addEventListener('focus', syncToday);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', syncToday);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [todayDateKey]);

  const today = useMemo(() => {
    const [y = 2026, m = 1, d = 1] = todayDateKey.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }, [todayDateKey]);
  return { today, todayDateKey };
}
