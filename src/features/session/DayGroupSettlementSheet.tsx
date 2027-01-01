import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, ArrowRight, Coins, Plus, Trash2, UserPlus, Users } from 'lucide-react';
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
import { calcPooledGroupSettlement } from '../../domain/sessionDraft';
import {
  calcDayCashflowSummary,
  calcRoughTotalSettlement,
  formatMedals,
  formatYen,
} from './calculations';
import { defaultMemberLabel, parseNonNegativeInt } from './formParsers';

type SettlementTab = 'detailed' | 'pooled' | 'rough';
type RoughSubMode = 'rough_total' | 'rough_mine';
type MemberInputMode = 'profit' | 'invest_recovery';

interface MemberDraft {
  id: string;
  memberId?: string;
  name: string;
  inputMode: MemberInputMode;
  sign: 1 | -1;
  amountText: string;
  investText: string;
  recoveryText: string;
}

interface DayGroupSettlementSheetProps {
  open: boolean;
  dateKey: string;
  daySessions: SessionRecord[];
  activeDaySession?: SessionRecord | null;
  pendingCarryOutSession?: SessionRecord | null;
  existingSettlement: DayGroupSettlement | null;
  onSettleCarryOut?: (session: SessionRecord) => void;
  onClose: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

function createEmptyMemberDraft(name = '友達A'): MemberDraft {
  return {
    id: createId(),
    name,
    inputMode: 'profit',
    sign: 1,
    amountText: '',
    investText: '',
    recoveryText: '',
  };
}

function resolveMemberDraftProfit(m: MemberDraft): number {
  if (m.inputMode === 'invest_recovery') {
    return parseNonNegativeInt(m.recoveryText) - parseNonNegativeInt(m.investText);
  }
  return m.sign * parseNonNegativeInt(m.amountText);
}

export function DayGroupSettlementSheet({
  open,
  dateKey,
  daySessions,
  activeDaySession = null,
  pendingCarryOutSession = null,
  existingSettlement,
  onSettleCarryOut,
  onClose,
  onNotify,
}: DayGroupSettlementSheetProps) {
  const presetMembers =
    useLiveQuery(() => db.members.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const allSettlements = useLiveQuery(() => db.dayGroupSettlements.toArray(), []) ?? [];

  const [tab, setTab] = useState<SettlementTab>('detailed');
  const [roughSubMode, setRoughSubMode] = useState<RoughSubMode>('rough_total');
  const [members, setMembers] = useState<MemberDraft[]>(() => [createEmptyMemberDraft()]);
  const [addingPresetMember, setAddingPresetMember] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');

  // 一括換金（共同財布）用
  const [poolRecoveryText, setPoolRecoveryText] = useState('');
  const [poolCollector, setPoolCollector] = useState<'me' | string>('me');

  // ざっくり用
  const [roughTotalSign, setRoughTotalSign] = useState<1 | -1>(1);
  const [roughTotalText, setRoughTotalText] = useState('');
  const [roughHeadcountText, setRoughHeadcountText] = useState('2');
  const [roughMineSign, setRoughMineSign] = useState<1 | -1>(1);
  const [roughMineText, setRoughMineText] = useState('');
  const [memo, setMemo] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [saving, setSaving] = useState(false);

  const orderedDaySessions = useMemo(
    () => [...daySessions].sort((a, b) => a.startedAt - b.startedAt),
    [daySessions]
  );

  const myRawProfit = useMemo(
    () =>
      orderedDaySessions.reduce(
        (sum, s) => sum + (s.groupSettlement ? s.myRecovery - s.myInvestment : s.netProfit),
        0
      ),
    [orderedDaySessions]
  );
  const myTotalInvestment = useMemo(
    () => orderedDaySessions.reduce((sum, s) => sum + s.myInvestment, 0),
    [orderedDaySessions]
  );
  const myTotalRecovery = myTotalInvestment + myRawProfit;
  const cashflow = useMemo(() => calcDayCashflowSummary(orderedDaySessions), [orderedDaySessions]);

  const [syncKey, setSyncKey] = useState('');
  const currentKey = open ? `${dateKey}:${existingSettlement?.updatedAt ?? 'new'}` : '';
  if (open && currentKey !== syncKey) {
    setSyncKey(currentKey);
    setConfirmRemove(false);
    setAddingPresetMember(false);
    setNewPresetName('');
    setPoolRecoveryText(myTotalRecovery > 0 ? String(myTotalRecovery) : '');
    setPoolCollector('me');

    if (existingSettlement) {
      setMemo(existingSettlement.memo);
      if (existingSettlement.mode === 'detailed') {
        setTab('detailed');
        if (existingSettlement.members.length > 0) {
          setMembers(
            existingSettlement.members.map((m) => ({
              id: m.id,
              memberId: m.memberId,
              name: m.name,
              inputMode: 'profit',
              sign: m.netProfit >= 0 ? 1 : -1,
              amountText: String(Math.abs(m.netProfit)),
              investText: m.netProfit < 0 ? String(Math.abs(m.netProfit)) : '',
              recoveryText: '',
            }))
          );
        } else {
          setMembers([createEmptyMemberDraft()]);
        }
      } else {
        setTab('rough');
        setRoughSubMode(existingSettlement.mode);
        setMembers([createEmptyMemberDraft()]);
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
      setTab('detailed');
      setRoughSubMode('rough_total');
      setMembers([createEmptyMemberDraft()]);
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
      const already = prev.some(
        (m) =>
          (candidate.memberId && m.memberId === candidate.memberId) ||
          m.name.trim().toLowerCase() === candidate.name.toLowerCase()
      );
      if (already) return prev;
      const emptyDefaultIdx = prev.findIndex(
        (m) =>
          /^友達[A-Z0-9]+$/.test(m.name.trim()) &&
          m.amountText.trim() === '' &&
          m.investText.trim() === '' &&
          m.recoveryText.trim() === ''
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
          ...createEmptyMemberDraft(candidate.name),
          memberId: candidate.memberId,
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
    const existing = presetMembers.find(
      (m) => m.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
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
        netProfit: resolveMemberDraftProfit(m),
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

  const pooledCalc = useMemo(() => {
    const presetByName = new Map(
      presetMembers.map((pm) => [pm.name.trim().toLowerCase(), pm.id])
    );
    const poolMembers = members.map((m) => {
      const cleanName = m.name.trim() || 'メンバー';
      const resolvedMemberId = m.memberId ?? presetByName.get(cleanName.toLowerCase());
      return {
        id: m.id,
        ...(resolvedMemberId ? { memberId: resolvedMemberId } : {}),
        name: cleanName,
        investment: parseNonNegativeInt(m.investText),
      };
    });
    return calcPooledGroupSettlement({
      myTotalInvestment,
      myRawProfit,
      members: poolMembers,
      totalPoolRecovery: parseNonNegativeInt(poolRecoveryText),
      collector: poolCollector,
    });
  }, [members, presetMembers, myTotalInvestment, myRawProfit, poolRecoveryText, poolCollector]);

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
    tab === 'detailed'
      ? detailedCalc.perPersonProfit
      : tab === 'pooled'
        ? pooledCalc.perPersonProfit
        : roughSubMode === 'rough_total'
          ? roughTotalCalc.perPersonProfit
          : roughMineProfit;

  const previewTransfer =
    tab === 'detailed'
      ? detailedCalc.myTransferAmount
      : tab === 'pooled'
        ? pooledCalc.actualCashTransferAmount
        : roughSubMode === 'rough_total'
          ? roughTotalCalc.myTransferAmount
          : roughMineTransfer;

  const handleSave = async () => {
    setSaving(true);
    try {
      if (tab === 'detailed') {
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
      } else if (tab === 'pooled') {
        const autoMemo =
          memo.trim() ||
          `一括換金（総投資 ${formatYen(pooledCalc.groupTotalInvestment)} / 合計回収 ${formatYen(pooledCalc.totalPoolRecovery)}）`;
        await upsertDayGroupSettlement({
          dateKey,
          mode: pooledCalc.canSaveAsDetailed ? 'detailed' : 'rough_total',
          members: pooledCalc.resolvedMembers,
          myRawProfit,
          groupTotalProfit: pooledCalc.groupTotalProfit,
          headcount: pooledCalc.headcount,
          perPersonProfit: pooledCalc.perPersonProfit,
          myTransferAmount: pooledCalc.ledgerTransferAmount,
          memo: autoMemo,
        });
      } else if (roughSubMode === 'rough_total') {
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

  const memberPickerHeader = (label: string) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] text-pewter">{label}</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAddingPresetMember((v) => !v)}
            className="flex h-9 items-center gap-1 rounded-[8px] border border-hairline bg-obsidian px-2.5 text-[12px] font-medium text-pewter active:border-brass active:text-brass"
          >
            <UserPlus className="h-3.5 w-3.5" />
            新規登録
          </button>
          <button
            type="button"
            onClick={() =>
              setMembers((prev) => [
                ...prev,
                createEmptyMemberDraft(defaultMemberLabel(prev.length)),
              ])
            }
            className="flex h-9 items-center gap-1 rounded-[8px] border border-hairline bg-obsidian px-2.5 text-[12px] font-medium text-brass"
          >
            <Plus className="h-3.5 w-3.5" />
            枠追加
          </button>
        </div>
      </div>

      {addingPresetMember && (
        <div className="flex gap-1.5 rounded-[7px] border border-brass/40 bg-obsidian p-2">
          <input
            type="text"
            value={newPresetName}
            onChange={(e) => setNewPresetName(e.target.value)}
            placeholder="メンバー名（例：たかし）"
            className="h-10 min-w-0 flex-1 rounded-[8px] border border-hairline bg-panel px-2.5 text-[16px] text-chalk focus:border-brass focus:outline-none sm:h-9 sm:text-[13px]"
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
                className={`inline-flex h-9 items-center gap-1 rounded-[8px] border px-3 text-[12px] transition-colors ${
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
    </div>
  );

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="この日のノリ打ちをまとめて精算"
      subtitle={`${dateKey}（記録済み ${orderedDaySessions.length}台を合算）`}
      footer={
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <div>
              <div className="text-[11px] text-pewter">精算（現金のやり取り）</div>
              <div className="font-num text-[14px] font-semibold text-brass">
                {previewTransfer === 0
                  ? '精算なし'
                  : (() => {
                      const targetName =
                        members.length === 1
                          ? members[0]?.name.trim() || 'メンバー'
                          : null;
                      if (previewTransfer > 0) {
                        return targetName
                          ? `${targetName}から ${formatYen(previewTransfer)} 受け取る`
                          : `${formatYen(previewTransfer)} 受け取る`;
                      }
                      return targetName
                        ? `${targetName}に ${formatYen(Math.abs(previewTransfer))} 渡す`
                        : `${formatYen(Math.abs(previewTransfer))} 渡す`;
                    })()}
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
            onClick={() => void handleSave()}
            className="tactile-brass h-12 w-full rounded-[10px] bg-brass text-[15px] font-bold text-on-brass active:bg-brass-pressed"
          >
            {saving ? '保存中…' : existingSettlement ? 'ノリ打ち精算を更新' : 'ノリ打ち精算を確定'}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* 進行中・未換金持ち玉の安全警告 */}
        {activeDaySession && (
          <div
            className="flex items-start gap-2 rounded-[10px] border px-3 py-2.5 text-[12px]"
            style={{
              borderColor: 'var(--warn-border)',
              backgroundColor: 'var(--warn-bg)',
            }}
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0"
              style={{ color: 'var(--warn-text)' }}
            />
            <span className="leading-snug text-chalk">
              「{activeDaySession.machineName}」がまだ実戦中です。この台は合算に含まれていないため、終了後に精算すると正確です。
            </span>
          </div>
        )}

        {!activeDaySession &&
          pendingCarryOutSession &&
          (pendingCarryOutSession.recoveryMedals ?? 0) > 0 && (
            <div
              className="space-y-2 rounded-[10px] border px-3 py-2.5 text-[12px]"
              style={{
                borderColor: 'var(--warn-border)',
                backgroundColor: 'var(--warn-bg)',
              }}
            >
              <div className="flex items-start gap-2 text-chalk">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: 'var(--warn-text)' }}
                />
                <span className="leading-snug">
                  持ち玉 {formatMedals(pendingCarryOutSession.recoveryMedals ?? 0)} がまだ換金・貯メダル確定されていません。
                </span>
              </div>
              {onSettleCarryOut && (
                <button
                  type="button"
                  onClick={() => onSettleCarryOut(pendingCarryOutSession)}
                  className="h-9 rounded-[8px] bg-brass px-3 text-[12px] font-bold text-on-brass"
                >
                  先に持ち玉を換金・貯メダル確定する
                </button>
              )}
            </div>
          )}

        {/* 当日の自分の打った台一覧と投資・回収・枚数の流れ */}
        <div className="overflow-hidden rounded-[10px] border border-hairline bg-obsidian">
          <div className="flex items-center justify-between border-b border-hairline bg-panel/60 px-3.5 py-2">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-brass">
              <Users className="h-3.5 w-3.5" />
              自分の当日実戦（{orderedDaySessions.length}台）
            </span>
            <AmountText amount={myRawProfit} className="text-[16px] font-bold" />
          </div>

          {orderedDaySessions.length > 0 && (
            <div className="grid grid-cols-3 divide-x divide-hairline border-b border-hairline bg-panel/30 text-center">
              <div className="px-2 py-2">
                <div className="text-[10.5px] text-pewter">総投資</div>
                <div className="font-num text-[14px] font-bold text-chalk">
                  {formatYen(myTotalInvestment)}
                </div>
                {cashflow.storedMedalInvestment > 0 && (
                  <div className="font-num text-[9.5px] text-jade">
                    現{formatYen(cashflow.cashInvestment)}＋貯{formatMedals(cashflow.storedMedalInvestment)}
                  </div>
                )}
              </div>
              <div className="px-2 py-2">
                <div className="text-[10.5px] text-pewter">総回収</div>
                <div className="font-num text-[14px] font-bold text-chalk">
                  {formatYen(Math.max(0, myTotalRecovery))}
                </div>
              </div>
              <div className="px-2 py-2">
                <div className="text-[10.5px] text-pewter">手元収支</div>
                <AmountText amount={myRawProfit} className="text-[14px] font-bold" />
              </div>
            </div>
          )}

          {orderedDaySessions.length === 0 ? (
            <p className="px-3.5 py-3 text-[12px] text-pewter">
              まだこの日の台記録がありません（手元合計 ¥0 として精算できます）。
            </p>
          ) : (
            <ul className="divide-y divide-hairline/70 text-[12px]">
              {orderedDaySessions.map((s, idx) => {
                const carryIn = s.carryInMedals && s.carryInMedals > 0 ? s.carryInMedals : null;
                const carryOut =
                  s.carriedOutToNext && (s.recoveryMedals ?? 0) > 0
                    ? (s.recoveryMedals ?? 0)
                    : null;
                return (
                  <li key={s.id} className="px-3.5 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-chalk">
                        {idx + 1}. {s.machineName}
                      </span>
                      <AmountText
                        amount={s.groupSettlement ? s.myRecovery - s.myInvestment : s.netProfit}
                        className="shrink-0 text-[13px] font-semibold"
                      />
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-num text-[11px] text-pewter">
                      {carryIn !== null && (
                        <span className="inline-flex items-center gap-0.5 text-brass">
                          <Coins className="h-3 w-3" />
                          持込 {formatMedals(carryIn)}
                        </span>
                      )}
                      <span>投資 {formatYen(s.myInvestment)}</span>
                      {carryOut !== null ? (
                        <span className="inline-flex items-center gap-0.5 text-brass">
                          <ArrowRight className="h-2.5 w-2.5" />
                          {formatMedals(carryOut)}移動
                        </span>
                      ) : (
                        <>
                          <span>回収 {formatYen(s.myRecovery)}</span>
                          {(s.storedOutMedals ?? 0) > 0 && (
                            <span className="text-jade">
                              貯預入 {formatMedals(s.storedOutMedals ?? 0)}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* 入力方式切替（3タブ） */}
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              ['detailed', 'メンバー別'],
              ['pooled', '一括換金'],
              ['rough', 'ざっくり'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => setTab(m)}
              className={`h-9 rounded-[8px] border text-[12px] font-semibold ${
                tab === m
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-obsidian text-pewter'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* タブ1：メンバー別（収支直接 or 投資・回収から自動計算） */}
        {tab === 'detailed' && (
          <div className="space-y-2.5">
            {memberPickerHeader('参加メンバーの当日収支（投資・回収からも計算可）')}

            {members.map((m) => {
              const memberProfit = resolveMemberDraftProfit(m);
              return (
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
                    <button
                      type="button"
                      onClick={() =>
                        setMembers((prev) =>
                          prev.map((x) =>
                            x.id === m.id
                              ? {
                                  ...x,
                                  inputMode:
                                    x.inputMode === 'profit' ? 'invest_recovery' : 'profit',
                                }
                              : x
                          )
                        )
                      }
                      className="h-9 shrink-0 rounded-[6px] border border-hairline bg-panel px-2 text-[11px] font-semibold text-brass active:bg-panel-raised"
                    >
                      {m.inputMode === 'profit' ? '投資・回収入力' : '収支直接入力'}
                    </button>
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

                  {m.inputMode === 'profit' ? (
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
                            prev.map((x) =>
                              x.id === m.id ? { ...x, amountText: e.target.value } : x
                            )
                          )
                        }
                        placeholder="収支（円）"
                        className="h-10 min-w-0 flex-1 rounded-[6px] border border-hairline bg-panel px-3 font-num text-[18px] font-semibold text-chalk"
                      />
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="block text-[10.5px] text-pewter">投資（円）</span>
                          <input
                            type="number"
                            inputMode="numeric"
                            value={m.investText}
                            onChange={(e) =>
                              setMembers((prev) =>
                                prev.map((x) =>
                                  x.id === m.id ? { ...x, investText: e.target.value } : x
                                )
                              )
                            }
                            placeholder="0"
                            className="mt-0.5 h-10 w-full rounded-[6px] border border-hairline bg-panel px-2.5 font-num text-[16px] font-semibold text-chalk"
                          />
                        </div>
                        <div>
                          <span className="block text-[10.5px] text-pewter">回収（円）</span>
                          <input
                            type="number"
                            inputMode="numeric"
                            value={m.recoveryText}
                            onChange={(e) =>
                              setMembers((prev) =>
                                prev.map((x) =>
                                  x.id === m.id ? { ...x, recoveryText: e.target.value } : x
                                )
                              )
                            }
                            placeholder="0"
                            className="mt-0.5 h-10 w-full rounded-[6px] border border-hairline bg-panel px-2.5 font-num text-[16px] font-semibold text-chalk"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-1.5 text-[11.5px] text-pewter">
                        <span>算出収支：</span>
                        <AmountText amount={memberProfit} className="text-[13px] font-bold" />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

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

        {/* タブ2：一括換金（全員の総投資と合算回収から割り勘） */}
        {tab === 'pooled' && (
          <div className="space-y-3">
            <p className="text-[11.5px] leading-relaxed text-pewter">
              持ち玉をまとめて換金した日に、各自の投資額と全員の合算回収額から割り勘と受け渡し額を自動計算します。
            </p>

            {/* 自分の投資（自動反映） */}
            <div className="flex items-center justify-between rounded-[8px] border border-hairline bg-obsidian px-3.5 py-2.5 text-[13px]">
              <span className="font-medium text-chalk">自分の本日総投資</span>
              <span className="font-num text-[16px] font-bold text-chalk">
                {formatYen(myTotalInvestment)}
              </span>
            </div>

            {memberPickerHeader('相方の本日総投資')}

            {members.map((m) => (
              <div
                key={m.id}
                className="flex items-center gap-2 rounded-[8px] border border-hairline bg-obsidian p-2.5"
              >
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
                  className="h-10 min-w-0 flex-1 rounded-[6px] border border-hairline bg-panel px-2.5 text-[13px] text-chalk"
                />
                <input
                  type="number"
                  inputMode="numeric"
                  value={m.investText}
                  onChange={(e) =>
                    setMembers((prev) =>
                      prev.map((x) => (x.id === m.id ? { ...x, investText: e.target.value } : x))
                    )
                  }
                  placeholder="投資額（円）"
                  className="h-10 w-32 shrink-0 rounded-[6px] border border-hairline bg-panel px-2.5 font-num text-[16px] font-semibold text-chalk"
                />
                {members.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (poolCollector === m.id) setPoolCollector('me');
                      setMembers((prev) => prev.filter((x) => x.id !== m.id));
                    }}
                    aria-label="メンバーを削除"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] border border-hairline bg-panel text-pewter active:text-crimson"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}

            {/* 全員合算の回収額 */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="pool-total-recovery" className="text-[12px] text-pewter">
                  全員の合計回収額（換金＋貯メダル換算）
                </label>
                {myTotalRecovery > 0 && (
                  <button
                    type="button"
                    onClick={() => setPoolRecoveryText(String(Math.round(myTotalRecovery)))}
                    className="hit-44 inline-flex h-8 items-center text-[11.5px] font-semibold text-brass"
                  >
                    自分の回収({formatYen(myTotalRecovery)})を引用
                  </button>
                )}
              </div>
              <input
                id="pool-total-recovery"
                type="number"
                inputMode="numeric"
                value={poolRecoveryText}
                onChange={(e) => setPoolRecoveryText(e.target.value)}
                placeholder="例：80000"
                className="h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[20px] font-semibold text-chalk focus:border-brass focus:outline-none"
              />
            </div>

            {/* 誰が一括換金したか */}
            <div className="space-y-1.5">
              <span className="block text-[12px] text-pewter">回収金を受け取った人</span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setPoolCollector('me')}
                  className={`h-9 rounded-[8px] border px-3 text-[12px] font-semibold ${
                    poolCollector === 'me'
                      ? 'border-brass bg-brass/15 text-brass'
                      : 'border-hairline bg-obsidian text-pewter'
                  }`}
                >
                  自分が一括換金
                </button>
                {members.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPoolCollector(m.id)}
                    className={`h-9 rounded-[8px] border px-3 text-[12px] font-semibold ${
                      poolCollector === m.id
                        ? 'border-brass bg-brass/15 text-brass'
                        : 'border-hairline bg-obsidian text-pewter'
                    }`}
                  >
                    {m.name.trim() || 'メンバー'}が一括換金
                  </button>
                ))}
              </div>
            </div>

            {/* 一括換金の結果サマリー */}
            <div className="divide-y divide-hairline rounded-[8px] border border-hairline bg-obsidian text-[13px]">
              <div className="flex justify-between px-3.5 py-2">
                <span className="text-pewter">全員の総投資（{pooledCalc.headcount}人）</span>
                <span className="font-num font-semibold text-chalk">
                  {formatYen(pooledCalc.groupTotalInvestment)}
                </span>
              </div>
              <div className="flex justify-between px-3.5 py-2">
                <span className="text-pewter">全体収支</span>
                <AmountText
                  amount={pooledCalc.groupTotalProfit}
                  className="text-[15px] font-semibold"
                />
              </div>
              <div className="flex justify-between px-3.5 py-2">
                <span className="text-pewter">1人あたり取り分</span>
                <AmountText
                  amount={pooledCalc.perPersonProfit}
                  className="text-[16px] font-bold"
                />
              </div>
            </div>
          </div>
        )}

        {/* タブ3：ざっくり（全体＋人数 / 取り分のみ） */}
        {tab === 'rough' && (
          <div className="space-y-3">
            <div className="ui-segment-track grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setRoughSubMode('rough_total')}
                className={`h-9 rounded-[8px] text-[12px] font-semibold ${
                  roughSubMode === 'rough_total' ? 'bg-panel text-chalk' : 'text-pewter'
                }`}
              >
                全体収支＋人数
              </button>
              <button
                type="button"
                onClick={() => setRoughSubMode('rough_mine')}
                className={`h-9 rounded-[8px] text-[12px] font-semibold ${
                  roughSubMode === 'rough_mine' ? 'bg-panel text-chalk' : 'text-pewter'
                }`}
              >
                自分の取り分のみ
              </button>
            </div>

            {roughSubMode === 'rough_total' ? (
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
            ) : (
              <div>
                <span className="block text-[12px] text-pewter">
                  自分の最終取り分（精算後の収支）
                </span>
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
            className="mt-1 h-10 w-full rounded-[8px] border border-hairline bg-surface-container px-3 text-[16px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none sm:text-[13px]"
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
                    className="h-9 rounded-[8px] border border-hairline bg-obsidian px-3 text-[12px] text-pewter"
                  >
                    戻る
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemove()}
                    className="h-9 rounded-[8px] bg-crimson px-3 text-[12px] font-semibold text-on-brass"
                  >
                    解除する
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmRemove(true)}
                className="hit-44 inline-flex h-9 items-center text-[12px] text-pewter underline decoration-hairline underline-offset-4 active:text-crimson"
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
