import { db } from '../database';
import { scheduleAutoRepoSync } from '../cloudSyncScheduler';

export async function reorderPresets(
  entity: 'halls' | 'machines' | 'members',
  orderedIds: string[]
): Promise<void> {
  const now = Date.now();
  const table = entity === 'halls' ? db.halls : entity === 'machines' ? db.machines : db.members;
  await db.transaction('rw', table, async () => {
    for (let i = 0; i < orderedIds.length; i += 1) {
      const id = orderedIds[i];
      if (!id) continue;
      await table.update(id, { sortOrder: i, updatedAt: now });
    }
  });
  scheduleAutoRepoSync();
}
