import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, Calculator, Plus } from 'lucide-react';
import { db } from '../../db/database';
import {
  buildHallSnapshotFromPreset,
  resolveExchangeMedalsPerThousand,
} from '../../db/normalize';
import {
  createCompletedSession,
} from '../../db/repositories';
import type { ConfirmedSettingTag, EstimatedSetting } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';
import { CompactSelect } from '../../components/CompactSelect';
import { FieldError, OptionalBadge, RequiredBadge } from '../../components/FormFieldMeta';
import { AmountText } from '../../components/AmountText';
import { SettingTagSelector } from '../../components/SettingTagSelector';
import { SESSION_FORM_POLICY } from '../../domain/policies';
import {
  buildUnsetHallSnapshot,
  computeManualSessionPreview,
  hasUnresolvedRecoveryMedals,
  parseOptionalNonNegativeInt,
  resolveDefaultHallIdForDate,
  type RoundingUnit,
} from '../../domain/sessionDraft';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import {
  formatMedals,
  formatSignedMedals,
  formatYen,
  parseMedalsPerThousandYen,
} from './calculations';
import { MachinePickerList } from './MachinePickerList';
import { MedalRateConverterPanel } from './MedalRateConverterPanel';
import { QuickHallCreateForm } from './QuickHallCreateForm';
import { useMachinePicker } from './useMachinePicker';

interface ManualSessionSheetProps {
  open: boolean;
  defaultDateKey: string;
  onClose: () => void;
  onCreated: (dateKey: string, keepOpen: boolean) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function ManualSessionSheet({
  open,
  defaultDateKey,
  onClose,
  onCreated,
  onNotify,
}: ManualSessionSheetProps) {
  const halls = useLiveQuery(() => db.halls.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const allSessions = useLiveQuery(() => db.sessions.toArray(), []) ?? [];

  const [dateKey, setDateKey] = useState(defaultDateKey);
  const [selectedHallId, setSelectedHallId] = useState<string>('none');
  const [creatingHall, setCreatingHall] = useState(false);

  const [investmentText, setInvestmentText] = useState('');
  const [recoveryText, setRecoveryText] = useState('');
  const [carryInMedalsText, setCarryInMedalsText] = useState('');
  const [carryInUsedMedalsText, setCarryInUsedMedalsText] = useState('');
  const [carriedOutToNext, setCarriedOutToNext] = useState(false);
  const [confirmedSetting, setConfirmedSetting] = useState<ConfirmedSettingTag | null>(null);
  const [estimatedSetting, setEstimatedSetting] = useState<EstimatedSetting | null>(null);
  const [memo, setMemo] = useState('');

  const [showMedalCalc, setShowMedalCalc] = useState(false);
  const [medalsText, setMedalsText] = useState('');
  const [ratePer1000Text, setRatePer1000Text] = useState(
    String(SESSION_FORM_POLICY.defaultExchangeMedalsPer1000Yen)
  );
  const [roundUnit, setRoundUnit] = useState<RoundingUnit>(
    SESSION_FORM_POLICY.defaultRoundingUnitYen
  );
  const [saving, setSaving] = useState(false);
  const [dateError, setDateError] = useState<string | null>(null);
  const dateInputRef = useRef<HTMLInputElement | null>(null);

  const picker = useMachinePicker({
    active: open,
    onNotify,
  });

  const listSwipe = useHorizontalSwipe({
    enabled: open && !creatingHall,
    onSwipeLeft: () => {
      if (picker.machineTab === 'favorites') {
        picker.selectTab('catalog');
      }
    },
    onSwipeRight: () => {
      if (picker.machineTab === 'catalog') {
        picker.selectTab('favorites');
      }
    },
  });

  const defaultHallId = useMemo(() => {
    const hallIds = new Set(halls.map((h) => h.id));
    return resolveDefaultHallIdForDate(allSessions, hallIds, defaultDateKey);
  }, [allSessions, halls, defaultDateKey]);

  const [wasOpen, setWasOpen] = useState(false);
  if (open && !wasOpen) {
    setWasOpen(true);
    setDateKey(defaultDateKey);
    setSelectedHallId(defaultHallId);
    const defaultHall = halls.find((h) => h.id === defaultHallId);
    const defaultRate = defaultHall
      ? resolveExchangeMedalsPerThousand(defaultHall)
      : SESSION_FORM_POLICY.defaultExchangeMedalsPer1000Yen;
    setRatePer1000Text(String(defaultRate));
    setCreatingHall(false);
    setInvestmentText('');
    setRecoveryText('');
    setCarryInMedalsText('');
    setCarryInUsedMedalsText('');
    setCarriedOutToNext(false);
    setConfirmedSetting(null);
    setDateError(null);
    setEstimatedSetting(null);
    setMemo('');
    setShowMedalCalc(false);
    setMedalsText('');
  } else if (!open && wasOpen) {
    setWasOpen(false);
  }

  const selectedHall = useMemo(
    () => halls.find((h) => h.id === selectedHallId) ?? null,
    [halls, selectedHallId]
  );

  const { myInvestment, myRecovery, netProfit: previewNetProfit, convertedMedalYen } = useMemo(
    () =>
      computeManualSessionPreview({
        investmentText,
        recoveryText,
        medalsText,
        ratePer1000Text,
        roundUnit,
        carryInMedalsText,
        carriedOutToNext,
      }),
    [
      investmentText,
      recoveryText,
      medalsText,
      ratePer1000Text,
      roundUnit,
      carryInMedalsText,
      carriedOutToNext,
    ]
  );

  const parsedCarryIn = parseOptionalNonNegativeInt(carryInMedalsText) ?? 0;
  const parsedCarryUsed = parseOptionalNonNegativeInt(carryInUsedMedalsText);
  const parsedMedals = parseOptionalNonNegativeInt(medalsText);
  const manualLoanMedals = selectedHall?.loanMedals ?? 50;
  const manualCashInMedals =
    myInvestment > 0 ? Math.round((myInvestment / 1000) * manualLoanMedals) : 0;
  const manualEffectiveUsed =
    parsedCarryIn > 0 && parsedCarryUsed !== null
      ? Math.min(parsedCarryIn, parsedCarryUsed)
      : null;
  const manualUnusedCarry =
    manualEffectiveUsed !== null ? Math.max(0, parsedCarryIn - manualEffectiveUsed) : 0;
  const manualInvestMedals =
    manualEffectiveUsed !== null
      ? manualEffectiveUsed + manualCashInMedals
      : parsedCarryIn + manualCashInMedals;
  const manualWonMedals =
    parsedMedals !== null
      ? manualEffectiveUsed !== null
        ? Math.max(0, parsedMedals - manualUnusedCarry)
        : parsedMedals
      : null;
  const manualDiffMedals =
    parsedMedals !== null ? parsedMedals - (parsedCarryIn + manualCashInMedals) : null;
  const hasUnresolvedMedals = hasUnresolvedRecoveryMedals({
    recoveryMedals: parsedMedals,
    myRecovery,
    carriedOutToNext,
  });

  const resetInputsForNext = (nextCarryIn?: number | null) => {
    picker.clearSelection();
    picker.changeQuery('');
    picker.setMachineError(null);
    setInvestmentText('');
    setRecoveryText('');
    setCarryInMedalsText(nextCarryIn && nextCarryIn > 0 ? String(nextCarryIn) : '');
    setCarryInUsedMedalsText('');
    setCarriedOutToNext(false);
    setConfirmedSetting(null);
    setDateError(null);
    setEstimatedSetting(null);
    setMemo('');
    setShowMedalCalc(false);
    setMedalsText('');
  };

  const handleSubmit = async (keepOpen: boolean) => {
    const nextDateErr = !dateKey ? '稼働日を選択してください' : null;
    const selection = picker.resolveSelection();
    const nextMachineErr = !selection
      ? '一覧から機種を選択するか、自由入力で確定してください'
      : null;
    setDateError(nextDateErr);
    picker.setMachineError(nextMachineErr);
    if (nextDateErr) {
      dateInputRef.current?.focus();
      return;
    }
    if (nextMachineErr || !selection) {
      picker.searchInputRef.current?.focus();
      return;
    }

    setSaving(true);
    try {
      const hallSnapshot = selectedHall
        ? buildHallSnapshotFromPreset(selectedHall)
        : buildUnsetHallSnapshot();

      const parsedCarryInVal = parseOptionalNonNegativeInt(carryInMedalsText);
      const parsedCarryUsedVal = parseOptionalNonNegativeInt(carryInUsedMedalsText);
      const parsedRecoveryMedals = parseOptionalNonNegativeInt(medalsText);

      await createCompletedSession({
        dateKey,
        hallId: selectedHall?.id ?? null,
        hallSnapshot,
        machineId: selection.machineId,
        machineName: selection.machineName,
        machineCategory: selection.machineCategory,
        playStyle: 'solo',
        myInvestment,
        myRecovery,
        carryInMedals: parsedCarryInVal && parsedCarryInVal > 0 ? parsedCarryInVal : null,
        carryInUsedMedals: parsedCarryUsedVal,
        recoveryMedals: parsedRecoveryMedals,
        carriedOutToNext,
        groupSettlement: null,
        netProfit: previewNetProfit,
        confirmedSetting,
        estimatedSetting,
        memo,
      });

      onNotify('実戦を記録しました');
      onCreated(dateKey, keepOpen);
      if (keepOpen) {
        resetInputsForNext(carriedOutToNext ? parsedRecoveryMedals : null);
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
              onClick={() => void handleSubmit(true)}
              className="h-12 flex-1 rounded-[10px] border border-hairline bg-panel text-[13px] font-semibold text-chalk active:bg-panel-raised"
            >
              保存して次へ
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSubmit(false)}
              className="tactile-brass h-12 flex-[1.4] rounded-[10px] bg-brass text-[15px] font-bold text-on-brass active:bg-brass-pressed"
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
          <label htmlFor="manual-date" className="flex items-center text-[13px] font-medium text-pewter">
            稼働日
            <RequiredBadge />
          </label>
          <input
            ref={dateInputRef}
            id="manual-date"
            type="date"
            value={dateKey}
            aria-invalid={Boolean(dateError)}
            aria-describedby={dateError ? 'manual-date-error' : undefined}
            onChange={(e) => {
              setDateKey(e.target.value);
              if (dateError && e.target.value) setDateError(null);
            }}
            className={`mt-1 block h-11 w-full max-w-full min-w-0 appearance-none rounded-[8px] border bg-obsidian px-3 font-num text-[15px] text-chalk focus:outline-none ${
              dateError ? 'border-crimson focus:border-crimson' : 'border-hairline focus:border-brass'
            }`}
          />
          <FieldError id="manual-date-error" message={dateError} />
        </div>

        {/* 店舗 */}
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="manual-hall" className="flex items-center text-[13px] font-medium text-pewter">
              店舗
              <OptionalBadge />
            </label>
            <button
              type="button"
              onClick={() => setCreatingHall((v) => !v)}
              className="hit-44 flex h-9 items-center gap-1 text-[12px] font-medium text-brass"
            >
              <Plus className="h-3.5 w-3.5" />
              {creatingHall ? '一覧から選ぶ' : '新規店舗を登録'}
            </button>
          </div>

          {!creatingHall ? (
            <CompactSelect
              id="manual-hall"
              value={selectedHallId}
              onChange={(val) => {
                setSelectedHallId(val);
                const found = halls.find((h) => h.id === val);
                if (found) {
                  const parsed =
                    resolveExchangeMedalsPerThousand(found) ??
                    parseMedalsPerThousandYen(found.exchangeRateLabel);
                  if (parsed) setRatePer1000Text(String(parsed));
                }
              }}
              options={[
                { value: 'none', label: '店舗を指定しない' },
                ...halls.map((hall) => ({
                  value: hall.id,
                  label: hall.exchangeRateLabel
                    ? `${hall.name}（${hall.exchangeRateLabel}）`
                    : hall.name,
                })),
              ]}
              className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-chalk"
              textClassName="text-[13.5px] font-medium"
            />
          ) : (
            <QuickHallCreateForm
              onCreated={(created) => {
                setSelectedHallId(created.id);
                setCreatingHall(false);
                onNotify(`「${created.name}」をマイページに追加しました`);
              }}
              onNotify={onNotify}
            />
          )}
        </div>

        {/* 機種選択（共通 MachinePickerList 埋め込み・二重BottomSheet禁止遵守） */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center text-[13px] font-medium text-pewter">
              機種名
              <RequiredBadge />
            </span>
            <span className="text-[11px] text-pewter">お気に入り・全機種・自由入力</span>
          </div>
          <MachinePickerList
            embedded
            allowCustomName
            machineTab={picker.machineTab}
            machineGroupFilter={picker.machineGroupFilter}
            searchOpen={picker.searchOpen}
            machineQuery={picker.machineQuery}
            searchInputRef={picker.searchInputRef}
            favoriteCount={picker.favoriteCount}
            catalogCount={picker.catalogCount}
            selectedItem={picker.selectedItem}
            selectedCustomName={picker.selectedCustomName}
            hasExactMatchInAll={picker.hasExactMatchInAll}
            togglingFavKey={picker.togglingFavKey}
            machineError={picker.machineError}
            catalogLoading={picker.catalogLoading}
            catalogError={picker.catalogError}
            activeListItems={picker.activeListItems}
            listSwipe={listSwipe}
            onSelectTab={picker.selectTab}
            onChangeGroupFilter={picker.changeGroupFilter}
            onToggleSearchOpen={picker.toggleSearchOpen}
            onChangeQuery={picker.changeQuery}
            onToggleFavoriteItem={(item) => void picker.toggleFavoriteItem(item)}
            onReloadCatalog={picker.reloadCatalog}
            onSelectItemKey={picker.selectItemKey}
            onSelectCustomName={picker.selectCustomName}
            onClearSelection={picker.clearSelection}
          />
        </div>

        {/* 投資・回収 */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 items-end gap-3">
            <div className="min-w-0">
              <div className="flex h-8 items-center">
                <label htmlFor="manual-invest" className="text-[12px] text-pewter">
                  投資（円）
                </label>
              </div>
              <input
                id="manual-invest"
                type="number"
                inputMode="numeric"
                value={investmentText}
                onChange={(e) => setInvestmentText(e.target.value)}
                placeholder="0"
                className="mt-1 h-11 w-full min-w-0 rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[19px] font-semibold text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none"
              />
            </div>
            <div className="min-w-0">
              <div className="flex h-8 items-center justify-between gap-1">
                <label htmlFor="manual-recovery" className="text-[12px] text-pewter">
                  回収（円）
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const parsed = selectedHall
                      ? (resolveExchangeMedalsPerThousand(selectedHall) ??
                        parseMedalsPerThousandYen(selectedHall.exchangeRateLabel))
                      : null;
                    if (parsed) setRatePer1000Text(String(parsed));
                    setShowMedalCalc((v) => !v);
                  }}
                  className="hit-44 inline-flex h-8 shrink-0 items-center gap-1 rounded-[6px] px-1.5 text-[11.5px] font-medium text-brass"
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
                className="mt-1 h-11 w-full min-w-0 rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[19px] font-semibold text-chalk placeholder:text-pewter/40 focus:border-brass focus:outline-none"
              />
            </div>
          </div>

          {/* 枚数（任意：持ち込み・回収/持ちメダル・台移動） */}
          <div className="space-y-2 rounded-[8px] border border-hairline bg-obsidian/60 p-2.5">
            <div className="grid grid-cols-2 items-end gap-2.5">
              <div className="min-w-0">
                <label htmlFor="manual-carry-in-medals" className="block text-[11px] leading-tight text-pewter">
                  持込メダル（枚・任意）
                </label>
                <input
                  id="manual-carry-in-medals"
                  type="number"
                  inputMode="numeric"
                  value={carryInMedalsText}
                  onChange={(e) => setCarryInMedalsText(e.target.value)}
                  placeholder="例：1200"
                  className="mt-1 h-10 w-full min-w-0 rounded-[8px] border border-hairline bg-panel px-2.5 font-num text-[16px] font-semibold text-chalk placeholder:font-sans placeholder:text-[12px] placeholder:font-normal placeholder:text-pewter/45 focus:border-brass focus:outline-none sm:h-9 sm:text-[15px]"
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="manual-recovery-medals" className="block text-[11px] leading-tight text-pewter">
                  回収 / 持ちメダル（枚）
                </label>
                <input
                  id="manual-recovery-medals"
                  type="number"
                  inputMode="numeric"
                  value={medalsText}
                  onChange={(e) => setMedalsText(e.target.value)}
                  placeholder="例：1850"
                  className="mt-1 h-10 w-full min-w-0 rounded-[8px] border border-hairline bg-panel px-2.5 font-num text-[16px] font-semibold text-chalk placeholder:font-sans placeholder:text-[12px] placeholder:font-normal placeholder:text-pewter/45 focus:border-brass focus:outline-none sm:h-9 sm:text-[15px]"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-[11.5px] text-pewter">
              <input
                type="checkbox"
                checked={carriedOutToNext}
                onChange={(e) => setCarriedOutToNext(e.target.checked)}
                className="h-4 w-4 accent-[var(--color-brass)]"
              />
              <span>換金せず次の台へ引き継ぐ（保存して次へ）</span>
            </label>

            {parsedCarryIn > 0 && (
              <div className="grid grid-cols-2 items-end gap-2.5 pt-0.5">
                <div className="min-w-0">
                  <label htmlFor="manual-carry-used-medals" className="block text-[11px] leading-tight text-pewter">
                    うち台へ投資（枚・任意）
                  </label>
                  <input
                    id="manual-carry-used-medals"
                    type="number"
                    inputMode="numeric"
                    value={carryInUsedMedalsText}
                    onChange={(e) => setCarryInUsedMedalsText(e.target.value)}
                    placeholder={`全額 (${parsedCarryIn})`}
                    className="mt-1 h-10 w-full min-w-0 rounded-[8px] border border-hairline bg-panel px-2.5 font-num text-[16px] font-semibold text-chalk placeholder:font-sans placeholder:text-[12px] placeholder:font-normal placeholder:text-pewter/45 focus:border-brass focus:outline-none sm:h-9 sm:text-[15px]"
                  />
                </div>
                <div className="min-w-0">
                  <label htmlFor="manual-won-medals" className="block text-[11px] leading-tight text-pewter">
                    {manualUnusedCarry > 0 ? `この台の獲得（残 ${manualUnusedCarry}）` : 'この台の獲得（枚）'}
                  </label>
                  <input
                    id="manual-won-medals"
                    type="number"
                    inputMode="numeric"
                    value={manualWonMedals !== null ? String(manualWonMedals) : ''}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/[^\d]/g, '');
                      if (!digits) {
                        setMedalsText(manualUnusedCarry > 0 ? String(manualUnusedCarry) : '');
                        return;
                      }
                      const won = Number.parseInt(digits, 10) || 0;
                      setMedalsText(String(manualUnusedCarry + won));
                    }}
                    placeholder="獲得枚数"
                    className="mt-1 h-10 w-full min-w-0 rounded-[8px] border border-hairline bg-panel px-2.5 font-num text-[16px] font-semibold text-chalk placeholder:font-sans placeholder:text-[12px] placeholder:font-normal placeholder:text-pewter/45 focus:border-brass focus:outline-none sm:h-9 sm:text-[15px]"
                  />
                </div>
              </div>
            )}

            {manualDiffMedals !== null && (
              <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-[6px] bg-panel/80 px-2.5 py-1.5 font-num text-[11.5px]">
                <span className="text-pewter">
                  投資 {formatMedals(manualInvestMedals)} → 獲得{' '}
                  {formatMedals(manualWonMedals ?? 0)}
                </span>
                <span
                  className={`font-bold ${
                    manualDiffMedals > 0
                      ? 'text-jade'
                      : manualDiffMedals < 0
                        ? 'text-crimson'
                        : 'text-pewter'
                  }`}
                >
                  差枚 {formatSignedMedals(manualDiffMedals)}
                </span>
              </div>
            )}

            {hasUnresolvedMedals && parsedMedals !== null && (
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
                    持ち玉 {formatMedals(parsedMedals)} が回収額に未反映です（このまま保存すると回収 ¥0 扱いになります）。
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 pl-5">
                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryText(String(convertedMedalYen));
                      onNotify(`換金目安（${formatYen(convertedMedalYen)}）を回収額に反映しました`);
                    }}
                    className="h-9 rounded-[7px] bg-brass px-2.5 text-[11.5px] font-bold text-on-brass"
                  >
                    換金 {formatYen(convertedMedalYen)} を反映
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCarriedOutToNext(true);
                      onNotify('次の台への持ち玉移動（台移動）に切り替えました');
                    }}
                    className="h-9 rounded-[7px] border border-brass/50 bg-obsidian px-2.5 text-[11.5px] font-semibold text-brass"
                  >
                    台移動にする
                  </button>
                </div>
              </div>
            )}
          </div>

          {showMedalCalc && (
            <MedalRateConverterPanel
              mode="full"
              medalsText={medalsText}
              onChangeMedalsText={setMedalsText}
              ratePer1000Text={ratePer1000Text}
              onChangeRatePer1000Text={setRatePer1000Text}
              roundUnit={roundUnit}
              onChangeRoundUnit={setRoundUnit}
              convertedYen={convertedMedalYen}
              onApplyYen={() => {
                setRecoveryText(String(convertedMedalYen));
                setShowMedalCalc(false);
              }}
            />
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
            className="mt-1 w-full rounded-[8px] border border-hairline bg-surface-container px-3 py-2 text-[16px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none sm:text-[14px]"
          />
        </div>
      </div>
    </BottomSheet>
  );
}
