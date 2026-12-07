import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, User, Users } from 'lucide-react';
import { db } from '../../db/database';
import { createHallPreset, startNewSession } from '../../db/repositories';
import type { ExchangeRateType, PlayStyle, SessionRecord } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';
import { buildMachineSuggestions } from './calculations';

interface StartSessionSheetProps {
  open: boolean;
  onClose: () => void;
  defaultDateKey?: string;
  onStarted: (session: SessionRecord) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

const RATE_OPTIONS: { value: ExchangeRateType; label: string }[] = [
  { value: 'none', label: '未設定' },
  { value: 'equal', label: '等価' },
  { value: '5.6', label: '5.6枚' },
  { value: 'custom', label: '自由入力' },
];

export function StartSessionSheet({
  open,
  onClose,
  defaultDateKey,
  onStarted,
  onNotify,
}: StartSessionSheetProps) {
  const halls = useLiveQuery(() => db.halls.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const machines =
    useLiveQuery(() => db.machines.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const allSessions = useLiveQuery(() => db.sessions.toArray(), []) ?? [];

  const [selectedHallId, setSelectedHallId] = useState<string>('none');
  const [creatingHall, setCreatingHall] = useState(false);
  const [newHallName, setNewHallName] = useState('');
  const [newHallRateType, setNewHallRateType] = useState<ExchangeRateType>('none');
  const [newHallCustomRate, setNewHallCustomRate] = useState('');
  const [newHallReplayMemo, setNewHallReplayMemo] = useState('');

  const [machineName, setMachineName] = useState('');
  const [playStyle, setPlayStyle] = useState<PlayStyle>('solo');
  const [submitting, setSubmitting] = useState(false);

  const suggestions = useMemo(
    () => buildMachineSuggestions(allSessions, machines),
    [allSessions, machines]
  );
  const filteredSuggestions = useMemo(() => {
    const q = machineName.trim().toLowerCase();
    if (!q) return suggestions.slice(0, 12);
    return suggestions.filter((s) => s.toLowerCase().includes(q)).slice(0, 12);
  }, [suggestions, machineName]);

  const selectedHall = useMemo(
    () => halls.find((h) => h.id === selectedHallId) ?? null,
    [halls, selectedHallId]
  );

  const handleQuickCreateHall = async () => {
    if (!newHallName.trim()) {
      onNotify('店舗名を入力してください', 'error');
      return;
    }
    if (newHallRateType === 'custom' && !newHallCustomRate.trim()) {
      onNotify('交換率を入力してください', 'error');
      return;
    }
    const created = await createHallPreset({
      name: newHallName,
      exchangeRateType: newHallRateType,
      customExchangeRate: newHallCustomRate,
      replayMemo: newHallReplayMemo,
    });
    setSelectedHallId(created.id);
    setCreatingHall(false);
    setNewHallName('');
    setNewHallCustomRate('');
    setNewHallReplayMemo('');
    onNotify(`「${created.name}」をプリセットに追加しました`);
  };

  const handleStart = async () => {
    const trimmedMachine = machineName.trim();
    if (!trimmedMachine) {
      onNotify('機種名を入力してください', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const hallSnapshot = selectedHall
        ? {
            name: selectedHall.name,
            exchangeRateLabel: selectedHall.exchangeRateLabel,
            replayMemo: selectedHall.replayMemo,
          }
        : {
            name: '店舗未設定',
            exchangeRateLabel: '',
            replayMemo: '',
          };

      const session = await startNewSession({
        hallId: selectedHall?.id ?? null,
        hallSnapshot,
        machineName: trimmedMachine,
        playStyle,
        dateKey: defaultDateKey,
      });
      setMachineName('');
      onStarted(session);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="実戦を開始"
      subtitle="現金ベースで記録・ブラウザを閉じても自動保存されます"
      footer={
        <button
          type="button"
          disabled={submitting}
          onClick={handleStart}
          className="tactile-brass h-13 w-full rounded-[10px] bg-brass text-[16px] font-bold text-obsidian active:bg-brass-pressed"
        >
          {submitting ? '開始中…' : 'この内容で実戦を開始'}
        </button>
      }
    >
      <div className="space-y-5">
        {/* 店舗選択 */}
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="start-hall" className="text-[13px] font-medium text-pewter">
              店舗
            </label>
            <button
              type="button"
              onClick={() => setCreatingHall((v) => !v)}
              className="flex items-center gap-1 text-[12px] font-medium text-brass"
            >
              <Plus className="h-3.5 w-3.5" />
              {creatingHall ? '一覧から選ぶ' : '新規店舗を登録'}
            </button>
          </div>

          {!creatingHall ? (
            <>
              <select
                id="start-hall"
                value={selectedHallId}
                onChange={(e) => setSelectedHallId(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[15px] text-chalk focus:border-brass focus:outline-none"
              >
                <option value="none">店舗を指定しない</option>
                {halls.map((hall) => (
                  <option key={hall.id} value={hall.id}>
                    {hall.exchangeRateLabel
                      ? `${hall.name}（${hall.exchangeRateLabel}）`
                      : hall.name}
                  </option>
                ))}
              </select>

              {selectedHall && (selectedHall.exchangeRateLabel || selectedHall.replayMemo) && (
                <div className="mt-2 rounded-[6px] border border-hairline bg-obsidian px-3 py-2 text-[12px]">
                  {selectedHall.exchangeRateLabel && (
                    <div className="flex items-center gap-2">
                      <span className="text-pewter">交換率</span>
                      <span className="font-medium text-brass">
                        {selectedHall.exchangeRateLabel}
                      </span>
                    </div>
                  )}
                  {selectedHall.replayMemo && (
                    <p className={selectedHall.exchangeRateLabel ? 'mt-1 text-pewter' : 'text-pewter'}>
                      {selectedHall.replayMemo}
                    </p>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="mt-2 space-y-2.5 rounded-[8px] border border-hairline bg-obsidian p-3">
              <input
                type="text"
                value={newHallName}
                onChange={(e) => setNewHallName(e.target.value)}
                placeholder="店舗名（例：アイランド秋葉原）"
                className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
              <div className="grid grid-cols-4 gap-1.5">
                {RATE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setNewHallRateType(opt.value)}
                    className={`h-9 rounded-[6px] border text-[12px] font-medium ${
                      newHallRateType === opt.value
                        ? 'border-brass bg-brass/15 text-brass'
                        : 'border-hairline bg-panel text-pewter'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {newHallRateType === 'custom' && (
                <input
                  type="text"
                  value={newHallCustomRate}
                  onChange={(e) => setNewHallCustomRate(e.target.value)}
                  placeholder="交換率（例：5.2枚）"
                  className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                />
              )}
              <input
                type="text"
                value={newHallReplayMemo}
                onChange={(e) => setNewHallReplayMemo(e.target.value)}
                placeholder="再プレイメモ（例：上限500枚/日）"
                className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
              <button
                type="button"
                onClick={handleQuickCreateHall}
                className="h-10 w-full rounded-[6px] border border-brass/50 bg-brass/15 text-[13px] font-semibold text-brass"
              >
                この店舗をプリセット保存して選択
              </button>
            </div>
          )}
        </div>

        {/* 機種名 */}
        <div>
          <label htmlFor="start-machine" className="block text-[13px] font-medium text-pewter">
            機種名
          </label>
          <input
            id="start-machine"
            type="text"
            value={machineName}
            onChange={(e) => setMachineName(e.target.value)}
            placeholder="下の候補から選ぶか、機種名を入力"
            className="mt-1.5 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[15px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
          />
          {filteredSuggestions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {filteredSuggestions.map((name) => {
                const selected = machineName.trim() === name;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setMachineName(name)}
                    className={`rounded-[6px] border px-2.5 py-1.5 text-[12px] ${
                      selected
                        ? 'border-brass bg-brass/15 font-medium text-brass'
                        : 'border-hairline bg-obsidian text-chalk active:border-brass active:text-brass'
                    }`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 稼働スタイル */}
        <div>
          <span className="block text-[13px] font-medium text-pewter">稼働スタイル</span>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPlayStyle('solo')}
              className={`flex h-12 items-center justify-center gap-2 rounded-[8px] border text-[14px] font-semibold ${
                playStyle === 'solo'
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-obsidian text-pewter'
              }`}
            >
              <User className="h-4 w-4" />
              ピン（1人）
            </button>
            <button
              type="button"
              onClick={() => setPlayStyle('group')}
              className={`flex h-12 items-center justify-center gap-2 rounded-[8px] border text-[14px] font-semibold ${
                playStyle === 'group'
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-obsidian text-pewter'
              }`}
            >
              <Users className="h-4 w-4" />
              ノリ打ち
            </button>
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
