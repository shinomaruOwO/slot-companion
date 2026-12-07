import Dexie, { type EntityTable } from 'dexie';
import type { CounterRecord, HallPreset, MachinePreset, SessionRecord } from './types';

export class SlotCompanionDB extends Dexie {
  halls!: EntityTable<HallPreset, 'id'>;
  machines!: EntityTable<MachinePreset, 'id'>;
  sessions!: EntityTable<SessionRecord, 'id'>;
  counterRecords!: EntityTable<CounterRecord, 'id'>;

  constructor() {
    super('SlotCompanionDB');

    this.version(1).stores({
      halls: 'id, name, updatedAt',
      sessions: 'id, status, dateKey, startedAt, hallId, machineName',
      counterRecords: 'id, sessionId, pluginId, [sessionId+pluginId]',
    });

    this.version(2).stores({
      halls: 'id, name, updatedAt',
      machines: 'id, name, updatedAt',
      sessions: 'id, status, dateKey, startedAt, hallId, machineName',
      counterRecords: 'id, sessionId, pluginId, [sessionId+pluginId]',
    });
  }
}

export const db = new SlotCompanionDB();

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
