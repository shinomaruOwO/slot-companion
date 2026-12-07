import { useMemo, useState } from 'react';
import { Plus, Trash2, User, Users } from 'lucide-react';
import { createId } from '../../db/database';
import { completeSession, deleteSession } from '../../db/repositories';
import type { GroupSettlement, PlayStyle, SessionRecord } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';
import { AmountText } from '../../components/AmountText';
import {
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

interface FinishSessionSheetProps {
  open: boolean;
  session: SessionRecord | null;
  onClose: () => void;
  onCompleted: () => void;
  onDiscarded: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

function parseNonNegativeInt(text: string): number {
  const digits = text.replace(/[^\d]/g, '');
  if (!digits) return 0;
  return Number.parseInt(digits, 10) || 0;
}

function defaultMemberLabel(index: number): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  return `友達${letters[index] ?? String(index + 1)}`;
}

export function FinishSessionSheet({
  open,
  session,
  onClose,
  onCompleted,
  onDiscarded,
  onNotify,
}: FinishSessionSheetProps) {
  const [playStyle, setPlayStyle] = useState<PlayStyle>(session?.playStyle ?? 'solo');
  const [investmentText, setInvestmentText] = useState(String(session?.myInvestment ?? 0));
  const [recoveryText, setRecoveryText] = useState('');
  const [memo, setMemo] = useState(session?.memo ?? '');

  // ノリ打ち用ステート
  const [groupMode, setGroupMode] = useState<GroupInputMode>('detailed');
  const [members, setMembers] = useState<MemberDraft[]>([
    { id: createId(), name: '友達A', sign: 1, amountText: '' },
  ]);
  const [roughTotalSign, setRoughTotalSign] = useState<1 | -1>(1);
  const [roughTotalText, setRoughTotalText] = useState('');
  const [roughHeadcountText, setRoughHeadcountText] = useState('2');
  const [roughMineSign, setRoughMineSign] = useState<1 | -1>(1);
  const [roughMineText, setRoughMineText] = useState('');

  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [saving, setSaving] = useState(false);

  // シートが開いた対象セッションが変わった際に初期化
  const [syncedSessionKey, setSyncedSessionKey] = useState('');
  const currentKey = session && open ? `${session.id}:${session.myInvestment}:${session.memo}` : '';
  if (open && session && currentKey !== syncedSessionKey) {
    setSyncedSessionKey(currentKey);
    setPlayStyle(session.playStyle);
    setInvestmentText(String(session.myInvestment));
    setRecoveryText('');
    setMemo(session.memo);
    setGroupMode('detailed');
    setMembers([{ id: createId(), name: '友達A', sign: 1, amountText: '' }]);
    setRoughTotalSign(1);
    setRoughTotalText('');
    setRoughHeadcountText('2');
    setRoughMineSign(1);
    setRoughMineText('');
    setConfirmDiscard(false);
  }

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
    const headcount = Math.max(2, parseNonNegativeInt(roughHeadcountText) || 2);
    return calcRoughTotalSettlement(total, headcount);
  }, [roughTotalSign, roughTotalText, roughHeadcountText]);

  const roughMineProfit = roughMineSign * parseNonNegativeInt(roughMineText);

  const previewNetProfit = useMemo(() => {
    if (playStyle === 'solo') {
      return myRecovery - myInvestment;
    }
    if (groupMode === 'detailed') return detailedCalc.perPersonProfit;
    if (groupMode === 'rough_total') return roughTotalCalc.perPersonProfit;
    return roughMineProfit;
  }, [playStyle, myRecovery, myInvestment, groupMode, detailedCalc, roughTotalCalc, roughMineProfit]);

  if (!session) return null;

  const addRecoveryQuick = (delta: number) => {
    const next = Math.max(0, myRecovery + delta);
    setRecoveryText(next === 0 ? '' : String(next));
  };

  const handleAddMember = () => {
    setMembers((prev) => [
      ...prev,
      {
        id: createId(),
        name: defaultMemberLabel(prev.length),
        sign: 1,
        amountText: '',
      },
    ]);
  };

  const handleRemoveMember = (id: string) => {
    setMembers((prev) => (prev.length <= 1 ? prev : prev.filter((m) => m.id !== id)));
  };

  const updateMember = (id: string, patch: Partial<MemberDraft>) => {
    setMembers((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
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

      await completeSession(session.id, {
        myInvestment,
        myRecovery: finalRecovery,
        playStyle,
        groupSettlement,
        netProfit: finalNetProfit,
        memo,
      });

      onCompleted();
      onNotify('実戦を記録しました');
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = async () => {
    await deleteSession(session.id);
    onDiscarded();
    onNotify('進行中の実戦を取り消しました');
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="実戦を終了"
      subtitle={`${session.machineName}（${session.hallSnapshot.name}）`}
      footer={
        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between px-1">
            <span className="text-[13px] text-pewter">
              {playStyle === 'group' ? '自分の最終取り分' : '今回の収支'}
            </span>
            <AmountText amount={previewNetProfit} className="text-[26px] font-bold" />
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="tactile-brass h-13 w-full rounded-[10px] bg-brass text-[16px] font-bold text-obsidian active:bg-brass-pressed"
          >
            {saving ? '保存中…' : '実戦を記録'}
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* 店舗の交換率・再プレイ参考 */}
        {(session.hallSnapshot.exchangeRateLabel || session.hallSnapshot.replayMemo) && (
          <div className="rounded-[6px] border border-hairline bg-obsidian px-3 py-2 text-[12px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-pewter">{session.hallSnapshot.name}</span>
              {session.hallSnapshot.exchangeRateLabel && (
                <span className="font-medium text-brass">
                  {session.hallSnapshot.exchangeRateLabel}
                </span>
              )}
            </div>
            {session.hallSnapshot.replayMemo && (
              <p className="mt-1 text-pewter">{session.hallSnapshot.replayMemo}</p>
            )}
          </div>
        )}

        {/* 稼働スタイル切替 */}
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

        {/* ノリ打ち入力モード切替 */}
        {playStyle === 'group' && (
          <div>
            <span className="block text-[12px] font-medium text-pewter">精算の入力方法</span>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setGroupMode('detailed')}
                className={`h-10 rounded-[8px] border text-[13px] font-semibold ${
                  groupMode === 'detailed'
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-obsidian text-pewter'
                }`}
              >
                メンバー別入力
              </button>
              <button
                type="button"
                onClick={() =>
                  setGroupMode((prev) => (prev === 'detailed' ? 'rough_total' : prev))
                }
                className={`h-10 rounded-[8px] border text-[13px] font-semibold ${
                  groupMode !== 'detailed'
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-obsidian text-pewter'
                }`}
              >
                ざっくり入力
              </button>
            </div>
          </div>
        )}

        {/* ピン稼働 または ノリ打ちメンバー別入力：自分の投資・回収 */}
        {(playStyle === 'solo' || groupMode === 'detailed') && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="finish-invest" className="block text-[12px] text-pewter">
                  自分の投資（円）
                </label>
                <input
                  id="finish-invest"
                  type="number"
                  inputMode="numeric"
                  value={investmentText}
                  onChange={(e) => setInvestmentText(e.target.value)}
                  className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[20px] font-semibold text-chalk focus:border-brass focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="finish-recovery" className="block text-[12px] text-pewter">
                  自分の回収（円）
                </label>
                <input
                  id="finish-recovery"
                  type="number"
                  inputMode="numeric"
                  value={recoveryText}
                  onChange={(e) => setRecoveryText(e.target.value)}
                  placeholder="0"
                  className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[20px] font-semibold text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none"
                />
              </div>
            </div>

            {/* 回収額クイック加算ボタン */}
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => setRecoveryText('0')}
                className="h-9 rounded-[6px] border border-hairline bg-obsidian text-[12px] text-pewter active:bg-panel-raised"
              >
                0円
              </button>
              <button
                type="button"
                onClick={() => addRecoveryQuick(1000)}
                className="h-9 rounded-[6px] border border-hairline bg-obsidian font-num text-[13px] font-medium text-chalk active:bg-panel-raised"
              >
                +1k
              </button>
              <button
                type="button"
                onClick={() => addRecoveryQuick(5000)}
                className="h-9 rounded-[6px] border border-hairline bg-obsidian font-num text-[13px] font-medium text-chalk active:bg-panel-raised"
              >
                +5k
              </button>
              <button
                type="button"
                onClick={() => addRecoveryQuick(10000)}
                className="h-9 rounded-[6px] border border-hairline bg-obsidian font-num text-[13px] font-medium text-chalk active:bg-panel-raised"
              >
                +10k
              </button>
            </div>
          </div>
        )}

        {/* ノリ打ちパターン1：メンバー別入力 */}
        {playStyle === 'group' && groupMode === 'detailed' && (
          <div className="space-y-3 border-t border-hairline pt-4">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-chalk">
                参加メンバーの収支（±金額のみ）
              </span>
              <button
                type="button"
                onClick={handleAddMember}
                className="flex items-center gap-1 rounded-[6px] border border-hairline bg-obsidian px-2.5 py-1 text-[12px] font-medium text-brass active:bg-panel-raised"
              >
                <Plus className="h-3.5 w-3.5" />
                追加
              </button>
            </div>

            <div className="space-y-2.5">
              {members.map((member) => (
                <div
                  key={member.id}
                  className="rounded-[8px] border border-hairline bg-obsidian p-2.5"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={member.name}
                      onChange={(e) => updateMember(member.id, { name: e.target.value })}
                      aria-label="メンバー名"
                      className="h-9 min-w-0 flex-1 rounded-[6px] border border-hairline bg-panel px-2.5 text-[13px] text-chalk focus:border-brass focus:outline-none"
                    />
                    {members.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(member.id)}
                        aria-label="メンバーを削除"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-hairline bg-panel text-pewter active:text-crimson"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="mt-2 flex items-center gap-2">
                    <div className="grid shrink-0 grid-cols-2 overflow-hidden rounded-[6px] border border-hairline">
                      <button
                        type="button"
                        onClick={() => updateMember(member.id, { sign: 1 })}
                        className={`h-10 px-3 text-[13px] font-semibold ${
                          member.sign === 1
                            ? 'bg-jade/20 text-jade'
                            : 'bg-panel text-pewter'
                        }`}
                      >
                        勝ち +
                      </button>
                      <button
                        type="button"
                        onClick={() => updateMember(member.id, { sign: -1 })}
                        className={`h-10 px-3 text-[13px] font-semibold ${
                          member.sign === -1
                            ? 'bg-crimson/20 text-crimson'
                            : 'bg-panel text-pewter'
                        }`}
                      >
                        負け −
                      </button>
                    </div>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={member.amountText}
                      onChange={(e) => updateMember(member.id, { amountText: e.target.value })}
                      placeholder="金額（円）"
                      className="h-10 min-w-0 flex-1 rounded-[6px] border border-hairline bg-panel px-3 font-num text-[18px] font-semibold text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* 精算サマリー */}
            <div className="divide-y divide-hairline rounded-[8px] border border-hairline bg-obsidian text-[13px]">
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-pewter">自分の手元収支</span>
                <AmountText amount={detailedCalc.myRawProfit} className="text-[16px] font-semibold" />
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-pewter">全体収支（{detailedCalc.headcount}人）</span>
                <AmountText
                  amount={detailedCalc.groupTotalProfit}
                  className="text-[16px] font-semibold"
                />
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-pewter">1人あたりの取り分</span>
                <AmountText
                  amount={detailedCalc.perPersonProfit}
                  className="text-[17px] font-bold"
                />
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-chalk font-medium">精算（現金のやり取り）</span>
                <span className="font-num text-[15px] font-semibold text-brass">
                  {detailedCalc.myTransferAmount > 0
                    ? `${formatYen(detailedCalc.myTransferAmount)} 受け取る`
                    : detailedCalc.myTransferAmount < 0
                      ? `${formatYen(Math.abs(detailedCalc.myTransferAmount))} 渡す`
                      : '精算なし'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ノリ打ちパターン2：ざっくり入力 */}
        {playStyle === 'group' && groupMode !== 'detailed' && (
          <div className="space-y-4 border-t border-hairline pt-4">
            <div className="grid grid-cols-2 gap-1.5 rounded-[8px] border border-hairline bg-obsidian p-1">
              <button
                type="button"
                onClick={() => setGroupMode('rough_total')}
                className={`h-9 rounded-[6px] text-[12px] font-semibold ${
                  groupMode === 'rough_total'
                    ? 'bg-panel-raised text-chalk'
                    : 'text-pewter'
                }`}
              >
                全体収支＋人数
              </button>
              <button
                type="button"
                onClick={() => setGroupMode('rough_mine')}
                className={`h-9 rounded-[6px] text-[12px] font-semibold ${
                  groupMode === 'rough_mine'
                    ? 'bg-panel-raised text-chalk'
                    : 'text-pewter'
                }`}
              >
                自分の取り分のみ
              </button>
            </div>

            {groupMode === 'rough_total' ? (
              <div className="space-y-3">
                <div>
                  <span className="block text-[12px] text-pewter">ノリ打ち全体の合計収支</span>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="grid shrink-0 grid-cols-2 overflow-hidden rounded-[6px] border border-hairline">
                      <button
                        type="button"
                        onClick={() => setRoughTotalSign(1)}
                        className={`h-11 px-3 text-[13px] font-semibold ${
                          roughTotalSign === 1 ? 'bg-jade/20 text-jade' : 'bg-obsidian text-pewter'
                        }`}
                      >
                        勝ち +
                      </button>
                      <button
                        type="button"
                        onClick={() => setRoughTotalSign(-1)}
                        className={`h-11 px-3 text-[13px] font-semibold ${
                          roughTotalSign === -1
                            ? 'bg-crimson/20 text-crimson'
                            : 'bg-obsidian text-pewter'
                        }`}
                      >
                        負け −
                      </button>
                    </div>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={roughTotalText}
                      onChange={(e) => setRoughTotalText(e.target.value)}
                      placeholder="例：40000"
                      className="h-11 min-w-0 flex-1 rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[20px] font-semibold text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="rough-headcount" className="block text-[12px] text-pewter">
                    参加人数（自分を含む）
                  </label>
                  <input
                    id="rough-headcount"
                    type="number"
                    inputMode="numeric"
                    min={2}
                    value={roughHeadcountText}
                    onChange={(e) => setRoughHeadcountText(e.target.value)}
                    className="mt-1 h-11 w-28 rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[20px] font-semibold text-chalk focus:border-brass focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              <div>
                <span className="block text-[12px] text-pewter">自分の最終的な取り分（収支）</span>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="grid shrink-0 grid-cols-2 overflow-hidden rounded-[6px] border border-hairline">
                    <button
                      type="button"
                      onClick={() => setRoughMineSign(1)}
                      className={`h-11 px-3 text-[13px] font-semibold ${
                        roughMineSign === 1 ? 'bg-jade/20 text-jade' : 'bg-obsidian text-pewter'
                      }`}
                    >
                      勝ち +
                    </button>
                    <button
                      type="button"
                      onClick={() => setRoughMineSign(-1)}
                      className={`h-11 px-3 text-[13px] font-semibold ${
                        roughMineSign === -1
                          ? 'bg-crimson/20 text-crimson'
                          : 'bg-obsidian text-pewter'
                      }`}
                    >
                      負け −
                    </button>
                  </div>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={roughMineText}
                    onChange={(e) => setRoughMineText(e.target.value)}
                    placeholder="例：15000"
                    className="h-11 min-w-0 flex-1 rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[20px] font-semibold text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* メモ */}
        <div>
          <label htmlFor="finish-memo" className="block text-[12px] text-pewter">
            実戦メモ（任意）
          </label>
          <textarea
            id="finish-memo"
            rows={2}
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="設定示唆やヤメ時のメモなど"
            className="mt-1.5 w-full rounded-[8px] border border-hairline bg-obsidian px-3 py-2 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
          />
        </div>

        {/* 誤開始の取り消し */}
        <div className="border-t border-hairline pt-3">
          {confirmDiscard ? (
            <div className="flex items-center justify-between gap-2 rounded-[8px] border border-crimson/50 bg-crimson/10 px-3 py-2">
              <span className="text-[12px] text-chalk">記録を残さず破棄しますか？</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDiscard(false)}
                  className="rounded-[6px] border border-hairline bg-obsidian px-2.5 py-1 text-[12px] text-pewter"
                >
                  戻る
                </button>
                <button
                  type="button"
                  onClick={handleDiscard}
                  className="rounded-[6px] bg-crimson px-2.5 py-1 text-[12px] font-semibold text-obsidian"
                >
                  破棄する
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDiscard(true)}
              className="text-[12px] text-pewter underline decoration-hairline underline-offset-4 active:text-crimson"
            >
              この実戦を記録せず取り消す
            </button>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
