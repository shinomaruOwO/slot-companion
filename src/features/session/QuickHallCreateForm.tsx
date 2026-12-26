import { useState } from 'react';
import { createHallPreset } from '../../db/repositories';
import type { HallPreset } from '../../db/types';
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

interface QuickHallCreateFormProps {
  onCreated: (hall: HallPreset) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

/**
 * 実戦入力シート内から店舗を素早く追加する共通インラインフォーム
 */
export function QuickHallCreateForm({ onCreated, onNotify }: QuickHallCreateFormProps) {
  const [name, setName] = useState('');
  const [rateDraft, setRateDraft] = useState<ExchangeRateDraft>(EMPTY_RATE_DRAFT);
  const [replayMemo, setReplayMemo] = useState('');
  const [saving, setSaving] = useState(false);

  const handleCreate = async () => {
    if (!name.trim()) {
      onNotify('店舗名を入力してください', 'error');
      return;
    }
    setSaving(true);
    try {
      const loanMedals = parseMedalInputText(rateDraft.loanText);
      const exchangeMedals =
        rateDraft.type === 'equal' ? loanMedals : parseMedalInputText(rateDraft.exchangeText);
      const created = await createHallPreset({
        name,
        exchangeRateType: rateDraft.type,
        loanMedals,
        exchangeMedals,
        replayMemo,
      });
      setName('');
      setRateDraft(EMPTY_RATE_DRAFT);
      setReplayMemo('');
      onCreated(created);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-1.5 space-y-2 rounded-[8px] border border-hairline bg-obsidian p-3">
      <input
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="店舗名（例：アイランド秋葉原店）"
        className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk"
      />
      <ExchangeRateSelector compact value={rateDraft} onChange={setRateDraft} />
      <input
        type="text"
        value={replayMemo}
        onChange={(e) => setReplayMemo(e.target.value)}
        placeholder="再プレイメモ（任意）"
        className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk"
      />
      <button
        type="button"
        disabled={saving}
        onClick={() => void handleCreate()}
        className="h-10 w-full rounded-[6px] border border-brass/50 bg-brass/15 text-[13px] font-semibold text-brass disabled:opacity-50"
      >
        この店舗を保存して選択
      </button>
    </div>
  );
}
