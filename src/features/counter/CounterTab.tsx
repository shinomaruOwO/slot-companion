import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, LayoutGrid, List, Plus, RotateCcw } from 'lucide-react';
import { createId, db } from '../../db/database';
import { SettingBadges } from '../../components/SettingTagSelector';
import { getCounterViewMode, setCounterViewMode, type CounterViewMode } from '../../db/uiPrefs';
import { resolveExchangeMedalsPerThousand } from '../../db/normalize';
import type {
  MachineCounterDef,
  SessionCounterItem,
  SessionRecord,
} from '../../db/types';
import {
  mutateSessionCounterPayload,
  updateMachinePreset,
  updateSessionCarryIn,
  updateSessionMedals,
} from '../../db/repositories';
import { useSessionMachineContext } from './useSessionMachineContext';
import {
  calcSameDayPlaySummary,
  calcSessionEffectiveMetrics,
  convertMedalsToYen,
  findPreviousCarryCandidateSession,
  parseMedalsPerThousandYen,
} from '../session/calculations';
import { buildCombinedCounterSummaries } from './counterHelpers';
import { CounterSummaryPanel, type SummaryOverlaySheet } from './CounterSummaryPanel';
import { CounterItemsGrid } from './CounterItemsGrid';
import { QuickAddCounterItemForm, type QuickAddCounterDraft } from './QuickAddCounterItemForm';

type CountViewMode = CounterViewMode;
type TapMode = 'plus' | 'minus';

interface CounterTabProps {
  session: SessionRecord;
  investReceipt?: { id: number; text: string; tone: 'plus' | 'minus' } | null;
  onOpenRecords?: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function CounterTab({
  session,
  investReceipt = null,
  onOpenRecords,
  onNotify,
}: CounterTabProps) {
  const { matchedMachine, fallbackDefs, payload } = useSessionMachineContext(session);

  const sameDaySessions =
    useLiveQuery(
      () => db.sessions.where('dateKey').equals(session.dateKey).toArray(),
      [session.dateKey]
    ) ?? [];

  const sameDayPlay = useMemo(
    () => calcSameDayPlaySummary(session.dateKey, sameDaySessions, session),
    [session.dateKey, sameDaySessions, session]
  );

  const [activeSheet, setActiveSheet] = useState<SummaryOverlaySheet>(null);
  const [medalsText, setMedalsText] = useState(() =>
    session.recoveryMedals !== null && session.recoveryMedals !== undefined
      ? String(session.recoveryMedals)
      : ''
  );

  // 操作モード・表示モード・発光フィードバック（DOM再マウントせずタイマーでクラス付与/解除）
  const [tapMode, setTapMode] = useState<TapMode>('plus');
  const [viewMode, setViewMode] = useState<CountViewMode>(getCounterViewMode);
  const [undoStack, setUndoStack] = useState<
    { defId: string; deltaCount: number; deltaHits: number }[]
  >([]);
  const [startGamesText, setStartGamesText] = useState('0');
  const [currentGamesText, setCurrentGamesText] = useState('');
  const [flashState, setFlashState] = useState<{
    id: string;
    tone: TapMode;
  } | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  // タップで開く解析UI
  const [expandedRefIds, setExpandedRefIds] = useState<Record<string, boolean>>({});

  // 実戦中クイック項目追加フォーム
  const [addingItem, setAddingItem] = useState(false);

  // 開始G / 現在G / 消化G の同期更新
  const effectiveStartGames = payload.startGames ?? 0;
  const effectiveCurrentGames =
    payload.currentGames !== null && payload.currentGames !== undefined
      ? payload.currentGames
      : payload.totalGames !== null
        ? effectiveStartGames + payload.totalGames
        : null;

  useEffect(() => {
    setStartGamesText(String(effectiveStartGames));
  }, [effectiveStartGames]);

  useEffect(() => {
    setCurrentGamesText(effectiveCurrentGames === null ? '' : String(effectiveCurrentGames));
  }, [effectiveCurrentGames]);

  useEffect(() => {
    setMedalsText(
      session.recoveryMedals !== null && session.recoveryMedals !== undefined
        ? String(session.recoveryMedals)
        : ''
    );
  }, [session.recoveryMedals]);

  const currentMedals = session.recoveryMedals ?? null;
  const carryInMedals =
    session.carryInMedals && session.carryInMedals > 0 ? session.carryInMedals : null;
  const sessionMetrics = useMemo(() => calcSessionEffectiveMetrics(session), [session]);
  const prevCarryCandidate = useMemo(
    () =>
      findPreviousCarryCandidateSession(
        session.dateKey,
        session.hallId,
        session.hallSnapshot.name || null,
        sameDaySessions,
        session.id,
        session.startedAt
      ),
    [session.dateKey, session.hallId, session.hallSnapshot.name, sameDaySessions, session.id, session.startedAt]
  );
  const [carryInDraftText, setCarryInDraftText] = useState(() =>
    carryInMedals !== null ? String(carryInMedals) : ''
  );
  const [carryInUsedDraftText, setCarryInUsedDraftText] = useState(() =>
    session.carryInUsedMedals !== null && session.carryInUsedMedals !== undefined
      ? String(session.carryInUsedMedals)
      : ''
  );
  const [syncPrevCarryOnEdit, setSyncPrevCarryOnEdit] = useState(true);

  useEffect(() => {
    setCarryInDraftText(carryInMedals !== null ? String(carryInMedals) : '');
  }, [carryInMedals]);

  useEffect(() => {
    setCarryInUsedDraftText(
      session.carryInUsedMedals !== null && session.carryInUsedMedals !== undefined
        ? String(session.carryInUsedMedals)
        : ''
    );
  }, [session.carryInUsedMedals]);

  const commitCarryInDraft = async (nextCarryRaw: string, nextUsedRaw: string) => {
    const carryDigits = nextCarryRaw.replace(/[^\d]/g, '');
    const usedDigits = nextUsedRaw.replace(/[^\d]/g, '');
    const nextCarry = carryDigits ? Number.parseInt(carryDigits, 10) || 0 : null;
    const nextUsed = usedDigits ? Number.parseInt(usedDigits, 10) || 0 : null;
    await updateSessionCarryIn(session.id, {
      carryInMedals: nextCarry,
      carryInUsedMedals: nextUsed,
      syncPrevSessionId:
        syncPrevCarryOnEdit && prevCarryCandidate && nextCarry && nextCarry > 0
          ? prevCarryCandidate.id
          : null,
    });
  };
  const exchangeRatePer1000 = useMemo(
    () =>
      resolveExchangeMedalsPerThousand(session.hallSnapshot) ??
      parseMedalsPerThousandYen(session.hallSnapshot.exchangeRateLabel),
    [session.hallSnapshot]
  );
  const estimatedMedalYen = useMemo(() => {
    if (!currentMedals || currentMedals <= 0 || !exchangeRatePer1000) return null;
    return convertMedalsToYen(currentMedals, exchangeRatePer1000, 500);
  }, [currentMedals, exchangeRatePer1000]);

  const adjustMedals = async (delta: number) => {
    const base = currentMedals ?? 0;
    const next = Math.max(0, base + delta);
    setMedalsText(String(next));
    await updateSessionMedals(session.id, next);
  };

  const commitMedalsText = async (raw: string) => {
    const digits = raw.replace(/[^\d]/g, '');
    if (!digits) {
      await updateSessionMedals(session.id, null);
      return;
    }
    const parsed = Math.max(0, Number.parseInt(digits, 10) || 0);
    setMedalsText(String(parsed));
    await updateSessionMedals(session.id, parsed);
  };

  const combinedSummaries = useMemo(
    () => buildCombinedCounterSummaries(payload.items),
    [payload.items]
  );

  const triggerFlash = (id: string, tone: TapMode) => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    setFlashState(null);
    window.requestAnimationFrame(() => {
      setFlashState({ id, tone });
      flashTimerRef.current = window.setTimeout(() => {
        setFlashState(null);
        flashTimerRef.current = null;
      }, 240);
    });
  };

  const handleSetViewMode = (next: CountViewMode) => {
    setViewMode(next);
    setCounterViewMode(next);
  };

  const toggleRef = (defId: string) => {
    setExpandedRefIds((prev) => ({ ...prev, [defId]: !prev[defId] }));
  };

  const updateGameRange = async (nextStart: number | null, nextCurrent: number | null) => {
    const safeStart = nextStart !== null ? Math.max(0, nextStart) : null;
    const safeCurrent = nextCurrent !== null ? Math.max(0, nextCurrent) : null;
    const computedPlayed =
      safeCurrent !== null ? Math.max(0, safeCurrent - (safeStart ?? 0)) : null;
    await mutateSessionCounterPayload(session.id, fallbackDefs, (cur) => ({
      ...cur,
      startGames: safeStart,
      currentGames: safeCurrent,
      totalGames: computedPlayed,
    }));
  };

  const incrementCurrentGames = async (delta: number) => {
    await mutateSessionCounterPayload(session.id, fallbackDefs, (cur) => {
      const start = cur.startGames ?? 0;
      const baseCur =
        cur.currentGames !== null && cur.currentGames !== undefined
          ? cur.currentGames
          : cur.totalGames !== null
            ? start + cur.totalGames
            : start;
      const nextCur = Math.max(0, baseCur + delta);
      return {
        ...cur,
        startGames: start,
        currentGames: nextCur,
        totalGames: Math.max(0, nextCur - start),
      };
    });
  };

  const handleAdjustRate = async (
    defId: string,
    deltaTrials: number,
    deltaHits: number,
    recordUndo = true
  ) => {
    triggerFlash(defId, deltaTrials < 0 || deltaHits < 0 ? 'minus' : 'plus');
    if (recordUndo) {
      setUndoStack((prev) => [...prev.slice(-19), { defId, deltaCount: deltaTrials, deltaHits }]);
    }
    await mutateSessionCounterPayload(session.id, fallbackDefs, (cur) => {
      const nextItems: SessionCounterItem[] = cur.items.map((item) => {
        if (item.defId !== defId) return item;
        const nextCount = Math.max(0, item.count + deltaTrials);
        const rawHits = Math.max(0, item.hits + deltaHits);
        const nextHits = Math.min(nextCount, rawHits);
        return { ...item, count: nextCount, hits: nextHits };
      });
      return { ...cur, items: nextItems };
    });
  };

  const handleTapCountItem = async (defId: string) => {
    const delta = tapMode === 'minus' ? -1 : 1;
    triggerFlash(defId, tapMode);
    setUndoStack((prev) => [...prev.slice(-19), { defId, deltaCount: delta, deltaHits: 0 }]);
    if (tapMode === 'minus') {
      // 暗いホールでの戻し忘れ連打を防ぐため、1回減算したら自動で +1 に戻す
      setTapMode('plus');
    }
    await mutateSessionCounterPayload(session.id, fallbackDefs, (cur) => {
      const nextItems: SessionCounterItem[] = cur.items.map((item) => {
        if (item.defId !== defId) return item;
        return { ...item, count: Math.max(0, item.count + delta) };
      });
      return { ...cur, items: nextItems };
    });
  };

  const handleUndoCounter = async () => {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    setUndoStack((prev) => prev.slice(0, -1));
    await handleAdjustRate(last.defId, -last.deltaCount, -last.deltaHits, false);
  };

  const handleQuickAddItem = async (draft: QuickAddCounterDraft) => {
    const trimmed = draft.label.trim();
    if (!trimmed) {
      onNotify('項目名を入力してください', 'error');
      return;
    }

    const newDef: MachineCounterDef = {
      id: createId(),
      label: trimmed,
      kind: draft.kind,
      icon: draft.icon,
      rarity: draft.rarity,
      combineGroup: draft.combineGroup.trim() || undefined,
      denomLabel: draft.kind === 'rate' ? draft.denomLabel.trim() || '試行' : undefined,
      numerLabel: draft.kind === 'rate' ? draft.numerLabel.trim() || '当選' : undefined,
      showPerGame: draft.kind === 'count' ? draft.showPerGame : undefined,
      referenceText: draft.referenceText.trim(),
    };

    const nextItem: SessionCounterItem = {
      defId: newDef.id,
      label: newDef.label,
      kind: newDef.kind,
      icon: newDef.icon,
      rarity: newDef.rarity,
      combineGroup: newDef.combineGroup,
      denomLabel: newDef.denomLabel,
      numerLabel: newDef.numerLabel,
      showPerGame: newDef.showPerGame,
      referenceText: newDef.referenceText,
      count: 0,
      hits: 0,
    };

    await mutateSessionCounterPayload(session.id, fallbackDefs, (cur) => ({
      ...cur,
      items: [...cur.items, nextItem],
    }));

    if (draft.saveToPreset && matchedMachine) {
      await updateMachinePreset(matchedMachine.id, {
        name: matchedMachine.name,
        memo: matchedMachine.memo,
        counterDefs: [...(matchedMachine.counterDefs ?? []), newDef],
      });
    }

    setAddingItem(false);
    onNotify(`「${trimmed}」をカウンターに追加しました`);
  };

  const rateItems = payload.items.filter((i) => i.kind === 'rate');
  const countItems = payload.items.filter((i) => i.kind === 'count');
  const isMinus = tapMode === 'minus';

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* 修正モード中の警告帯 */}
      {isMinus && (
        <div className="shrink-0 border-b border-crimson/40 bg-crimson/15 px-3 py-1.5 text-center text-[11px] font-semibold text-crimson">
          修正（−1）モード中：タップするとカウントが減ります
        </div>
      )}

      {/* メインスクロール領域 */}
      <div className="flex-1 space-y-2 overflow-y-auto px-2.5 py-2 pb-3">
        {/* 1行3列サマリー＆コンパクト操作行 */}
        <CounterSummaryPanel
          session={session}
          payload={payload}
          sameDayPlay={sameDayPlay}
          investReceipt={investReceipt}
          activeSheet={activeSheet}
          medalsText={medalsText}
          carryInMedals={carryInMedals}
          carryInDraftText={carryInDraftText}
          carryInUsedDraftText={carryInUsedDraftText}
          sessionMetrics={sessionMetrics}
          prevCarryCandidateName={prevCarryCandidate?.machineName ?? null}
          syncPrevCarryOnEdit={syncPrevCarryOnEdit}
          currentMedals={currentMedals}
          estimatedMedalYen={estimatedMedalYen}
          undoCount={undoStack.length}
          isMinus={isMinus}
          hasCountItems={countItems.length > 0}
          viewMode={viewMode}
          addingItem={addingItem}
          hideToolbar
          startGamesText={startGamesText}
          currentGamesText={currentGamesText}
          onNotify={onNotify}
          onOpenRecords={onOpenRecords}
          onChangeActiveSheet={setActiveSheet}
          onToggleAddItem={() => setAddingItem((v) => !v)}
          onChangeMedalsText={setMedalsText}
          onCommitMedalsText={(val) => void commitMedalsText(val)}
          onChangeCarryInDraftText={setCarryInDraftText}
          onChangeCarryInUsedDraftText={setCarryInUsedDraftText}
          onChangeSyncPrevCarryOnEdit={setSyncPrevCarryOnEdit}
          onCommitCarryInDraft={(c, u) => void commitCarryInDraft(c, u)}
          onSetZeroMedals={() => {
            setMedalsText('0');
            void updateSessionMedals(session.id, 0);
          }}
          onAdjustMedals={(delta) => void adjustMedals(delta)}
          onIncrementGames={(delta) => void incrementCurrentGames(delta)}
          onUndo={() => void handleUndoCounter()}
          onToggleTapMode={() => setTapMode(isMinus ? 'plus' : 'minus')}
          onToggleViewMode={() => handleSetViewMode(viewMode === 'tile' ? 'list' : 'tile')}
          onFocusStartGames={() => {
            setStartGamesText(
              payload.startGames === null || payload.startGames === undefined
                ? '0'
                : String(payload.startGames)
            );
          }}
          onChangeStartGamesText={setStartGamesText}
          onBlurStartGames={() => {
            const nextStart = startGamesText === '' ? 0 : Number.parseInt(startGamesText, 10);
            setStartGamesText(String(nextStart));
            void updateGameRange(nextStart, effectiveCurrentGames);
          }}
          onFocusCurrentGames={() => {
            setCurrentGamesText(
              effectiveCurrentGames === null ? '' : String(effectiveCurrentGames)
            );
          }}
          onChangeCurrentGamesText={setCurrentGamesText}
          onBlurCurrentGames={() => {
            const nextCur =
              currentGamesText === '' ? null : Number.parseInt(currentGamesText, 10);
            void updateGameRange(effectiveStartGames, nextCur);
          }}
        />

        <CounterItemsGrid
          totalGames={payload.totalGames}
          combinedSummaries={combinedSummaries}
          rateItems={rateItems}
          countItems={countItems}
          viewMode={viewMode}
          isMinus={isMinus}
          expandedRefIds={expandedRefIds}
          flashState={flashState}
          onToggleRef={toggleRef}
          onAdjustRate={(defId, deltaCount, deltaHits) =>
            void handleAdjustRate(defId, deltaCount, deltaHits)
          }
          onTapCountItem={(defId) => void handleTapCountItem(defId)}
        />

        {/* 項目が空のとき */}
        {payload.items.length === 0 && !addingItem && (
          <div className="rounded-[12px] border border-hairline bg-panel px-4 py-5 text-center">
            <p className="text-[13px] text-chalk">
              「{session.machineName}」のカウンター項目はまだ登録されていません
            </p>
            <p className="mt-1 text-[12px] text-pewter">
              下のボタンから小役アイコン付きでカウント項目を追加できます。
            </p>
            <button
              type="button"
              onClick={() => setAddingItem(true)}
              className="mt-3 inline-flex h-10 items-center justify-center gap-1.5 rounded-[8px] border border-dashed border-hairline bg-obsidian px-4 text-[13px] font-medium text-brass active:bg-panel"
            >
              <Plus className="h-4 w-4" />
              カウント項目を追加する
            </button>
          </div>
        )}

        {/* 実戦中のクイック項目追加 */}
        {addingItem && (
          <QuickAddCounterItemForm
            matchedMachineName={matchedMachine?.name}
            onCancel={() => setAddingItem(false)}
            onSubmit={handleQuickAddItem}
          />
        )}
      </div>

      {/* 下部35%親指グリーンゾーン：固定操作ドック（投資キーパッド直上） */}
      <div className="shrink-0 border-t border-hairline bg-obsidian/92 px-2.5 py-1.5 backdrop-blur-sm">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            {isMinus ? (
              <span className="truncate text-[11px] font-semibold text-crimson">
                −1 修正中
              </span>
            ) : (session.confirmedSetting || session.estimatedSetting) && onOpenRecords ? (
              <button
                type="button"
                onClick={onOpenRecords}
                aria-label="履歴・設定メモを開く"
                className="inline-flex items-center"
              >
                <SettingBadges
                  confirmedSetting={session.confirmedSetting}
                  estimatedSetting={session.estimatedSetting}
                  size="sm"
                />
              </button>
            ) : onOpenRecords ? (
              <button
                type="button"
                onClick={onOpenRecords}
                aria-label="設定推測・履歴メモを開く"
                className="hit-44 inline-flex h-9 items-center gap-1 rounded-[8px] px-2 text-[11.5px] font-semibold text-brass active:bg-panel"
              >
                <span>設定・メモ</span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            ) : (
              <span className="truncate text-[11.5px] font-medium text-pewter">
                小役・判別
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {countItems.length > 0 && (
              <>
                <button
                  type="button"
                  disabled={undoStack.length === 0}
                  onClick={() => void handleUndoCounter()}
                  aria-label="直前のカウントを取り消す"
                  className="hit-44 inline-flex h-9 items-center gap-1 rounded-[8px] bg-panel px-2.5 text-[12px] font-semibold text-pewter shadow-xs active:opacity-75 disabled:opacity-35"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>戻す</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTapMode(isMinus ? 'plus' : 'minus')}
                  className={`hit-44 flex h-9 items-center rounded-[8px] px-2.5 text-[12px] font-semibold shadow-xs transition-colors ${
                    isMinus
                      ? 'bg-crimson/18 text-crimson ring-1 ring-crimson/40'
                      : 'bg-panel text-pewter active:text-chalk'
                  }`}
                >
                  {isMinus ? '−1中' : '−1'}
                </button>

                <button
                  type="button"
                  onClick={() => handleSetViewMode(viewMode === 'tile' ? 'list' : 'tile')}
                  aria-label={viewMode === 'tile' ? '詳細リスト表示へ切替' : 'タイル表示へ切替'}
                  className="hit-44 flex h-9 w-9 items-center justify-center rounded-[8px] bg-panel text-pewter shadow-xs active:text-chalk"
                >
                  {viewMode === 'tile' ? (
                    <List className="h-4 w-4" />
                  ) : (
                    <LayoutGrid className="h-4 w-4" />
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setAddingItem((v) => !v)}
              className={`hit-44 inline-flex h-9 items-center gap-0.5 rounded-[8px] px-2.5 text-[12px] font-semibold shadow-xs ${
                addingItem
                  ? 'bg-brass/18 text-brass'
                  : 'bg-panel text-brass active:opacity-75'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>追加</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
