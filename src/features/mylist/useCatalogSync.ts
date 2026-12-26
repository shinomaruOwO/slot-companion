import { useEffect, useMemo, useRef, useState } from 'react';
import { applyCatalogSyncToMachines } from '../../db/repositories';
import {
  fetchMachineCatalog,
  planCatalogSync,
  type CatalogMachineEntry,
  type CatalogSyncCandidate,
  type CatalogSyncPlan,
} from '../../db/presetCatalog';
import type { MachinePreset } from '../../db/types';

interface UseCatalogSyncOptions {
  machines: MachinePreset[];
  catalogEntries: CatalogMachineEntry[] | null;
  autoSync?: boolean;
  onCatalogFetched?: (payload: { machines: CatalogMachineEntry[]; updatedAt: string }) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

/**
 * マイリスト機種と共有機種カタログの同期確認・適用フローを共通化するフック
 */
export function useCatalogSync({
  machines,
  catalogEntries,
  autoSync = true,
  onCatalogFetched,
  onNotify,
}: UseCatalogSyncOptions) {
  const [catalogSyncing, setCatalogSyncing] = useState(false);
  const [syncConfirmPlan, setSyncConfirmPlan] = useState<CatalogSyncPlan | null>(null);
  const [applyingSyncConfirm, setApplyingSyncConfirm] = useState(false);
  const lastAutoSyncSignatureRef = useRef<string>('');

  const previewSyncPlan = useMemo(
    () =>
      catalogEntries && catalogEntries.length > 0 && machines.length > 0
        ? planCatalogSync(machines, catalogEntries)
        : null,
    [machines, catalogEntries]
  );

  useEffect(() => {
    if (!autoSync) return;
    const autoUpdates = previewSyncPlan?.autoUpdate ?? [];
    if (autoUpdates.length === 0) return;
    const signature = autoUpdates
      .map((c) => `${c.machine.id}:${c.catalogEntry.catalogId}:${c.catalogEntry.quickSpec?.updatedAt ?? ''}`)
      .join('|');
    if (lastAutoSyncSignatureRef.current === signature) return;
    lastAutoSyncSignatureRef.current = signature;
    void applyCatalogSyncToMachines(
      autoUpdates.map((c) => ({ machineId: c.machine.id, entry: c.catalogEntry }))
    ).catch(() => {
      if (lastAutoSyncSignatureRef.current === signature) {
        lastAutoSyncSignatureRef.current = '';
      }
    });
  }, [autoSync, previewSyncPlan]);

  const pendingUpdateCount = previewSyncPlan ? previewSyncPlan.needsConfirm.length : 0;

  const triggerCatalogSync = async () => {
    if (catalogSyncing) return;
    setCatalogSyncing(true);
    try {
      const payload = await fetchMachineCatalog(true);
      onCatalogFetched?.({ machines: payload.machines, updatedAt: payload.updatedAt });

      if (machines.length === 0) {
        onNotify('機種一覧を最新の内容に更新しました');
        return;
      }

      const plan = planCatalogSync(machines, payload.machines);
      const totalUpdates = plan.autoUpdate.length + plan.needsConfirm.length;
      if (totalUpdates === 0) {
        onNotify('お気に入り機種はすべて最新の機種一覧と一致しています');
        return;
      }

      if (plan.needsConfirm.length === 0) {
        const count = await applyCatalogSyncToMachines(
          plan.autoUpdate.map((c) => ({ machineId: c.machine.id, entry: c.catalogEntry }))
        );
        onNotify(`${count}件の機種を最新の機種一覧に反映しました`);
        return;
      }

      setSyncConfirmPlan(plan);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : '機種一覧の読み込みに失敗しました',
        'error'
      );
    } finally {
      setCatalogSyncing(false);
    }
  };

  const applySyncConfirm = async (selected: CatalogSyncCandidate[]) => {
    if (selected.length === 0) {
      setSyncConfirmPlan(null);
      return;
    }
    setApplyingSyncConfirm(true);
    try {
      const count = await applyCatalogSyncToMachines(
        selected.map((c) => ({ machineId: c.machine.id, entry: c.catalogEntry }))
      );
      setSyncConfirmPlan(null);
      onNotify(
        count === 1 && selected[0]
          ? `「${selected[0].catalogEntry.name}」を最新カタログの内容に更新しました`
          : `${count}件の機種を最新カタログの内容に更新しました`
      );
    } catch {
      onNotify('機種一覧の反映に失敗しました', 'error');
    } finally {
      setApplyingSyncConfirm(false);
    }
  };

  return {
    catalogSyncing,
    syncConfirmPlan,
    setSyncConfirmPlan,
    applyingSyncConfirm,
    pendingUpdateCount,
    triggerCatalogSync,
    applySyncConfirm,
  };
}
