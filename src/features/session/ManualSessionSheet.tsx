import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Calculator, Plus } from 'lucide-react';
import { db } from '../../db/database';
import {
  buildHallSnapshotFromPreset,
  resolveExchangeMedalsPerThousand,
} from '../../db/normalize';
import {
  createCompletedSession,
  createHallPreset,
} from '../../db/repositories';
import type { ConfirmedSettingTag, EstimatedSetting } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';
import { CompactSelect } from '../../components/CompactSelect';
import { FieldError, OptionalBadge, RequiredBadge } from '../../components/FormFieldMeta';
import { AmountText } from '../../components/AmountText';
import {
  ExchangeRateSelector,
  parseMedalInputText,
  type ExchangeRateDraft,
} from '../../components/ExchangeRateSelector';
import { SettingTagSelector } from '../../components/SettingTagSelector';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import {
  convertMedalsToYen,
  formatYen,
  parseMedalsPerThousandYen,
} from './calculations';
import { parseNonNegativeInt, parseOptionalNonNegativeInt } from './formParsers';
import { MachinePickerList } from './MachinePickerList';
import { useMachinePicker } from './useMachinePicker';

interface ManualSessionSheetProps {
  open: boolean;
  defaultDateKey: string;
  onClose: () => void;
  onCreated: (dateKey: string, keepOpen: boolean) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

const EMPTY_RATE_DRAFT: ExchangeRateDraft = {
  type: 'none',
  loanText: '',
  exchangeText: '',
};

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
  const [newHallName, setNewHallName] = useState('');
  const [newHallRateDraft, setNewHallRateDraft] = useState<ExchangeRateDraft>(EMPTY_RATE_DRAFT);
  const [newHallReplayMemo, setNewHallReplayMemo] = useState('');

  const [investmentText, setInvestmentText] = useState('');
  const [recoveryText, setRecoveryText] = useState('');
  const [carryInMedalsText, setCarryInMedalsText] = useState('');
  const [carriedOutToNext, setCarriedOutToNext] = useState(false);
  const [confirmedSetting, setConfirmedSetting] = useState<ConfirmedSettingTag | null>(null);
  const [estimatedSetting, setEstimatedSetting] = useState<EstimatedSetting | null>(null);
  const [memo, setMemo] = useState('');

  const [showMedalCalc, setShowMedalCalc] = useState(false);
  const [medalsText, setMedalsText] = useState('');
  const [ratePer1000Text, setRatePer1000Text] = useState('50');
  const [roundUnit, setRoundUnit] = useState<500 | 100>(500);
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
    const defaultHall = halls.find((h) => h.id === defaultHallId);
    const defaultRate = defaultHall ? resolveExchangeMedalsPerThousand(defaultHall) : 50;
    setRatePer1000Text(String(defaultRate));
    setCreatingHall(false);
    setNewHallName('');
    setNewHallRateDraft(EMPTY_RATE_DRAFT);
    setNewHallReplayMemo('');
    setInvestmentText('');
    setRecoveryText('');
    setCarryInMedalsText('');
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
    const loanMedals = parseMedalInputText(newHallRateDraft.loanText);
    const exchangeMedals =
      newHallRateDraft.type === 'equal'
        ? loanMedals
        : parseMedalInputText(newHallRateDraft.exchangeText);
    const created = await createHallPreset({
      name: newHallName,
      exchangeRateType: newHallRateDraft.type,
      loanMedals,
      exchangeMedals,
      replayMemo: newHallReplayMemo,
    });
    setSelectedHallId(created.id);
    setCreatingHall(false);
    setNewHallName('');
    setNewHallRateDraft(EMPTY_RATE_DRAFT);
    setNewHallReplayMemo('');
    onNotify(`「${created.name}」をマイリストに追加しました`);
  };

  const resetInputsForNext = (nextCarryIn?: number | null) => {
    picker.clearSelection();
    picker.changeQuery('');
    picker.setMachineError(null);
    setInvestmentText('');
    setRecoveryText('');
    setCarryInMedalsText(nextCarryIn && nextCarryIn > 0 ? String(nextCarryIn) : '');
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
        : {
            name: '店舗未設定',
            exchangeRateType: 'none' as const,
            loanMedals: null,
            exchangeMedals: null,
            exchangeRateLabel: '',
            replayMemo: '',
          };

      const parsedCarryIn = parseOptionalNonNegativeInt(carryInMedalsText);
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
        carryInMedals: parsedCarryIn && parsedCarryIn > 0 ? parsedCarryIn : null,
        recoveryMedals: parsedRecoveryMedals,
        carriedOutToNext,
        groupSettlement: null,
        netProfit: myRecovery - myInvestment,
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
            <div className="mt-1.5 space-y-2 rounded-[8px] border border-hairline bg-obsidian p-3">
              <input
                type="text"
                value={newHallName}
                onChange={(e) => setNewHallName(e.target.value)}
                placeholder="店舗名（例：アイランド秋葉原店）"
                className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk"
              />
              <ExchangeRateSelector
                compact
                value={newHallRateDraft}
                onChange={setNewHallRateDraft}
              />
              <input
                type="text"
                value={newHallReplayMemo}
                onChange={(e) => setNewHallReplayMemo(e.target.value)}
                placeholder="再プレイメモ（任意）"
                className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk"
              />
              <button
                type="button"
                onClick={() => void handleQuickCreateHall()}
                className="h-10 w-full rounded-[6px] border border-brass/50 bg-brass/15 text-[13px] font-semibold text-brass"
              >
                この店舗を保存して選択
              </button>
            </div>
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
                      ? (resolveExchangeMedalsPerThousand(selectedHall) ??
                        parseMedalsPerThousandYen(selectedHall.exchangeRateLabel))
                      : null;
                    if (parsed) setRatePer1000Text(String(parsed));
                    setShowMedalCalc((v) => !v);
                  }}
                  className="hit-44 inline-flex h-8 items-center gap-1 rounded-[6px] px-1.5 text-[11.5px] font-medium text-brass"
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

          {/* 枚数（任意：持ち込み・回収/持ちメダル・台移動） */}
          <div className="space-y-2 rounded-[8px] border border-hairline bg-obsidian/60 p-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="manual-carry-in-medals" className="block text-[11px] text-pewter">
                  持込メダル（枚・任意）
                </label>
                <input
                  id="manual-carry-in-medals"
                  type="number"
                  inputMode="numeric"
                  value={carryInMedalsText}
                  onChange={(e) => setCarryInMedalsText(e.target.value)}
                  placeholder="例：1200"
                  className="mt-1 h-9 w-full rounded-[6px] border border-hairline bg-panel px-2.5 font-num text-[15px] font-semibold text-chalk placeholder:font-sans placeholder:text-[11px] placeholder:font-normal placeholder:text-pewter/45 focus:border-brass focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="manual-recovery-medals" className="block text-[11px] text-pewter">
                  回収 / 持ちメダル（枚）
                </label>
                <input
                  id="manual-recovery-medals"
                  type="number"
                  inputMode="numeric"
                  value={medalsText}
                  onChange={(e) => setMedalsText(e.target.value)}
                  placeholder="例：1850"
                  className="mt-1 h-9 w-full rounded-[6px] border border-hairline bg-panel px-2.5 font-num text-[15px] font-semibold text-chalk placeholder:font-sans placeholder:text-[11px] placeholder:font-normal placeholder:text-pewter/45 focus:border-brass focus:outline-none"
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
              <span>換金せず次の台へ持ちメダル移動（「続けて登録」で次台に引継）</span>
            </label>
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
                  placeholder="回収枚数/1000円"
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
                      className={`h-9 rounded-[8px] border px-2.5 font-num text-[12px] ${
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
                  className="h-9 rounded-[8px] bg-brass px-3 text-[12px] font-bold text-on-brass"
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
