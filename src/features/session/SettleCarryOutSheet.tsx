import { useMemo, useState } from 'react';
import { Calculator, Coins } from 'lucide-react';
import { AmountText } from '../../components/AmountText';
import { BottomSheet } from '../../components/BottomSheet';
import { resolveExchangeMedalsPerThousand } from '../../db/normalize';
import { settleCarryOutSession } from '../../db/repositories';
import type { SessionRecord } from '../../db/types';
import { SESSION_FORM_POLICY } from '../../domain/policies';
import {
  parseExchangeRate,
  parseNonNegativeInt,
  type RoundingUnit,
} from '../../domain/sessionDraft';
import {
  calcMedalsExactYen,
  calcSessionProfitWithMedals,
  convertMedalsToYen,
  formatMedals,
  formatYen,
  parseMedalsPerThousandYen,
} from './calculations';
import { MedalRateConverterPanel } from './MedalRateConverterPanel';

interface SettleCarryOutSheetProps {
  open: boolean;
  session: SessionRecord | null;
  onClose: () => void;
  onSettled?: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function SettleCarryOutSheet({
  open,
  session,
  onClose,
  onSettled,
  onNotify,
}: SettleCarryOutSheetProps) {
  const [medalsText, setMedalsText] = useState('');
  const [recoveryText, setRecoveryText] = useState('');
  const [storedOutText, setStoredOutText] = useState('');
  const [showRate, setShowRate] = useState(false);
  const [ratePer1000Text, setRatePer1000Text] = useState(
    String(SESSION_FORM_POLICY.defaultExchangeMedalsPer1000Yen)
  );
  const [roundUnit, setRoundUnit] = useState<RoundingUnit>(
    SESSION_FORM_POLICY.defaultRoundingUnitYen
  );
  const [saving, setSaving] = useState(false);

  const [syncedKey, setSyncedKey] = useState('');
  const currentKey = open && session ? `${session.id}:${session.updatedAt}` : '';
  if (open && session && currentKey !== syncedKey) {
    setSyncedKey(currentKey);
    const medals = session.recoveryMedals ?? 0;
    const rate =
      resolveExchangeMedalsPerThousand(session.hallSnapshot) ??
      parseMedalsPerThousandYen(session.hallSnapshot.exchangeRateLabel) ??
      SESSION_FORM_POLICY.defaultExchangeMedalsPer1000Yen;
    const estYen = convertMedalsToYen(medals, rate, SESSION_FORM_POLICY.defaultRoundingUnitYen);
    setMedalsText(medals > 0 ? String(medals) : '');
    setRatePer1000Text(String(rate));
    setRoundUnit(SESSION_FORM_POLICY.defaultRoundingUnitYen);
    setRecoveryText(estYen > 0 ? String(estYen) : '');
    setStoredOutText('');
    setShowRate(false);
  } else if (!open && syncedKey !== '') {
    setSyncedKey('');
  }

  const exchangeRate = useMemo(() => parseExchangeRate(ratePer1000Text), [ratePer1000Text]);
  const medals = parseNonNegativeInt(medalsText);
  const myRecovery = parseNonNegativeInt(recoveryText);
  const storedOutMedals = parseNonNegativeInt(storedOutText);
  const convertedYen = useMemo(
    () => convertMedalsToYen(medals, exchangeRate, roundUnit),
    [medals, exchangeRate, roundUnit]
  );

  const previewProfit = useMemo(() => {
    if (!session) return 0;
    const storedIn = Math.max(0, Math.round(session.storedMedalInvestment ?? 0));
    const storedInYen = calcMedalsExactYen(storedIn, exchangeRate);
    const cashInv =
      typeof session.cashInvestment === 'number' && Number.isFinite(session.cashInvestment)
        ? Math.max(0, Math.round(session.cashInvestment))
        : Math.max(0, session.myInvestment - storedInYen);
    return calcSessionProfitWithMedals({
      cashInvestment: cashInv,
      storedMedalInvestment: storedIn,
      carryInMedals: session.carryInMedals ?? 0,
      cashRecovery: myRecovery,
      storedOutMedals,
      carryOutMedals: 0,
      exchangeMedalsPerThousand: exchangeRate,
    }).netProfit;
  }, [session, myRecovery, storedOutMedals, exchangeRate]);

  if (!session) return null;

  const handleConfirm = async () => {
    setSaving(true);
    try {
      await settleCarryOutSession(session.id, {
        myRecovery,
        recoveryMedals: Math.max(medals, 0),
        storedOutMedals: storedOutMedals > 0 ? storedOutMedals : null,
        exchangeMedalsPerThousand: exchangeRate,
      });
      onNotify(
        storedOutMedals > 0 && myRecovery === 0
          ? `キープ中の持ち玉（${formatMedals(storedOutMedals)}）を貯メダル預入で確定しました`
          : `キープ中の持ち玉を換金（${formatYen(myRecovery)}）で確定しました`
      );
      onSettled?.();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={
        session.carriedOutToNext
          ? 'キープ中の持ち玉を確定'
          : '回収枚数の換金・貯メダルを確定'
      }
      subtitle={`${session.machineName}（${session.hallSnapshot.name || '店舗未設定'}）`}
      footer={
        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between px-1">
            <span className="text-[12.5px] text-pewter">この台の確定収支</span>
            <AmountText amount={previewProfit} className="text-[24px] font-bold" />
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleConfirm()}
            className="tactile-brass h-12 w-full rounded-[10px] bg-brass text-[15px] font-bold text-on-brass active:bg-brass-pressed"
          >
            {saving ? '確定中…' : 'この内容で確定する'}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="space-y-2 rounded-[10px] border border-brass/35 bg-obsidian p-3">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="settle-carry-medals"
              className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-chalk"
            >
              <Coins className="h-3.5 w-3.5 text-brass" />
              {session.carriedOutToNext ? 'キープ中の持ち玉（枚）' : '回収枚数（枚）'}
            </label>
            <button
              type="button"
              onClick={() => setShowRate((v) => !v)}
              className={`hit-44 inline-flex h-8 items-center gap-1 rounded-[8px] px-2 text-[11.5px] font-medium ${
                showRate ? 'bg-brass/20 text-brass' : 'text-pewter active:text-brass'
              }`}
            >
              <Calculator className="h-3 w-3" />
              {ratePer1000Text}枚/1k
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="settle-carry-medals"
              type="number"
              inputMode="numeric"
              value={medalsText}
              onChange={(e) => setMedalsText(e.target.value)}
              className="h-10 min-w-[100px] flex-1 rounded-[7px] border border-hairline bg-panel px-3 font-num text-[18px] font-semibold text-chalk focus:border-brass focus:outline-none"
            />
            {medals > 0 && (
              <div className="flex shrink-0 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryText(String(convertedYen));
                    setStoredOutText('');
                  }}
                  className="h-10 rounded-[7px] bg-brass px-2.5 text-[11.5px] font-bold text-on-brass"
                >
                  換金 {formatYen(convertedYen)}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStoredOutText(String(medals));
                    setRecoveryText('');
                  }}
                  className="h-10 rounded-[7px] border border-jade/50 bg-jade/15 px-2.5 text-[11.5px] font-bold text-jade"
                >
                  貯メダル預入
                </button>
              </div>
            )}
          </div>
          {showRate && (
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
            <label htmlFor="settle-carry-recovery" className="block text-[12px] text-pewter">
              換金回収（円）
            </label>
            <input
              id="settle-carry-recovery"
              type="number"
              inputMode="numeric"
              value={recoveryText}
              onChange={(e) => setRecoveryText(e.target.value)}
              placeholder="0"
              className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[20px] font-semibold text-chalk focus:border-brass focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="settle-carry-stored" className="block text-[12px] text-pewter">
              貯メダル預入（枚）
            </label>
            <input
              id="settle-carry-stored"
              type="number"
              inputMode="numeric"
              value={storedOutText}
              onChange={(e) => setStoredOutText(e.target.value)}
              placeholder="0"
              className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[20px] font-semibold text-chalk focus:border-brass focus:outline-none"
            />
            {storedOutMedals > 0 && (
              <div className="mt-0.5 font-num text-[10.5px] text-jade">
                換算 {formatYen(calcMedalsExactYen(storedOutMedals, exchangeRate))}
              </div>
            )}
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
