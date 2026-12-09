import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Calculator, Plus } from 'lucide-react';
import { db } from '../../db/database';
import {
  createCompletedSession,
  createHallPreset,
  createMachinePreset,
} from '../../db/repositories';
import type { ConfirmedSettingTag, EstimatedSetting, ExchangeRateType } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';
import { AmountText } from '../../components/AmountText';
import { SettingTagSelector } from '../../components/SettingTagSelector';
import {
  buildMachineSuggestions,
  convertMedalsToYen,
  formatYen,
  parseMedalsPerThousandYen,
} from './calculations';

interface ManualSessionSheetProps {
  open: boolean;
  defaultDateKey: string;
  onClose: () => void;
  onCreated: (dateKey: string, keepOpen: boolean) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

const RATE_OPTIONS: { value: ExchangeRateType; label: string }[] = [
  { value: 'none', label: '未設定' },
  { value: 'equal', label: '等価' },
  { value: '5.6', label: '5.6枚' },
  { value: 'custom', label: '自由入力' },
];

function parseNonNegativeInt(text: string): number {
  const digits = text.replace(/[^\d]/g, '');
  if (!digits) return 0;
  return Number.parseInt(digits, 10) || 0;
}

export function ManualSessionSheet({
  open,
  defaultDateKey,
  onClose,
  onCreated,
  onNotify,
}: ManualSessionSheetProps) {
  const halls = useLiveQuery(() => db.halls.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const machines =
    useLiveQuery(() => db.machines.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const allSessions = useLiveQuery(() => db.sessions.toArray(), []) ?? [];

  const [dateKey, setDateKey] = useState(defaultDateKey);
  const [selectedHallId, setSelectedHallId] = useState<string>('none');
  const [creatingHall, setCreatingHall] = useState(false);
  const [newHallName, setNewHallName] = useState('');
  const [newHallRateType, setNewHallRateType] = useState<ExchangeRateType>('none');
  const [newHallCustomRate, setNewHallCustomRate] = useState('');
  const [newHallReplayMemo, setNewHallReplayMemo] = useState('');

  const [machineName, setMachineName] = useState('');
  const [creatingMachine, setCreatingMachine] = useState(false);
  const [newMachineName, setNewMachineName] = useState('');
  const [newMachineMemo, setNewMachineMemo] = useState('');

  const [investmentText, setInvestmentText] = useState('');
  const [recoveryText, setRecoveryText] = useState('');
  const [confirmedSetting, setConfirmedSetting] = useState<ConfirmedSettingTag | null>(null);
  const [estimatedSetting, setEstimatedSetting] = useState<EstimatedSetting | null>(null);
  const [memo, setMemo] = useState('');

  const [showMedalCalc, setShowMedalCalc] = useState(false);
  const [medalsText, setMedalsText] = useState('');
  const [ratePer1000Text, setRatePer1000Text] = useState('50');
  const [roundUnit, setRoundUnit] = useState<500 | 100>(500);
  const [saving, setSaving] = useState(false);

  const defaultHallId = useMemo(() => {
    const completed = allSessions
      .filter((s) => s.status === 'completed' && s.hallId)
      .sort((a, b) => b.startedAt - a.startedAt);
    const sameDay = completed.find((s) => s.dateKey === defaultDateKey);
    if (sameDay?.hallId && halls.some((h) => h.id === sameDay.hallId)) {
      return sameDay.hallId;
    }
    const latest = completed[0];
    if (latest?.hallId && halls.some((h) => h.id === latest.hallId)) {
      return latest.hallId;
    }
    return 'none';
  }, [allSessions, halls, defaultDateKey]);

  const [wasOpen, setWasOpen] = useState(false);
  if (open && !wasOpen) {
    setWasOpen(true);
    setDateKey(defaultDateKey);
    setSelectedHallId(defaultHallId);
    setCreatingHall(false);
    setCreatingMachine(false);
    setMachineName('');
    setNewMachineName('');
    setNewMachineMemo('');
    setInvestmentText('');
    setRecoveryText('');
    setConfirmedSetting(null);
    setEstimatedSetting(null);
    setMemo('');
    setShowMedalCalc(false);
    setMedalsText('');
  } else if (!open && wasOpen) {
    setWasOpen(false);
  }

  const suggestions = useMemo(
    () => buildMachineSuggestions(allSessions, machines),
    [allSessions, machines]
  );
  const filteredSuggestions = useMemo(() => {
    const q = machineName.trim().toLowerCase();
    if (!q) return suggestions.slice(0, 12);
    return suggestions.filter((s) => s.toLowerCase().includes(q)).slice(0, 12);
  }, [suggestions, machineName]);

  const presetNameSet = useMemo(
    () => new Set(machines.map((m) => m.name.trim().toLowerCase())),
    [machines]
  );

  const selectedHall = useMemo(
    () => halls.find((h) => h.id === selectedHallId) ?? null,
    [halls, selectedHallId]
  );

  const myInvestment = parseNonNegativeInt(investmentText);
  const myRecovery = parseNonNegativeInt(recoveryText);
  const previewNetProfit = myRecovery - myInvestment;

  const convertedMedalYen = useMemo(() => {
    const medals = parseNonNegativeInt(medalsText);
    const rate = Number.parseFloat(ratePer1000Text) || 50;
    return convertMedalsToYen(medals, rate, roundUnit);
  }, [medalsText, ratePer1000Text, roundUnit]);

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

  const resetInputsForNext = () => {
    setMachineName('');
    setInvestmentText('');
    setRecoveryText('');
    setConfirmedSetting(null);
    setEstimatedSetting(null);
    setMemo('');
    setShowMedalCalc(false);
    setMedalsText('');
  };

  const handleSubmit = async (keepOpen: boolean) => {
    if (!dateKey) {
      onNotify('日付を選択してください', 'error');
      return;
    }
    if (!machineName.trim()) {
      onNotify('機種名を入力してください', 'error');
      return;
    }

    setSaving(true);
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

      await createCompletedSession({
        dateKey,
        hallId: selectedHall?.id ?? null,
        hallSnapshot,
        machineName,
        playStyle: 'solo',
        myInvestment,
        myRecovery,
        groupSettlement: null,
        netProfit: myRecovery - myInvestment,
        confirmedSetting,
        estimatedSetting,
        memo,
      });

      onNotify('実戦を記録しました');
      onCreated(dateKey, keepOpen);
      if (keepOpen) {
        resetInputsForNext();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="実戦を追加"
      subtitle="各台ごとに登録・ノリ打ちの日は当日リストからまとめて精算できます"
      footer={
        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between px-1">
            <span className="text-[12px] text-pewter">この台の収支</span>
            <AmountText amount={previewNetProfit} className="text-[24px] font-bold" />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSubmit(true)}
              className="h-12 flex-1 rounded-[10px] border border-hairline bg-panel text-[13px] font-semibold text-chalk active:bg-panel-raised"
            >
              保存して次へ
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSubmit(false)}
              className="tactile-brass h-12 flex-[1.4] rounded-[10px] bg-brass text-[15px] font-bold text-obsidian active:bg-brass-pressed"
            >
              {saving ? '保存中…' : '実戦を記録'}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* 日付 */}
        <div>
          <label htmlFor="manual-date" className="block text-[12px] text-pewter">
            稼働日
          </label>
          <input
            id="manual-date"
            type="date"
            value={dateKey}
            onChange={(e) => setDateKey(e.target.value)}
            className="mt-1 block h-11 w-full max-w-full min-w-0 appearance-none rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[15px] text-chalk focus:border-brass focus:outline-none"
          />
        </div>

        {/* 店舗 */}
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="manual-hall" className="text-[12px] text-pewter">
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
            <select
              id="manual-hall"
              value={selectedHallId}
              onChange={(e) => {
                setSelectedHallId(e.target.value);
                const found = halls.find((h) => h.id === e.target.value);
                if (found) {
                  const parsed = parseMedalsPerThousandYen(found.exchangeRateLabel);
                  if (parsed) setRatePer1000Text(String(parsed));
                }
              }}
              className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[15px] text-chalk focus:border-brass focus:outline-none"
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
          ) : (
            <div className="mt-1.5 space-y-2 rounded-[8px] border border-hairline bg-obsidian p-3">
              <input
                type="text"
                value={newHallName}
                onChange={(e) => setNewHallName(e.target.value)}
                placeholder="店舗名"
                className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk"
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
                  className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk"
                />
              )}
              <input
                type="text"
                value={newHallReplayMemo}
                onChange={(e) => setNewHallReplayMemo(e.target.value)}
                placeholder="再プレイメモ（任意）"
                className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk"
              />
              <button
                type="button"
                onClick={handleQuickCreateHall}
                className="h-10 w-full rounded-[6px] border border-brass/50 bg-brass/15 text-[13px] font-semibold text-brass"
              >
                この店舗を保存して選択
              </button>
            </div>
          )}
        </div>

        {/* 機種名 */}
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="manual-machine" className="text-[12px] text-pewter">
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
                id="manual-machine"
                type="text"
                value={machineName}
                onChange={(e) => setMachineName(e.target.value)}
                placeholder="下の候補から選ぶか、機種名を入力"
                className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[15px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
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
                        className={`rounded-[6px] border px-2.5 py-1 text-[12px] ${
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
            </>
          ) : (
            <div className="mt-1.5 space-y-2 rounded-[8px] border border-hairline bg-obsidian p-3">
              <input
                type="text"
                value={newMachineName}
                onChange={(e) => setNewMachineName(e.target.value)}
                placeholder="機種名"
                className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk"
              />
              <textarea
                rows={2}
                value={newMachineMemo}
                onChange={(e) => setNewMachineMemo(e.target.value)}
                placeholder="機種メモ（任意）"
                className="w-full rounded-[6px] border border-hairline bg-panel px-3 py-2 text-[13px] text-chalk"
              />
              <button
                type="button"
                onClick={handleQuickCreateMachine}
                className="h-10 w-full rounded-[6px] border border-brass/50 bg-brass/15 text-[13px] font-semibold text-brass"
              >
                この機種を保存して選択
              </button>
            </div>
          )}
        </div>

        {/* 投資・回収 */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="manual-invest" className="block text-[12px] text-pewter">
                投資（円）
              </label>
              <input
                id="manual-invest"
                type="number"
                inputMode="numeric"
                value={investmentText}
                onChange={(e) => setInvestmentText(e.target.value)}
                placeholder="0"
                className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[19px] font-semibold text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none"
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="manual-recovery" className="text-[12px] text-pewter">
                  回収（円）
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const parsed = selectedHall
                      ? parseMedalsPerThousandYen(selectedHall.exchangeRateLabel)
                      : null;
                    if (parsed) setRatePer1000Text(String(parsed));
                    setShowMedalCalc((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-brass"
                >
                  <Calculator className="h-3 w-3" />
                  枚数換算
                </button>
              </div>
              <input
                id="manual-recovery"
                type="number"
                inputMode="numeric"
                value={recoveryText}
                onChange={(e) => setRecoveryText(e.target.value)}
                placeholder="0"
                className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[19px] font-semibold text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none"
              />
            </div>
          </div>

          {showMedalCalc && (
            <div className="space-y-2 rounded-[8px] border border-brass/35 bg-obsidian p-3">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-brass">獲得枚数から換算</span>
                <span className="font-num text-[15px] font-bold text-chalk">
                  {formatYen(convertedMedalYen)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  inputMode="numeric"
                  value={medalsText}
                  onChange={(e) => setMedalsText(e.target.value)}
                  placeholder="枚数（例：1500）"
                  className="h-9 rounded-[6px] border border-hairline bg-panel px-2.5 font-num text-[15px] text-chalk"
                />
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  value={ratePer1000Text}
                  onChange={(e) => setRatePer1000Text(e.target.value)}
                  placeholder="枚/1000円"
                  className="h-9 rounded-[6px] border border-hairline bg-panel px-2.5 font-num text-[15px] text-chalk"
                />
              </div>
              <div className="flex items-center justify-between">
                <div className="flex gap-1 text-[11px]">
                  {([500, 100] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setRoundUnit(u)}
                      className={`rounded-[5px] border px-2 py-1 font-num ${
                        roundUnit === u
                          ? 'border-brass bg-brass/15 text-brass'
                          : 'border-hairline bg-panel text-pewter'
                      }`}
                    >
                      {u}円単位
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryText(String(convertedMedalYen));
                    setShowMedalCalc(false);
                  }}
                  className="rounded-[6px] bg-brass px-3 py-1 text-[12px] font-bold text-obsidian"
                >
                  回収額に反映
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 設定（確定・推定） */}
        <div className="rounded-[8px] border border-hairline bg-obsidian/55 p-3">
          <SettingTagSelector
            compact
            confirmedSetting={confirmedSetting}
            estimatedSetting={estimatedSetting}
            onChange={(next) => {
              setConfirmedSetting(next.confirmedSetting);
              setEstimatedSetting(next.estimatedSetting);
            }}
          />
        </div>

        {/* メモ */}
        <div>
          <label htmlFor="manual-memo" className="block text-[12px] text-pewter">
            メモ（任意）
          </label>
          <textarea
            id="manual-memo"
            rows={2}
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="設定示唆やヤメ時のメモなど"
            className="mt-1 w-full rounded-[8px] border border-hairline bg-obsidian px-3 py-2 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
          />
        </div>
      </div>
    </BottomSheet>
  );
}
