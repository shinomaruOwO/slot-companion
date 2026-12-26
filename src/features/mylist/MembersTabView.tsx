import { useMemo } from 'react';
import { Pencil } from 'lucide-react';
import type { MemberPreset } from '../../db/types';
import { useDragReorder } from '../../hooks/useDragReorder';

interface MembersTabViewProps {
  members: MemberPreset[];
  reorderMode: boolean;
  onEnterReorderMode: () => void;
  onOpenCreateMember: () => void;
  onOpenEditMember: (member: MemberPreset) => void;
  onCommitMemberOrder: (nextIds: string[]) => void;
}

export function MembersTabView({
  members,
  reorderMode,
  onEnterReorderMode,
  onOpenCreateMember,
  onOpenEditMember,
  onCommitMemberOrder,
}: MembersTabViewProps) {
  const memberIds = useMemo(() => members.map((m) => m.id), [members]);
  const { listRef, orderedIds, draggingId, getLongPressDragProps, getDragItemStyle } =
    useDragReorder({
      ids: memberIds,
      enabled: members.length > 1,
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
        className={`mx-3 mt-2 divide-y divide-hairline rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)] lg:mx-0 ${
          draggingId ? 'overflow-visible' : 'overflow-hidden'
        }`}
      >
        {displayMembers.map((member) => {
          const isDragging = draggingId === member.id;
          return (
            <li
              key={member.id}
              data-reorder-item-id={member.id}
              style={getDragItemStyle(member.id)}
              className={`flex items-center transition-colors ${
                reorderMode && !isDragging ? 'reorder-jiggle' : ''
              } ${
                isDragging
                  ? 'rounded-[12px] bg-panel-raised shadow-[0_14px_34px_rgba(0,0,0,0.45)] ring-1 ring-brass/60'
                  : ''
              }`}
            >
              <button
                type="button"
                {...getLongPressDragProps(member.id, {
                  isReorderMode: reorderMode,
                  onTap: () => onOpenEditMember(member),
                  onEnterReorderMode,
                })}
                className={`flex min-w-0 flex-1 select-none items-center justify-between gap-2.5 px-3.5 py-2.5 text-left hover:bg-panel-raised/60 active:bg-panel-raised ${
                  reorderMode ? 'touch-none cursor-grab active:cursor-grabbing' : ''
                }`}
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
            </li>
          );
        })}
      </ul>
    </div>
  );
}
