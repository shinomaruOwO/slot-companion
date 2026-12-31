import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronDown, Coins, History, User, Users, X } from 'lucide-react';
import { db } from '../../db/database';
import {
  buildHallSnapshotFromPreset,
  normalizeCompareKey,
  sortPresetsByOrder,
} from '../../db/normalize';
import { createHallPreset, startNewSession } from '../../db/repositories';
import type { PlayStyle, SessionRecord } from '../../db/types';
import { extractRecentMachinePicks, type RecentMachinePick } from '../../domain/recentMachines';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import {
  parseMedalInputText,
  type ExchangeRateDraft,
} from '../../components/ExchangeRateSelector';
import { isTopOverlay, pushOverlay, removeOverlay } from '../../components/overlayStack';
import {
  calcSameDayPlaySummary,
  findPreviousCarryCandidateSession,
  formatMedals,
  formatYen,
  toDateKey,
} from './calculations';
import { StartSessionHallSection } from './StartSessionHallSection';
import { MachinePickerList } from './MachinePickerList';
import { useMachinePicker } from './useMachinePicker';

interface StartSessionSheetProps {
  open: boolean;
  onClose: () => void;
  defaultDateKey?: string;
  initialHallId?: string | null;
  initialMachineId?: string | null;
  initialMachineName?: string | null;
  initialCarryInMedals?: number | null;
  initialPlayStyle?: PlayStyle | null;
  isMovingMachine?: boolean;
  onStarted: (session: SessionRecord) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

const EMPTY_RATE_DRAFT: ExchangeRateDraft = {
  type: 'none',
  loanText: '',
  exchangeText: '',
};

export function StartSessionSheet({
  open,
  onClose,
  defaultDateKey,
  initialHallId,
  initialMachineId,
  initialMachineName,
  initialCarryInMedals,
  initialPlayStyle,
  isMovingMachine = false,
  onStarted,
  onNotify,
}: StartSessionSheetProps) {
  const rawHalls = useLiveQuery(() => db.halls.toArray(), []) ?? [];
  const allSessions = useLiveQuery(() => db.sessions.toArray(), []) ?? [];
  const halls = useMemo(() => sortPresetsByOrder(rawHalls), [rawHalls]);

  const [selectedHallId, setSelectedHallId] = useState<string>('none');
  const [hallManuallyChanged, setHallManuallyChanged] = useState(false);
  const [playStyle, setPlayStyle] = useState<PlayStyle>('solo');
  const [creatingHall, setCreatingHall] = useState(false);
  const [newHallName, setNewHallName] = useState('');
  const [newHallRateDraft, setNewHallRateDraft] = useState<ExchangeRateDraft>(EMPTY_RATE_DRAFT);
  const [newHallReplayMemo, setNewHallReplayMemo] = useState('');

  const [carryInExpanded, setCarryInExpanded] = useState(false);
  const [carryInMedalsText, setCarryInMedalsText] = useState('');
  const [autoCarriedFromPending, setAutoCarriedFromPending] = useState(false);
  const [syncPrevCarryOut, setSyncPrevCarryOut] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const overlayTokenRef = useRef<symbol>(Symbol('start-session-sheet'));
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const picker = useMachinePicker({
    active: open,
    initialMachineId,
    initialMachineName: initialMachineName ?? undefined,
    onNotify,
  });

  const recentPicks = useMemo(
    () => extractRecentMachinePicks(allSessions, 3),
    [allSessions]
  );

  const [wasOpen, setWasOpen] = useState(false);
  const targetDateKey = defaultDateKey ?? toDateKey(new Date());

  const sameDayPlay = useMemo(
    () => calcSameDayPlaySummary(targetDateKey, allSessions, null),
    [targetDateKey, allSessions]
  );

  const resolvedAutoCarryIn = useMemo(() => {
    if (initialCarryInMedals && initialCarryInMedals > 0) {
      return { medals: initialCarryInMedals, fromPending: false };
    }
    const pending = sameDayPlay.pendingCarryOutSession;
    if (pending && (pending.recoveryMedals ?? 0) > 0) {
      return { medals: pending.recoveryMedals ?? 0, fromPending: true };
    }
    return { medals: null as number | null, fromPending: false };
  }, [initialCarryInMedals, sameDayPlay.pendingCarryOutSession]);

  const defaultHallId = useMemo(() => {
    if (initialHallId && halls.some((h) => h.id === initialHallId)) {
      return initialHallId;
    }
    const pendingHallId = sameDayPlay.pendingCarryOutSession?.hallId;
    if (pendingHallId && halls.some((h) => h.id === pendingHallId)) {
      return pendingHallId;
    }
    const completed = allSessions
      .filter((s) => s.status === 'completed' && s.hallId)
      .sort((a, b) => b.startedAt - a.startedAt);
    const sameDay = completed.find((s) => s.dateKey === targetDateKey);
    if (sameDay?.hallId && halls.some((h) => h.id === sameDay.hallId)) {
      return sameDay.hallId;
    }
    const latest = completed[0];
    if (latest?.hallId && halls.some((h) => h.id === latest.hallId)) {
      return latest.hallId;
    }
    return 'none';
  }, [initialHallId, sameDayPlay.pendingCarryOutSession?.hallId, allSessions, halls, targetDateKey]);

  const defaultPlayStyle: PlayStyle = useMemo(() => {
    if (initialPlayStyle) return initialPlayStyle;
    if (sameDayPlay.isGroupDay) return 'group';
    return 'solo';
  }, [initialPlayStyle, sameDayPlay.isGroupDay]);

  if (open && !wasOpen) {
    setWasOpen(true);
    setSelectedHallId(defaultHallId);
    setHallManuallyChanged(false);
    setPlayStyle(defaultPlayStyle);
    setCreatingHall(false);
    setNewHallName('');
    setNewHallRateDraft(EMPTY_RATE_DRAFT);
    setNewHallReplayMemo('');
    const hasCarryIn = Boolean(resolvedAutoCarryIn.medals && resolvedAutoCarryIn.medals > 0);
    setCarryInExpanded(hasCarryIn);
    setCarryInMedalsText(hasCarryIn ? String(resolvedAutoCarryIn.medals) : '');
    setAutoCarriedFromPending(resolvedAutoCarryIn.fromPending);
    setSyncPrevCarryOut(true);
  } else if (!open && wasOpen) {
    setWasOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const token = overlayTokenRef.current;
    pushOverlay(token);
    const handleKey = (e: KeyboardEvent) => {
      if (!isTopOverlay(token)) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      removeOverlay(token);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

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

  const selectedHall = useMemo(
    () => halls.find((h) => h.id === selectedHallId) ?? null,
    [halls, selectedHallId]
  );

  const prevCarryCandidate = useMemo(
    () =>
      findPreviousCarryCandidateSession(
        targetDateKey,
        selectedHall?.id ?? null,
        selectedHall?.name ?? null,
        allSessions
      ),
    [targetDateKey, selectedHall?.id, selectedHall?.name, allSessions]
  );

  const hallSelectOptions = useMemo(
    () => [
      { value: 'none', label: '店舗を指定しない' },
      ...halls.map((hall) => ({
        value: hall.id,
        label: hall.exchangeRateLabel ? `${hall.name}（${hall.exchangeRateLabel}）` : hall.name,
      })),
    ],
    [halls]
  );

  const handlePickRecent = (pick: RecentMachinePick) => {
    const key = normalizeCompareKey(pick.machineName);
    const matchedPreset = picker.machines.find(
      (m) => (pick.machineId && m.id === pick.machineId) || normalizeCompareKey(m.name) === key
    );
    if (matchedPreset) {
      picker.selectItemKey(`preset:${matchedPreset.id}`);
    } else {
      const matchedCatalog = picker.catalogItems.find(
        (c) => normalizeCompareKey(c.name) === key
      );
      if (matchedCatalog) {
        picker.selectItemKey(`catalog:${matchedCatalog.catalogId}`);
      } else {
        picker.selectCustomName(pick.machineName);
      }
    }

    if (!hallManuallyChanged && pick.hallId && halls.some((h) => h.id === pick.hallId)) {
      setSelectedHallId(pick.hallId);
    }
  };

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
    onNotify(`「${created.name}」をマイページに追加しました`);
  };

  const handleStart = async () => {
    const selection = picker.resolveSelection();
    if (!selection) {
      picker.setMachineError('一覧から機種を選択してください');
      return;
    }
    picker.setMachineError(null);
    setSubmitting(true);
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

      const parsedCarryInDigits = carryInMedalsText.replace(/[^\d]/g, '');
      const parsedCarryIn = parsedCarryInDigits
        ? Number.parseInt(parsedCarryInDigits, 10) || 0
        : null;

      const session = await startNewSession({
        hallId: selectedHall?.id ?? null,
        hallSnapshot,
        machineId: selection.machineId,
        machineName: selection.machineName,
        machineCategory: selection.machineCategory,
        playStyle,
        dateKey: targetDateKey,
        carryInMedals: parsedCarryIn && parsedCarryIn > 0 ? parsedCarryIn : null,
        syncPrevCarryOutSessionId:
          syncPrevCarryOut &&
          prevCarryCandidate &&
          parsedCarryIn &&
          parsedCarryIn > 0 &&
          (!prevCarryCandidate.carriedOutToNext ||
            prevCarryCandidate.recoveryMedals !== parsedCarryIn)
            ? prevCarryCandidate.id
            : null,
      });
      picker.clearSelection();
      onStarted(session);
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="実戦を開始"
      className="fixed inset-0 z-50 flex flex-col justify-end bg-black/55 pt-10 backdrop-blur-[2px] lg:items-center lg:justify-center lg:p-6"
    >
      <div className="sheet-panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-[28px] bg-obsidian shadow-2xl lg:max-h-[88dvh] lg:w-full lg:max-w-[680px] lg:rounded-[22px]">
        {/* 上部ヘッダー（×ボタンのみで閉じる・スワイプ誤閉じなし） */}
        <header className="shrink-0 border-b border-hairline bg-panel">
          <div className="flex justify-center pt-2 pb-0.5 lg:hidden">
            <span aria-hidden="true" className="h-[5px] w-9 rounded-full bg-pewter/35" />
          </div>
          <div className="flex items-center justify-between gap-2 px-4 pt-1.5 pb-2.5 lg:py-3">
            <div className="min-w-0">
              <h2 className="text-[17px] font-bold tracking-tight text-chalk">
                {isMovingMachine ? '次の台を選択' : '実戦を開始'}
              </h2>
              {sameDayPlay.otherMachineCount > 0 && (
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] font-num text-pewter">
                  <span className="font-semibold text-brass">
                    本日 {sameDayPlay.otherMachineCount + 1}台目
                  </span>
                  <span>総投資 {formatYen(sameDayPlay.totalInvestment)}</span>
                  {resolvedAutoCarryIn.medals && resolvedAutoCarryIn.medals > 0 && (
                    <span className="text-brass">
                      持込 {formatMedals(resolvedAutoCarryIn.medals)}
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div className="ui-segment-track grid grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPlayStyle('solo')}
                  className={`flex h-9 items-center gap-1 rounded-[7px] px-2.5 text-[12px] font-semibold ${
                    playStyle === 'solo' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
                  }`}
                >
                  <User className="h-3.5 w-3.5" />
                  <span>ピン</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPlayStyle('group')}
                  className={`flex h-9 items-center gap-1 rounded-[7px] px-2.5 text-[12px] font-semibold ${
                    playStyle === 'group' ? 'bg-panel text-brass' : 'text-pewter active:text-chalk'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>ノリ</span>
                </button>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="閉じる"
                className="hit-44 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-panel-raised text-pewter active:opacity-70"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* 店舗：初めからプルダウンで1タップ選択 ＋ 新規登録ボタン */}
          <StartSessionHallSection
            selectedHallId={selectedHallId}
            selectedHall={selectedHall}
            hallSelectOptions={hallSelectOptions}
            creatingHall={creatingHall}
            newHallName={newHallName}
            newHallRateDraft={newHallRateDraft}
            newHallReplayMemo={newHallReplayMemo}
            onSelectHall={(val) => {
              setSelectedHallId(val);
              setHallManuallyChanged(true);
              setCreatingHall(false);
            }}
            onToggleCreatingHall={() => setCreatingHall((v) => !v)}
            onChangeNewHallName={setNewHallName}
            onChangeNewHallRateDraft={setNewHallRateDraft}
            onChangeNewHallReplayMemo={setNewHallReplayMemo}
            onQuickCreateHall={handleQuickCreateHall}
          />
        </header>

        {/* 最近打った台クイック選択（2タップ開始） */}
        {!isMovingMachine &&
          !creatingHall &&
          !picker.machineQuery.trim() &&
          recentPicks.length > 0 && (
            <div className="shrink-0 border-b border-hairline/70 bg-obsidian/55 px-4 py-2">
              <div className="mb-1.5 flex items-center gap-1 text-[11px] font-medium text-pewter">
                <History className="h-3 w-3 shrink-0 text-brass" />
                <span>最近打った台（タップで即選択）</span>
              </div>
              <div
                className={`grid gap-1.5 ${
                  recentPicks.length === 1
                    ? 'grid-cols-1'
                    : recentPicks.length === 2
                      ? 'grid-cols-2'
                      : 'grid-cols-2 sm:grid-cols-3'
                }`}
              >
                {recentPicks.map((pick) => {
                  const isPicked =
                    normalizeCompareKey(picker.resolvedMachineName) === pick.key;
                  return (
                    <button
                      key={pick.key}
                      type="button"
                      onClick={() => handlePickRecent(pick)}
                      className={`flex h-9 min-w-0 items-center justify-between gap-1 rounded-[8px] border px-2.5 text-left text-[12px] font-semibold transition-colors ${
                        isPicked
                          ? 'border-brass bg-brass/16 text-brass'
                          : 'border-hairline bg-panel text-chalk active:border-brass/60'
                      }`}
                    >
                      <span className="truncate">{pick.machineName}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

        {/* メイン領域：機種選択（残りスペースを100%活用） */}
        <MachinePickerList
          machineTab={picker.machineTab}
          machineGroupFilter={picker.machineGroupFilter}
          searchOpen={picker.searchOpen}
          machineQuery={picker.machineQuery}
          searchInputRef={picker.searchInputRef}
          favoriteCount={picker.favoriteCount}
          catalogCount={picker.catalogCount}
          selectedItem={picker.selectedItem}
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
        />

        {/* 下部固定フッター：持ち込みメダル（条件付き折りたたみ）＋ 開始ボタン */}
        <footer className="safe-bottom shrink-0 space-y-2 border-t border-hairline bg-panel px-4 py-3">
          {(sameDayPlay.otherMachineCount > 0 ||
            isMovingMachine ||
            Boolean(carryInMedalsText) ||
            (selectedHall?.storedMedals ?? 0) > 0) &&
            (carryInExpanded ? (
              <div className="space-y-1.5 rounded-[8px] border border-brass/35 bg-obsidian px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="start-carry-in-medals"
                    className="flex items-center gap-1.5 text-[11.5px] font-semibold text-chalk"
                  >
                    <Coins className="h-3.5 w-3.5 text-brass" />
                    持ち込みメダル（枚）
                  </label>
                  <div className="flex items-center gap-2">
                    {carryInMedalsText && (
                      <button
                        type="button"
                        onClick={() => setCarryInMedalsText('')}
                        className="hit-44 inline-flex h-8 items-center px-1.5 text-[12px] text-pewter active:text-chalk"
                      >
                        クリア
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setCarryInExpanded(false)}
                      className="hit-44 inline-flex h-8 items-center px-1.5 text-[12px] font-medium text-pewter active:text-chalk"
                    >
                      閉じる
                    </button>
                  </div>
                </div>
                <input
                  id="start-carry-in-medals"
                  type="text"
                  inputMode="numeric"
                  value={carryInMedalsText}
                  onChange={(e) => setCarryInMedalsText(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="例：1200"
                  className="h-9 w-full rounded-[6px] border border-hairline bg-panel px-3 font-num text-[15px] font-semibold text-chalk placeholder:font-sans placeholder:text-[12px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                />
                {((initialCarryInMedals && initialCarryInMedals > 0) || autoCarriedFromPending) &&
                  carryInMedalsText && (
                    <p className="text-[10.5px] text-brass">
                      {autoCarriedFromPending
                        ? 'キープ中の持ち玉を自動で引き継いでいます（別店舗・新規ならクリア可）'
                        : '前の台の持ち玉を引き継いでいます'}
                    </p>
                  )}
                {prevCarryCandidate && carryInMedalsText && Number(carryInMedalsText) > 0 && (
                  <label className="flex items-center gap-2 pt-0.5 text-[11px] text-pewter">
                    <input
                      type="checkbox"
                      checked={syncPrevCarryOut}
                      onChange={(e) => setSyncPrevCarryOut(e.target.checked)}
                      className="h-4 w-4 accent-[var(--color-brass)]"
                    />
                    <span className="truncate">
                      前の台（{prevCarryCandidate.machineName}）の台移動枚数も {Number(carryInMedalsText).toLocaleString('ja-JP')}枚 に合わせる
                    </span>
                  </label>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setCarryInExpanded(true)}
                className="flex h-9 w-full items-center justify-between rounded-[8px] border border-hairline bg-obsidian px-3 text-[12px] text-pewter active:text-chalk"
              >
                <span className="flex items-center gap-1.5">
                  <Coins className="h-3.5 w-3.5 text-brass" />
                  <span>
                    {carryInMedalsText
                      ? `持ち込みメダル：${Number(carryInMedalsText).toLocaleString('ja-JP')}枚`
                      : '持ち込みメダルを追加（任意）'}
                  </span>
                </span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            ))}

          <button
            type="button"
            disabled={submitting}
            onClick={handleStart}
            className={`h-12 w-full rounded-[10px] text-[15px] font-bold transition-colors disabled:opacity-60 ${
              picker.resolvedMachineName
                ? 'bg-brass text-on-brass active:bg-brass-pressed'
                : 'bg-panel-raised text-pewter active:text-chalk'
            }`}
          >
            {submitting
              ? '開始中…'
              : picker.resolvedMachineName
                ? `「${picker.resolvedMachineName}」で実戦を開始`
                : 'この内容で実戦を開始'}
          </button>
        </footer>
      </div>
    </div>
  );
}
