import { db, createId } from '../database';
import { recordTombstone } from '../syncMerge';
import { scheduleAutoRepoSync } from '../cloudSync';
import type { MemberPreset } from '../types';

export async function createMemberPreset(input: {
  name: string;
  memo?: string;
}): Promise<MemberPreset> {
  const now = Date.now();
  const member: MemberPreset = {
    id: createId(),
    name: input.name.trim(),
    memo: (input.memo ?? '').trim(),
    createdAt: now,
    updatedAt: now,
  };
  await db.members.add(member);
  scheduleAutoRepoSync();
  return member;
}

export async function updateMemberPreset(
  id: string,
  input: {
    name: string;
    memo?: string;
  }
): Promise<void> {
  const trimmedName = input.name.trim();
  const now = Date.now();
  await db.transaction('rw', [db.members, db.dayGroupSettlements], async () => {
    const prev = await db.members.get(id);
    await db.members.update(id, {
      name: trimmedName,
      memo: (input.memo ?? '').trim(),
      updatedAt: now,
    });
    // メンバー名変更時は、memberId一致または旧名一致の過去精算レコードも追従させる
    if (prev && prev.name.trim() !== trimmedName) {
      const oldName = prev.name.trim();
      const settlements = await db.dayGroupSettlements.toArray();
      for (const st of settlements) {
        let changed = false;
        const nextMembers = st.members.map((m) => {
          if (m.memberId === id || (!m.memberId && m.name.trim() === oldName)) {
            changed = true;
            return { ...m, memberId: id, name: trimmedName };
          }
          return m;
        });
        if (changed) {
          await db.dayGroupSettlements.update(st.id, {
            members: nextMembers,
            updatedAt: now,
          });
        }
      }
    }
  });
  scheduleAutoRepoSync();
}

export async function deleteMemberPreset(id: string): Promise<void> {
  const existing = await db.members.get(id);
  await db.members.delete(id);
  recordTombstone('members', id, existing?.updatedAt ?? 0);
  scheduleAutoRepoSync();
}

export async function reorderPresets(
  entity: 'halls' | 'machines' | 'members',
  orderedIds: string[]
): Promise<void> {
  const now = Date.now();
  const table = entity === 'halls' ? db.halls : entity === 'machines' ? db.machines : db.members;
  await db.transaction('rw', table, async () => {
    for (let i = 0; i < orderedIds.length; i += 1) {
      await table.update(orderedIds[i], { sortOrder: i, updatedAt: now });
    }
  });
  scheduleAutoRepoSync();
}
