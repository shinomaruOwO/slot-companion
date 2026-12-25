import { useEffect, useMemo, useState } from 'react';
import {
  fetchHallCatalog,
  findUnlinkedHalls,
  getCachedHallCatalog,
  type CatalogHallEntry,
} from '../../db/hallCatalog';
import type { HallPreset, SessionRecord } from '../../db/types';

export function useHallCatalogData(options: {
  enabled: boolean;
  halls: HallPreset[];
  sessions: SessionRecord[];
}) {
  const { enabled, halls, sessions } = options;
  const [hallCatalogEntries, setHallCatalogEntries] = useState<CatalogHallEntry[] | null>(
    () => getCachedHallCatalog()?.halls ?? null
  );

  useEffect(() => {
    if (!enabled || hallCatalogEntries !== null) return;
    let cancelled = false;
    void fetchHallCatalog(false)
      .then((payload) => {
        if (!cancelled) setHallCatalogEntries(payload.halls);
      })
      .catch(() => {
        // バックグラウンド取得失敗時は無視
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, hallCatalogEntries]);

  const unlinkedHallGroups = useMemo(() => {
    if (!hallCatalogEntries || hallCatalogEntries.length === 0) return [];
    return findUnlinkedHalls(halls, sessions, hallCatalogEntries);
  }, [hallCatalogEntries, halls, sessions]);

  const unlinkedHallKeys = useMemo(
    () => new Set(unlinkedHallGroups.map((g) => g.key)),
    [unlinkedHallGroups]
  );

  return {
    hallCatalogEntries,
    setHallCatalogEntries,
    unlinkedHallGroups,
    unlinkedHallKeys,
  };
}
