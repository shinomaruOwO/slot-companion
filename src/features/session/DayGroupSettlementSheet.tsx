import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Trash2, UserPlus, Users } from 'lucide-react';
import { createId, db } from '../../db/database';
import {
  createMemberPreset,
  deleteDayGroupSettlement,
  upsertDayGroupSettlement,
} from '../../db/repositories';
import type { DayGroupSettlement, SessionRecord } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';
import { AmountText } from '../../components/AmountText';
import { FavoriteStar } from '../../components/FavoriteStar';
import { calcRoughTotalSettlement, formatYen } from './calculations';

type SettlementMode = 'detailed' | 'rough_total' | 'rough_mine';

interface MemberDraft {
  id: string;
  memberId?: string;
  name: string;
  sign: 1 | -1;
  amountText: string;
}

interface DayGroupSettlementSheetProps {
  open: boolean;
  dateKey: string;
  daySessions: SessionRecord[];
  existingSettlement: DayGroupSettlement | null;
  onClose: () => void;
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

export function DayGroupSettlementSheet({
  open,
  dateKey,
  daySessions,
  existingSettlement,
  onClose,
  onNotify,
}: DayGroupSettlementSheetProps) {
  const presetMembers =
    useLiveQuery(() => db.members.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const allSettlements = useLiveQuery(() => db.dayGroupSettlements.toArray(), []) ?? [];

  const [mode, setMode] = useState<SettlementMode>('detailed');
  const [members, setMembers] = useState<MemberDraft[]>([
    { id: createId(), name: '友達A', sign: 1, amountText: '' },
  ]);
  const [addingPresetMember, setAddingPresetMember] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [roughTotalSign, setRoughTotalSign] = useState<1 | -1>(1);
  const [roughTotalText, setRoughTotalText] = useState('');
  const [roughHeadcountText, setRoughHeadcountText] = useState('2');
  const [roughMineSign, setRoughMineSign] = useState<1 | -1>(1);
  const [roughMineText, setRoughMineText] = useState('');
  const [memo, setMemo] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [saving, setSaving] = useState(false);

  const [syncKey, setSyncKey] = useState('');
  const currentKey = open ? `${dateKey}:${existingSettlement?.updatedAt ?? 'new'}` : '';
  if (open && currentKey !== syncKey) {
    setSyncKey(currentKey);
    setConfirmRemove(false);
    if (existingSettlement) {
      setMode(existingSettlement.mode);
      setMemo(existingSettlement.memo);
      if (existingSettlement.mode === 'detailed' && existingSettlement.members.length > 0) {
        setMembers(
          existingSettlement.members.map((m) => ({
            id: m.id,
            memberId: m.memberId,
            name: m.name,
            sign: m.netProfit >= 0 ? 1 : -1,
            amountText: String(Math.abs(m.netProfit)),
          }))
        );
      } else {
        setMembers([{ id: createId(), name: '友達A', sign: 1, amountText: '' }]);
      }
      setRoughTotalSign(existingSettlement.groupTotalProfit >= 0 ? 1 : -1);
      setRoughTotalText(
        existingSettlement.mode === 'rough_total'
          ? String(Math.abs(existingSettlement.groupTotalProfit))
          : ''
      );
      setRoughHeadcountText(String(Math.max(2, existingSettlement.headcount || 2)));
      setRoughMineSign(existingSettlement.perPersonProfit >= 0 ? 1 : -1);
      setRoughMineText(
        existingSettlement.mode === 'rough_mine'
          ? String(Math.abs(existingSettlement.perPersonProfit))
          : ''
      );
    } else {
      setMode('detailed');
      setMembers([{ id: createId(), name: '友達A', sign: 1, amountText: '' }]);
      setRoughTotalSign(1);
      setRoughTotalText('');
      setRoughHeadcountText('2');
      setRoughMineSign(1);
      setRoughMineText('');
      setMemo('');
    }
  } else if (!open && syncKey !== '') {
    setSyncKey('');
  }

  const myRawProfit = useMemo(
    () =>
      daySessions.reduce(
        (sum, s) => sum + (s.groupSettlement ? s.myRecovery - s.myInvestment : s.netProfit),
        0
      ),
    [daySessions]
  );
  const myTotalInvestment = useMemo(
    () => daySessions.reduce((sum, s) => sum + s.myInvestment, 0),
    [daySessions]
  );

  // 登録済みメンバー ＋ 過去精算に登場したメンバー名の候補リスト
  const memberCandidates = useMemo(() => {
    const list: { memberId?: string; name: string; isPreset: boolean }[] = [];
    const seen = new Set<string>();
    for (const pm of presetMembers) {
      const name = pm.name.trim();
      if (!name || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      list.push({ memberId: pm.id, name, isPreset: true });
    }
    const pastCounts = new Map<string, number>();
    for (const st of allSettlements) {
      for (const m of st.members) {
        const name = m.name.trim();
        if (!name || /^友達[A-Z0-9]+$/.test(name) || name === 'メンバー') continue;
        if (seen.has(name.toLowerCase())) continue;
        pastCounts.set(name, (pastCounts.get(name) ?? 0) + 1);
      }
    }
    for (const [name] of Array.from(pastCounts.entries()).sort((a, b) => b[1] - a[1])) {
      list.push({ name, isPreset: false });
    }
    return list;
  }, [presetMembers, allSettlements]);

  const handlePickCandidate = (candidate: { memberId?: string; name: string }) => {
    setMembers((prev) => {
      // すでにリストにいる場合は重複追加しない
      const already = prev.some(
        (m) =>
          (candidate.memberId && m.memberId === candidate.memberId) ||
          m.name.trim().toLowerCase() === candidate.name.toLowerCase()
      );
      if (already) return prev;
      // 初期状態の空行（友達A かつ 金額未入力）があればそこに上書き
      const emptyDefaultIdx = prev.findIndex(
        (m) => /^友達[A-Z0-9]+$/.test(m.name.trim()) && m.amountText.trim() === ''
      );
      if (emptyDefaultIdx >= 0) {
        return prev.map((m, idx) =>
          idx === emptyDefaultIdx
            ? { ...m, memberId: candidate.memberId, name: candidate.name }
            : m
        );
      }
      return [
        ...prev,
        {
          id: createId(),
          memberId: candidate.memberId,
          name: candidate.name,
          sign: 1,
          amountText: '',
        },
      ];
    });
  };

  const handleQuickCreateMember = async () => {
    const trimmed = newPresetName.trim();
    if (!trimmed) {
      onNotify('メンバー名を入力してください', 'error');
      return;
    }
    const existing = presetMembers.find((m) => m.name.trim().toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      handlePickCandidate({ memberId: existing.id, name: existing.name });
      setNewPresetName('');
      setAddingPresetMember(false);
      onNotify(`「${existing.name}」は登録済みのため追加しました`);
      return;
    }
    const created = await createMemberPreset({ name: trimmed });
    handlePickCandidate({ memberId: created.id, name: created.name });
    setNewPresetName('');
    setAddingPresetMember(false);
    onNotify(`「${created.name}」をメンバー登録して追加しました`);
  };

  const detailedCalc = useMemo(() => {
    const presetByName = new Map(
      presetMembers.map((pm) => [pm.name.trim().toLowerCase(), pm.id])
    );
    const parsedMembers = members.map((m) => {
      const cleanName = m.name.trim() || 'メンバー';
      const resolvedMemberId = m.memberId ?? presetByName.get(cleanName.toLowerCase());
      return {
        id: m.id,
        ...(resolvedMemberId ? { memberId: resolvedMemberId } : {}),
        name: cleanName,
        netProfit: m.sign * parseNonNegativeInt(m.amountText),
      };
    });
    const membersTotal = parsedMembers.reduce((sum, m) => sum + m.netProfit, 0);
    const groupTotalProfit = myRawProfit + membersTotal;
    const headcount = 1 + parsedMembers.length;
    const perPersonProfit = Math.round(groupTotalProfit / headcount);
    const myTransferAmount = perPersonProfit - myRawProfit;
    return {
      parsedMembers,
      groupTotalProfit,
      headcount,
      perPersonProfit,
      myTransferAmount,
    };
  }, [myRawProfit, members, presetMembers]);

  const roughTotalCalc = useMemo(() => {
    const total = roughTotalSign * parseNonNegativeInt(roughTotalText);
    const headcount = Math.max(2, parseNonNegativeInt(roughHeadcountText) || 2);
    const calc = calcRoughTotalSettlement(total, headcount);
    return {
      ...calc,
      myTransferAmount: calc.perPersonProfit - myRawProfit,
    };
  }, [roughTotalSign, roughTotalText, roughHeadcountText, myRawProfit]);

  const roughMineProfit = roughMineSign * parseNonNegativeInt(roughMineText);
  const roughMineTransfer = roughMineProfit - myRawProfit;

  const previewFinalProfit =
    mode === 'detailed'
      ? detailedCalc.perPersonProfit
      : mode === 'rough_total'
        ? roughTotalCalc.perPersonProfit
        : roughMineProfit;

  const previewTransfer =
    mode === 'detailed'
      ? detailedCalc.myTransferAmount
      : mode === 'rough_total'
        ? roughTotalCalc.myTransferAmount
        : roughMineTransfer;

  const handleSave = async () => {
    setSaving(true);
    try {
      if (mode === 'detailed') {
        await upsertDayGroupSettlement({
          dateKey,
          mode: 'detailed',
          members: detailedCalc.parsedMembers,
          myRawProfit,
          groupTotalProfit: detailedCalc.groupTotalProfit,
          headcount: detailedCalc.headcount,
          perPersonProfit: detailedCalc.perPersonProfit,
          myTransferAmount: detailedCalc.myTransferAmount,
          memo,
        });
      } else if (mode === 'rough_total') {
        await upsertDayGroupSettlement({
          dateKey,
          mode: 'rough_total',
          members: [],
          myRawProfit,
          groupTotalProfit: roughTotalCalc.groupTotalProfit,
          headcount: roughTotalCalc.headcount,
          perPersonProfit: roughTotalCalc.perPersonProfit,
          myTransferAmount: roughTotalCalc.myTransferAmount,
          memo,
        });
      } else {
        await upsertDayGroupSettlement({
          dateKey,
          mode: 'rough_mine',
          members: [],
          myRawProfit,
          groupTotalProfit: roughMineProfit,
          headcount: 2,
          perPersonProfit: roughMineProfit,
          myTransferAmount: roughMineTransfer,
          memo,
        });
      }
      onNotify(`${dateKey} のノリ打ち精算を保存しました`);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    await deleteDayGroupSettlement(dateKey);
    onNotify('ノリ打ち精算を解除しました（通常のピン日に戻りました）');
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="この日のノリ打ちをまとめて精算"
      subtitle={`${dateKey}（記録済み ${daySessions.length}台を合算）`}
      footer={
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <div>
              <div className="text-[11px] text-pewter">精算（現金のやり取り）</div>
              <div className="font-num text-[14px] font-semibold text-brass">
                {previewTransfer > 0
                  ? `${formatYen(previewTransfer)} 受け取る`
                  : previewTransfer < 0
                    ? `${formatYen(Math.abs(previewTransfer))} 渡す`
                    : '精算なし'}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-pewter">自分の最終取り分</div>
              <AmountText amount={previewFinalProfit} className="text-[24px] font-bold" />
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="tactile-brass h-12 w-full rounded-[10px] bg-brass text-[15px] font-bold text-on-brass active:bg-brass-pressed"
          >
            {saving ? '保存中…' : existingSettlement ? 'ノリ打ち精算を更新' : 'ノリ打ち精算を確定'}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* 当日の自分の打った台一覧と合算 */}
        <div className="overflow-hidden rounded-[8px] border border-hairline bg-obsidian">
          <div className="flex items-center justify-between border-b border-hairline bg-panel/60 px-3.5 py-2">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-brass">
              <Users className="h-3.5 w-3.5" />
              自分の実戦合計（{daySessions.length}台）
            </span>
            <AmountText amount={myRawProfit} className="text-[16px] font-bold" />
          </div>
          {daySessions.length === 0 ? (
            <p className="px-3.5 py-3 text-[12px] text-pewter">
              まだこの日の台記録がありません（手元合計 ¥0 として精算できます）。
            </p>
          ) : (
            <ul className="divide-y divide-hairline/70 text-[12px]">
              {daySessions.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 px-3.5 py-2">
                  <span className="truncate text-chalk">{s.machineName}</span>
                  <AmountText amount={s.netProfit} className="shrink-0 text-[13px] font-semibold" />
                </li>
              ))}
              <li className="flex items-center justify-between bg-panel/40 px-3.5 py-1.5 text-[11px] text-pewter">
                <span>総投資 {formatYen(myTotalInvestment)}</span>
                <span>各台の機種別収支はそのまま保持されます</span>
              </li>
            </ul>
          )}
        </div>

        {/* 入力方式切替 */}
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              ['detailed', 'メンバー別'],
              ['rough_total', '全体＋人数'],
              ['rough_mine', '取り分のみ'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`h-9 rounded-[6px] border text-[12px] font-semibold ${
                mode === m
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-obsidian text-pewter'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* モード1：メンバー別 */}
        {mode === 'detailed' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] text-pewter">参加メンバーの当日トータル収支</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAddingPresetMember((v) => !v)}
                  className="flex items-center gap-1 rounded-[5px] border border-hairline bg-obsidian px-2 py-1 text-[11px] font-medium text-pewter active:border-brass active:text-brass"
                >
                  <UserPlus className="h-3 w-3" />
                  新規登録
                </button>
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
                  className="flex items-center gap-1 rounded-[5px] border border-hairline bg-obsidian px-2 py-1 text-[12px] font-medium text-brass"
                >
                  <Plus className="h-3.5 w-3.5" />
                  枠追加
                </button>
              </div>
            </div>

            {/* 新規メンバーをその場でプリセット登録 */}
            {addingPresetMember && (
              <div className="flex gap-1.5 rounded-[7px] border border-brass/40 bg-obsidian p-2">
                <input
                  type="text"
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  placeholder="メンバー名（例：たかし）"
                  className="h-9 min-w-0 flex-1 rounded-[6px] border border-hairline bg-panel px-2.5 text-[13px] text-chalk focus:border-brass focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleQuickCreateMember()}
                  className="h-9 shrink-0 rounded-[6px] bg-brass px-3 text-[12px] font-bold text-on-brass"
                >
                  登録＆追加
                </button>
              </div>
            )}

            {/* 登録済み／過去メンバーのワンタップ選択チップ */}
            {memberCandidates.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {memberCandidates.map((c) => {
                  const selected = members.some(
                    (m) =>
                      (c.memberId && m.memberId === c.memberId) ||
                      m.name.trim().toLowerCase() === c.name.toLowerCase()
                  );
                  return (
                    <button
                      key={c.memberId ?? c.name}
                      type="button"
                      onClick={() => handlePickCandidate(c)}
                      className={`inline-flex items-center gap-1 rounded-[6px] border px-2.5 py-1 text-[12px] transition-colors ${
                        selected
                          ? 'border-brass bg-brass/15 font-semibold text-brass'
                          : 'border-hairline bg-obsidian text-chalk active:border-brass active:text-brass'
                      }`}
                    >
                      {c.isPreset && <FavoriteStar size="sm" />}
                      <span>{c.name}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {members.map((m) => (
              <div
                key={m.id}
                className="space-y-2 rounded-[8px] border border-hairline bg-obsidian p-2.5"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={m.name}
                    onChange={(e) =>
                      setMembers((prev) =>
                        prev.map((x) =>
                          x.id === m.id ? { ...x, memberId: undefined, name: e.target.value } : x
                        )
                      )
                    }
                    className="h-9 min-w-0 flex-1 rounded-[6px] border border-hairline bg-panel px-2.5 text-[13px] text-chalk"
                  />
                  {members.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setMembers((prev) => prev.filter((x) => x.id !== m.id))}
                      aria-label="メンバーを削除"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-hairline bg-panel text-pewter active:text-crimson"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex gap-2">
                  <div className="grid shrink-0 grid-cols-2 overflow-hidden rounded-[6px] border border-hairline">
                    <button
                      type="button"
                      onClick={() =>
                        setMembers((prev) =>
                          prev.map((x) => (x.id === m.id ? { ...x, sign: 1 } : x))
                        )
                      }
                      className={`h-10 px-2.5 text-[12px] font-semibold ${
                        m.sign === 1 ? 'bg-jade/20 text-jade' : 'bg-panel text-pewter'
                      }`}
                    >
                      勝ち +
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setMembers((prev) =>
                          prev.map((x) => (x.id === m.id ? { ...x, sign: -1 } : x))
                        )
                      }
                      className={`h-10 px-2.5 text-[12px] font-semibold ${
                        m.sign === -1 ? 'bg-crimson/20 text-crimson' : 'bg-panel text-pewter'
                      }`}
                    >
                      負け −
                    </button>
                  </div>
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
                    className="h-10 min-w-0 flex-1 rounded-[6px] border border-hairline bg-panel px-3 font-num text-[18px] font-semibold text-chalk"
                  />
                </div>
              </div>
            ))}

            <div className="divide-y divide-hairline rounded-[8px] border border-hairline bg-obsidian text-[13px]">
              <div className="flex justify-between px-3.5 py-2">
                <span className="text-pewter">全体収支（{detailedCalc.headcount}人）</span>
                <AmountText
                  amount={detailedCalc.groupTotalProfit}
                  className="text-[15px] font-semibold"
                />
              </div>
              <div className="flex justify-between px-3.5 py-2">
                <span className="text-pewter">1人あたり取り分</span>
                <AmountText
                  amount={detailedCalc.perPersonProfit}
                  className="text-[16px] font-bold"
                />
              </div>
            </div>
          </div>
        )}

        {/* モード2：全体収支＋人数 */}
        {mode === 'rough_total' && (
          <div className="space-y-3">
            <div>
              <span className="block text-[12px] text-pewter">ノリ打ち全体の合計収支</span>
              <div className="mt-1.5 flex gap-2">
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
                  placeholder="例：60000"
                  className="h-11 min-w-0 flex-1 rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[19px] font-semibold text-chalk"
                />
              </div>
            </div>
            <div>
              <label htmlFor="day-group-headcount" className="block text-[12px] text-pewter">
                参加人数（自分を含む）
              </label>
              <input
                id="day-group-headcount"
                type="number"
                inputMode="numeric"
                min={2}
                value={roughHeadcountText}
                onChange={(e) => setRoughHeadcountText(e.target.value)}
                className="mt-1 h-11 w-28 rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[19px] font-semibold text-chalk"
              />
            </div>
          </div>
        )}

        {/* モード3：自分の取り分のみ */}
        {mode === 'rough_mine' && (
          <div>
            <span className="block text-[12px] text-pewter">自分の最終取り分（精算後の収支）</span>
            <div className="mt-1.5 flex gap-2">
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
                placeholder="例：15000"
                className="h-11 min-w-0 flex-1 rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[19px] font-semibold text-chalk"
              />
            </div>
          </div>
        )}

        {/* メモ */}
        <div>
          <label htmlFor="day-group-memo" className="block text-[12px] text-pewter">
            ノリ打ちメモ（任意）
          </label>
          <input
            id="day-group-memo"
            type="text"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="例：Aくんと2人ノリ、PayPayで精算済み"
            className="mt-1 h-10 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[13px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
          />
        </div>

        {/* 解除 */}
        {existingSettlement && (
          <div className="border-t border-hairline pt-3">
            {confirmRemove ? (
              <div className="flex items-center justify-between gap-2 rounded-[8px] border border-crimson/50 bg-crimson/10 px-3 py-2">
                <span className="text-[12px] text-chalk">この日のノリ打ち精算を解除しますか？</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmRemove(false)}
                    className="rounded-[6px] border border-hairline bg-obsidian px-2.5 py-1 text-[12px] text-pewter"
                  >
                    戻る
                  </button>
                  <button
                    type="button"
                    onClick={handleRemove}
                    className="rounded-[6px] bg-crimson px-2.5 py-1 text-[12px] font-semibold text-on-brass"
                  >
                    解除する
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmRemove(true)}
                className="text-[12px] text-pewter underline decoration-hairline underline-offset-4 active:text-crimson"
              >
                この日のノリ打ち精算を解除してピン日に戻す
              </button>
            )}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
