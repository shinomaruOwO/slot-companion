import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, Coins, Info, LayoutGrid, List, Plus, RotateCcw, Sparkles } from 'lucide-react';
import { createId, db } from '../../db/database';
import { resolveExchangeMedalsPerThousand } from '../../db/normalize';
import {
  type CatalogMachineEntry,
  fetchMachineCatalog,
  getCachedMachineCatalog,
  resolveCatalogEntry,
} from '../../db/presetCatalog';
import type {
  CounterIconId,
  CounterItemKind,
  CounterRarity,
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
import { BottomSheet } from '../../components/BottomSheet';
import { SettingBadges } from '../../components/SettingTagSelector';
import {
  calcSameDayInvestmentSummary,
  convertMedalsToYen,
  formatMedals,
  formatTimeHM,
  formatYen,
  parseMedalsPerThousandYen,
} from '../session/calculations';
import { HapticTapControl } from './haptics';
import { findCounterPluginForMachine } from './registry';
import {
  buildCombinedCounterSummaries,
  formatPerGameProb,
  formatRatePercent,
  mergeCounterDefsWithPayload,
  parseSessionCounterPayload,
} from './counterHelpers';
import {
  COUNTER_ICON_LIST,
  CounterIconBadge,
  CounterIconSvg,
  getCounterIconMeta,
  inferCounterIcon,
  inferCounterRarity,
} from './CounterIcons';

type CountViewMode = 'tile' | 'list';
type TapMode = 'plus' | 'minus';

const VIEW_MODE_KEY = 'slot-companion:counter-view-mode';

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
  const [newKind, setNewKind] = useState<CounterItemKind>('count');
  const [newLabel, setNewLabel] = useState('');
  const [newIcon, setNewIcon] = useState<CounterIconId>('medal');
  const [newRarity, setNewRarity] = useState<CounterRarity>('normal');
  const [iconManuallyPicked, setIconManuallyPicked] = useState(false);
  const [rarityManuallyPicked, setRarityManuallyPicked] = useState(false);
  const [newCombineGroup, setNewCombineGroup] = useState('');
  const [newDenomLabel, setNewDenomLabel] = useState('試行');
  const [newNumerLabel, setNewNumerLabel] = useState('当選');
  const [newShowPerGame, setNewShowPerGame] = useState(true);
  const [newRefText, setNewRefText] = useState('');
  const [saveToPreset, setSaveToPreset] = useState(true);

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

  const handleQuickAddItem = async () => {
    const trimmed = newLabel.trim();
    if (!trimmed) {
      onNotify('項目名を入力してください', 'error');
      return;
    }

    const newDef: MachineCounterDef = {
      id: createId(),
      label: trimmed,
      kind: newKind,
      icon: newIcon,
      rarity: newRarity,
      combineGroup: newCombineGroup.trim() || undefined,
      denomLabel: newKind === 'rate' ? newDenomLabel.trim() || '試行' : undefined,
      numerLabel: newKind === 'rate' ? newNumerLabel.trim() || '当選' : undefined,
      showPerGame: newKind === 'count' ? newShowPerGame : undefined,
      referenceText: newRefText.trim(),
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

    if (saveToPreset && matchedMachine) {
      await updateMachinePreset(matchedMachine.id, {
        name: matchedMachine.name,
        memo: matchedMachine.memo,
        counterDefs: [...(matchedMachine.counterDefs ?? []), newDef],
      });
    }

    setNewLabel('');
    setNewRefText('');
    setNewCombineGroup('');
    setIconManuallyPicked(false);
    setRarityManuallyPicked(false);
    setNewIcon('medal');
    setNewRarity('normal');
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
        <section className="rounded-[10px] border border-hairline bg-panel p-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-pewter">
                <span>
                  {sameDayInvestment.otherMachineCount > 0
                    ? `この台の投資（${formatTimeHM(session.startedAt)}〜）`
                    : `総投資（${formatTimeHM(session.startedAt)}〜）`}
                </span>
                {(session.confirmedSetting || session.estimatedSetting) && (
                  <button
                    type="button"
                    onClick={onOpenRecords}
                    className="inline-flex items-center"
                    aria-label="履歴・設定メモを開く"
                  >
                    <SettingBadges
                      confirmedSetting={session.confirmedSetting}
                      estimatedSetting={session.estimatedSetting}
                      size="sm"
                    />
                  </button>
                )}
              </div>
              <div className="mt-1 font-num text-[26px] font-bold leading-none tracking-tight text-chalk">
                {formatYen(session.myInvestment)}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px]">
                <span
                  className={
                    sameDayInvestment.otherMachineCount > 0
                      ? 'font-semibold text-brass'
                      : 'text-pewter'
                  }
                >
                  本日総投資{' '}
                  <span className="font-num font-bold">
                    {formatYen(sameDayInvestment.totalInvestment)}
                  </span>
                </span>
                {sameDayInvestment.otherMachineCount > 0 && (
                  <span className="font-num text-[10px] text-pewter">
                    （{sameDayInvestment.currentMachineIndex}台目・他台{' '}
                    {formatYen(sameDayInvestment.otherInvestment)}）
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setGamesEditorOpen((v) => !v)}
              className="shrink-0 rounded-[7px] border border-transparent px-1.5 py-0.5 text-right active:border-hairline active:bg-obsidian"
              aria-label="開始G・現在Gの入力欄を開閉"
            >
              <div className="text-[11px] text-pewter">
                消化G数 <span className="text-[10px] text-brass">{gamesEditorOpen ? '▲' : '編集'}</span>
              </div>
              <div className="mt-1 flex items-baseline justify-end gap-1 font-num">
                <span className="text-[26px] font-bold leading-none text-jade">
                  {payload.totalGames !== null ? payload.totalGames.toLocaleString('ja-JP') : '—'}
                </span>
                <span className="text-[12px] text-pewter">G</span>
              </div>
            </button>
          </div>

          {/* 持ちメダルバー（タップで編集・クイック増減を開閉） */}
          <button
            type="button"
            onClick={() => setMedalsEditorOpen((v) => !v)}
            aria-label="持ちメダルの入力欄を開閉"
            className="mt-2 flex w-full items-center justify-between gap-2 rounded-[7px] border border-hairline bg-obsidian/70 px-2.5 py-1.5 text-left active:border-brass/60"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <Coins className="h-3.5 w-3.5 shrink-0 text-brass" />
              <span className="text-[11px] font-medium text-pewter">持ちメダル</span>
              {carryInMedals !== null && (
                <span className="truncate rounded-[4px] border border-brass/35 bg-brass/10 px-1.5 py-0.2 font-num text-[10px] font-semibold text-brass">
                  持込 {formatMedals(carryInMedals)}
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-baseline gap-1.5 font-num">
              <span className="text-[15px] font-bold text-chalk">
                {currentMedals !== null ? formatMedals(currentMedals) : '—枚'}
              </span>
              {estimatedMedalYen !== null && (
                <span className="text-[11px] text-pewter">≒ {formatYen(estimatedMedalYen)}</span>
              )}
              <span className="font-sans text-[10px] text-brass">
                {medalsEditorOpen ? '▲' : '編集'}
              </span>
            </div>
          </button>

          {/* 展開：持ちメダルの直接入力＆クイック増減 */}
          {medalsEditorOpen && (
            <div className="mt-2 space-y-2 rounded-[7px] border border-brass/30 bg-obsidian/90 p-2">
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <input
                    id="counter-current-medals"
                    type="text"
                    inputMode="numeric"
                    value={medalsText}
                    onChange={(e) => setMedalsText(e.target.value.replace(/[^\d]/g, ''))}
                    onBlur={() => void commitMedalsText(medalsText)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    }}
                    placeholder="現在の持ちメダル（枚）"
                    className="h-9 w-full rounded-[6px] border border-hairline bg-panel pr-7 pl-2.5 text-right font-num text-[15px] font-semibold text-chalk placeholder:font-sans placeholder:text-[11px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                  />
                  <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-pewter">
                    枚
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMedalsText('0');
                    void updateSessionMedals(session.id, 0);
                  }}
                  className="h-9 shrink-0 rounded-[6px] border border-hairline bg-panel px-2.5 text-[11px] font-semibold text-pewter active:text-chalk"
                >
                  0枚
                </button>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {([-500, -100, 100, 500, 1000] as const).map((delta) => (
                  <HapticTapControl
                    key={delta}
                    vibrateMs={10}
                    ariaLabel={`持ちメダルを${delta > 0 ? `+${delta}` : delta}枚`}
                    onTap={() => void adjustMedals(delta)}
                    className={`tactile-key flex h-8 items-center justify-center rounded-[6px] border font-num text-[11px] font-semibold ${
                      delta < 0
                        ? 'border-hairline bg-panel text-pewter active:text-chalk'
                        : 'border-brass/35 bg-brass/10 text-chalk active:bg-brass/20'
                    }`}
                  >
                    {delta > 0 ? `+${delta}` : delta}
                  </HapticTapControl>
                ))}
              </div>
            </div>
          )}

          {/* ツール行（G数クイック加算 / −1モード / 戻す / タイル・リスト / 解析 / 投資ログ） */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-hairline pt-2">
            <div className="flex items-center gap-1">
              <HapticTapControl
                vibrateMs={10}
                ariaLabel="現在Gを100減算"
                onTap={() => void incrementCurrentGames(-100)}
                className="tactile-key flex h-7 items-center justify-center rounded-[6px] border border-hairline bg-obsidian px-1.5 font-num text-[11px] font-semibold text-pewter active:text-chalk"
              >
                -100
              </HapticTapControl>
              <HapticTapControl
                vibrateMs={10}
                ariaLabel="現在Gに50加算"
                onTap={() => void incrementCurrentGames(50)}
                className="tactile-key flex h-7 items-center justify-center rounded-[6px] border border-hairline bg-panel-raised px-1.5 font-num text-[11px] font-semibold text-chalk"
              >
                +50
              </HapticTapControl>
              <HapticTapControl
                vibrateMs={10}
                ariaLabel="現在Gに100加算"
                onTap={() => void incrementCurrentGames(100)}
                className="tactile-key flex h-7 items-center justify-center rounded-[6px] border border-hairline bg-panel-raised px-2 font-num text-[11px] font-semibold text-chalk"
              >
                +100G
              </HapticTapControl>
              <HapticTapControl
                vibrateMs={10}
                ariaLabel="現在Gに500加算"
                onTap={() => void incrementCurrentGames(500)}
                className="tactile-key flex h-7 items-center justify-center rounded-[6px] border border-hairline bg-panel-raised px-2 font-num text-[11px] font-semibold text-chalk"
              >
                +500G
              </HapticTapControl>
            </div>

            <div className="flex items-center gap-1">
              {undoStack.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleUndoCounter()}
                  aria-label="直前のカウントを取り消す"
                  className="inline-flex h-7 items-center gap-0.5 rounded-[6px] border border-hairline bg-obsidian px-2 text-[11px] font-semibold text-pewter active:text-chalk"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>戻す</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setTapMode(isMinus ? 'plus' : 'minus')}
                className={`flex h-7 items-center rounded-[6px] border px-2 text-[11px] font-semibold transition-colors ${
                  isMinus
                    ? 'border-crimson bg-crimson/20 text-crimson'
                    : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                }`}
              >
                −1
              </button>

              {countItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleSetViewMode(viewMode === 'tile' ? 'list' : 'tile')}
                  aria-label={viewMode === 'tile' ? '詳細リスト表示へ切替' : '2列タイル表示へ切替'}
                  className="flex h-7 items-center justify-center rounded-[6px] border border-hairline bg-obsidian px-2 text-pewter active:text-chalk"
                >
                  {viewMode === 'tile' ? (
                    <List className="h-3.5 w-3.5" />
                  ) : (
                    <LayoutGrid className="h-3.5 w-3.5" />
                  )}
                </button>
              )}

              {(onOpenSpec || hasAnyGuide) && (
                <button
                  type="button"
                  onClick={() => (onOpenSpec ? onOpenSpec() : setShowAllRefSheet(true))}
                  className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-brass/50 bg-brass/12 px-2 text-[11px] font-semibold text-brass active:bg-brass/20"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>解析・詳細</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setLogsDrawerOpen((v) => !v)}
                className={`inline-flex h-7 items-center gap-1 rounded-[6px] border px-2 text-[11px] font-semibold ${
                  logsDrawerOpen
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                }`}
              >
                <span>ログ</span>
                <span className="font-num">{session.investmentLogs.length}</span>
              </button>
            </div>
          </div>

          {/* 展開：開始G → 現在G の直接入力（ローカルstate保持＋blur/Enter確定で入力安定化） */}
          {gamesEditorOpen && (
            <div className="mt-2 grid grid-cols-11 items-end gap-1.5 border-t border-hairline pt-2">
              <div className="col-span-5">
                <label htmlFor="counter-start-games" className="block text-[10px] text-pewter">
                  開始G
                </label>
                <input
                  id="counter-start-games"
                  type="text"
                  inputMode="numeric"
                  value={startGamesText}
                  onFocus={() => {
                    setStartGamesText(
                      payload.startGames === null || payload.startGames === undefined
                        ? '0'
                        : String(payload.startGames)
                    );
                  }}
                  onChange={(e) => {
                    setStartGamesText(e.target.value.replace(/[^\d]/g, ''));
                  }}
                  onBlur={() => {
                    const nextStart = startGamesText === '' ? 0 : Number.parseInt(startGamesText, 10);
                    setStartGamesText(String(nextStart));
                    void updateGameRange(nextStart, effectiveCurrentGames);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  }}
                  className="mt-0.5 h-9 w-full rounded-[6px] border border-hairline bg-obsidian px-2 text-right font-num text-[14px] font-semibold text-chalk focus:border-brass focus:outline-none"
                />
              </div>
              <div className="col-span-1 pb-2 text-center text-[11px] text-pewter">→</div>
              <div className="col-span-5">
                <label htmlFor="counter-current-games" className="block text-[10px] text-pewter">
                  現在G
                </label>
                <input
                  id="counter-current-games"
                  type="text"
                  inputMode="numeric"
                  value={currentGamesText}
                  onFocus={() => {
                    setCurrentGamesText(
                      effectiveCurrentGames === null ? '' : String(effectiveCurrentGames)
                    );
                  }}
                  onChange={(e) => {
                    setCurrentGamesText(e.target.value.replace(/[^\d]/g, ''));
                  }}
                  onBlur={() => {
                    const nextCur =
                      currentGamesText === '' ? null : Number.parseInt(currentGamesText, 10);
                    void updateGameRange(effectiveStartGames, nextCur);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  }}
                  placeholder="現在G"
                  className="mt-0.5 h-9 w-full rounded-[6px] border border-hairline bg-obsidian px-2 text-right font-num text-[14px] font-semibold text-chalk placeholder:font-sans placeholder:text-[11px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* 展開：直近の投資ログ */}
          {logsDrawerOpen && (
            <div className="mt-2 border-t border-hairline pt-2">
              <div className="flex items-center justify-between text-[10px] text-pewter">
                <span>直近の投資ログ</span>
                <span>自動保存済み</span>
              </div>
              {recentLogs.length === 0 ? (
                <p className="mt-1 text-[11px] text-pewter/60">まだ投資の記録はありません</p>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {recentLogs.map((log) => (
                    <span
                      key={log.id}
                      className="inline-flex items-center gap-1 rounded-[5px] border border-hairline bg-obsidian px-1.5 py-0.5 font-num text-[11px]"
                    >
                      <span className="text-pewter">{formatTimeHM(log.at)}</span>
                      <span className={log.amount > 0 ? 'font-semibold text-chalk' : 'text-crimson'}>
                        {log.amount > 0 ? `+${log.amount / 1000}k` : `${log.amount / 1000}k`}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* 複数項目の自動合算バー */}
        {combinedSummaries.length > 0 && (
          <section className="space-y-1.5">
            {combinedSummaries.map((g) => {
              const prob =
                g.kind === 'count'
                  ? formatPerGameProb(g.totalCount, payload.totalGames)
                  : null;
              return (
                <div
                  key={`${g.kind}:${g.groupName}`}
                  className="flex items-center justify-between rounded-[9px] border border-brass/35 bg-brass/10 px-3 py-2"
                >
                  <span className="text-[12px] font-semibold text-brass">{g.groupName}</span>
                  {g.kind === 'rate' ? (
                    <div className="flex items-baseline gap-2 font-num">
                      <span className="text-[12px] text-pewter">
                        {g.totalHits}/{g.totalCount}
                      </span>
                      <span className="text-[19px] font-bold text-chalk">
                        {formatRatePercent(g.totalHits, g.totalCount)}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-baseline gap-2 font-num">
                      <span className="text-[12px] text-pewter">{g.totalCount}回</span>
                      <span className="text-[19px] font-bold text-jade">{prob ?? '1/—'}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* 当選率・発光率カウンター */}
        {rateItems.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="text-[11px] font-semibold text-pewter">当選率・発光率</h2>

            {rateItems.map((item) => {
              const denomLabel = item.denomLabel || '試行';
              const numerLabel = item.numerLabel || '当選';
              const pctText = formatRatePercent(item.hits, item.count);
              const refOpen = Boolean(expandedRefIds[item.defId]);
              const iconId = item.icon ?? inferCounterIcon(item.label);
              const rarity = item.rarity ?? inferCounterRarity(item.label);
              const isFlashing = flashState?.id === item.defId;
              const flashClass = isFlashing
                ? flashState.tone === 'minus'
                  ? 'counter-flash-minus'
                  : 'counter-flash-plus'
                : '';

              return (
                <div
                  key={item.defId}
                  className={`rounded-[10px] border bg-panel p-2.5 ${flashClass} ${
                    isMinus
                      ? 'border-crimson/50'
                      : rarity === 'strong'
                        ? 'border-brass/55'
                        : 'border-hairline'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <CounterIconBadge icon={iconId} rarity={rarity} size="sm" />
                      <h3 className="truncate text-[13px] font-semibold text-chalk">
                        {item.label}
                      </h3>
                      {item.referenceText && (
                        <button
                          type="button"
                          onClick={() => toggleRef(item.defId)}
                          aria-label={`${item.label}の解析値を見る`}
                          className={`inline-flex h-6 shrink-0 items-center gap-0.5 rounded-[5px] border px-1.5 text-[10px] font-medium ${
                            refOpen
                              ? 'border-brass bg-brass/15 text-brass'
                              : 'border-hairline bg-obsidian text-pewter'
                          }`}
                        >
                          <Info className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    <div className="flex shrink-0 items-baseline gap-1.5 font-num">
                      <span className="text-[12px] text-pewter">
                        {item.hits}/{item.count}
                      </span>
                      <span className="text-[21px] font-bold leading-none text-brass">
                        {pctText}
                      </span>
                    </div>
                  </div>

                  {refOpen && item.referenceText && (
                    <div className="mt-2 rounded-[6px] border border-brass/30 bg-obsidian px-2.5 py-2 text-[11px] leading-relaxed text-chalk">
                      {item.referenceText}
                    </div>
                  )}

                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <HapticTapControl
                      vibrateMs={10}
                      ariaLabel={`${item.label} ${denomLabel}${isMinus ? 'マイナス1' : 'のみプラス1'}`}
                      onTap={() =>
                        void handleAdjustRate(item.defId, isMinus ? -1 : 1, 0)
                      }
                      className={`tactile-key flex h-11 items-center justify-center rounded-[8px] border px-2 text-[12px] font-semibold ${
                        isMinus
                          ? 'border-crimson/60 bg-crimson/15 text-crimson'
                          : 'border-hairline bg-panel-raised text-chalk active:bg-obsidian'
                      }`}
                    >
                      <span className="truncate">
                        {denomLabel}
                        {isMinus ? ' −1' : 'のみ +1'}
                      </span>
                    </HapticTapControl>
                    <HapticTapControl
                      vibrateMs={10}
                      ariaLabel={`${item.label} ${numerLabel}${isMinus ? '取消' : 'プラス1'}`}
                      onTap={() =>
                        void handleAdjustRate(
                          item.defId,
                          isMinus ? -1 : 1,
                          isMinus ? -1 : 1
                        )
                      }
                      className={`flex h-11 items-center justify-center rounded-[8px] px-2 text-[12px] font-bold ${
                        isMinus
                          ? 'tactile-key border border-crimson/60 bg-crimson/20 text-crimson'
                          : 'tactile-brass bg-brass text-on-brass active:bg-brass-pressed'
                      }`}
                    >
                      <span className="truncate">
                        {numerLabel}
                        {isMinus ? ' 取消' : ' +1'}
                      </span>
                    </HapticTapControl>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* 小役・回数カウント（2列タイル / 詳細リスト） */}
        {countItems.length > 0 && (
          <section className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-pewter">
              <span className="font-semibold">小役・回数カウント（カード全体タップ）</span>
            </div>

            {viewMode === 'tile' ? (
              <div className="grid grid-cols-2 gap-2">
                {countItems.map((item) => {
                  const iconId = item.icon ?? inferCounterIcon(item.label);
                  const rarity = item.rarity ?? inferCounterRarity(item.label);
                  const meta = getCounterIconMeta(iconId);
                  const isStrong = rarity === 'strong';
                  const probText = item.showPerGame
                    ? formatPerGameProb(item.count, payload.totalGames) ?? '1/—'
                    : '回数のみ';
                  const isFlashing = flashState?.id === item.defId;
                  const flashClass = isFlashing
                    ? flashState.tone === 'minus'
                      ? 'counter-flash-minus'
                      : 'counter-flash-plus'
                    : '';

                  return (
                    <HapticTapControl
                      key={item.defId}
                      vibrateMs={10}
                      ariaLabel={`${item.label} ${isMinus ? 'マイナス1' : 'プラス1'}`}
                      onTap={() => void handleTapCountItem(item.defId)}
                      className={`tactile-key relative flex flex-col justify-between rounded-[11px] border p-2.5 text-left ${flashClass} ${
                        isMinus
                          ? 'border-crimson/70 bg-crimson/10'
                          : isStrong
                            ? 'border-brass/65 bg-brass/8'
                            : 'border-hairline bg-panel'
                      }`}
                      style={
                        !isMinus
                          ? {
                              borderTopWidth: '2.5px',
                              borderTopColor: isStrong ? 'var(--color-brass)' : meta.color,
                            }
                          : undefined
                      }
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <CounterIconBadge icon={iconId} rarity={rarity} size="sm" />
                        <span
                          className={`rounded-[4px] px-1.5 py-0.5 font-num text-[10px] font-bold ${
                            isMinus
                              ? 'bg-crimson/20 text-crimson'
                              : isStrong
                                ? 'bg-brass/20 text-brass'
                                : 'bg-obsidian text-pewter'
                          }`}
                        >
                          {isMinus ? '−1' : '+1'}
                        </span>
                      </div>

                      <div className="mt-2 truncate text-[12px] font-semibold text-chalk">
                        {item.label}
                      </div>

                      <div className="mt-1 flex items-baseline justify-between gap-1 font-num">
                        <span className="text-[24px] font-bold leading-none text-chalk">
                          {item.count}
                        </span>
                        <span
                          className="truncate text-[12px] font-semibold"
                          style={{
                            color: item.showPerGame
                              ? isStrong
                                ? 'var(--color-brass)'
                                : meta.color
                              : 'var(--color-pewter)',
                          }}
                        >
                          {probText}
                        </span>
                      </div>
                    </HapticTapControl>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2">
                {countItems.map((item) => {
                  const iconId = item.icon ?? inferCounterIcon(item.label);
                  const rarity = item.rarity ?? inferCounterRarity(item.label);
                  const meta = getCounterIconMeta(iconId);
                  const isStrong = rarity === 'strong';
                  const probText = item.showPerGame
                    ? formatPerGameProb(item.count, payload.totalGames)
                    : null;
                  const isFlashing = flashState?.id === item.defId;
                  const flashClass = isFlashing
                    ? flashState.tone === 'minus'
                      ? 'counter-flash-minus'
                      : 'counter-flash-plus'
                    : '';

                  return (
                    <HapticTapControl
                      key={item.defId}
                      vibrateMs={10}
                      ariaLabel={`${item.label} ${isMinus ? 'マイナス1' : 'プラス1'}`}
                      onTap={() => void handleTapCountItem(item.defId)}
                      className={`tactile-key flex w-full items-center justify-between gap-2.5 rounded-[10px] border px-3 py-2.5 text-left ${flashClass} ${
                        isMinus
                          ? 'border-crimson/70 bg-crimson/10'
                          : isStrong
                            ? 'border-brass/65 bg-brass/8'
                            : 'border-hairline bg-panel'
                      }`}
                      style={
                        !isMinus
                          ? {
                              borderLeftWidth: '3px',
                              borderLeftColor: isStrong ? 'var(--color-brass)' : meta.color,
                            }
                          : undefined
                      }
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CounterIconBadge icon={iconId} rarity={rarity} size="md" />
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-semibold text-chalk">
                            {item.label}
                          </div>
                          <div
                            className="font-num text-[11px] font-semibold"
                            style={{
                              color: probText
                                ? isStrong
                                  ? 'var(--color-brass)'
                                  : meta.color
                                : 'var(--color-pewter)',
                            }}
                          >
                            {probText ?? '回数メモ'}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-baseline gap-1.5 font-num">
                        <span className="text-[26px] font-bold leading-none text-chalk">
                          {item.count}
                        </span>
                        <span
                          className={`text-[11px] font-bold ${
                            isMinus ? 'text-crimson' : 'text-brass'
                          }`}
                        >
                          {isMinus ? '−1' : '+1'}
                        </span>
                      </div>
                    </HapticTapControl>
                  );
                })}
              </div>
            )}
          </section>
        )}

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
          <div className="space-y-3 rounded-[10px] border border-brass/40 bg-panel p-3.5">
            <div className="text-[13px] font-semibold text-chalk">カウント項目を追加</div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setNewKind('count')}
                className={`h-9 rounded-[6px] border text-[12px] font-semibold ${
                  newKind === 'count'
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-obsidian text-pewter'
                }`}
              >
                小役・回数カウント
              </button>
              <button
                type="button"
                onClick={() => setNewKind('rate')}
                className={`h-9 rounded-[6px] border text-[12px] font-semibold ${
                  newKind === 'rate'
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-hairline bg-obsidian text-pewter'
                }`}
              >
                当選率・発光率（%）
              </button>
            </div>

            <input
              type="text"
              value={newLabel}
              onChange={(e) => {
                const v = e.target.value;
                setNewLabel(v);
                if (!iconManuallyPicked) setNewIcon(inferCounterIcon(v));
                if (!rarityManuallyPicked) setNewRarity(inferCounterRarity(v));
              }}
              placeholder={
                newKind === 'rate'
                  ? '項目名（例：強チェリー → CZ当選）'
                  : '項目名（例：弱チェリー、強チェリー、スイカ）'
              }
              className="h-10 w-full rounded-[6px] border border-hairline bg-obsidian px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
            />

            {/* アイコン10種ピッカー */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-pewter">
                <span>小役アイコン</span>
                <button
                  type="button"
                  onClick={() => {
                    setRarityManuallyPicked(true);
                    setNewRarity((r) => (r === 'strong' ? 'normal' : 'strong'));
                  }}
                  className={`inline-flex items-center gap-1 rounded-[5px] border px-2 py-0.5 text-[11px] font-semibold ${
                    newRarity === 'strong'
                      ? 'border-brass bg-brass/20 text-brass'
                      : 'border-hairline bg-obsidian text-pewter'
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{newRarity === 'strong' ? '強レア役（金縁ON）' : '通常枠（強レア切替）'}</span>
                </button>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {COUNTER_ICON_LIST.map((ic) => {
                  const selected = newIcon === ic.id;
                  return (
                    <button
                      key={ic.id}
                      type="button"
                      onClick={() => {
                        setIconManuallyPicked(true);
                        setNewIcon(ic.id);
                      }}
                      className={`flex flex-col items-center gap-1 rounded-[7px] border py-1.5 text-[10px] ${
                        selected
                          ? 'border-brass bg-brass/15 text-brass'
                          : 'border-hairline bg-obsidian text-pewter'
                      }`}
                    >
                      <CounterIconSvg icon={ic.id} className="h-4 w-4" />
                      <span className="truncate">{ic.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {newKind === 'rate' ? (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newDenomLabel}
                  onChange={(e) => setNewDenomLabel(e.target.value)}
                  placeholder="分母（例：スイカ）"
                  className="h-9 rounded-[6px] border border-hairline bg-obsidian px-2.5 text-[13px] text-chalk"
                />
                <input
                  type="text"
                  value={newNumerLabel}
                  onChange={(e) => setNewNumerLabel(e.target.value)}
                  placeholder="分子（例：当選）"
                  className="h-9 rounded-[6px] border border-hairline bg-obsidian px-2.5 text-[13px] text-chalk"
                />
              </div>
            ) : (
              <label className="flex items-center justify-between rounded-[6px] border border-hairline bg-obsidian px-3 py-2 text-[12px] text-chalk">
                <span>消化G数から確率（1/○）を計算</span>
                <input
                  type="checkbox"
                  checked={newShowPerGame}
                  onChange={(e) => setNewShowPerGame(e.target.checked)}
                  className="h-4 w-4 accent-[var(--color-brass)]"
                />
              </label>
            )}

            <input
              type="text"
              value={newCombineGroup}
              onChange={(e) => setNewCombineGroup(e.target.value)}
              placeholder="合算グループ名（任意・例：レア役合算、ボーナス合算）"
              className="h-9 w-full rounded-[6px] border border-hairline bg-obsidian px-2.5 text-[12px] text-chalk placeholder:text-pewter/50"
            />

            <input
              type="text"
              value={newRefText}
              onChange={(e) => setNewRefText(e.target.value)}
              placeholder="参考解析メモ（任意・例：設定1 1/100 〜 設定6 1/80）"
              className="h-9 w-full rounded-[6px] border border-hairline bg-obsidian px-2.5 text-[12px] text-chalk placeholder:text-pewter/50"
            />

            {matchedMachine && (
              <label className="flex items-center gap-2 text-[12px] text-pewter">
                <input
                  type="checkbox"
                  checked={saveToPreset}
                  onChange={(e) => setSaveToPreset(e.target.checked)}
                  className="h-4 w-4 accent-[var(--color-brass)]"
                />
                <span>「{matchedMachine.name}」のマイリストにも保存する</span>
              </label>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAddingItem(false)}
                className="h-10 flex-1 rounded-[6px] border border-hairline bg-obsidian text-[13px] text-pewter"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={handleQuickAddItem}
                className="h-10 flex-1 rounded-[6px] bg-brass text-[13px] font-semibold text-on-brass"
              >
                追加する
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 全解析・機種メモ確認シート */}
      <BottomSheet
        open={showAllRefSheet}
        onClose={() => setShowAllRefSheet(false)}
        title="設定解析・機種メモ"
        subtitle={session.machineName}
        footer={
          <button
            type="button"
            onClick={() => setShowAllRefSheet(false)}
            className="h-11 w-full rounded-[8px] bg-brass text-[14px] font-bold text-on-brass active:bg-brass-pressed"
          >
            閉じる
          </button>
        }
      >
        <div className="space-y-3">
          {matchedMachine?.memo && (
            <div className="rounded-[8px] border border-brass/30 bg-obsidian px-3.5 py-3">
              <div className="text-[11px] font-semibold text-brass">機種メモ</div>
              <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-chalk">
                {matchedMachine.memo}
              </p>
            </div>
          )}

          {itemsWithRef.length > 0 && (
            <div className="divide-y divide-hairline overflow-hidden rounded-[8px] border border-hairline bg-obsidian">
              {itemsWithRef.map((item) => (
                <div key={item.defId} className="px-3.5 py-3">
                  <div className="text-[13px] font-semibold text-chalk">{item.label}</div>
                  <p className="mt-1 text-[12px] leading-relaxed text-pewter">
                    {item.referenceText}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </BottomSheet>
    </div>
  );
}
