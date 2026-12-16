import { db, createId } from '../database';
import { recordTombstone } from '../syncMerge';
import { scheduleAutoRepoSync } from '../cloudSync';
import type { MemberPreset } from '../types';

export async function createMemberPreset(input: {
  name: string;
  memo?: string;
}): Promise<MemberPreset> {
  const now = Date.now();
  const trimmedName = input.name.trim();
  const trimmedMemo = (input.memo ?? '').trim();

  const existing = (await db.members.toArray()).find(
    (m) => m.name.trim().toLowerCase() === trimmedName.toLowerCase()
  );
  if (existing) {
    const updated: MemberPreset = {
      ...existing,
      name: trimmedName,
      memo: trimmedMemo || existing.memo,
      updatedAt: now,
    };
    await db.members.put(updated);
    scheduleAutoRepoSync();
    return updated;
  }

  const member: MemberPreset = {
    id: createId(),
    name: trimmedName,
    memo: trimmedMemo,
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
  await db.transaction('rw', [db.members, db.dayGroupSettlements, db.sessions], async () => {
    const prev = await db.members.get(id);
    await db.members.update(id, {
      name: trimmedName,
      memo: (input.memo ?? '').trim(),
      updatedAt: now,
    });
    // メンバー名変更時は、memberId一致または旧名一致の過去精算レコードも追従させる
    if (prev && prev.name.trim() !== trimmedName) {
      const oldName = prev.name.trim();
      const [settlements, sessions] = await Promise.all([
        db.dayGroupSettlements.toArray(),
        db.sessions.toArray(),
      ]);
      const updatedSettlements = [];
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
          updatedSettlements.push({ ...st, members: nextMembers, updatedAt: now });
        }
      }
      if (updatedSettlements.length > 0) {
        await db.dayGroupSettlements.bulkPut(updatedSettlements);
      }

      const updatedSessions = [];
      for (const s of sessions) {
        if (s.groupSettlement?.mode !== 'detailed') continue;
        let changed = false;
        const nextMembers = s.groupSettlement.members.map((m) => {
          if (m.memberId === id || (!m.memberId && m.name.trim() === oldName)) {
            changed = true;
            return { ...m, memberId: id, name: trimmedName };
          }
          return m;
        });
        if (changed) {
          updatedSessions.push({
            ...s,
            groupSettlement: { ...s.groupSettlement, members: nextMembers },
            updatedAt: s.status === 'active' ? s.updatedAt : now,
          });
        }
      }
      if (updatedSessions.length > 0) {
        await db.sessions.bulkPut(updatedSessions);
      }
    }
  });
  scheduleAutoRepoSync();
}

export async function deleteMemberPreset(id: string): Promise<void> {
  const now = Date.now();
  let existingUpdatedAt = 0;
  await db.transaction('rw', [db.members, db.dayGroupSettlements, db.sessions], async () => {
    const existing = await db.members.get(id);
    existingUpdatedAt = existing?.updatedAt ?? 0;
    await db.members.delete(id);

    const [settlements, sessions] = await Promise.all([
      db.dayGroupSettlements.toArray(),
      db.sessions.toArray(),
    ]);
    const updatedSettlements = [];
    for (const st of settlements) {
      if (!st.members.some((m) => m.memberId === id)) continue;
      updatedSettlements.push({
        ...st,
        members: st.members.map((m) => (m.memberId === id ? { ...m, memberId: undefined } : m)),
        updatedAt: now,
      });
    }
    if (updatedSettlements.length > 0) {
      await db.dayGroupSettlements.bulkPut(updatedSettlements);
    }

    const updatedSessions = [];
    for (const s of sessions) {
      if (
        s.groupSettlement?.mode !== 'detailed' ||
        !s.groupSettlement.members.some((m) => m.memberId === id)
      ) {
        continue;
      }
      updatedSessions.push({
        ...s,
        groupSettlement: {
          ...s.groupSettlement,
          members: s.groupSettlement.members.map((m) =>
            m.memberId === id ? { ...m, memberId: undefined } : m
          ),
        },
        updatedAt: s.status === 'active' ? s.updatedAt : now,
      });
    }
    if (updatedSessions.length > 0) {
      await db.sessions.bulkPut(updatedSessions);
    }
  });
  recordTombstone('members', id, existingUpdatedAt);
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
      const id = orderedIds[i];
      if (!id) continue;
      await table.update(id, { sortOrder: i, updatedAt: now });
    }
  });
  scheduleAutoRepoSync();
}
