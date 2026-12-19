import { useSyncExternalStore } from 'react';
import { getDesignPref, subscribeDesignPref, type DesignPref } from '../db/uiPrefs';

export function useDesignPref(): DesignPref {
  return useSyncExternalStore(subscribeDesignPref, getDesignPref, () => 'classic');
}
