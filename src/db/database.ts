import Dexie, { type EntityTable } from 'dexie';
import type {
  AppMetaRecord,
  CounterRecord,
  DayGroupSettlement,
  HallPreset,
  MachinePreset,
  MachineRankingList,
  MediaAssetRecord,
  MemberPreset,
  SessionRecord,
} from './types';

export class SlotCompanionDB extends Dexie {
  halls!: EntityTable<HallPreset, 'id'>;
  machines!: EntityTable<MachinePreset, 'id'>;
  members!: EntityTable<MemberPreset, 'id'>;
  sessions!: EntityTable<SessionRecord, 'id'>;
  counterRecords!: EntityTable<CounterRecord, 'id'>;
  dayGroupSettlements!: EntityTable<DayGroupSettlement, 'id'>;
  machineRankings!: EntityTable<MachineRankingList, 'id'>;
  mediaAssets!: EntityTable<MediaAssetRecord, 'id'>;
  appMeta!: EntityTable<AppMetaRecord, 'key'>;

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

    this.version(3).stores({
      halls: 'id, name, updatedAt',
      machines: 'id, name, updatedAt',
      sessions: 'id, status, dateKey, startedAt, hallId, machineName',
      counterRecords: 'id, sessionId, pluginId, [sessionId+pluginId]',
      dayGroupSettlements: 'id, &dateKey, updatedAt',
    });

    this.version(4).stores({
      halls: 'id, name, updatedAt',
      machines: 'id, name, updatedAt',
      members: 'id, name, updatedAt',
      sessions: 'id, status, dateKey, startedAt, hallId, machineName',
      counterRecords: 'id, sessionId, pluginId, [sessionId+pluginId]',
      dayGroupSettlements: 'id, &dateKey, updatedAt',
    });

    this.version(5).stores({
      halls: 'id, name, updatedAt',
      machines: 'id, name, updatedAt',
      members: 'id, name, updatedAt',
      sessions: 'id, status, dateKey, startedAt, hallId, machineId, machineName',
      counterRecords: 'id, sessionId, pluginId, [sessionId+pluginId]',
      dayGroupSettlements: 'id, &dateKey, updatedAt',
    });

    this.version(6).stores({
      halls: 'id, name, updatedAt',
      machines: 'id, name, updatedAt',
      members: 'id, name, updatedAt',
      sessions: 'id, status, dateKey, startedAt, hallId, machineId, machineName',
      counterRecords: 'id, sessionId, pluginId, [sessionId+pluginId]',
      dayGroupSettlements: 'id, &dateKey, updatedAt',
      machineRankings: 'id, mediaKind, era, updatedAt',
    });

    this.version(7).stores({
      halls: 'id, name, updatedAt',
      machines: 'id, name, updatedAt',
      members: 'id, name, updatedAt',
      sessions: 'id, status, dateKey, startedAt, hallId, machineId, machineName',
      counterRecords: 'id, sessionId, pluginId, [sessionId+pluginId]',
      dayGroupSettlements: 'id, &dateKey, updatedAt',
      machineRankings: 'id, mediaKind, era, updatedAt',
      mediaAssets: 'id, ownerKey, kind, [ownerKey+kind], createdAt',
    });

    this.version(8).stores({
      halls: 'id, name, updatedAt',
      machines: 'id, name, updatedAt',
      members: 'id, name, updatedAt',
      sessions: 'id, status, dateKey, startedAt, hallId, machineId, machineName',
      counterRecords: 'id, sessionId, pluginId, [sessionId+pluginId]',
      dayGroupSettlements: 'id, &dateKey, updatedAt',
      machineRankings: 'id, mediaKind, era, updatedAt',
      mediaAssets: 'id, ownerKey, kind, [ownerKey+kind], createdAt',
      appMeta: 'key, updatedAt',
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
