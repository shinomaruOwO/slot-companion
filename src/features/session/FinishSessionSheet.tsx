import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Bookmark,
  Calculator,
  ChevronDown,
  Coins,
  Flag,
  Users,
} from 'lucide-react';
import { db } from '../../db/database';
import { resolveExchangeMedalsPerThousand } from '../../db/normalize';
import { completeSession, deleteSession } from '../../db/repositories';
import { resolveSessionMediaKey } from '../../db/repositories/mediaAssets';
import { getFinishDetailsUsedPref, markFinishDetailsUsedPref } from '../../db/uiPrefs';
import type {
  ConfirmedSettingTag,
  EstimatedSetting,
  PlayStyle,
  SessionRecord,
} from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';
import { AmountText } from '../../components/AmountText';
import { SessionPhotoGallery } from '../../components/SessionPhotoGallery';
import { SettingTagSelector } from '../../components/SettingTagSelector';
import { SESSION_FORM_POLICY } from '../../domain/policies';
import {
  computeFinishSessionPreview,
  hasUnresolvedRecoveryMedals,
  parseExchangeRate,
  parseOptionalNonNegativeInt,
  type RoundingUnit,
} from '../../domain/sessionDraft';
import {
  shouldAutoOpenFinishDetailsSection,
  shouldAutoOpenFinishStoredSection,
  shouldShowFinishGroupSettleCta,
} from '../../domain/uxVisibility';
import {
  calcMedalsExactYen,
  calcSameDayPlaySummary,
  calcSessionProfitWithMedals,
  convertMedalsToYen,
  formatMedals,
  formatSignedMedals,
  formatYen,
  parseMedalsPerThousandYen,
  resolveLoanMedalsPerPush,
} from './calculations';
import { MedalRateConverterPanel } from './MedalRateConverterPanel';

export type FinishSheetMode = 'move' | 'cashout' | 'stored';
export type FinishNextAction = 'home' | 'next_machine' | 'keep_medals' | 'group_settle';
export interface FinishCompletedMeta {
  dateKey: string;
  hallId: string | null;
  playStyle: PlayStyle;
  carryOutMedals?: number | null;
}

interface FinishSessionSheetProps {
  open: boolean;
  initialMode?: FinishSheetMode;
  session: SessionRecord | null;
  onClose: () => void;
  onCompleted: (action: FinishNextAction, meta: FinishCompletedMeta) => void;
  onDiscarded: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function FinishSessionSheet({
  open,
  initialMode = 'cashout',
  session,
  onClose,
  onCompleted,
  onDiscarded,
  onNotify,
}: FinishSessionSheetProps) {
  const sameDaySessions =
    useLiveQuery(
      () => (session ? db.sessions.where('dateKey').equals(session.dateKey).toArray() : []),
      [session?.dateKey]
    ) ?? [];
  const matchedHall = useLiveQuery(
    () => (session?.hallId ? db.halls.get(session.hallId) : undefined),
    [session?.hallId]
  );
  const photoCount =
    useLiveQuery(
      () =>
        session
          ? db.mediaAssets
              .where('[ownerKey+kind]')
              .equals([resolveSessionMediaKey(session.id), 'session_photo'])
              .count()
          : 0,
      [session?.id]
    ) ?? 0;

  const sameDayPlay = useMemo(
    () => (session ? calcSameDayPlaySummary(session.dateKey, sameDaySessions, session) : null),
    [session, sameDaySessions]
  );

  const [mode, setMode] = useState<FinishSheetMode>(initialMode);
  const [cashInvestText, setCashInvestText] = useState(
    String(session?.cashInvestment ?? session?.myInvestment ?? 0)
  );
  const [storedInvestMedalsText, setStoredInvestMedalsText] = useState(
    String(session?.storedMedalInvestment ?? 0)
  );
  const [recoveryText, setRecoveryText] = useState('');
  const [storedOutMedalsText, setStoredOutMedalsText] = useState('');
  const [carryInUsedText, setCarryInUsedText] = useState('');
  const [recoveryManuallyEdited, setRecoveryManuallyEdited] = useState(false);
  const [storedOutManuallyEdited, setStoredOutManuallyEdited] = useState(false);
  const [confirmedSetting, setConfirmedSetting] = useState<ConfirmedSettingTag | null>(
    session?.confirmedSetting ?? null
  );
  const [estimatedSetting, setEstimatedSetting] = useState<EstimatedSetting | null>(
    session?.estimatedSetting ?? null
  );
  const [memo, setMemo] = useState(session?.memo ?? '');

  // 獲得枚数 → 円換算補助
  const [showMedalCalc, setShowMedalCalc] = useState(false);
  const [medalsText, setMedalsText] = useState('');
  const [ratePer1000Text, setRatePer1000Text] = useState(
    String(SESSION_FORM_POLICY.defaultExchangeMedalsPer1000Yen)
  );
  const [roundUnit, setRoundUnit] = useState<RoundingUnit>(
    SESSION_FORM_POLICY.defaultRoundingUnitYen
  );
  const [moveDetailsOpen, setMoveDetailsOpen] = useState(false);
  const [storedSectionOpen, setStoredSectionOpen] = useState(false);
  const [detailsSectionOpen, setDetailsSectionOpen] = useState(false);

  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [saving, setSaving] = useState(false);

  const [syncedSessionKey, setSyncedSessionKey] = useState('');
  const currentKey =
    session && open
      ? `${session.id}:${initialMode}:${session.myInvestment}:${session.cashInvestment ?? ''}:${session.storedMedalInvestment ?? ''}:${session.carryInMedals ?? ''}:${session.carryInUsedMedals ?? ''}:${session.recoveryMedals ?? ''}:${session.memo}:${session.confirmedSetting ?? ''}:${session.estimatedSetting ?? ''}`
      : '';
  if (open && session && currentKey !== syncedSessionKey) {
    setSyncedSessionKey(currentKey);
    setMode(initialMode);
    const initStoredIn = session.storedMedalInvestment ?? 0;
    const initCash =
      session.cashInvestment !== undefined
        ? session.cashInvestment
        : Math.max(0, session.myInvestment - initStoredIn * 20);
    setCashInvestText(String(initCash));
    setStoredInvestMedalsText(initStoredIn > 0 ? String(initStoredIn) : '');
    setCarryInUsedText(
      session.carryInUsedMedals !== null && session.carryInUsedMedals !== undefined
        ? String(session.carryInUsedMedals)
        : ''
    );
    setRecoveryText('');
    setStoredOutMedalsText('');
    setRecoveryManuallyEdited(false);
    setStoredOutManuallyEdited(false);
    setConfirmedSetting(session.confirmedSetting ?? null);
    setEstimatedSetting(session.estimatedSetting ?? null);
    setMemo(session.memo);
    setShowMedalCalc(false);
    setMoveDetailsOpen(false);
    setMedalsText(
      session.recoveryMedals !== null && session.recoveryMedals !== undefined
        ? String(session.recoveryMedals)
        : ''
    );
    const parsedRate =
      resolveExchangeMedalsPerThousand(session.hallSnapshot) ??
      parseMedalsPerThousandYen(session.hallSnapshot.exchangeRateLabel);
    setRatePer1000Text(String(parsedRate ?? SESSION_FORM_POLICY.defaultExchangeMedalsPer1000Yen));
    setRoundUnit(SESSION_FORM_POLICY.defaultRoundingUnitYen);
    setConfirmDiscard(false);
    setStoredSectionOpen(
      shouldAutoOpenFinishStoredSection({
        storedMedalInvestment: initStoredIn,
        parsedMedals: session.recoveryMedals ?? null,
        carryInMedals: session.carryInMedals ?? null,
        hallStoredMedals: matchedHall?.storedMedals ?? null,
      })
    );
    setDetailsSectionOpen(
      shouldAutoOpenFinishDetailsSection({
        hasExistingDetail: Boolean(
          session.confirmedSetting ||
            session.estimatedSetting ||
            session.memo.trim() ||
            photoCount > 0
        ),
        rememberedUsed: getFinishDetailsUsedPref(),
      })
    );
  } else if (!open && syncedSessionKey !== '') {
    setSyncedSessionKey('');
  }

  useEffect(() => {
    if (!open) return;
    if ((matchedHall?.storedMedals ?? 0) > 0) {
      setStoredSectionOpen(true);
    }
  }, [open, matchedHall?.storedMedals]);

  useEffect(() => {
    if (!open) return;
    if (photoCount > 0) {
      setDetailsSectionOpen(true);
    }
  }, [open, photoCount]);

  const carryInMedals =
    session?.carryInMedals && session.carryInMedals > 0 ? session.carryInMedals : null;
  const parsedCarryInUsed = useMemo(
    () => parseOptionalNonNegativeInt(carryInUsedText),
    [carryInUsedText]
  );
  const loanMedalsPerPush = session ? resolveLoanMedalsPerPush(session.hallSnapshot) : 50;

  // 枚数入力に連動して換金回収／貯メダル預入を自動反映（手動編集時のみ自動上書きを停止）
  const rawParsedMedals = parseOptionalNonNegativeInt(medalsText);
  const rawExchangeRate = parseExchangeRate(ratePer1000Text);
  const autoMedalYen = convertMedalsToYen(rawParsedMedals ?? 0, rawExchangeRate, roundUnit);

  const effectiveRecoveryText =
    mode === 'cashout' && !recoveryManuallyEdited && rawParsedMedals !== null && rawParsedMedals > 0
      ? String(autoMedalYen)
      : mode === 'stored' && !recoveryManuallyEdited
        ? ''
        : recoveryText;

  const effectiveStoredOutText =
    mode === 'stored' && !storedOutManuallyEdited && rawParsedMedals !== null && rawParsedMedals > 0
      ? String(rawParsedMedals)
      : mode === 'cashout' && !storedOutManuallyEdited
        ? ''
        : storedOutMedalsText;

  const {
    cashInvestment,
    storedMedalInvestment,
    myRecovery,
    storedOutMedals,
    parsedMedals,
    exchangeRate,
    normalProfitResult,
    convertedMedalYen,
    carryInUsedMedals: effectiveCarryInUsed,
    unusedCarryInMedals,
    machineInvestMedals,
    machineWonMedals,
    diffMedals,
  } = useMemo(
    () =>
      computeFinishSessionPreview({
        cashInvestText,
        storedInvestMedalsText,
        recoveryText: effectiveRecoveryText,
        storedOutMedalsText: effectiveStoredOutText,
        medalsText,
        ratePer1000Text,
        roundUnit,
        carryInMedals,
        carryInUsedMedals: parsedCarryInUsed,
        loanMedalsPerPush,
      }),
    [
      cashInvestText,
      storedInvestMedalsText,
      effectiveRecoveryText,
      effectiveStoredOutText,
      medalsText,
      ratePer1000Text,
      roundUnit,
      carryInMedals,
      parsedCarryInUsed,
      loanMedalsPerPush,
    ]
  );

  if (!session) return null;

  const moveCarryMedals = parsedMedals !== null && parsedMedals > 0 ? parsedMedals : 0;
  const moveProfitResult = calcSessionProfitWithMedals({
    cashInvestment,
    storedMedalInvestment,
    carryInMedals: carryInMedals ?? 0,
    cashRecovery: 0,
    storedOutMedals: 0,
    carryOutMedals: moveCarryMedals,
    exchangeMedalsPerThousand: exchangeRate,
  });

  // 現在選択中のモードで実際に保存される収支と完全一致させる
  const effectiveThisMachineProfit =
    mode === 'move' ? moveProfitResult.netProfit : normalProfitResult.netProfit;
  const effectiveThisMachineInvestment =
    mode === 'move' ? moveProfitResult.newInvestmentYen : normalProfitResult.newInvestmentYen;

  const otherInvestment = sameDayPlay?.otherInvestment ?? 0;
  const projectedDayTotalInvestment = otherInvestment + effectiveThisMachineInvestment;
  const otherCompletedProfit = (sameDayPlay?.completedSessions ?? []).reduce(
    (sum, s) => sum + (s.groupSettlement ? s.myRecovery - s.myInvestment : s.netProfit),
    0
  );
  const projectedDayTotalProfit = otherCompletedProfit + effectiveThisMachineProfit;

  const hasUnappliedMedalsInCashout =
    mode !== 'move' &&
    hasUnresolvedRecoveryMedals({
      recoveryMedals: parsedMedals,
      myRecovery,
      storedOutMedals,
      carriedOutToNext: false,
    });

  const isGroupDay = Boolean(sameDayPlay?.isGroupDay || session.playStyle === 'group');

  const handleSelectMode = (nextMode: FinishSheetMode) => {
    setMode(nextMode);
    if (nextMode === 'cashout') {
      setRecoveryManuallyEdited(false);
      setStoredOutManuallyEdited(false);
      setStoredOutMedalsText('');
    } else if (nextMode === 'stored') {
      setRecoveryManuallyEdited(false);
      setStoredOutManuallyEdited(false);
      setRecoveryText('');
      setStoredSectionOpen(true);
    }
  };

  const adjustMoveMedals = (delta: number) => {
    const base = parsedMedals ?? 0;
    const next = Math.max(0, base + delta);
    setMedalsText(String(next));
  };

  const addRecoveryQuick = (delta: number) => {
    const next = Math.max(0, myRecovery + delta);
    setRecoveryManuallyEdited(true);
    setRecoveryText(next === 0 ? '' : String(next));
  };

  const handleApplyMedalYen = () => {
    setMode('cashout');
    setRecoveryManuallyEdited(false);
    setStoredOutManuallyEdited(false);
    setRecoveryText(String(convertedMedalYen));
    setStoredOutMedalsText('');
    setShowMedalCalc(false);
    onNotify(`枚数換算（${formatYen(convertedMedalYen)}）を換金回収額に反映しました`);
  };

  const handleApplyStoredOut = () => {
    if (!parsedMedals || parsedMedals <= 0) return;
    setMode('stored');
    setStoredOutManuallyEdited(false);
    setRecoveryManuallyEdited(false);
    setStoredOutMedalsText(String(parsedMedals));
    setRecoveryText('');
    onNotify(`${formatMedals(parsedMedals)}を貯メダル預入に反映しました`);
  };

  const handleSave = async (action: FinishNextAction) => {
    const isMoveAction = action === 'next_machine' || action === 'keep_medals';
    if (!isMoveAction && hasUnappliedMedalsInCashout) {
      onNotify('持ち玉が回収額・貯メダルに未反映です。反映または台移動を選択してください', 'error');
      return;
    }
    setSaving(true);
    try {
      const carryOut = isMoveAction && moveCarryMedals > 0;
      const finalProfitResult = calcSessionProfitWithMedals({
        cashInvestment,
        storedMedalInvestment,
        carryInMedals: carryInMedals ?? 0,
        cashRecovery: isMoveAction ? 0 : myRecovery,
        storedOutMedals: isMoveAction ? 0 : storedOutMedals,
        carryOutMedals: carryOut ? moveCarryMedals : 0,
        exchangeMedalsPerThousand: exchangeRate,
      });

      const resolvedRecoveryMedals = isMoveAction ? Math.max(moveCarryMedals, 0) : parsedMedals;

      await completeSession(session.id, {
        myInvestment: finalProfitResult.newInvestmentYen,
        cashInvestment,
        storedMedalInvestment,
        carryInUsedMedals: effectiveCarryInUsed,
        myRecovery: isMoveAction ? 0 : myRecovery,
        recoveryMedals: resolvedRecoveryMedals,
        storedOutMedals: !isMoveAction && storedOutMedals > 0 ? storedOutMedals : null,
        carriedOutToNext: carryOut,
        playStyle: session.playStyle,
        groupSettlement: null,
        netProfit: finalProfitResult.netProfit,
        confirmedSetting,
        estimatedSetting,
        memo,
      });

      if (confirmedSetting || estimatedSetting || memo.trim().length > 0 || photoCount > 0) {
        markFinishDetailsUsedPref();
      }

      onNotify(
        action === 'keep_medals' && moveCarryMedals > 0
          ? `持ち玉 ${formatMedals(moveCarryMedals)} をキープして待機します`
          : action === 'next_machine' && moveCarryMedals > 0
            ? `持ち玉 ${formatMedals(moveCarryMedals)} を引き継いで次の台を選びます`
            : action === 'next_machine'
              ? 'この台を記録しました。次の台を選んでください'
              : action === 'group_settle'
                ? '実戦を記録しました。ノリ打ち精算へ進みます'
                : '実戦を記録しました'
      );
      onCompleted(action, {
        dateKey: session.dateKey,
        hallId: session.hallId,
        playStyle: session.playStyle,
        carryOutMedals: carryOut ? moveCarryMedals : null,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = async () => {
    await deleteSession(session.id);
    onDiscarded();
    onNotify('進行中の実戦を取り消しました');
  };

  const sheetTitle =
    mode === 'move'
      ? '台移動（持ち玉で移動）'
      : mode === 'stored'
        ? '実戦を終了（貯メダル預入）'
        : '実戦を終了';

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={sheetTitle}
      subtitle={`${session.machineName}（${session.hallSnapshot.name || '店舗未設定'}）`}
      footer={
        mode === 'move' ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 rounded-[10px] border border-hairline bg-obsidian px-3 py-2 text-[12px]">
              <div>
                <span className="text-pewter">この台の差枚</span>
                <div
                  className={`font-num text-[17px] font-bold ${
                    (diffMedals ?? 0) > 0
                      ? 'text-jade'
                      : (diffMedals ?? 0) < 0
                        ? 'text-crimson'
                        : 'text-chalk'
                  }`}
                >
                  {diffMedals !== null ? formatSignedMedals(diffMedals) : '—'}
                </div>
              </div>
              <div className="text-right">
                <span className="text-pewter">引き継ぐ持ち玉</span>
                <div className="font-num text-[17px] font-bold text-brass">
                  {moveCarryMedals > 0 ? formatMedals(moveCarryMedals) : '0枚（飲まれ）'}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave('next_machine')}
              className="tactile-brass flex h-12 w-full items-center justify-center gap-1.5 rounded-[10px] bg-brass text-[15px] font-bold text-on-brass active:bg-brass-pressed"
            >
              <span>
                {saving
                  ? '保存中…'
                  : moveCarryMedals > 0
                    ? `${formatMedals(moveCarryMedals)}で次の台を選ぶ`
                    : '0枚（飲まれ）で次の台を選ぶ'}
              </span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>

            {moveCarryMedals > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave('keep_medals')}
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-[8px] border border-brass/40 bg-brass/10 text-[12.5px] font-semibold text-brass active:bg-brass/20"
              >
                <Bookmark className="h-3.5 w-3.5 shrink-0" />
                <span>{formatMedals(moveCarryMedals)}をキープして一旦待機（ホームへ）</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-end justify-between gap-2 px-1">
              <div>
                <div className="flex items-center gap-1.5 text-[11.5px] text-pewter">
                  <span>この台の収支</span>
                  {diffMedals !== null && (
                    <span
                      className={`font-num font-bold ${
                        diffMedals > 0
                          ? 'text-jade'
                          : diffMedals < 0
                            ? 'text-crimson'
                            : 'text-pewter'
                      }`}
                    >
                      ({formatSignedMedals(diffMedals)})
                    </span>
                  )}
                </div>
                <AmountText amount={effectiveThisMachineProfit} className="text-[24px] font-bold" />
              </div>
              {(sameDayPlay?.otherMachineCount ?? 0) > 0 && (
                <div className="text-right">
                  <div className="text-[11px] text-pewter">
                    本日合計（投資 {formatYen(projectedDayTotalInvestment)}）
                  </div>
                  <AmountText amount={projectedDayTotalProfit} className="text-[17px] font-bold" />
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={saving || hasUnappliedMedalsInCashout}
              onClick={() => void handleSave('home')}
              className="tactile-brass h-12 w-full rounded-[10px] bg-brass text-[16px] font-bold text-on-brass active:bg-brass-pressed disabled:opacity-45"
            >
              {saving
                ? '保存中…'
                : hasUnappliedMedalsInCashout
                  ? '持ち玉の換金／貯メダル／台移動を選択してください'
                  : '実戦を記録'}
            </button>

            {shouldShowFinishGroupSettleCta(isGroupDay) && (
              <button
                type="button"
                disabled={saving || hasUnappliedMedalsInCashout}
                onClick={() => void handleSave('group_settle')}
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-[8px] border border-brass bg-brass/16 text-[13px] font-semibold text-brass active:bg-brass/24 disabled:opacity-45"
              >
                <Users className="h-4 w-4 shrink-0" />
                <span>記録してノリ打ち精算へ進む</span>
              </button>
            )}
          </div>
        )
      }
    >
      <div className="space-y-4">
        {/* モード切替3択セグメント（台移動 vs 換金終了 vs 貯メダル） */}
        <div className="ui-segment-track grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => handleSelectMode('move')}
            className={`flex h-9 items-center justify-center gap-1 rounded-[8px] text-[12px] font-semibold transition-colors ${
              mode === 'move' ? 'bg-panel text-brass' : 'text-pewter active:text-chalk'
            }`}
          >
            <ArrowRightLeft className="h-3.5 w-3.5 shrink-0" />
            <span>台移動</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelectMode('cashout')}
            className={`flex h-9 items-center justify-center gap-1 rounded-[8px] text-[12px] font-semibold transition-colors ${
              mode === 'cashout' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
            }`}
          >
            <Flag className="h-3.5 w-3.5 shrink-0" />
            <span>換金終了</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelectMode('stored')}
            className={`flex h-9 items-center justify-center gap-1 rounded-[8px] text-[12px] font-semibold transition-colors ${
              mode === 'stored' ? 'bg-panel text-jade' : 'text-pewter active:text-chalk'
            }`}
          >
            <Coins className="h-3.5 w-3.5 shrink-0" />
            <span>貯メダル</span>
          </button>
        </div>

        {/* 本日累計サマリーバー */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-hairline bg-obsidian px-3 py-2 text-[12px]">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-brass">
              本日 {sameDayPlay?.currentMachineIndex ?? 1}台目
            </span>
            {isGroupDay && (
              <span className="rounded-[4px] bg-brass/16 px-1.5 py-0.5 text-[10px] font-bold text-brass">
                ノリ打ち
              </span>
            )}
          </div>
          <div className="font-num text-pewter">
            本日投資{' '}
            <span className="font-bold text-chalk">
              {formatYen(projectedDayTotalInvestment)}
            </span>
            {otherInvestment > 0 && (
              <span className="ml-1 text-[11px]">
                (他台 {formatYen(otherInvestment)})
              </span>
            )}
          </div>
        </div>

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

        {/* 持込メダル・台へ移した投資枚数・獲得内訳 */}
        {carryInMedals !== null && (
          <div className="space-y-2 rounded-[10px] border border-brass/30 bg-brass/10 px-3 py-2.5 text-[12px]">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-brass">
                <Coins className="h-3.5 w-3.5" />
                前の台からの持込メダル
              </span>
              <span className="font-num font-bold text-chalk">
                {formatMedals(carryInMedals)}
                {diffMedals !== null && (
                  <span
                    className={`ml-1.5 text-[11px] ${
                      diffMedals > 0
                        ? 'text-jade'
                        : diffMedals < 0
                          ? 'text-crimson'
                          : 'text-pewter'
                    }`}
                  >
                    (差枚 {formatSignedMedals(diffMedals)})
                  </span>
                )}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-brass/20 pt-2">
              <div>
                <label
                  htmlFor="finish-carry-used"
                  className="block text-[11px] text-pewter"
                >
                  うち台へ投資（枚・任意）
                </label>
                <input
                  id="finish-carry-used"
                  type="number"
                  inputMode="numeric"
                  value={carryInUsedText}
                  onChange={(e) => setCarryInUsedText(e.target.value)}
                  placeholder={`全額 (${carryInMedals})`}
                  className="mt-1 h-9 w-full rounded-[7px] border border-hairline bg-panel px-2.5 font-num text-[15px] font-semibold text-chalk placeholder:font-sans placeholder:text-[11px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="finish-machine-won"
                  className="block text-[11px] text-pewter"
                >
                  {unusedCarryInMedals > 0
                    ? `この台の獲得（カード残 ${unusedCarryInMedals}）`
                    : 'この台の獲得（枚）'}
                </label>
                <input
                  id="finish-machine-won"
                  type="number"
                  inputMode="numeric"
                  value={machineWonMedals !== null ? String(machineWonMedals) : ''}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^\d]/g, '');
                    if (!digits) {
                      setMedalsText(unusedCarryInMedals > 0 ? String(unusedCarryInMedals) : '');
                      return;
                    }
                    const won = Number.parseInt(digits, 10) || 0;
                    setMedalsText(String(unusedCarryInMedals + won));
                  }}
                  placeholder="獲得枚数"
                  className="mt-1 h-9 w-full rounded-[7px] border border-hairline bg-panel px-2.5 font-num text-[15px] font-semibold text-chalk placeholder:font-sans placeholder:text-[11px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                />
              </div>
            </div>

            {effectiveCarryInUsed !== null && machineWonMedals !== null && (
              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-num text-pewter">
                <span>
                  この台：投資 <strong className="text-chalk">{formatMedals(machineInvestMedals)}</strong> → 獲得{' '}
                  <strong className="text-chalk">{formatMedals(machineWonMedals)}</strong>
                </span>
                <span>
                  カード残 {formatMedals(unusedCarryInMedals)} ＋ 獲得 ={' '}
                  <strong className="text-brass">{formatMedals(parsedMedals ?? 0)}</strong>
                </span>
              </div>
            )}
          </div>
        )}

        {mode === 'move' ? (
          /* ================= モード1：台移動（枚数管理特化） ================= */
          <div className="space-y-3">
            <div className="space-y-2.5 rounded-[10px] border border-brass/35 bg-obsidian/80 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="finish-medals"
                  className="inline-flex items-center gap-1.5 text-[13px] font-bold text-chalk"
                >
                  <Coins className="h-4 w-4 text-brass" />
                  今の持ちメダル（枚）
                </label>
                {moveCarryMedals > 0 && (
                  <span className="font-num text-[11.5px] text-pewter">
                    換金目安 {formatYen(convertedMedalYen)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    id="finish-medals"
                    type="number"
                    inputMode="numeric"
                    value={medalsText}
                    onChange={(e) => setMedalsText(e.target.value)}
                    placeholder="0（飲まれたら空または0）"
                    className="h-12 w-full rounded-[8px] border border-hairline bg-panel pr-9 pl-3 font-num text-[22px] font-bold text-chalk placeholder:font-sans placeholder:text-[12px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[12px] text-pewter">
                    枚
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMedalsText('0')}
                  className="h-12 shrink-0 rounded-[8px] border border-hairline bg-panel px-3 text-[12px] font-semibold text-pewter active:text-chalk"
                >
                  0枚
                </button>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {([-100, 100, 500, 1000] as const).map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    onClick={() => adjustMoveMedals(delta)}
                    className={`h-9 rounded-[8px] border font-num text-[12.5px] font-semibold active:opacity-80 ${
                      delta < 0
                        ? 'border-hairline bg-panel text-pewter'
                        : 'border-brass/30 bg-brass/12 text-brass'
                    }`}
                  >
                    {delta > 0 ? `+${delta}` : delta}
                  </button>
                ))}
              </div>

              <p className="text-[11px] leading-relaxed text-pewter">
                途中の台移動では現金換算せず、持ち玉の枚数だけを次の台へ引き継ぎます（最後に換金するときにまとめて確定できます）。
              </p>
            </div>

            {/* この台の投資確認（折りたたみ） */}
            <div className="overflow-hidden rounded-[8px] border border-hairline bg-obsidian/60">
              <button
                type="button"
                aria-expanded={moveDetailsOpen}
                onClick={() => setMoveDetailsOpen((v) => !v)}
                className="flex h-10 w-full items-center justify-between gap-2 px-3 text-[12px]"
              >
                <span className="text-pewter">
                  この台の投資：
                  <span className="ml-1 font-num font-semibold text-chalk">
                    現金 {formatYen(cashInvestment)}
                    {storedMedalInvestment > 0 && ` ＋ 貯${formatMedals(storedMedalInvestment)}`}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-brass">
                  <span>修正</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      moveDetailsOpen ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>
              {moveDetailsOpen && (
                <div className="grid grid-cols-2 gap-3 border-t border-hairline p-3">
                  <div>
                    <label htmlFor="finish-cash-invest" className="block text-[11.5px] text-pewter">
                      現金投資（円）
                    </label>
                    <input
                      id="finish-cash-invest"
                      type="number"
                      inputMode="numeric"
                      value={cashInvestText}
                      onChange={(e) => setCashInvestText(e.target.value)}
                      className="mt-1 h-10 w-full rounded-[8px] border border-hairline bg-panel px-3 font-num text-[17px] font-semibold text-chalk focus:border-brass focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="finish-stored-invest" className="block text-[11.5px] text-pewter">
                      貯メダル投資（枚）
                    </label>
                    <input
                      id="finish-stored-invest"
                      type="number"
                      inputMode="numeric"
                      value={storedInvestMedalsText}
                      onChange={(e) => setStoredInvestMedalsText(e.target.value)}
                      placeholder="0"
                      className="mt-1 h-10 w-full rounded-[8px] border border-hairline bg-panel px-3 font-num text-[17px] font-semibold text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ================= モード2：換金・貯メダル終了 ================= */
          <div className="space-y-3.5">
            {storedSectionOpen ? (
              <>
                {/* 回収枚数 / 持ちメダル */}
                <div className="space-y-2 rounded-[8px] border border-hairline bg-obsidian/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="finish-medals"
                      className="inline-flex items-center gap-1.5 text-[12px] font-medium text-chalk"
                    >
                      <Coins className="h-3.5 w-3.5 text-brass" />
                      持ちメダル / 回収枚数（枚）
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowMedalCalc((v) => !v)}
                      className={`hit-44 inline-flex h-8 items-center gap-1 rounded-[8px] px-2 text-[11.5px] font-medium ${
                        showMedalCalc ? 'bg-brass/20 text-brass' : 'text-pewter active:text-brass'
                      }`}
                    >
                      <Calculator className="h-3 w-3" />
                      レート設定 ({ratePer1000Text}枚/1k)
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      id="finish-medals"
                      type="number"
                      inputMode="numeric"
                      value={medalsText}
                      onChange={(e) => setMedalsText(e.target.value)}
                      placeholder="例：1850（任意）"
                      className="h-10 min-w-[110px] flex-1 rounded-[7px] border border-hairline bg-panel px-3 font-num text-[18px] font-semibold text-chalk placeholder:font-sans placeholder:text-[12px] placeholder:font-normal placeholder:text-pewter/45 focus:border-brass focus:outline-none"
                    />
                    {parsedMedals !== null && parsedMedals > 0 && (
                      <div className="flex shrink-0 gap-1.5">
                        <button
                          type="button"
                          onClick={handleApplyMedalYen}
                          className="h-10 rounded-[7px] bg-brass px-2.5 text-[11.5px] font-bold text-on-brass active:bg-brass-pressed"
                        >
                          換金 {formatYen(convertedMedalYen)}
                        </button>
                        <button
                          type="button"
                          onClick={handleApplyStoredOut}
                          className="h-10 rounded-[7px] border border-jade/50 bg-jade/15 px-2.5 text-[11.5px] font-bold text-jade active:bg-jade/25"
                        >
                          貯メダル預入
                        </button>
                      </div>
                    )}
                  </div>

                  {hasUnappliedMedalsInCashout && parsedMedals !== null && (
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
                          持ち玉 {formatMedals(parsedMedals)} がまだ換金／貯メダルに反映されていません（このまま記録すると回収 ¥0 扱いになります）。
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pl-5">
                        <button
                          type="button"
                          onClick={handleApplyMedalYen}
                          className="h-9 rounded-[7px] bg-brass px-2.5 text-[11.5px] font-bold text-on-brass"
                        >
                          換金 {formatYen(convertedMedalYen)} を反映
                        </button>
                        <button
                          type="button"
                          onClick={handleApplyStoredOut}
                          className="h-9 rounded-[7px] border border-jade/50 bg-jade/15 px-2.5 text-[11.5px] font-bold text-jade"
                        >
                          貯メダル預入へ切替
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectMode('move')}
                          className="h-9 rounded-[7px] border border-brass/50 bg-obsidian px-2.5 text-[11.5px] font-semibold text-brass"
                        >
                          台移動へ切替
                        </button>
                      </div>
                    </div>
                  )}

                  {showMedalCalc && (
                    <MedalRateConverterPanel
                      mode="rate-only"
                      ratePer1000Text={ratePer1000Text}
                      onChangeRatePer1000Text={setRatePer1000Text}
                      roundUnit={roundUnit}
                      onChangeRoundUnit={setRoundUnit}
                    />
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="finish-cash-invest" className="block text-[12px] text-pewter">
                      現金投資（円）
                    </label>
                    <input
                      id="finish-cash-invest"
                      type="number"
                      inputMode="numeric"
                      value={cashInvestText}
                      onChange={(e) => setCashInvestText(e.target.value)}
                      className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[20px] font-semibold text-chalk focus:border-brass focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="finish-stored-invest" className="block text-[12px] text-pewter">
                      貯メダル投資（枚）
                    </label>
                    <input
                      id="finish-stored-invest"
                      type="number"
                      inputMode="numeric"
                      value={storedInvestMedalsText}
                      onChange={(e) => setStoredInvestMedalsText(e.target.value)}
                      placeholder="0"
                      className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[20px] font-semibold text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none"
                    />
                    {storedMedalInvestment > 0 && (
                      <div className="mt-0.5 font-num text-[10.5px] text-jade">
                        換算 {formatYen(calcMedalsExactYen(storedMedalInvestment, exchangeRate))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="finish-recovery" className="block text-[12px] text-pewter">
                      換金回収（円）
                      {mode === 'cashout' &&
                        !recoveryManuallyEdited &&
                        parsedMedals !== null &&
                        parsedMedals > 0 && (
                          <span className="ml-1 text-[10.5px] font-semibold text-brass">自動換算</span>
                        )}
                    </label>
                    <input
                      id="finish-recovery"
                      type="number"
                      inputMode="numeric"
                      value={effectiveRecoveryText}
                      onChange={(e) => {
                        setRecoveryManuallyEdited(true);
                        setRecoveryText(e.target.value);
                      }}
                      placeholder="0"
                      className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[20px] font-semibold text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="finish-stored-out" className="block text-[12px] text-pewter">
                      貯メダル預入（枚）
                      {mode === 'stored' &&
                        !storedOutManuallyEdited &&
                        parsedMedals !== null &&
                        parsedMedals > 0 && (
                          <span className="ml-1 text-[10.5px] font-semibold text-jade">自動反映</span>
                        )}
                    </label>
                    <input
                      id="finish-stored-out"
                      type="number"
                      inputMode="numeric"
                      value={effectiveStoredOutText}
                      onChange={(e) => {
                        setStoredOutManuallyEdited(true);
                        setStoredOutMedalsText(e.target.value);
                      }}
                      placeholder="0"
                      className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[20px] font-semibold text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none"
                    />
                    {storedOutMedals > 0 && (
                      <div className="mt-0.5 font-num text-[10.5px] text-jade">
                        換算 {formatYen(calcMedalsExactYen(storedOutMedals, exchangeRate))}
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="finish-cash-invest" className="block text-[12px] text-pewter">
                    現金投資（円）
                  </label>
                  <input
                    id="finish-cash-invest"
                    type="number"
                    inputMode="numeric"
                    value={cashInvestText}
                    onChange={(e) => setCashInvestText(e.target.value)}
                    className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[20px] font-semibold text-chalk focus:border-brass focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="finish-recovery" className="block text-[12px] text-pewter">
                    換金回収（円）
                  </label>
                  <input
                    id="finish-recovery"
                    type="number"
                    inputMode="numeric"
                    value={effectiveRecoveryText}
                    onChange={(e) => {
                      setRecoveryManuallyEdited(true);
                      setRecoveryText(e.target.value);
                    }}
                    placeholder="0"
                    className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[20px] font-semibold text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* 回収額クイック加算ボタン（加算対象を明示） */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-pewter">
                換金回収（円）をクイック調整
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryManuallyEdited(true);
                    setRecoveryText('0');
                  }}
                  className="h-9 rounded-[8px] border border-hairline bg-surface-container text-[12px] text-pewter active:bg-panel-raised"
                >
                  0円
                </button>
                <button
                  type="button"
                  onClick={() => addRecoveryQuick(1000)}
                  className="h-9 rounded-[8px] border border-hairline bg-surface-container font-num text-[13px] font-medium text-chalk active:bg-panel-raised"
                >
                  +1k
                </button>
                <button
                  type="button"
                  onClick={() => addRecoveryQuick(5000)}
                  className="h-9 rounded-[8px] border border-hairline bg-surface-container font-num text-[13px] font-medium text-chalk active:bg-panel-raised"
                >
                  +5k
                </button>
                <button
                  type="button"
                  onClick={() => addRecoveryQuick(10000)}
                  className="h-9 rounded-[8px] border border-hairline bg-surface-container font-num text-[13px] font-medium text-chalk active:bg-panel-raised"
                >
                  +10k
                </button>
              </div>
            </div>

            {!storedSectionOpen && (
              <button
                type="button"
                aria-expanded={false}
                onClick={() => setStoredSectionOpen(true)}
                className="flex h-10 w-full items-center justify-between rounded-[8px] border border-hairline bg-obsidian/70 px-3 text-[12px] font-semibold text-pewter active:text-chalk"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Coins className="h-3.5 w-3.5 text-brass" />
                  <span>貯メダル・獲得枚数から入力（任意）</span>
                </span>
                <ChevronDown className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {/* 設定・メモ・写真の段階的開示 */}
        {detailsSectionOpen ? (
          <div className="space-y-4">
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
                className="mt-1.5 w-full rounded-[8px] border border-hairline bg-surface-container px-3 py-2 text-[16px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none sm:text-[14px]"
              />
            </div>

            <SessionPhotoGallery sessionId={session.id} compact onNotify={onNotify} />
          </div>
        ) : (
          <button
            type="button"
            aria-expanded={false}
            onClick={() => setDetailsSectionOpen(true)}
            className="flex h-10 w-full items-center justify-between rounded-[8px] border border-hairline bg-obsidian/70 px-3 text-[12px] font-semibold text-pewter active:text-chalk"
          >
            <span>設定タグ・メモ・写真を追加（任意）</span>
            <ChevronDown className="h-4 w-4" />
          </button>
        )}

        {/* 誤開始の取り消し（主ボタンから余白を空けて誤タップ防止） */}
        <div className="mt-6 border-t border-hairline pt-4">
          {confirmDiscard ? (
            <div className="flex items-center justify-between gap-2 rounded-[10px] border border-crimson/50 bg-crimson/10 px-3 py-2">
              <span className="text-[12px] text-chalk">記録を残さず破棄しますか？</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDiscard(false)}
                  className="h-9 rounded-[8px] border border-hairline bg-obsidian px-3 text-[12px] text-pewter"
                >
                  戻る
                </button>
                <button
                  type="button"
                  onClick={() => void handleDiscard()}
                  className="h-9 rounded-[8px] bg-crimson px-3 text-[12px] font-semibold text-on-brass"
                >
                  破棄する
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDiscard(true)}
              className="hit-44 inline-flex h-10 items-center rounded-[10px] px-2 text-[12.5px] font-medium text-crimson/90 underline decoration-crimson/40 underline-offset-4 active:bg-crimson/10"
            >
              この実戦を記録せず取り消す
            </button>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
