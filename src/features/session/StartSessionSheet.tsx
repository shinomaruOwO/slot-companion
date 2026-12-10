import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { db } from '../../db/database';
import { buildHallSnapshotFromPreset } from '../../db/normalize';
import { createHallPreset, createMachinePreset, startNewSession } from '../../db/repositories';
import type { SessionRecord } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';
import {
  ExchangeRateSelector,
  parseMedalInputText,
  type ExchangeRateDraft,
} from '../../components/ExchangeRateSelector';
import { buildMachineSuggestions, toDateKey } from './calculations';

interface StartSessionSheetProps {
  open: boolean;
  onClose: () => void;
  defaultDateKey?: string;
  initialHallId?: string | null;
  onStarted: (session: SessionRecord) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

const EMPTY_RATE_DRAFT: ExchangeRateDraft = {
  type: 'none',
  loanText: '',
  exchangeText: '',
};

export function StartSessionSheet({
  open,
  onClose,
  defaultDateKey,
  initialHallId,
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
  const [newHallRateDraft, setNewHallRateDraft] = useState<ExchangeRateDraft>(EMPTY_RATE_DRAFT);
  const [newHallReplayMemo, setNewHallReplayMemo] = useState('');

  const [machineName, setMachineName] = useState('');
  const [creatingMachine, setCreatingMachine] = useState(false);
  const [newMachineName, setNewMachineName] = useState('');
  const [newMachineMemo, setNewMachineMemo] = useState('');
  const [saveUnregisteredMachine, setSaveUnregisteredMachine] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  // シートが開いたタイミングで直近店舗・当日店舗を自動選択
  const [wasOpen, setWasOpen] = useState(false);
  const targetDateKey = defaultDateKey ?? toDateKey(new Date());

  const defaultHallId = useMemo(() => {
    if (initialHallId && halls.some((h) => h.id === initialHallId)) {
      return initialHallId;
    }
    const completed = allSessions
      .filter((s) => s.status === 'completed' && s.hallId)
      .sort((a, b) => b.startedAt - a.startedAt);
    const sameDay = completed.find((s) => s.dateKey === targetDateKey);
    if (sameDay?.hallId && halls.some((h) => h.id === sameDay.hallId)) {
      return sameDay.hallId;
    }
    const latest = completed[0];
    if (latest?.hallId && halls.some((h) => h.id === latest.hallId)) {
      return latest.hallId;
    }
    return 'none';
  }, [initialHallId, allSessions, halls, targetDateKey]);

  if (open && !wasOpen) {
    setWasOpen(true);
    setSelectedHallId(defaultHallId);
    setCreatingHall(false);
    setCreatingMachine(false);
    setMachineName('');
    setNewMachineName('');
    setNewMachineMemo('');
    setSaveUnregisteredMachine(false);
  } else if (!open && wasOpen) {
    setWasOpen(false);
  }

  const suggestions = useMemo(
    () => buildMachineSuggestions(allSessions, machines),
    [allSessions, machines]
  );
  const filteredSuggestions = useMemo(() => {
    const q = machineName.trim().toLowerCase();
    if (!q) return suggestions.slice(0, 14);
    return suggestions.filter((s) => s.toLowerCase().includes(q)).slice(0, 14);
  }, [suggestions, machineName]);

  const presetNameSet = useMemo(
    () => new Set(machines.map((m) => m.name.trim().toLowerCase())),
    [machines]
  );
  const isUnregisteredMachine =
    machineName.trim().length > 0 && !presetNameSet.has(machineName.trim().toLowerCase());

  const selectedHall = useMemo(
    () => halls.find((h) => h.id === selectedHallId) ?? null,
    [halls, selectedHallId]
  );

  const handleQuickCreateHall = async () => {
    if (!newHallName.trim()) {
      onNotify('店舗名を入力してください', 'error');
      return;
    }
    const loanMedals = parseMedalInputText(newHallRateDraft.loanText);
    const exchangeMedals =
      newHallRateDraft.type === 'equal'
        ? loanMedals
        : parseMedalInputText(newHallRateDraft.exchangeText);
    const created = await createHallPreset({
      name: newHallName,
      exchangeRateType: newHallRateDraft.type,
      loanMedals,
      exchangeMedals,
      replayMemo: newHallReplayMemo,
    });
    setSelectedHallId(created.id);
    setCreatingHall(false);
    setNewHallName('');
    setNewHallRateDraft(EMPTY_RATE_DRAFT);
    setNewHallReplayMemo('');
    onNotify(`「${created.name}」をプリセットに追加しました`);
  };

  const handleQuickCreateMachine = async () => {
    const trimmed = newMachineName.trim();
    if (!trimmed) {
      onNotify('機種名を入力してください', 'error');
      return;
    }
    if (presetNameSet.has(trimmed.toLowerCase())) {
      setMachineName(trimmed);
      setCreatingMachine(false);
      onNotify(`「${trimmed}」は登録済みのため選択しました`);
      return;
    }
    const created = await createMachinePreset({
      name: trimmed,
      memo: newMachineMemo,
      counterDefs: [],
    });
    setMachineName(created.name);
    setCreatingMachine(false);
    setNewMachineName('');
    setNewMachineMemo('');
    onNotify(`「${created.name}」を機種プリセットに追加しました`);
  };

  const handleStart = async () => {
    const trimmedMachine = machineName.trim();
    if (!trimmedMachine) {
      onNotify('機種名を入力してください', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (saveUnregisteredMachine && isUnregisteredMachine) {
        await createMachinePreset({
          name: trimmedMachine,
          memo: '',
          counterDefs: [],
        });
      }

      const hallSnapshot = selectedHall
        ? buildHallSnapshotFromPreset(selectedHall)
        : {
            name: '店舗未設定',
            exchangeRateType: 'none' as const,
            loanMedals: null,
            exchangeMedals: null,
            exchangeRateLabel: '',
            replayMemo: '',
          };

      const session = await startNewSession({
        hallId: selectedHall?.id ?? null,
        hallSnapshot,
        machineName: trimmedMachine,
        playStyle: 'solo',
        dateKey: targetDateKey,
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
      subtitle="各台ごとに記録・ノリ打ちは解散時に日単位でまとめて精算できます"
      footer={
        <button
          type="button"
          disabled={submitting}
          onClick={handleStart}
          className="tactile-brass h-13 w-full rounded-[10px] bg-brass text-[16px] font-bold text-on-brass active:bg-brass-pressed"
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
                    <p
                      className={
                        selectedHall.exchangeRateLabel ? 'mt-1 text-pewter' : 'text-pewter'
                      }
                    >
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
                placeholder="店舗名（例：アイランド秋葉原店）"
                className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
              <ExchangeRateSelector
                compact
                value={newHallRateDraft}
                onChange={setNewHallRateDraft}
              />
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

        {/* 機種名 ＋ その場でプリセット登録 */}
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="start-machine" className="text-[13px] font-medium text-pewter">
              機種名
            </label>
            <button
              type="button"
              onClick={() => {
                setCreatingMachine((v) => {
                  const next = !v;
                  if (next && !newMachineName && machineName.trim()) {
                    setNewMachineName(machineName.trim());
                  }
                  return next;
                });
              }}
              className="flex items-center gap-1 text-[12px] font-medium text-brass"
            >
              <Plus className="h-3.5 w-3.5" />
              {creatingMachine ? '候補から選ぶ' : '新規機種を登録'}
            </button>
          </div>

          {!creatingMachine ? (
            <>
              <input
                id="start-machine"
                type="text"
                value={machineName}
                onChange={(e) => setMachineName(e.target.value)}
                placeholder="下の候補から選ぶか、機種名を入力"
                className="mt-1.5 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[15px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />

              {isUnregisteredMachine && (
                <label className="mt-2 flex items-center gap-2 rounded-[6px] border border-brass/30 bg-brass/10 px-3 py-2 text-[12px] text-chalk">
                  <input
                    type="checkbox"
                    checked={saveUnregisteredMachine}
                    onChange={(e) => setSaveUnregisteredMachine(e.target.checked)}
                    className="h-4 w-4 accent-[var(--color-brass)]"
                  />
                  <span>「{machineName.trim()}」を機種プリセットにも保存する</span>
                </label>
              )}

              {filteredSuggestions.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {filteredSuggestions.map((name) => {
                    const selected = machineName.trim() === name;
                    const isPreset = presetNameSet.has(name.trim().toLowerCase());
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
                        {isPreset && <span className="mr-1 text-brass">★</span>}
                        {name}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="mt-2 space-y-2.5 rounded-[8px] border border-hairline bg-obsidian p-3">
              <input
                type="text"
                value={newMachineName}
                onChange={(e) => setNewMachineName(e.target.value)}
                placeholder="機種名（例：スマスロ リコリス・リコイル）"
                className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
              <textarea
                rows={2}
                value={newMachineMemo}
                onChange={(e) => setNewMachineMemo(e.target.value)}
                placeholder="機種メモ（任意：天井G数・リセット恩恵・判別ポイントなど）"
                className="w-full rounded-[6px] border border-hairline bg-panel px-3 py-2 text-[13px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
              <p className="text-[11px] text-pewter">
                ※小役カウンター項目は実戦中の「設定判別」タブやプリセット画面からいつでも追加できます。
              </p>
              <button
                type="button"
                onClick={handleQuickCreateMachine}
                className="h-10 w-full rounded-[6px] border border-brass/50 bg-brass/15 text-[13px] font-semibold text-brass"
              >
                この機種をプリセット保存して選択
              </button>
            </div>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
