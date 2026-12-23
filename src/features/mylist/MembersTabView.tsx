import { useMemo } from 'react';
import { GripVertical, Pencil } from 'lucide-react';
import type { MemberPreset } from '../../db/types';
import { useDragReorder } from '../../hooks/useDragReorder';
import type { LongPressButtonHandlers } from './HallsTabView';

interface MembersTabViewProps {
  members: MemberPreset[];
  reorderMode: boolean;
  makeLongPressHandlers: (canReorder: boolean, onTap: () => void) => LongPressButtonHandlers;
  onOpenCreateMember: () => void;
  onOpenEditMember: (member: MemberPreset) => void;
  onCommitMemberOrder: (nextIds: string[]) => void;
}

export function MembersTabView({
  members,
  reorderMode,
  makeLongPressHandlers,
  onOpenCreateMember,
  onOpenEditMember,
  onCommitMemberOrder,
}: MembersTabViewProps) {
  const memberIds = useMemo(() => members.map((m) => m.id), [members]);
  const { listRef, orderedIds, draggingId, getHandleProps } = useDragReorder({
    ids: memberIds,
    enabled: reorderMode,
    onCommitOrder: onCommitMemberOrder,
  });
  const displayMembers = useMemo(() => {
    const byId = new Map(members.map((m) => [m.id, m]));
    return orderedIds.map((id) => byId.get(id)).filter((m): m is MemberPreset => Boolean(m));
  }, [members, orderedIds]);

  if (members.length === 0) {
    return (
      <div className="px-4 py-12 text-center">
        <p className="text-[14px] text-chalk">登録済みのノリ打ちメンバーはまだありません</p>
        <p className="mt-1.5 text-[12px] text-pewter">
          よく一緒に打つ友達を登録しておくと、ノリ精算時に1タップで選べて相性分析にも反映されます。
        </p>
        <button
          type="button"
          onClick={onOpenCreateMember}
          className="mt-5 h-11 rounded-[12px] bg-panel px-5 text-[14px] font-semibold text-brass shadow-[var(--ios-card-shadow)] active:opacity-75"
        >
          最初のメンバーを登録
        </button>
      </div>
    );
  }

  return (
    <div className="pb-4">
      <ul
        ref={listRef}
        className="mx-3 mt-2 divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)] lg:mx-0"
      >
        {displayMembers.map((member) => {
          const isDragging = draggingId === member.id;
          return (
            <li
              key={member.id}
              data-reorder-item-id={member.id}
              className={`flex items-center transition-colors ${
                isDragging ? 'relative z-10 bg-panel-raised ring-1 ring-brass/60 shadow-lg' : ''
              }`}
            >
              <button
                type="button"
                {...makeLongPressHandlers(displayMembers.length > 1, () =>
                  onOpenEditMember(member)
                )}
                className="flex min-w-0 flex-1 select-none items-center justify-between gap-2.5 px-3.5 py-2.5 text-left hover:bg-panel-raised/60 active:bg-panel-raised"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14.5px] font-semibold text-chalk">
                    {member.name}
                  </div>
                  {member.memo ? (
                    <p className="mt-1 truncate text-[11.5px] text-pewter">{member.memo}</p>
                  ) : (
                    <p className="mt-1 text-[11px] text-pewter/55">メモなし</p>
                  )}
                </div>
                {!reorderMode && <Pencil className="h-4 w-4 shrink-0 text-pewter" />}
              </button>
              {reorderMode && (
                <div className="flex shrink-0 items-center pr-2.5">
                  <button
                    type="button"
                    {...getHandleProps(member.id)}
                    aria-label={`${member.name}をドラッグして並び替え`}
                    className="flex h-9 w-9 touch-none cursor-grab items-center justify-center rounded-[8px] text-brass active:cursor-grabbing"
                  >
                    <GripVertical className="h-4.5 w-4.5" />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
