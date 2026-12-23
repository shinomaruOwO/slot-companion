import { useEffect, useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  createHallPreset,
  deleteHallPreset,
  updateHallPreset,
} from '../../db/repositories';
import { normalizeExchangeRateFields } from '../../db/normalize';
import type { HallPreset, HallSpecialDayRule } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';
import { FieldError, OptionalBadge, RequiredBadge } from '../../components/FormFieldMeta';
import {
  ExchangeRateSelector,
  parseMedalInputText,
  type ExchangeRateDraft,
} from '../../components/ExchangeRateSelector';
import {
  formatSpecialDayRuleLabel,
  serializeSpecialDayRuleKey,
} from './hallEvents';

const DIGIT_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0] as const;
const WEEKDAY_OPTIONS = [
  { weekday: 0, label: '日' },
  { weekday: 1, label: '月' },
  { weekday: 2, label: '火' },
  { weekday: 3, label: '水' },
  { weekday: 4, label: '木' },
  { weekday: 5, label: '金' },
  { weekday: 6, label: '土' },
] as const;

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
  const [storedMedalsText, setStoredMedalsText] = useState('');
  const [specialDayRules, setSpecialDayRules] = useState<HallSpecialDayRule[]>([]);
  const [monthDayInput, setMonthDayInput] = useState('');
  const [tendencyMemo, setTendencyMemo] = useState('');
  const [replayMemo, setReplayMemo] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    setNameError(null);
    setMonthDayInput('');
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
      setStoredMedalsText(
        editingHall.storedMedals !== undefined && editingHall.storedMedals > 0
          ? String(editingHall.storedMedals)
          : ''
      );
      setSpecialDayRules(editingHall.specialDayRules ? [...editingHall.specialDayRules] : []);
      setTendencyMemo(editingHall.tendencyMemo ?? '');
      setReplayMemo(editingHall.replayMemo);
    } else {
      setHallName('');
      setRateDraft(EMPTY_RATE_DRAFT);
      setStoredMedalsText('');
      setSpecialDayRules([]);
      setTendencyMemo('');
      setReplayMemo('');
    }
  }, [open, editingHall]);

  const toggleRule = (rule: HallSpecialDayRule) => {
    const key = serializeSpecialDayRuleKey(rule);
    setSpecialDayRules((prev) => {
      const exists = prev.some((r) => serializeSpecialDayRuleKey(r) === key);
      return exists
        ? prev.filter((r) => serializeSpecialDayRuleKey(r) !== key)
        : [...prev, rule];
    });
  };

  const handleAddMonthDay = () => {
    const parsed = Number.parseInt(monthDayInput.replace(/[^\d]/g, ''), 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 31) {
      onNotify('1〜31の日付を入力してください', 'error');
      return;
    }
    const rule: HallSpecialDayRule = { type: 'month_day', day: parsed };
    const key = serializeSpecialDayRuleKey(rule);
    setSpecialDayRules((prev) =>
      prev.some((r) => serializeSpecialDayRuleKey(r) === key) ? prev : [...prev, rule]
    );
    setMonthDayInput('');
  };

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
      const storedDigits = storedMedalsText.replace(/[^\d]/g, '');
      const storedMedals = storedDigits ? Number.parseInt(storedDigits, 10) || 0 : 0;

      if (editingHall) {
        await updateHallPreset(editingHall.id, {
          name: hallName,
          exchangeRateType: rateDraft.type,
          loanMedals,
          exchangeMedals,
          replayMemo,
          storedMedals,
          specialDayRules,
          tendencyMemo,
        });
        onNotify('店舗を更新しました');
      } else {
        await createHallPreset({
          name: hallName,
          exchangeRateType: rateDraft.type,
          loanMedals,
          exchangeMedals,
          replayMemo,
          storedMedals,
          specialDayRules,
          tendencyMemo,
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
          <label htmlFor="hall-stored-medals" className="flex items-center text-[13px] font-medium text-pewter">
            現在の貯メダル残高（枚）
            <OptionalBadge />
          </label>
          <input
            id="hall-stored-medals"
            type="number"
            inputMode="numeric"
            value={storedMedalsText}
            onChange={(e) => setStoredMedalsText(e.target.value)}
            placeholder="例：1500（実戦終了時に自動更新）"
            className="mt-1.5 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[16px] font-semibold text-chalk placeholder:font-sans placeholder:text-[13px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
          />
        </div>

        <div>
          <span className="flex items-center text-[13px] font-medium text-pewter">
            特定日（強い日）
            <OptionalBadge />
          </span>
          <div className="mt-1.5 space-y-2 rounded-[8px] border border-hairline bg-obsidian/70 p-2.5">
            <div className="grid grid-cols-5 gap-1">
              {DIGIT_OPTIONS.map((digit) => {
                const rule: HallSpecialDayRule = { type: 'digit', digit };
                const active = specialDayRules.some(
                  (r) => serializeSpecialDayRuleKey(r) === serializeSpecialDayRuleKey(rule)
                );
                return (
                  <button
                    key={digit}
                    type="button"
                    onClick={() => toggleRule(rule)}
                    className={`h-8 rounded-[6px] border font-num text-[11.5px] font-semibold transition-colors ${
                      active
                        ? 'border-brass bg-brass/20 text-brass'
                        : 'border-hairline bg-panel text-pewter active:text-chalk'
                    }`}
                  >
                    {digit}の日
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => toggleRule({ type: 'zorome' })}
                className={`h-8 rounded-[6px] border px-2.5 text-[11.5px] font-semibold transition-colors ${
                  specialDayRules.some((r) => r.type === 'zorome')
                    ? 'border-brass bg-brass/20 text-brass'
                    : 'border-hairline bg-panel text-pewter active:text-chalk'
                }`}
              >
                ゾロ目
              </button>
              {WEEKDAY_OPTIONS.map((w) => {
                const rule: HallSpecialDayRule = { type: 'weekday', weekday: w.weekday };
                const active = specialDayRules.some(
                  (r) => serializeSpecialDayRuleKey(r) === serializeSpecialDayRuleKey(rule)
                );
                return (
                  <button
                    key={w.weekday}
                    type="button"
                    onClick={() => toggleRule(rule)}
                    className={`h-8 min-w-[32px] flex-1 rounded-[6px] border text-[11.5px] font-semibold transition-colors ${
                      active
                        ? 'border-brass bg-brass/20 text-brass'
                        : 'border-hairline bg-panel text-pewter active:text-chalk'
                    }`}
                  >
                    {w.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 border-t border-hairline/70 pt-2">
              <span className="shrink-0 text-[11.5px] font-medium text-pewter">毎月</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={31}
                value={monthDayInput}
                onChange={(e) => setMonthDayInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddMonthDay();
                  }
                }}
                placeholder="20"
                aria-label="毎月の特定日（1〜31）"
                className="h-8 w-16 rounded-[6px] border border-hairline bg-panel px-2 text-center font-num text-[13px] font-semibold text-chalk placeholder:text-pewter/45 focus:border-brass focus:outline-none"
              />
              <span className="shrink-0 text-[11.5px] font-medium text-pewter">日</span>
              <button
                type="button"
                onClick={handleAddMonthDay}
                className="h-8 rounded-[6px] border border-brass/45 bg-brass/12 px-2.5 text-[11.5px] font-semibold text-brass active:bg-brass/22"
              >
                追加
              </button>
            </div>

            {specialDayRules.length > 0 && (
              <div className="flex flex-wrap gap-1 border-t border-hairline/70 pt-2">
                {specialDayRules.map((rule) => (
                  <button
                    key={serializeSpecialDayRuleKey(rule)}
                    type="button"
                    onClick={() => toggleRule(rule)}
                    aria-label={`${formatSpecialDayRuleLabel(rule)}を削除`}
                    className="inline-flex items-center gap-1 rounded-[4px] border border-brass/35 bg-brass/10 px-1.5 py-0.5 text-[10.5px] font-medium text-brass active:bg-brass/25"
                  >
                    <span>{formatSpecialDayRuleLabel(rule)}</span>
                    <X className="h-3 w-3 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="hall-tendency" className="flex items-center text-[13px] font-medium text-pewter">
            傾向・強い取材・狙い目機種
            <OptionalBadge />
          </label>
          <textarea
            id="hall-tendency"
            rows={3}
            value={tendencyMemo}
            onChange={(e) => setTendencyMemo(e.target.value)}
            placeholder="例：DMM取材が強い。5の付く日はジャグラー・スマスロ北斗が厚め。"
            className="mt-1.5 w-full rounded-[8px] border border-hairline bg-obsidian px-3 py-2.5 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
          />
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
