import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import {
  fetchMachineCatalog,
  getCachedMachineCatalog,
  resolveCatalogEntry,
  type CatalogMachineEntry,
} from '../../db/presetCatalog';
import { CUSTOM_COUNTER_PLUGIN_ID } from '../../db/repositories';
import type { SessionRecord } from '../../db/types';
import { mergeCounterDefsWithPayload, parseSessionCounterPayload } from './counterHelpers';

/**
 * 実戦中タブ（CounterTab / HitHistoryTab / MachineSpecTab）共通の
 * マイリスト機種・カウンター記録・共通カタログエントリ購読フック。
 */
export function useSessionMachineContext(session: SessionRecord) {
  const matchedMachine = useLiveQuery(async () => {
    if (session.machineId) {
      const byId = await db.machines.get(session.machineId);
      if (byId) return byId;
    }
    return db.machines.filter((m) => m.name.trim() === session.machineName.trim()).first();
  }, [session.machineId, session.machineName]);

  const counterRecord = useLiveQuery(
    () =>
      db.counterRecords
        .where('[sessionId+pluginId]')
        .equals([session.id, CUSTOM_COUNTER_PLUGIN_ID])
        .first(),
    [session.id]
  );

  const [catalogEntry, setCatalogEntry] = useState<CatalogMachineEntry | undefined>(() =>
    resolveCatalogEntry(session.machineName, matchedMachine?.catalogId)
  );

  useEffect(() => {
    const cached = getCachedMachineCatalog();
    if (cached) {
      setCatalogEntry(resolveCatalogEntry(session.machineName, matchedMachine?.catalogId));
      return;
    }
    let cancelled = false;
    void fetchMachineCatalog()
      .then(() => {
        if (!cancelled) {
          setCatalogEntry(resolveCatalogEntry(session.machineName, matchedMachine?.catalogId));
        }
      })
      .catch(() => {
        // カタログ読込失敗時はマイリスト定義のみで継続
      });
    return () => {
      cancelled = true;
    };
  }, [session.machineName, matchedMachine?.catalogId]);

  const fallbackDefs = useMemo(
    () => matchedMachine?.counterDefs ?? catalogEntry?.counterDefs ?? [],
    [matchedMachine, catalogEntry]
  );

  const savedCounterPayload = useMemo(
    () => parseSessionCounterPayload(counterRecord),
    [counterRecord]
  );

  const payload = useMemo(
    () => mergeCounterDefsWithPayload(fallbackDefs, savedCounterPayload),
    [fallbackDefs, savedCounterPayload]
  );

  return {
    matchedMachine,
    counterRecord,
    catalogEntry,
    fallbackDefs,
    savedCounterPayload,
    payload,
  };
}
