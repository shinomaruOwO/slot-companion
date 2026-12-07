import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Trash2, User, Users } from 'lucide-react';
import { createId, db } from '../../db/database';
import { createCompletedSession, createHallPreset } from '../../db/repositories';
import type { ExchangeRateType, GroupSettlement, PlayStyle } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';
import { AmountText } from '../../components/AmountText';
import {
  buildMachineSuggestions,
  calcDetailedGroupSettlement,
  calcRoughTotalSettlement,
  formatYen,
} from './calculations';

type GroupInputMode = 'detailed' | 'rough_total' | 'rough_mine';

interface MemberDraft {
  id: string;
  name: string;
  sign: 1 | -1;
  amountText: string;
}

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

function defaultMemberLabel(index: number): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  return `友達${letters[index] ?? String(index + 1)}`;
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
  const [playStyle, setPlayStyle] = useState<PlayStyle>('solo');
  const [investmentText, setInvestmentText] = useState('');
  const [recoveryText, setRecoveryText] = useState('');
  const [memo, setMemo] = useState('');

  const [groupMode, setGroupMode] = useState<GroupInputMode>('detailed');
  const [members, setMembers] = useState<MemberDraft[]>([
    { id: createId(), name: '友達A', sign: 1, amountText: '' },
  ]);
  const [roughTotalSign, setRoughTotalSign] = useState<1 | -1>(1);
  const [roughTotalText, setRoughTotalText] = useState('');
  const [roughHeadcountText, setRoughHeadcountText] = useState('2');
  const [roughMineSign, setRoughMineSign] = useState<1 | -1>(1);
  const [roughMineText, setRoughMineText] = useState('');
  const [saving, setSaving] = useState(false);

  const [wasOpen, setWasOpen] = useState(false);
  if (open && !wasOpen) {
    setWasOpen(true);
    setDateKey(defaultDateKey);
    setCreatingHall(false);
    setMachineName('');
    setPlayStyle('solo');
    setInvestmentText('');
    setRecoveryText('');
    setMemo('');
    setGroupMode('detailed');
    setMembers([{ id: createId(), name: '友達A', sign: 1, amountText: '' }]);
    setRoughTotalSign(1);
    setRoughTotalText('');
    setRoughHeadcountText('2');
    setRoughMineSign(1);
    setRoughMineText('');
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

  const selectedHall = useMemo(
    () => halls.find((h) => h.id === selectedHallId) ?? null,
    [halls, selectedHallId]
  );

  const myInvestment = parseNonNegativeInt(investmentText);
  const myRecovery = parseNonNegativeInt(recoveryText);

  const detailedCalc = useMemo(() => {
    const parsedMembers = members.map((m) => ({
      id: m.id,
      name: m.name.trim() || 'メンバー',
      netProfit: m.sign * parseNonNegativeInt(m.amountText),
    }));
    return {
      parsedMembers,
      ...calcDetailedGroupSettlement(myInvestment, myRecovery, parsedMembers),
    };
  }, [myInvestment, myRecovery, members]);

  const roughTotalCalc = useMemo(() => {
    const total = roughTotalSign * parseNonNegativeInt(roughTotalText);
    const count = Math.max(2, parseNonNegativeInt(roughHeadcountText) || 2);
    return calcRoughTotalSettlement(total, count);
  }, [roughTotalSign, roughTotalText, roughHeadcountText]);

  const roughMineProfit = roughMineSign * parseNonNegativeInt(roughMineText);

  const previewNetProfit = useMemo(() => {
    if (playStyle === 'solo') return myRecovery - myInvestment;
    if (groupMode === 'detailed') return detailedCalc.perPersonProfit;
    if (groupMode === 'rough_total') return roughTotalCalc.perPersonProfit;
    return roughMineProfit;
  }, [playStyle, myRecovery, myInvestment, groupMode, detailedCalc, roughTotalCalc, roughMineProfit]);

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

  const resetInputsForNext = () => {
    setMachineName('');
    setInvestmentText('');
    setRecoveryText('');
    setMemo('');
    setMembers([{ id: createId(), name: '友達A', sign: 1, amountText: '' }]);
    setRoughTotalText('');
    setRoughMineText('');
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

      let groupSettlement: GroupSettlement | null = null;
      let finalNetProfit = myRecovery - myInvestment;
      let finalRecovery = myRecovery;

      if (playStyle === 'group') {
        if (groupMode === 'detailed') {
          groupSettlement = {
            mode: 'detailed',
            members: detailedCalc.parsedMembers,
            groupTotalProfit: detailedCalc.groupTotalProfit,
            perPersonProfit: detailedCalc.perPersonProfit,
            myTransferAmount: detailedCalc.myTransferAmount,
          };
          finalNetProfit = detailedCalc.perPersonProfit;
        } else if (groupMode === 'rough_total') {
          groupSettlement = {
            mode: 'rough_total',
            groupTotalProfit: roughTotalCalc.groupTotalProfit,
            headcount: roughTotalCalc.headcount,
            perPersonProfit: roughTotalCalc.perPersonProfit,
          };
          finalNetProfit = roughTotalCalc.perPersonProfit;
          finalRecovery = Math.max(0, myInvestment + finalNetProfit);
        } else {
          groupSettlement = {
            mode: 'rough_mine',
            myFinalProfit: roughMineProfit,
          };
          finalNetProfit = roughMineProfit;
          finalRecovery = Math.max(0, myInvestment + finalNetProfit);
        }
      }

      await createCompletedSession({
        dateKey,
        hallId: selectedHall?.id ?? null,
        hallSnapshot,
        machineName,
        playStyle,
        myInvestment,
        myRecovery: finalRecovery,
        groupSettlement,
        netProfit: finalNetProfit,
        memo,
      });

      onNotify('過去の実戦を記録しました');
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
      title="過去の実戦を追加"
      subtitle="過去の収支を日付指定で直接登録（連続入力にも対応）"
      footer={
        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between px-1">
            <span className="text-[12px] text-pewter">
              {playStyle === 'group' ? '自分の最終取り分' : '収支'}
            </span>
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
            className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[15px] text-chalk focus:border-brass focus:outline-none"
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
              onChange={(e) => setSelectedHallId(e.target.value)}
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
          <label htmlFor="manual-machine" className="block text-[12px] text-pewter">
            機種名
          </label>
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
        </div>

        {/* 稼働スタイル */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setPlayStyle('solo')}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-[8px] border text-[13px] font-semibold ${
              playStyle === 'solo'
                ? 'border-brass bg-brass/15 text-brass'
                : 'border-hairline bg-obsidian text-pewter'
            }`}
          >
            <User className="h-3.5 w-3.5" />
            ピン（1人）
          </button>
          <button
            type="button"
            onClick={() => setPlayStyle('group')}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-[8px] border text-[13px] font-semibold ${
              playStyle === 'group'
                ? 'border-brass bg-brass/15 text-brass'
                : 'border-hairline bg-obsidian text-pewter'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            ノリ打ち
          </button>
        </div>

        {/* ノリ打ち入力モード */}
        {playStyle === 'group' && (
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['detailed', 'メンバー別'],
                ['rough_total', '全体＋人数'],
                ['rough_mine', '取り分のみ'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setGroupMode(mode)}
                className={`h-9 rounded-[6px] border text-[12px] font-semibold ${
                  groupMode === mode
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-obsidian text-pewter'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {/* 投資・回収 */}
        {(playStyle === 'solo' || groupMode === 'detailed') && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="manual-invest" className="block text-[12px] text-pewter">
                自分の投資（円）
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
              <label htmlFor="manual-recovery" className="block text-[12px] text-pewter">
                自分の回収（円）
              </label>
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
        )}

        {/* ノリ打ちメンバー別 */}
        {playStyle === 'group' && groupMode === 'detailed' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] text-pewter">参加メンバーの収支（±金額）</span>
              <button
                type="button"
                onClick={() =>
                  setMembers((prev) => [
                    ...prev,
                    {
                      id: createId(),
                      name: defaultMemberLabel(prev.length),
                      sign: 1,
                      amountText: '',
                    },
                  ])
                }
                className="flex items-center gap-1 text-[12px] font-medium text-brass"
              >
                <Plus className="h-3.5 w-3.5" />
                追加
              </button>
            </div>

            {members.map((m) => (
              <div key={m.id} className="space-y-2 rounded-[8px] border border-hairline bg-obsidian p-2.5">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={m.name}
                    onChange={(e) =>
                      setMembers((prev) =>
                        prev.map((x) => (x.id === m.id ? { ...x, name: e.target.value } : x))
                      )
                    }
                    className="h-9 flex-1 rounded-[6px] border border-hairline bg-panel px-2.5 text-[13px] text-chalk"
                  />
                  {members.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setMembers((prev) => prev.filter((x) => x.id !== m.id))}
                      aria-label="メンバーを削除"
                      className="flex h-9 w-9 items-center justify-center rounded-[6px] border border-hairline bg-panel text-pewter"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setMembers((prev) =>
                        prev.map((x) =>
                          x.id === m.id ? { ...x, sign: x.sign === 1 ? -1 : 1 } : x
                        )
                      )
                    }
                    className={`h-10 w-20 shrink-0 rounded-[6px] border text-[12px] font-semibold ${
                      m.sign === 1
                        ? 'border-jade/50 bg-jade/15 text-jade'
                        : 'border-crimson/50 bg-crimson/15 text-crimson'
                    }`}
                  >
                    {m.sign === 1 ? '勝ち +' : '負け −'}
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={m.amountText}
                    onChange={(e) =>
                      setMembers((prev) =>
                        prev.map((x) => (x.id === m.id ? { ...x, amountText: e.target.value } : x))
                      )
                    }
                    placeholder="金額（円）"
                    className="h-10 min-w-0 flex-1 rounded-[6px] border border-hairline bg-panel px-3 font-num text-[17px] text-chalk"
                  />
                </div>
              </div>
            ))}

            <div className="flex items-center justify-between rounded-[8px] border border-hairline bg-obsidian px-3 py-2 text-[12px]">
              <span className="text-pewter">精算（{detailedCalc.headcount}人）</span>
              <span className="font-num font-semibold text-brass">
                {detailedCalc.myTransferAmount > 0
                  ? `${formatYen(detailedCalc.myTransferAmount)} 受け取り`
                  : detailedCalc.myTransferAmount < 0
                    ? `${formatYen(Math.abs(detailedCalc.myTransferAmount))} 支払い`
                    : '精算なし'}
              </span>
            </div>
          </div>
        )}

        {/* ノリ打ちざっくり：全体＋人数 */}
        {playStyle === 'group' && groupMode === 'rough_total' && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRoughTotalSign((s) => (s === 1 ? -1 : 1))}
                className={`h-11 w-24 shrink-0 rounded-[8px] border text-[13px] font-semibold ${
                  roughTotalSign === 1
                    ? 'border-jade/50 bg-jade/15 text-jade'
                    : 'border-crimson/50 bg-crimson/15 text-crimson'
                }`}
              >
                {roughTotalSign === 1 ? '勝ち +' : '負け −'}
              </button>
              <input
                type="number"
                inputMode="numeric"
                value={roughTotalText}
                onChange={(e) => setRoughTotalText(e.target.value)}
                placeholder="全体収支（円）"
                className="h-11 min-w-0 flex-1 rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[18px] text-chalk"
              />
            </div>
            <div>
              <label htmlFor="manual-headcount" className="block text-[12px] text-pewter">
                参加人数（自分を含む）
              </label>
              <input
                id="manual-headcount"
                type="number"
                inputMode="numeric"
                min={2}
                value={roughHeadcountText}
                onChange={(e) => setRoughHeadcountText(e.target.value)}
                className="mt-1 h-11 w-28 rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[18px] text-chalk"
              />
            </div>
          </div>
        )}

        {/* ノリ打ちざっくり：自分の取り分のみ */}
        {playStyle === 'group' && groupMode === 'rough_mine' && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setRoughMineSign((s) => (s === 1 ? -1 : 1))}
              className={`h-11 w-24 shrink-0 rounded-[8px] border text-[13px] font-semibold ${
                roughMineSign === 1
                  ? 'border-jade/50 bg-jade/15 text-jade'
                  : 'border-crimson/50 bg-crimson/15 text-crimson'
              }`}
            >
              {roughMineSign === 1 ? '勝ち +' : '負け −'}
            </button>
            <input
              type="number"
              inputMode="numeric"
              value={roughMineText}
              onChange={(e) => setRoughMineText(e.target.value)}
              placeholder="自分の最終取り分（円）"
              className="h-11 min-w-0 flex-1 rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[18px] text-chalk"
            />
          </div>
        )}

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
            placeholder="DMMパチタウンからのメモ転記など"
            className="mt-1 w-full rounded-[8px] border border-hairline bg-obsidian px-3 py-2 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
          />
        </div>
      </div>
    </BottomSheet>
  );
}
