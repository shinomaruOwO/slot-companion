import type { ComponentType } from 'react';
import type { SessionRecord } from '../../db/types';

export interface CounterPluginProps {
  session: SessionRecord;
}

export interface MachineCounterPlugin {
  id: string;
  displayName: string;
  /** 機種名に対するマッチ条件（例: /モンキーターン/i） */
  matchMachine: (machineName: string) => boolean;
  Component: ComponentType<CounterPluginProps>;
}

/**
 * 将来フェーズで機種別の設定判別・小役カウンターを追加するためのレジストリ。
 * 例: registerCounterPlugin(monkeyTurnVPlugin) のように追加するだけで
 * 実戦中画面の「設定判別」タブから自動マウントされる。
 */
const registeredPlugins: MachineCounterPlugin[] = [];

export function registerCounterPlugin(plugin: MachineCounterPlugin): void {
  const exists = registeredPlugins.some((p) => p.id === plugin.id);
  if (!exists) {
    registeredPlugins.push(plugin);
  }
}

export function findCounterPluginForMachine(machineName: string): MachineCounterPlugin | null {
  return registeredPlugins.find((p) => p.matchMachine(machineName)) ?? null;
}

export function listCounterPlugins(): readonly MachineCounterPlugin[] {
  return registeredPlugins;
}
