import { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import {
  createHallPreset,
  deleteHallPreset,
  updateHallPreset,
} from '../../db/repositories';
import { normalizeExchangeRateFields } from '../../db/normalize';
import type { HallPreset } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';
import { FieldError, OptionalBadge, RequiredBadge } from '../../components/FormFieldMeta';
import {
  ExchangeRateSelector,
  parseMedalInputText,
  type ExchangeRateDraft,
} from '../../components/ExchangeRateSelector';

const EMPTY_RATE_DRAFT: ExchangeRateDraft = {
  type: 'none',
  loanText: '',
  exchangeText: '',
};

interface HallFormSheetProps {
  open: boolean;
  editingHall: HallPreset | null;
  onClose: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function HallFormSheet({ open, editingHall, onClose, onNotify }: HallFormSheetProps) {
  const [hallName, setHallName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const [rateDraft, setRateDraft] = useState<ExchangeRateDraft>(EMPTY_RATE_DRAFT);
  const [replayMemo, setReplayMemo] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    setNameError(null);
    if (editingHall) {
      const normalizedRate = normalizeExchangeRateFields(editingHall);
      setHallName(editingHall.name);
      setRateDraft({
        type: normalizedRate.exchangeRateType,
        loanText: normalizedRate.loanMedals !== null ? String(normalizedRate.loanMedals) : '',
        exchangeText:
          normalizedRate.exchangeRateType === 'non_equal' && normalizedRate.exchangeMedals !== null
            ? String(normalizedRate.exchangeMedals)
            : '',
      });
      setReplayMemo(editingHall.replayMemo);
    } else {
      setHallName('');
      setRateDraft(EMPTY_RATE_DRAFT);
      setReplayMemo('');
    }
  }, [open, editingHall]);

  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (saving) return;
    if (!hallName.trim()) {
      setNameError('店舗名を入力してください');
      nameInputRef.current?.focus();
      return;
    }
    setNameError(null);
    setSaving(true);
    try {
      const loanMedals = parseMedalInputText(rateDraft.loanText);
      const exchangeMedals =
        rateDraft.type === 'equal' ? loanMedals : parseMedalInputText(rateDraft.exchangeText);

      if (editingHall) {
        await updateHallPreset(editingHall.id, {
          name: hallName,
          exchangeRateType: rateDraft.type,
          loanMedals,
          exchangeMedals,
          replayMemo,
        });
        onNotify('店舗を更新しました');
      } else {
        await createHallPreset({
          name: hallName,
          exchangeRateType: rateDraft.type,
          loanMedals,
          exchangeMedals,
          replayMemo,
        });
        onNotify('マイリストに店舗を追加しました');
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingHall) return;
    await deleteHallPreset(editingHall.id);
    onNotify(`「${editingHall.name}」を削除しました`);
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editingHall ? '店舗を編集' : '店舗を追加'}
      footer={
        <div className="flex gap-2.5">
          {editingHall &&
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
                aria-label="店舗を削除"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-panel text-crimson active:bg-panel-raised"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            ))}
          <button
            type="button"
            onClick={() => void handleSave()}
            className="h-12 flex-1 rounded-[8px] bg-brass text-[15px] font-semibold text-on-brass active:bg-brass-pressed"
          >
            {editingHall ? '変更を保存' : '店舗を保存'}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="hall-name" className="flex items-center text-[13px] font-medium text-pewter">
            店舗名
            <RequiredBadge />
          </label>
          <input
            ref={nameInputRef}
            id="hall-name"
            type="text"
            value={hallName}
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? 'hall-name-error' : undefined}
            onChange={(e) => {
              setHallName(e.target.value);
              if (nameError && e.target.value.trim()) setNameError(null);
            }}
            onBlur={() => {
              if (!hallName.trim()) setNameError('店舗名を入力してください');
            }}
            placeholder="例：アイランド秋葉原店"
            className={`mt-1.5 h-11 w-full rounded-[8px] border bg-obsidian px-3 text-[15px] text-chalk placeholder:text-pewter/50 focus:outline-none ${
              nameError ? 'border-crimson focus:border-crimson' : 'border-hairline focus:border-brass'
            }`}
          />
          <FieldError id="hall-name-error" message={nameError} />
        </div>

        <div>
          <span className="mb-1.5 flex items-center text-[13px] font-medium text-pewter">
            交換率
            <OptionalBadge />
          </span>
          <ExchangeRateSelector value={rateDraft} onChange={setRateDraft} />
        </div>

        <div>
          <label htmlFor="hall-replay" className="flex items-center text-[13px] font-medium text-pewter">
            再プレイ・店舗メモ
            <OptionalBadge />
          </label>
          <textarea
            id="hall-replay"
            rows={3}
            value={replayMemo}
            onChange={(e) => setReplayMemo(e.target.value)}
            placeholder="例：貯メダル上限460枚/日、特定日メモなど"
            className="mt-1.5 w-full rounded-[8px] border border-hairline bg-obsidian px-3 py-2.5 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
          />
        </div>
      </div>
    </BottomSheet>
  );
}
