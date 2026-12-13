import { db, createId } from '../database';
import type { CounterRecord, MachineCounterDef, SessionCounterPayload } from '../types';
import {
  mergeCounterDefsWithPayload,
  parseSessionCounterPayload,
} from '../../features/counter/counterHelpers';

export const CUSTOM_COUNTER_PLUGIN_ID = 'custom-counter-v1';

export async function saveSessionCounterPayload(
  sessionId: string,
  payload: SessionCounterPayload
): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.counterRecords, async () => {
    const existing = await db.counterRecords
      .where('[sessionId+pluginId]')
      .equals([sessionId, CUSTOM_COUNTER_PLUGIN_ID])
      .first();

    if (existing) {
      await db.counterRecords.update(existing.id, {
        payload: payload as unknown as Record<string, unknown>,
        updatedAt: now,
      });
    } else {
      const record: CounterRecord = {
        id: createId(),
        sessionId,
        pluginId: CUSTOM_COUNTER_PLUGIN_ID,
        schemaVersion: 1,
        payload: payload as unknown as Record<string, unknown>,
        updatedAt: now,
      };
      await db.counterRecords.add(record);
    }
  });
}

/**
 * 連打によるカウント欠落を防ぐため、Dexieトランザクション内で最新レコードを読み取って更新する
 */
export async function mutateSessionCounterPayload(
  sessionId: string,
  fallbackDefs: MachineCounterDef[],
  mutator: (current: SessionCounterPayload) => SessionCounterPayload
): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.counterRecords, async () => {
    const existing = await db.counterRecords
      .where('[sessionId+pluginId]')
      .equals([sessionId, CUSTOM_COUNTER_PLUGIN_ID])
      .first();

    const parsed = parseSessionCounterPayload(existing);
    const current = mergeCounterDefsWithPayload(fallbackDefs, parsed);
    const next = mutator(current);

    if (existing) {
      await db.counterRecords.update(existing.id, {
        payload: next as unknown as Record<string, unknown>,
        updatedAt: now,
      });
    } else {
      const record: CounterRecord = {
        id: createId(),
        sessionId,
        pluginId: CUSTOM_COUNTER_PLUGIN_ID,
        schemaVersion: 1,
        payload: next as unknown as Record<string, unknown>,
        updatedAt: now,
      };
      await db.counterRecords.add(record);
    }
  });
}
