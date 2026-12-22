import { BookmarkPlus, Sparkles } from 'lucide-react';
import { BottomSheet } from '../../components/BottomSheet';
import type { MachineRankingItem } from '../../db/types';

const COMMENT_CHIPS = [
  '演出が神',
  '出玉感◎',
  'BGM最高',
  'ゲーム性が面白い',
  '設定狙い向き',
  '甘い・遊びやすい',
  '思い出の1台',
] as const;

interface RankingCommentSheetProps {
  open: boolean;
  editingIndex: number | null;
  editingItem: MachineRankingItem | null;
  commentDraft: string;
  hasPreset: boolean;
  addingPreset: boolean;
  onChangeComment: (value: string) => void;
  onAppendChip: (chip: string) => void;
  onSave: () => void;
  onAddToMyPreset: (item: MachineRankingItem) => void;
  onClose: () => void;
}

export function RankingCommentSheet({
  open,
  editingIndex,
  editingItem,
  commentDraft,
  hasPreset,
  addingPreset,
  onChangeComment,
  onAppendChip,
  onSave,
  onAddToMyPreset,
  onClose,
}: RankingCommentSheetProps) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editingItem ? `${(editingIndex ?? 0) + 1}位：${editingItem.machineName}` : 'コメント編集'}
      subtitle="推しポイントや思い出メモを残せます"
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-[8px] border border-hairline bg-panel px-4 text-[13px] font-semibold text-pewter"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={onSave}
            className="h-10 rounded-[8px] bg-brass px-5 text-[13px] font-semibold text-on-brass active:bg-brass-pressed"
          >
            保存する
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <div>
          <label className="mb-1.5 block text-[12px] font-semibold text-pewter">
            ひとことコメント
          </label>
          <textarea
            rows={3}
            value={commentDraft}
            onChange={(e) => onChangeComment(e.target.value)}
            placeholder="例：AT中の自力感が最高、万枚出した思い出の台…"
            className="w-full rounded-[9px] border border-hairline bg-obsidian px-3 py-2 text-[13px] text-chalk placeholder:text-pewter/60 focus:border-brass focus:outline-none"
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center gap-1 text-[11.5px] text-pewter">
            <Sparkles className="h-3.5 w-3.5 text-brass" />
            <span>タップでタグ追記</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {COMMENT_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => onAppendChip(chip)}
                className="rounded-full border border-hairline bg-obsidian px-2.5 py-1 text-[11.5px] font-medium text-chalk/85 active:border-brass active:text-brass"
              >
                + {chip}
              </button>
            ))}
          </div>
        </div>

        {editingItem && !hasPreset && (
          <div className="rounded-[10px] border border-hairline bg-obsidian/70 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[12px] text-pewter">
                この機種はまだマイリストに未登録です
              </div>
              <button
                type="button"
                disabled={addingPreset}
                onClick={() => onAddToMyPreset(editingItem)}
                className="flex h-8 shrink-0 items-center gap-1 rounded-[7px] border border-brass/50 bg-brass/15 px-2.5 text-[11.5px] font-semibold text-brass disabled:opacity-50"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                <span>マイリストに追加</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
