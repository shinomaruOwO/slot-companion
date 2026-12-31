import { useMemo, useState } from 'react';
import { AlertTriangle, Calculator, Plus, Trash2, User, UserPlus, Users } from 'lucide-react';
import { FavoriteStar } from '../../components/FavoriteStar';
import { createId } from '../../db/database';
import { createMemberPreset } from '../../db/repositories';
import type { DayGroupSettlement, MemberPreset, PlayStyle, SessionRecord } from '../../db/types';
import { SESSION_FORM_POLICY } from '../../domain/policies';
import {
  hasUnresolvedRecoveryMedals,
  parseExchangeRate,
  parseOptionalNonNegativeInt,
  type RoundingUnit,
} from '../../domain/sessionDraft';
import { convertMedalsToYen, formatMedals, formatSignedMedals, formatYen } from './calculations';
import { defaultMemberLabel, parseNonNegativeInt } from './formParsers';
import { MedalRateConverterPanel } from './MedalRateConverterPanel';

export type GroupEditMode = 'detailed' | 'rough_total' | 'rough_mine';

export interface MemberDraft {
  id: string;
  memberId?: string;
  name: string;
  sign: 1 | -1;
  amountText: string;
}

interface SessionEditFinanceSectionProps {
  playStyle: PlayStyle;
  onChangePlayStyle: (style: PlayStyle) => void;
  useDayGroupSettlementOnly?: boolean;
  groupMode: GroupEditMode;
  onChangeGroupMode: (mode: GroupEditMode) => void;
  investmentText: string;
  onChangeInvestmentText: (val: string) => void;
  recoveryText: string;
  onChangeRecoveryText: (val: string) => void;
  carryInMedalsText: string;
  onChangeCarryInMedalsText: (val: string) => void;
  carryInUsedMedalsText?: string;
  onChangeCarryInUsedMedalsText?: (val: string) => void;
  recoveryMedalsText: string;
  onChangeRecoveryMedalsText: (val: string) => void;
  carriedOutToNext: boolean;
  onChangeCarriedOutToNext: (val: boolean) => void;
  storedOutMedals?: number | null;
  defaultLoanMedals?: number;
  defaultRatePer1000: number;
  members: MemberDraft[];
  onChangeMembers: (updater: (prev: MemberDraft[]) => MemberDraft[]) => void;
  presetMembers: readonly MemberPreset[];
  allSettlements: readonly DayGroupSettlement[];
  allSessions: readonly SessionRecord[];
  roughTotalSign: 1 | -1;
  onToggleRoughTotalSign: () => void;
  roughTotalText: string;
  onChangeRoughTotalText: (val: string) => void;
  roughHeadcountText: string;
  onChangeRoughHeadcountText: (val: string) => void;
  roughMineSign: 1 | -1;
  onToggleRoughMineSign: () => void;
  roughMineText: string;
  onChangeRoughMineText: (val: string) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function SessionEditFinanceSection({
  playStyle,
  onChangePlayStyle,
  useDayGroupSettlementOnly = false,
  groupMode,
  onChangeGroupMode,
  investmentText,
  onChangeInvestmentText,
  recoveryText,
  onChangeRecoveryText,
  carryInMedalsText,
  onChangeCarryInMedalsText,
  carryInUsedMedalsText = '',
  onChangeCarryInUsedMedalsText,
  recoveryMedalsText,
  onChangeRecoveryMedalsText,
  carriedOutToNext,
  onChangeCarriedOutToNext,
  storedOutMedals = null,
  defaultLoanMedals = 50,
  defaultRatePer1000,
  members,
  onChangeMembers,
  presetMembers,
  allSettlements,
  allSessions,
  roughTotalSign,
  onToggleRoughTotalSign,
  roughTotalText,
  onChangeRoughTotalText,
  roughHeadcountText,
  onChangeRoughHeadcountText,
  roughMineSign,
  onToggleRoughMineSign,
  roughMineText,
  onChangeRoughMineText,
  onNotify,
}: SessionEditFinanceSectionProps) {
  const [quickTarget, setQuickTarget] = useState<'invest' | 'recovery'>('recovery');
  const [showMedalCalc, setShowMedalCalc] = useState(false);
  const [ratePer1000Text, setRatePer1000Text] = useState(() =>
    String(defaultRatePer1000 || SESSION_FORM_POLICY.defaultExchangeMedalsPer1000Yen)
  );
  const [roundUnit, setRoundUnit] = useState<RoundingUnit>(
    SESSION_FORM_POLICY.defaultRoundingUnitYen
  );
  const [addingPresetMember, setAddingPresetMember] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');

  const myInvestment = parseNonNegativeInt(investmentText);
  const myRecovery = parseNonNegativeInt(recoveryText);
  const parsedCarryIn = parseNonNegativeInt(carryInMedalsText);
  const parsedCarryUsed = parseOptionalNonNegativeInt(carryInUsedMedalsText);
  const parsedRecoveryMedals = parseOptionalNonNegativeInt(recoveryMedalsText);
  const loanMedals = defaultLoanMedals > 0 ? defaultLoanMedals : 50;
  const cashInMedals = myInvestment > 0 ? Math.round((myInvestment / 1000) * loanMedals) : 0;
  const effectiveUsedCarry =
    parsedCarryIn > 0 && parsedCarryUsed !== null
      ? Math.min(parsedCarryIn, parsedCarryUsed)
      : null;
  const unusedCarry =
    effectiveUsedCarry !== null ? Math.max(0, parsedCarryIn - effectiveUsedCarry) : 0;
  const editMachineInvestMedals =
    effectiveUsedCarry !== null ? effectiveUsedCarry + cashInMedals : parsedCarryIn + cashInMedals;
  const editMachineWonMedals =
    parsedRecoveryMedals !== null
      ? effectiveUsedCarry !== null
        ? Math.max(0, parsedRecoveryMedals - unusedCarry)
        : parsedRecoveryMedals
      : null;
  const editDiffMedals =
    parsedRecoveryMedals !== null ? parsedRecoveryMedals - (parsedCarryIn + cashInMedals) : null;
  const hasUnresolvedMedals = hasUnresolvedRecoveryMedals({
    recoveryMedals: parsedRecoveryMedals,
    myRecovery,
    storedOutMedals,
    carriedOutToNext,
  });

  const convertedMedalYen = useMemo(() => {
    const medals = parseNonNegativeInt(recoveryMedalsText);
    const rate = parseExchangeRate(
      ratePer1000Text,
      defaultRatePer1000 || SESSION_FORM_POLICY.defaultExchangeMedalsPer1000Yen
    );
    return convertMedalsToYen(medals, rate, roundUnit);
  }, [recoveryMedalsText, ratePer1000Text, defaultRatePer1000, roundUnit]);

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
    for (const s of allSessions) {
      if (s.groupSettlement?.mode !== 'detailed') continue;
      for (const m of s.groupSettlement.members) {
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
  }, [presetMembers, allSettlements, allSessions]);

  const handlePickCandidate = (candidate: { memberId?: string; name: string }) => {
    onChangeMembers((prev) => {
      const already = prev.some(
        (m) =>
          (candidate.memberId && m.memberId === candidate.memberId) ||
          m.name.trim().toLowerCase() === candidate.name.toLowerCase()
      );
      if (already) return prev;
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

  const applyQuickDelta = (delta: number | 'zero') => {
    if (quickTarget === 'invest') {
      if (delta === 'zero') {
        onChangeInvestmentText('0');
      } else {
        onChangeInvestmentText(String(Math.max(0, myInvestment + delta)));
      }
    } else {
      if (delta === 'zero') {
        onChangeRecoveryText('0');
      } else {
        onChangeRecoveryText(String(Math.max(0, myRecovery + delta)));
      }
    }
  };

  const showLegacyPerMachineGroup = playStyle === 'group' && !useDayGroupSettlementOnly;

  return (
    <section className="space-y-3.5 rounded-[10px] border border-hairline bg-panel p-4">
      <div className="ui-segment-track grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => onChangePlayStyle('solo')}
          className={`flex h-9 items-center justify-center gap-1.5 rounded-[8px] text-[13px] font-semibold ${
            playStyle === 'solo' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
          }`}
        >
          <User className="h-3.5 w-3.5" />
          ピン
        </button>
        <button
          type="button"
          onClick={() => onChangePlayStyle('group')}
          className={`flex h-9 items-center justify-center gap-1.5 rounded-[8px] text-[13px] font-semibold ${
            playStyle === 'group' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          ノリ打ち
        </button>
      </div>

      {playStyle === 'group' && useDayGroupSettlementOnly && (
        <p className="rounded-[8px] border border-brass/30 bg-brass/10 px-3 py-2 text-[11.5px] leading-relaxed text-brass">
          ノリ打ちの割り勘・受け渡し精算は、カレンダー画面の「ノリ精算」から当日まとめて設定できます。
        </p>
      )}

      {showLegacyPerMachineGroup && (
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
              onClick={() => onChangeGroupMode(mode)}
              className={`h-9 rounded-[8px] border text-[12px] font-semibold ${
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

      {(!showLegacyPerMachineGroup || groupMode === 'detailed') && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-invest" className="block text-[12px] text-pewter">
                自分の投資（円）
              </label>
              <input
                id="edit-invest"
                type="number"
                inputMode="numeric"
                value={investmentText}
                onFocus={() => setQuickTarget('invest')}
                onChange={(e) => onChangeInvestmentText(e.target.value)}
                className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[18px] font-semibold text-chalk focus:border-brass focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="edit-recovery" className="block text-[12px] text-pewter">
                自分の回収（円）
              </label>
              <input
                id="edit-recovery"
                type="number"
                inputMode="numeric"
                value={recoveryText}
                onFocus={() => setQuickTarget('recovery')}
                onChange={(e) => onChangeRecoveryText(e.target.value)}
                className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[18px] font-semibold text-chalk focus:border-brass focus:outline-none"
              />
            </div>
          </div>

          {/* クイック調整バー */}
          <div className="space-y-1.5 rounded-[8px] border border-hairline bg-obsidian/55 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="ui-segment-track grid grid-cols-2 gap-0.5">
                <button
                  type="button"
                  onClick={() => setQuickTarget('invest')}
                  className={`h-9 px-3 text-[12px] font-semibold ${
                    quickTarget === 'invest' ? 'bg-panel text-chalk' : 'text-pewter'
                  }`}
                >
                  投資
                </button>
                <button
                  type="button"
                  onClick={() => setQuickTarget('recovery')}
                  className={`h-9 px-3 text-[12px] font-semibold ${
                    quickTarget === 'recovery' ? 'bg-panel text-chalk' : 'text-pewter'
                  }`}
                >
                  回収
                </button>
              </div>
              {!showLegacyPerMachineGroup && (
                <button
                  type="button"
                  onClick={() => {
                    if (!showMedalCalc) {
                      setRatePer1000Text(String(defaultRatePer1000 || 50));
                    }
                    setShowMedalCalc((v) => !v);
                  }}
                  className={`inline-flex h-9 items-center gap-1 rounded-[8px] border px-2.5 text-[12px] font-semibold ${
                    showMedalCalc
                      ? 'border-brass bg-brass/15 text-brass'
                      : 'border-hairline bg-panel text-brass'
                  }`}
                >
                  <Calculator className="h-3.5 w-3.5" />
                  <span>枚数換算</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => applyQuickDelta('zero')}
                className="h-9 rounded-[8px] border border-hairline bg-panel text-[12px] font-medium text-pewter active:bg-panel-raised"
              >
                0円
              </button>
              <button
                type="button"
                onClick={() => applyQuickDelta(1000)}
                className="h-9 rounded-[8px] border border-hairline bg-panel font-num text-[13px] font-semibold text-chalk active:bg-panel-raised"
              >
                +1k
              </button>
              <button
                type="button"
                onClick={() => applyQuickDelta(5000)}
                className="h-9 rounded-[8px] border border-hairline bg-panel font-num text-[13px] font-semibold text-chalk active:bg-panel-raised"
              >
                +5k
              </button>
              <button
                type="button"
                onClick={() => applyQuickDelta(10000)}
                className="h-9 rounded-[8px] border border-hairline bg-panel font-num text-[13px] font-semibold text-chalk active:bg-panel-raised"
              >
                +10k
              </button>
            </div>
          </div>
        </div>
      )}

      {!showLegacyPerMachineGroup && (
        <div className="space-y-2.5 rounded-[8px] border border-hairline bg-obsidian/60 p-3">
          <div className="grid grid-cols-2 items-end gap-3">
            <div className="min-w-0">
              <label htmlFor="edit-carry-in-medals" className="block text-[12px] leading-tight text-pewter">
                持込メダル（枚・任意）
              </label>
              <input
                id="edit-carry-in-medals"
                type="number"
                inputMode="numeric"
                value={carryInMedalsText}
                onChange={(e) => onChangeCarryInMedalsText(e.target.value)}
                placeholder="例：1200"
                className="mt-1 h-10 w-full min-w-0 rounded-[7px] border border-hairline bg-panel px-3 font-num text-[16px] font-semibold text-chalk placeholder:font-sans placeholder:text-[12px] placeholder:font-normal placeholder:text-pewter/45 focus:border-brass focus:outline-none"
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="edit-recovery-medals" className="block text-[12px] leading-tight text-pewter">
                回収 / 持ちメダル（枚）
              </label>
              <input
                id="edit-recovery-medals"
                type="number"
                inputMode="numeric"
                value={recoveryMedalsText}
                onChange={(e) => onChangeRecoveryMedalsText(e.target.value)}
                placeholder="例：1850"
                className="mt-1 h-10 w-full min-w-0 rounded-[7px] border border-hairline bg-panel px-3 font-num text-[16px] font-semibold text-chalk placeholder:font-sans placeholder:text-[12px] placeholder:font-normal placeholder:text-pewter/45 focus:border-brass focus:outline-none"
              />
            </div>
          </div>

          {parsedCarryIn > 0 && onChangeCarryInUsedMedalsText && (
            <div className="grid grid-cols-2 items-end gap-3">
              <div className="min-w-0">
                <label htmlFor="edit-carry-used-medals" className="block text-[11.5px] leading-tight text-pewter">
                  うち台へ投資（枚・任意）
                </label>
                <input
                  id="edit-carry-used-medals"
                  type="number"
                  inputMode="numeric"
                  value={carryInUsedMedalsText}
                  onChange={(e) => onChangeCarryInUsedMedalsText(e.target.value)}
                  placeholder={`全額 (${parsedCarryIn})`}
                  className="mt-1 h-9 w-full min-w-0 rounded-[7px] border border-hairline bg-panel px-2.5 font-num text-[15px] font-semibold text-chalk placeholder:font-sans placeholder:text-[11px] placeholder:font-normal placeholder:text-pewter/45 focus:border-brass focus:outline-none"
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="edit-machine-won-medals" className="block text-[11.5px] leading-tight text-pewter">
                  {unusedCarry > 0 ? `この台の獲得（残 ${unusedCarry}）` : 'この台の獲得（枚）'}
                </label>
                <input
                  id="edit-machine-won-medals"
                  type="number"
                  inputMode="numeric"
                  value={editMachineWonMedals !== null ? String(editMachineWonMedals) : ''}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^\d]/g, '');
                    if (!digits) {
                      onChangeRecoveryMedalsText(unusedCarry > 0 ? String(unusedCarry) : '');
                      return;
                    }
                    const won = Number.parseInt(digits, 10) || 0;
                    onChangeRecoveryMedalsText(String(unusedCarry + won));
                  }}
                  placeholder="獲得枚数"
                  className="mt-1 h-9 w-full min-w-0 rounded-[7px] border border-hairline bg-panel px-2.5 font-num text-[15px] font-semibold text-chalk placeholder:font-sans placeholder:text-[11px] placeholder:font-normal placeholder:text-pewter/45 focus:border-brass focus:outline-none"
                />
              </div>
            </div>
          )}

          {editDiffMedals !== null && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-[7px] bg-panel/80 px-2.5 py-1.5 font-num text-[11.5px]">
              <span className="text-pewter">
                投資 {formatMedals(editMachineInvestMedals)} → 獲得{' '}
                {formatMedals(editMachineWonMedals ?? 0)}
              </span>
              <span
                className={`font-bold ${
                  editDiffMedals > 0
                    ? 'text-jade'
                    : editDiffMedals < 0
                      ? 'text-crimson'
                      : 'text-pewter'
                }`}
              >
                差枚 {formatSignedMedals(editDiffMedals)}
              </span>
            </div>
          )}

          {hasUnresolvedMedals && parsedRecoveryMedals !== null && (
            <div
              className="flex flex-col gap-1.5 rounded-[8px] border px-2.5 py-2 text-[11.5px]"
              style={{
                borderColor: 'var(--warn-border)',
                backgroundColor: 'var(--warn-bg)',
              }}
            >
              <div className="flex items-start gap-1.5 text-chalk">
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  style={{ color: 'var(--warn-text)' }}
                />
                <span className="leading-snug">
                  持ち玉 {formatMedals(parsedRecoveryMedals)} が回収額に未反映です（このまま保存すると回収 ¥0 扱いになります）。
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 pl-5">
                <button
                  type="button"
                  onClick={() => {
                    onChangeRecoveryText(String(convertedMedalYen));
                    onNotify(`換金目安（${formatYen(convertedMedalYen)}）を回収額に反映しました`);
                  }}
                  className="h-9 rounded-[7px] bg-brass px-2.5 text-[11.5px] font-bold text-on-brass"
                >
                  換金 {formatYen(convertedMedalYen)} を反映
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeCarriedOutToNext(true);
                    onNotify('次の台への持ち玉移動（台移動）に切り替えました');
                  }}
                  className="h-9 rounded-[7px] border border-brass/50 bg-obsidian px-2.5 text-[11.5px] font-semibold text-brass"
                >
                  台移動にする
                </button>
              </div>
            </div>
          )}

          {showMedalCalc && (
            <MedalRateConverterPanel
              mode="full"
              title="回収枚数から換算"
              medalsText={recoveryMedalsText}
              onChangeMedalsText={onChangeRecoveryMedalsText}
              ratePer1000Text={ratePer1000Text}
              onChangeRatePer1000Text={setRatePer1000Text}
              roundUnit={roundUnit}
              onChangeRoundUnit={setRoundUnit}
              convertedYen={convertedMedalYen}
              onApplyYen={() => {
                onChangeRecoveryText(String(convertedMedalYen));
                setShowMedalCalc(false);
                onNotify(`枚数換算（${formatYen(convertedMedalYen)}）を回収額に反映しました`);
              }}
              medalsInputId="edit-calc-medals"
              rateInputId="edit-calc-rate"
              containerClassName="space-y-2 rounded-[8px] border border-brass/35 bg-panel p-3"
            />
          )}

          <label className="flex items-center gap-2 text-[12px] text-pewter">
            <input
              type="checkbox"
              checked={carriedOutToNext}
              onChange={(e) => onChangeCarriedOutToNext(e.target.checked)}
              className="h-4 w-4 accent-[var(--color-brass)]"
            />
            <span>換金せず次の台へ持ちメダル移動した</span>
          </label>
        </div>
      )}

      {showLegacyPerMachineGroup && groupMode === 'detailed' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] text-pewter">参加メンバー</span>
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
                  onChangeMembers((prev) => [
                    ...prev,
                    {
                      id: createId(),
                      name: defaultMemberLabel(prev.length),
                      sign: 1,
                      amountText: '',
                    },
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
            <div className="flex gap-1.5 rounded-[8px] border border-brass/40 bg-obsidian p-2">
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
                className="h-9 shrink-0 rounded-[8px] bg-brass px-3 text-[12px] font-bold text-on-brass"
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
                    onChangeMembers((prev) =>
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
                    aria-label="メンバーを削除"
                    onClick={() => onChangeMembers((prev) => prev.filter((x) => x.id !== m.id))}
                    className="hit-44 flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-hairline bg-panel text-pewter active:text-crimson"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <div className="grid shrink-0 grid-cols-2 overflow-hidden rounded-[8px] border border-hairline">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeMembers((prev) =>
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
                      onChangeMembers((prev) =>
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
                    onChangeMembers((prev) =>
                      prev.map((x) => (x.id === m.id ? { ...x, amountText: e.target.value } : x))
                    )
                  }
                  placeholder="金額（円）"
                  className="h-10 min-w-0 flex-1 rounded-[6px] border border-hairline bg-panel px-2.5 font-num text-[17px] font-semibold text-chalk"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {showLegacyPerMachineGroup && groupMode === 'rough_total' && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onToggleRoughTotalSign}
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
              onChange={(e) => onChangeRoughTotalText(e.target.value)}
              placeholder="全体収支"
              className="h-11 min-w-0 flex-1 rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[18px] text-chalk"
            />
          </div>
          <div>
            <label htmlFor="edit-headcount" className="block text-[12px] text-pewter">
              参加人数
            </label>
            <input
              id="edit-headcount"
              type="number"
              inputMode="numeric"
              min={2}
              value={roughHeadcountText}
              onChange={(e) => onChangeRoughHeadcountText(e.target.value)}
              className="mt-1 h-11 w-28 rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[18px] text-chalk"
            />
          </div>
        </div>
      )}

      {showLegacyPerMachineGroup && groupMode === 'rough_mine' && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onToggleRoughMineSign}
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
            onChange={(e) => onChangeRoughMineText(e.target.value)}
            placeholder="自分の最終取り分"
            className="h-11 min-w-0 flex-1 rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[18px] text-chalk"
          />
        </div>
      )}
    </section>
  );
}
