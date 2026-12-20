import { ArrowDown, ArrowUp, Pencil } from 'lucide-react';
import type { MemberPreset } from '../../db/types';
import type { LongPressButtonHandlers } from './HallsTabView';

interface MembersTabViewProps {
  members: MemberPreset[];
  reorderMode: boolean;
  makeLongPressHandlers: (canReorder: boolean, onTap: () => void) => LongPressButtonHandlers;
  onOpenCreateMember: () => void;
  onOpenEditMember: (member: MemberPreset) => void;
  onMoveMember: (idx: number, delta: -1 | 1) => void;
}

export function MembersTabView({
  members,
  reorderMode,
  makeLongPressHandlers,
  onOpenCreateMember,
  onOpenEditMember,
  onMoveMember,
}: MembersTabViewProps) {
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
          className="mt-5 h-11 rounded-[8px] border border-hairline bg-panel px-5 text-[14px] font-medium text-chalk active:bg-panel-raised"
        >
          最初のメンバーを登録
        </button>
      </div>
    );
  }

  return (
    <ul className="space-y-2 px-3 py-3 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0 lg:p-0">
      {members.map((member, idx) => (
        <li
          key={member.id}
          className="flex items-center overflow-hidden rounded-[10px] border border-hairline bg-panel"
        >
          <button
            type="button"
            {...makeLongPressHandlers(members.length > 1, () => onOpenEditMember(member))}
            className="flex min-w-0 flex-1 select-none items-center justify-between gap-2.5 px-3.5 py-2.5 text-left hover:bg-panel-raised/60 active:bg-panel-raised"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14.5px] font-semibold text-chalk">{member.name}</div>
              {member.memo ? (
                <p className="mt-1 truncate text-[11.5px] text-pewter">{member.memo}</p>
              ) : (
                <p className="mt-1 text-[11px] text-pewter/55">メモなし</p>
              )}
            </div>
            {!reorderMode && <Pencil className="h-4 w-4 shrink-0 text-pewter" />}
          </button>
          {reorderMode && (
            <div className="flex shrink-0 items-center gap-1 pr-3">
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => onMoveMember(idx, -1)}
                aria-label="上へ移動"
                className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-panel text-chalk active:border-brass disabled:opacity-30"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={idx === members.length - 1}
                onClick={() => onMoveMember(idx, 1)}
                aria-label="下へ移動"
                className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-panel text-chalk active:border-brass disabled:opacity-30"
              >
                <ArrowDown className="h-4 w-4" />
              </button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
