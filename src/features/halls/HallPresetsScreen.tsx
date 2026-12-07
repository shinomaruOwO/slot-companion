import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { db } from '../../db/database';
import {
  createHallPreset,
  deleteHallPreset,
  updateHallPreset,
} from '../../db/repositories';
import type { ExchangeRateType, HallPreset } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';

interface HallPresetsScreenProps {
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

const RATE_OPTIONS: { value: ExchangeRateType; label: string }[] = [
  { value: 'equal', label: '等価' },
  { value: '5.6', label: '5.6枚' },
  { value: 'custom', label: '自由入力' },
];

export function HallPresetsScreen({ onNotify }: HallPresetsScreenProps) {
  const halls = useLiveQuery(() => db.halls.orderBy('updatedAt').reverse().toArray(), []) ?? [];

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<HallPreset | null>(null);
  const [name, setName] = useState('');
  const [rateType, setRateType] = useState<ExchangeRateType>('5.6');
  const [customRate, setCustomRate] = useState('');
  const [replayMemo, setReplayMemo] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setRateType('5.6');
    setCustomRate('');
    setReplayMemo('');
    setConfirmDeleteId(null);
    setSheetOpen(true);
  };

  const openEdit = (hall: HallPreset) => {
    setEditing(hall);
    setName(hall.name);
    setRateType(hall.exchangeRateType);
    setCustomRate(hall.exchangeRateType === 'custom' ? hall.exchangeRateLabel : '');
    setReplayMemo(hall.replayMemo);
    setConfirmDeleteId(null);
    setSheetOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      onNotify('店舗名を入力してください', 'error');
      return;
    }
    if (rateType === 'custom' && !customRate.trim()) {
      onNotify('交換率を入力してください', 'error');
      return;
    }

    if (editing) {
      await updateHallPreset(editing.id, {
        name,
        exchangeRateType: rateType,
        customExchangeRate: customRate,
        replayMemo,
      });
      onNotify('店舗プリセットを更新しました');
    } else {
      await createHallPreset({
        name,
        exchangeRateType: rateType,
        customExchangeRate: customRate,
        replayMemo,
      });
      onNotify('店舗プリセットを追加しました');
    }
    setSheetOpen(false);
  };

  const handleDelete = async (hall: HallPreset) => {
    await deleteHallPreset(hall.id);
    setConfirmDeleteId(null);
    setSheetOpen(false);
    onNotify(`「${hall.name}」を削除しました`);
  };

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-hairline px-4 py-3.5">
        <div>
          <h1 className="text-[18px] font-semibold tracking-tight text-chalk">店舗プリセット</h1>
          <p className="mt-0.5 text-[12px] text-pewter">
            よく行く店舗の交換率と再プレイ条件を保存
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="flex h-10 items-center gap-1.5 rounded-[8px] bg-brass px-3.5 text-[13px] font-semibold text-obsidian active:bg-brass-pressed"
        >
          <Plus className="h-4 w-4" />
          店舗を追加
        </button>
      </header>

      <div className="flex-1 overflow-y-auto pb-28">
        {halls.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <p className="text-[14px] text-chalk">登録済みの店舗はまだありません</p>
            <p className="mt-1.5 text-[12px] text-pewter">
              店舗を登録しておくと、実戦開始時に交換率や再プレイ上限をすぐ確認できます。
            </p>
            <button
              type="button"
              onClick={openCreate}
              className="mt-5 h-11 rounded-[8px] border border-hairline bg-panel px-5 text-[14px] font-medium text-chalk active:bg-panel-raised"
            >
              最初の店舗を登録
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-hairline border-b border-hairline">
            {halls.map((hall) => (
              <li key={hall.id} className="bg-obsidian">
                <button
                  type="button"
                  onClick={() => openEdit(hall)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left active:bg-panel"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[15px] font-medium text-chalk">
                        {hall.name}
                      </span>
                      <span className="shrink-0 rounded-[4px] border border-hairline bg-panel px-2 py-0.5 text-[11px] font-medium text-brass">
                        {hall.exchangeRateLabel}
                      </span>
                    </div>
                    {hall.replayMemo ? (
                      <p className="mt-1 truncate text-[12px] text-pewter">{hall.replayMemo}</p>
                    ) : (
                      <p className="mt-1 text-[12px] text-pewter/50">再プレイメモなし</p>
                    )}
                  </div>
                  <Pencil className="h-4 w-4 shrink-0 text-pewter" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editing ? '店舗プリセットを編集' : '店舗プリセットを追加'}
        footer={
          <div className="flex gap-2.5">
            {editing && (
              confirmDeleteId === editing.id ? (
                <button
                  type="button"
                  onClick={() => handleDelete(editing)}
                  className="h-12 shrink-0 rounded-[8px] bg-crimson px-4 text-[14px] font-semibold text-obsidian"
                >
                  本当に削除
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(editing.id)}
                  aria-label="店舗を削除"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-panel text-crimson active:bg-panel-raised"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )
            )}
            <button
              type="button"
              onClick={handleSave}
              className="h-12 flex-1 rounded-[8px] bg-brass text-[15px] font-semibold text-obsidian active:bg-brass-pressed"
            >
              {editing ? '変更を保存' : '店舗を保存'}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="hall-name" className="block text-[13px] font-medium text-pewter">
              店舗名
            </label>
            <input
              id="hall-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例：駅前マイホ"
              className="mt-1.5 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[15px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-[13px] font-medium text-pewter">交換率</span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {RATE_OPTIONS.map((opt) => {
                const selected = rateType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setRateType(opt.value)}
                    className={`h-11 rounded-[8px] border text-[14px] font-medium ${
                      selected
                        ? 'border-brass bg-brass/15 text-brass'
                        : 'border-hairline bg-obsidian text-pewter active:bg-panel-raised'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {rateType === 'custom' && (
              <input
                type="text"
                value={customRate}
                onChange={(e) => setCustomRate(e.target.value)}
                placeholder="例：5.2枚、6枚現金など"
                className="mt-2 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[15px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
            )}
          </div>

          <div>
            <label htmlFor="hall-replay" className="block text-[13px] font-medium text-pewter">
              再プレイメモ（任意）
            </label>
            <textarea
              id="hall-replay"
              rows={3}
              value={replayMemo}
              onChange={(e) => setReplayMemo(e.target.value)}
              placeholder="例：貯メダル上限460枚/日、端数景品はチョコ"
              className="mt-1.5 w-full rounded-[8px] border border-hairline bg-obsidian px-3 py-2.5 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
            />
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
