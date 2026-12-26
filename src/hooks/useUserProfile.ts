import { useEffect, useState } from 'react';
import {
  getActivityAreas,
  getMyNickname,
  USER_PROFILE_CHANGED_EVENT,
} from '../db/uiPrefs';

function subscribeUserProfile(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleCustom = () => onChange();
  const handleStorage = (e: StorageEvent) => {
    if (e.key === null || e.key.includes('activity_areas') || e.key.includes('nickname')) {
      onChange();
    }
  };
  window.addEventListener(USER_PROFILE_CHANGED_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(USER_PROFILE_CHANGED_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}

/**
 * 活動エリア設定をリアクティブに購読するフック
 */
export function useActivityAreas(): string[] {
  const [areas, setAreas] = useState<string[]>(() => getActivityAreas());

  useEffect(() => {
    return subscribeUserProfile(() => {
      setAreas(getActivityAreas());
    });
  }, []);

  return areas;
}

/**
 * ニックネーム設定をリアクティブに購読するフック
 */
export function useMyNickname(): string {
  const [nickname, setNickname] = useState<string>(() => getMyNickname());

  useEffect(() => {
    return subscribeUserProfile(() => {
      setNickname(getMyNickname());
    });
  }, []);

  return nickname;
}
