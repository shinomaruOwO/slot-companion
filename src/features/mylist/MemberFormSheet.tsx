import { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import {
  createMemberPreset,
  deleteMemberPreset,
  updateMemberPreset,
} from '../../db/repositories';
import type { MemberPreset } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';
import { FieldError, OptionalBadge, RequiredBadge } from '../../components/FormFieldMeta';

interface MemberFormSheetProps {
  open: boolean;
  editingMember: MemberPreset | null;
  existingMembers: MemberPreset[];
  onClose: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function MemberFormSheet({
  open,
  editingMember,
  existingMembers,
  onClose,
  onNotify,
}: MemberFormSheetProps) {
  const [memberName, setMemberName] = useState('');
  const [nameDirty, setNameDirty] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const [memberMemo, setMemberMemo] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    setNameDirty(false);
    setNameError(null);
    setSaving(false);
    if (editingMember) {
      setMemberName(editingMember.name);
      setMemberMemo(editingMember.memo);
    } else {
      setMemberName('');
      setMemberMemo('');
    }
  }, [open, editingMember]);

  const validateName = (value: string): string | null => {
    const trimmed = value.trim();
    if (!trimmed) return 'メンバー名を入力してください';
    const duplicated = existingMembers.some(
      (m) => m.name.trim() === trimmed && m.id !== editingMember?.id
    );
    if (duplicated) return '同じメンバー名がすでに登録されています';
    return null;
  };

  const handleSave = async () => {
    if (saving) return;
    const err = validateName(memberName);
    if (err) {
      setNameError(err);
      nameInputRef.current?.focus();
      return;
    }
    setNameError(null);
    setSaving(true);
    try {
      const trimmed = memberName.trim();
      if (editingMember) {
        await updateMemberPreset(editingMember.id, { name: trimmed, memo: memberMemo });
        onNotify('メンバーを更新しました');
      } else {
        await createMemberPreset({ name: trimmed, memo: memberMemo });
        onNotify('メンバーを追加しました');
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingMember) return;
    await deleteMemberPreset(editingMember.id);
    onNotify(`「${editingMember.name}」を削除しました`);
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editingMember ? 'メンバーを編集' : 'メンバーを追加'}
      subtitle="ノリ打ち精算で1タップ選択でき、メンバー別の相性分析に集計されます"
      footer={
        <div className="flex gap-2.5">
          {editingMember &&
            (confirmDelete ? (
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="h-12 shrink-0 rounded-[8px] bg-crimson px-4 text-[14px] font-semibold text-on-brass"
              >
                本当に削除
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="メンバーを削除"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-panel text-crimson active:bg-panel-raised"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            ))}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="h-12 flex-1 rounded-[8px] bg-brass text-[15px] font-semibold text-on-brass active:bg-brass-pressed disabled:opacity-60"
          >
            {saving ? '保存中…' : editingMember ? '変更を保存' : 'メンバーを保存'}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="member-name" className="flex items-center text-[13px] font-medium text-pewter">
            メンバー名
            <RequiredBadge />
          </label>
          <input
            ref={nameInputRef}
            id="member-name"
            type="text"
            value={memberName}
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? 'member-name-error' : undefined}
            onChange={(e) => {
              const next = e.target.value;
              setNameDirty(true);
              setMemberName(next);
              if (nameError && !validateName(next)) setNameError(null);
            }}
            onBlur={() => {
              if (!nameDirty) return;
              const err = validateName(memberName);
              if (err) setNameError(err);
            }}
            placeholder="例：たかし、Aくん"
            className={`mt-1.5 h-11 w-full rounded-[8px] border bg-obsidian px-3 text-[15px] text-chalk placeholder:text-pewter/50 focus:outline-none ${
              nameError ? 'border-crimson focus:border-crimson' : 'border-hairline focus:border-brass'
            }`}
          />
          <FieldError id="member-name-error" message={nameError} />
        </div>
        <div>
          <label htmlFor="member-memo" className="flex items-center text-[13px] font-medium text-pewter">
            メモ
            <OptionalBadge />
          </label>
          <textarea
            id="member-memo"
            rows={2}
            value={memberMemo}
            onChange={(e) => setMemberMemo(e.target.value)}
            placeholder="例：PayPay精算、よく行く店など"
            className="mt-1.5 w-full rounded-[8px] border border-hairline bg-obsidian px-3 py-2 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
          />
        </div>
      </div>
    </BottomSheet>
  );
}
