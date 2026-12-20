import { useMemo, useState } from 'react';
import { ArrowRight, Calculator, Coins, Users } from 'lucide-react';
import { resolveExchangeMedalsPerThousand } from '../../db/normalize';
import { completeSession, deleteSession } from '../../db/repositories';
import type { ConfirmedSettingTag, EstimatedSetting, SessionRecord } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';
import { AmountText } from '../../components/AmountText';
import { SessionPhotoGallery } from '../../components/SessionPhotoGallery';
import { SettingTagSelector } from '../../components/SettingTagSelector';
import {
  calcMedalsExactYen,
  calcSessionProfitWithMedals,
  convertMedalsToYen,
  formatMedals,
  formatYen,
  parseMedalsPerThousandYen,
} from './calculations';

export type FinishNextAction = 'home' | 'next_machine' | 'group_settle';

interface FinishSessionSheetProps {
  open: boolean;
  session: SessionRecord | null;
  onClose: () => void;
  onCompleted: (
    action: FinishNextAction,
    meta: { dateKey: string; hallId: string | null; carryOutMedals?: number | null }
  ) => void;
  onDiscarded: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

function parseNonNegativeInt(text: string): number {
  const digits = text.replace(/[^\d]/g, '');
  if (!digits) return 0;
  return Number.parseInt(digits, 10) || 0;
}

function parseOptionalNonNegativeInt(text: string): number | null {
  const digits = text.replace(/[^\d]/g, '');
  if (!digits) return null;
  return Number.parseInt(digits, 10) || 0;
}

export function FinishSessionSheet({
  open,
  session,
  onClose,
  onCompleted,
  onDiscarded,
  onNotify,
}: FinishSessionSheetProps) {
  const [cashInvestText, setCashInvestText] = useState(
    String(session?.cashInvestment ?? session?.myInvestment ?? 0)
  );
  const [storedInvestMedalsText, setStoredInvestMedalsText] = useState(
    String(session?.storedMedalInvestment ?? 0)
  );
  const [recoveryText, setRecoveryText] = useState('');
  const [storedOutMedalsText, setStoredOutMedalsText] = useState('');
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
  const [ratePer1000Text, setRatePer1000Text] = useState('50');
  const [roundUnit, setRoundUnit] = useState<500 | 100>(500);

  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [saving, setSaving] = useState(false);

  const [syncedSessionKey, setSyncedSessionKey] = useState('');
  const currentKey =
    session && open
      ? `${session.id}:${session.myInvestment}:${session.cashInvestment ?? ''}:${session.storedMedalInvestment ?? ''}:${session.recoveryMedals ?? ''}:${session.memo}:${session.confirmedSetting ?? ''}:${session.estimatedSetting ?? ''}`
      : '';
  if (open && session && currentKey !== syncedSessionKey) {
    setSyncedSessionKey(currentKey);
    const initStoredIn = session.storedMedalInvestment ?? 0;
    const initCash =
      session.cashInvestment !== undefined
        ? session.cashInvestment
        : Math.max(0, session.myInvestment - initStoredIn * 20);
    setCashInvestText(String(initCash));
    setStoredInvestMedalsText(initStoredIn > 0 ? String(initStoredIn) : '');
    setRecoveryText('');
    setStoredOutMedalsText('');
    setConfirmedSetting(session.confirmedSetting ?? null);
    setEstimatedSetting(session.estimatedSetting ?? null);
    setMemo(session.memo);
    setShowMedalCalc(false);
    setMedalsText(
      session.recoveryMedals !== null && session.recoveryMedals !== undefined
        ? String(session.recoveryMedals)
        : ''
    );
    const parsedRate =
      resolveExchangeMedalsPerThousand(session.hallSnapshot) ??
      parseMedalsPerThousandYen(session.hallSnapshot.exchangeRateLabel);
    setRatePer1000Text(String(parsedRate ?? 50));
    setRoundUnit(500);
    setConfirmDiscard(false);
  }

  const cashInvestment = parseNonNegativeInt(cashInvestText);
  const storedMedalInvestment = parseNonNegativeInt(storedInvestMedalsText);
  const myRecovery = parseNonNegativeInt(recoveryText);
  const storedOutMedals = parseNonNegativeInt(storedOutMedalsText);
  const parsedMedals = parseOptionalNonNegativeInt(medalsText);
  const carryInMedals =
    session?.carryInMedals && session.carryInMedals > 0 ? session.carryInMedals : null;
  const exchangeRate = Number.parseFloat(ratePer1000Text) || 50;
  const isCarryOutCandidate =
    parsedMedals !== null && parsedMedals > 0 && myRecovery === 0 && storedOutMedals === 0;

  const profitPreview = useMemo(
    () =>
      calcSessionProfitWithMedals({
        cashInvestment,
        storedMedalInvestment,
        carryInMedals: carryInMedals ?? 0,
        cashRecovery: myRecovery,
        storedOutMedals,
        carryOutMedals: 0,
        exchangeMedalsPerThousand: exchangeRate,
      }),
    [
      cashInvestment,
      storedMedalInvestment,
      carryInMedals,
      myRecovery,
      storedOutMedals,
      exchangeRate,
    ]
  );

  // 「次の台へ」ボタン用（持ちメダル移動を想定したときの台収支）
  const carryOutProfitPreview = useMemo(
    () =>
      isCarryOutCandidate && parsedMedals !== null
        ? calcSessionProfitWithMedals({
            cashInvestment,
            storedMedalInvestment,
            carryInMedals: carryInMedals ?? 0,
            cashRecovery: 0,
            storedOutMedals: 0,
            carryOutMedals: parsedMedals,
            exchangeMedalsPerThousand: exchangeRate,
          }).netProfit
        : profitPreview.netProfit,
    [
      isCarryOutCandidate,
      parsedMedals,
      cashInvestment,
      storedMedalInvestment,
      carryInMedals,
      exchangeRate,
      profitPreview.netProfit,
    ]
  );
  const previewNetProfit = carryOutProfitPreview;

  const convertedMedalYen = useMemo(() => {
    const medals = parsedMedals ?? 0;
    return convertMedalsToYen(medals, exchangeRate, roundUnit);
  }, [parsedMedals, exchangeRate, roundUnit]);

  if (!session) return null;

  const addRecoveryQuick = (delta: number) => {
    const next = Math.max(0, myRecovery + delta);
    setRecoveryText(next === 0 ? '' : String(next));
  };

  const handleApplyMedalYen = () => {
    setRecoveryText(String(convertedMedalYen));
    setStoredOutMedalsText('');
    setShowMedalCalc(false);
    onNotify(`枚数換算（${formatYen(convertedMedalYen)}）を換金回収額に反映しました`);
  };

  const handleApplyStoredOut = () => {
    if (!parsedMedals || parsedMedals <= 0) return;
    setStoredOutMedalsText(String(parsedMedals));
    setRecoveryText('');
    onNotify(`${formatMedals(parsedMedals)}を貯メダル預入に反映しました`);
  };

  const handleSave = async (action: FinishNextAction) => {
    setSaving(true);
    try {
      const carryOut = action === 'next_machine' && isCarryOutCandidate;
      const finalProfitResult = calcSessionProfitWithMedals({
        cashInvestment,
        storedMedalInvestment,
        carryInMedals: carryInMedals ?? 0,
        cashRecovery: myRecovery,
        storedOutMedals: carryOut ? 0 : storedOutMedals,
        carryOutMedals: carryOut ? (parsedMedals ?? 0) : 0,
        exchangeMedalsPerThousand: exchangeRate,
      });

      await completeSession(session.id, {
        myInvestment: finalProfitResult.newInvestmentYen,
        cashInvestment,
        storedMedalInvestment,
        myRecovery,
        recoveryMedals: parsedMedals,
        storedOutMedals: !carryOut && storedOutMedals > 0 ? storedOutMedals : null,
        carriedOutToNext: carryOut,
        playStyle: 'solo',
        groupSettlement: null,
        netProfit: finalProfitResult.netProfit,
        confirmedSetting,
        estimatedSetting,
        memo,
      });

      onNotify(
        carryOut && parsedMedals !== null
          ? `持ちメダル ${formatMedals(parsedMedals)} を引き継いで次の台へ進みます`
          : action === 'next_machine'
            ? '実戦を記録しました。次の台を選んでください'
            : action === 'group_settle'
              ? '実戦を記録しました。ノリ打ち精算へ進みます'
              : '実戦を記録しました'
      );
      onCompleted(action, {
        dateKey: session.dateKey,
        hallId: session.hallId,
        carryOutMedals: carryOut ? parsedMedals : null,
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

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="実戦を終了"
      subtitle={`${session.machineName}（${session.hallSnapshot.name}）`}
      footer={
        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between px-1">
            <span className="text-[13px] text-pewter">この台の収支</span>
            <AmountText amount={previewNetProfit} className="text-[26px] font-bold" />
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('home')}
            className="tactile-brass h-12 w-full rounded-[10px] bg-brass text-[16px] font-bold text-on-brass active:bg-brass-pressed"
          >
            {saving ? '保存中…' : '実戦を記録'}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('next_machine')}
              className={`flex h-10 items-center justify-center gap-1 rounded-[8px] border px-2 text-[12px] font-semibold ${
                isCarryOutCandidate
                  ? 'border-brass bg-brass/15 text-brass active:bg-brass/25'
                  : 'border-hairline bg-panel text-chalk active:bg-panel-raised'
              }`}
            >
              <span className="truncate">
                {isCarryOutCandidate && parsedMedals !== null
                  ? `${formatMedals(parsedMedals)}で次の台へ`
                  : '記録して次の台へ'}
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-brass" />
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('group_settle')}
              className="flex h-10 items-center justify-center gap-1.5 rounded-[8px] border border-brass/40 bg-brass/10 text-[12px] font-semibold text-brass active:bg-brass/20"
            >
              <Users className="h-3.5 w-3.5" />
              <span>記録してノリ打ち精算</span>
            </button>
          </div>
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

        {/* 投資・回収・持ちメダル */}
        <div className="space-y-3.5">
          {carryInMedals !== null && (
            <div className="flex items-center justify-between rounded-[6px] border border-brass/30 bg-brass/10 px-3 py-2 text-[12px]">
              <span className="inline-flex items-center gap-1.5 font-medium text-brass">
                <Coins className="h-3.5 w-3.5" />
                前の台からの持込メダル
              </span>
              <span className="font-num font-bold text-chalk">
                {formatMedals(carryInMedals)}
                {parsedMedals !== null && (
                  <span
                    className={`ml-1.5 text-[11px] ${
                      parsedMedals - carryInMedals >= 0 ? 'text-jade' : 'text-crimson'
                    }`}
                  >
                    ({parsedMedals - carryInMedals >= 0 ? '+' : ''}
                    {(parsedMedals - carryInMedals).toLocaleString('ja-JP')}枚)
                  </span>
                )}
              </span>
            </div>
          )}

          {/* 回収枚数 / 持ちメダル（常時入力可能） */}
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
                className={`inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 text-[11px] font-medium ${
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
            {isCarryOutCandidate && (
              <p className="text-[11px] leading-snug text-brass">
                換金・貯メダル預入せず次の台へ持ち込む場合は、下の「{formatMedals(parsedMedals)}で次の台へ」を押してください。
              </p>
            )}
            {showMedalCalc && (
              <div className="flex items-end justify-between gap-2 border-t border-hairline pt-2.5">
                <div className="w-36">
                  <label className="block text-[11px] text-pewter">1,000円あたり回収枚数</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    value={ratePer1000Text}
                    onChange={(e) => setRatePer1000Text(e.target.value)}
                    className="mt-1 h-8 w-full rounded-[6px] border border-hairline bg-panel px-2 font-num text-[14px] font-semibold text-chalk focus:border-brass focus:outline-none"
                  />
                </div>
                <div className="flex gap-1 text-[11px]">
                  {([500, 100] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setRoundUnit(u)}
                      className={`h-8 rounded-[5px] border px-2 font-num ${
                        roundUnit === u
                          ? 'border-brass bg-brass/15 text-brass'
                          : 'border-hairline bg-panel text-pewter'
                      }`}
                    >
                      {u}円単位
                    </button>
                  ))}
                </div>
              </div>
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
            <div>
              <label htmlFor="finish-stored-out" className="block text-[12px] text-pewter">
                貯メダル預入（枚）
              </label>
              <input
                id="finish-stored-out"
                type="number"
                inputMode="numeric"
                value={storedOutMedalsText}
                onChange={(e) => setStoredOutMedalsText(e.target.value)}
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

        {/* 実戦写真・メモ画像 */}
        <SessionPhotoGallery sessionId={session.id} compact onNotify={onNotify} />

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
                  className="rounded-[6px] bg-crimson px-2.5 py-1 text-[12px] font-semibold text-on-brass"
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
