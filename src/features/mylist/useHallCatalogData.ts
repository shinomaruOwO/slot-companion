import { useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchHallCatalog,
  findUnlinkedHalls,
  getCachedHallCatalog,
  planHallCatalogAutoSync,
  type CatalogHallEntry,
} from '../../db/hallCatalog';
import { applyHallCatalogAutoSync } from '../../db/repositories/halls';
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
  const lastAutoSyncSignatureRef = useRef<string>('');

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

  const autoSyncUpdates = useMemo(() => {
    if (!hallCatalogEntries || hallCatalogEntries.length === 0 || halls.length === 0) return [];
    return planHallCatalogAutoSync(halls, hallCatalogEntries);
  }, [hallCatalogEntries, halls]);

  useEffect(() => {
    if (!enabled || autoSyncUpdates.length === 0) return;
    const signature = autoSyncUpdates
      .map((u) => `${u.hallId}:${u.catalogId}:${u.prefecture}:${u.area}`)
      .join('|');
    if (lastAutoSyncSignatureRef.current === signature) return;
    lastAutoSyncSignatureRef.current = signature;
    void applyHallCatalogAutoSync(autoSyncUpdates).catch(() => {
      // 自動同期失敗時は次回再試行できるよう署名をクリア
      if (lastAutoSyncSignatureRef.current === signature) {
        lastAutoSyncSignatureRef.current = '';
      }
    });
  }, [enabled, autoSyncUpdates]);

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
