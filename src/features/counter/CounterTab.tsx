import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { createId, db } from '../../db/database';
import { STORAGE_KEYS } from '../../db/storageKeys';
import { resolveExchangeMedalsPerThousand } from '../../db/normalize';
import {
  type CatalogMachineEntry,
  fetchMachineCatalog,
  getCachedMachineCatalog,
  resolveCatalogEntry,
} from '../../db/presetCatalog';
import type {
  MachineCounterDef,
  SessionCounterItem,
  SessionCounterPayload,
  SessionRecord,
} from '../../db/types';
import {
  CUSTOM_COUNTER_PLUGIN_ID,
  mutateSessionCounterPayload,
  updateMachinePreset,
  updateSessionMedals,
} from '../../db/repositories';
import {
  calcSameDayInvestmentSummary,
  convertMedalsToYen,
  parseMedalsPerThousandYen,
} from '../session/calculations';
import { findCounterPluginForMachine } from './registry';
import {
  buildCombinedCounterSummaries,
  mergeCounterDefsWithPayload,
  parseSessionCounterPayload,
} from './counterHelpers';
import { CounterSummaryPanel } from './CounterSummaryPanel';
import { CounterItemsGrid } from './CounterItemsGrid';
import { QuickAddCounterItemForm, type QuickAddCounterDraft } from './QuickAddCounterItemForm';
import { CounterReferenceSheet } from './CounterReferenceSheet';

type CountViewMode = 'tile' | 'list';
type TapMode = 'plus' | 'minus';

const VIEW_MODE_KEY = STORAGE_KEYS.COUNTER_VIEW_MODE;

function readStoredViewMode(): CountViewMode {
  try {
    return window.localStorage.getItem(VIEW_MODE_KEY) === 'list' ? 'list' : 'tile';
  } catch {
    return 'tile';
  }
}

interface CounterTabProps {
  session: SessionRecord;
  onOpenRecords?: () => void;
  onOpenSpec?: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function CounterTab({ session, onOpenRecords, onOpenSpec, onNotify }: CounterTabProps) {
  const matchedPlugin = findCounterPluginForMachine(session.machineName);

  const matchedMachine = useLiveQuery(async () => {
    if (session.machineId) {
      const byId = await db.machines.get(session.machineId);
      if (byId) return byId;
    }
    return db.machines.filter((m) => m.name.trim() === session.machineName.trim()).first();
  }, [session.machineId, session.machineName]);

  const counterRecord = useLiveQuery(
    () =>
      db.counterRecords
        .where('[sessionId+pluginId]')
        .equals([session.id, CUSTOM_COUNTER_PLUGIN_ID])
        .first(),
    [session.id]
  );

  const sameDaySessions =
    useLiveQuery(
      () => db.sessions.where('dateKey').equals(session.dateKey).toArray(),
      [session.dateKey]
    ) ?? [];

  const sameDayInvestment = useMemo(
    () => calcSameDayInvestmentSummary(session.dateKey, sameDaySessions, session),
    [session.dateKey, sameDaySessions, session]
  );

  const [gamesEditorOpen, setGamesEditorOpen] = useState(false);
  const [medalsEditorOpen, setMedalsEditorOpen] = useState(false);
  const [medalsText, setMedalsText] = useState(() =>
    session.recoveryMedals !== null && session.recoveryMedals !== undefined
      ? String(session.recoveryMedals)
      : ''
  );
  const [logsDrawerOpen, setLogsDrawerOpen] = useState(false);

  // 操作モード・表示モード・発光フィードバック（DOM再マウントせずタイマーでクラス付与/解除）
  const [tapMode, setTapMode] = useState<TapMode>('plus');
  const [viewMode, setViewMode] = useState<CountViewMode>(readStoredViewMode);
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
  const [showAllRefSheet, setShowAllRefSheet] = useState(false);

  // 実戦中クイック項目追加フォーム
  const [addingItem, setAddingItem] = useState(false);

  const [catalogEntry, setCatalogEntry] = useState<CatalogMachineEntry | undefined>(() =>
    resolveCatalogEntry(session.machineName, matchedMachine?.catalogId)
  );

  useEffect(() => {
    const cached = getCachedMachineCatalog();
    if (cached) {
      setCatalogEntry(resolveCatalogEntry(session.machineName, matchedMachine?.catalogId));
      return;
    }
    let cancelled = false;
    void fetchMachineCatalog()
      .then(() => {
        if (!cancelled) {
          setCatalogEntry(resolveCatalogEntry(session.machineName, matchedMachine?.catalogId));
        }
      })
      .catch(() => {
        // カタログ読込失敗時はマイリスト定義のみで継続
      });
    return () => {
      cancelled = true;
    };
  }, [session.machineName, matchedMachine?.catalogId]);

  const fallbackDefs = useMemo(
    () => matchedMachine?.counterDefs ?? catalogEntry?.counterDefs ?? [],
    [matchedMachine, catalogEntry]
  );

  const payload = useMemo<SessionCounterPayload>(() => {
    const saved = parseSessionCounterPayload(counterRecord);
    return mergeCounterDefsWithPayload(fallbackDefs, saved);
  }, [counterRecord, fallbackDefs]);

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

  if (matchedPlugin) {
    const PluginComponent = matchedPlugin.Component;
    return <PluginComponent session={session} />;
  }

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
    try {
      window.localStorage.setItem(VIEW_MODE_KEY, next);
    } catch {
      // 無視
    }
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
  const itemsWithRef = payload.items.filter((i) => Boolean(i.referenceText));
  const hasAnyGuide = itemsWithRef.length > 0 || Boolean(matchedMachine?.memo);
  const isMinus = tapMode === 'minus';
  const recentLogs = session.investmentLogs.slice(-6).reverse();

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* 修正モード中の警告帯 */}
      {isMinus && (
        <div className="shrink-0 border-b border-crimson/40 bg-crimson/15 px-3 py-1.5 text-center text-[11px] font-semibold text-crimson">
          修正（−1）モード中：タップするとカウントが減ります
        </div>
      )}

      {/* メインスクロール領域 */}
      <div className="flex-1 space-y-3 overflow-y-auto px-3 py-2.5 pb-6">
        {/* コンパクト投資＆消化G数サマリーパネル */}
        <CounterSummaryPanel
          session={session}
          payload={payload}
          sameDayInvestment={sameDayInvestment}
          gamesEditorOpen={gamesEditorOpen}
          medalsEditorOpen={medalsEditorOpen}
          medalsText={medalsText}
          carryInMedals={carryInMedals}
          currentMedals={currentMedals}
          estimatedMedalYen={estimatedMedalYen}
          undoCount={undoStack.length}
          isMinus={isMinus}
          hasCountItems={countItems.length > 0}
          viewMode={viewMode}
          showSpecButton={Boolean(onOpenSpec || hasAnyGuide)}
          logsDrawerOpen={logsDrawerOpen}
          startGamesText={startGamesText}
          currentGamesText={currentGamesText}
          effectiveStartGames={effectiveStartGames}
          effectiveCurrentGames={effectiveCurrentGames}
          recentLogs={recentLogs}
          onOpenRecords={onOpenRecords}
          onToggleGamesEditor={() => setGamesEditorOpen((v) => !v)}
          onToggleMedalsEditor={() => setMedalsEditorOpen((v) => !v)}
          onChangeMedalsText={setMedalsText}
          onCommitMedalsText={(val) => void commitMedalsText(val)}
          onSetZeroMedals={() => {
            setMedalsText('0');
            void updateSessionMedals(session.id, 0);
          }}
          onAdjustMedals={(delta) => void adjustMedals(delta)}
          onIncrementGames={(delta) => void incrementCurrentGames(delta)}
          onUndo={() => void handleUndoCounter()}
          onToggleTapMode={() => setTapMode(isMinus ? 'plus' : 'minus')}
          onToggleViewMode={() => handleSetViewMode(viewMode === 'tile' ? 'list' : 'tile')}
          onOpenSpecOrRef={() => (onOpenSpec ? onOpenSpec() : setShowAllRefSheet(true))}
          onToggleLogsDrawer={() => setLogsDrawerOpen((v) => !v)}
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
          <div className="rounded-[8px] border border-hairline bg-panel px-4 py-5 text-center">
            <p className="text-[13px] text-chalk">
              「{session.machineName}」のカウンター項目はまだ登録されていません
            </p>
            <p className="mt-1 text-[12px] text-pewter">
              下のボタンから小役アイコン付きでカウント項目を追加できます。
            </p>
          </div>
        )}

        {/* 実戦中のクイック項目追加 */}
        {!addingItem ? (
          <button
            type="button"
            onClick={() => setAddingItem(true)}
            className="flex h-11 w-full items-center justify-center gap-1.5 rounded-[8px] border border-dashed border-hairline bg-obsidian text-[13px] font-medium text-brass active:bg-panel"
          >
            <Plus className="h-4 w-4" />
            カウント項目を追加する
          </button>
        ) : (
          <QuickAddCounterItemForm
            matchedMachineName={matchedMachine?.name}
            onCancel={() => setAddingItem(false)}
            onSubmit={handleQuickAddItem}
          />
        )}
      </div>

      {/* 全解析・機種メモ確認シート */}
      <CounterReferenceSheet
        open={showAllRefSheet}
        onClose={() => setShowAllRefSheet(false)}
        machineName={session.machineName}
        machineMemo={matchedMachine?.memo}
        itemsWithRef={itemsWithRef}
      />
    </div>
  );
}
