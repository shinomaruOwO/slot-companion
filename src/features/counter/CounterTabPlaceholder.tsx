import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, ChevronDown, ChevronUp, Info, LayoutGrid, List, Plus, Sparkles } from 'lucide-react';
import { createId, db } from '../../db/database';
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
  updateActiveSessionMeta,
  updateMachinePreset,
} from '../../db/repositories';
import { BottomSheet } from '../../components/BottomSheet';
import { SettingBadges, SettingTagSelector } from '../../components/SettingTagSelector';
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

interface CounterTabPlaceholderProps {
  session: SessionRecord;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function CounterTabPlaceholder({ session, onNotify }: CounterTabPlaceholderProps) {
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

  const [memo, setMemo] = useState(session.memo);
  const [savingMemo, setSavingMemo] = useState(false);
  const [settingOpen, setSettingOpen] = useState(false);

  // 別セッション切替時にメモ欄を同期
  const [syncedMemoSessionId, setSyncedMemoSessionId] = useState(session.id);
  if (session.id !== syncedMemoSessionId) {
    setSyncedMemoSessionId(session.id);
    setMemo(session.memo);
  }

  // 操作モード・表示モード・発光フィードバック（DOM再マウントせずタイマーでクラス付与/解除）
  const [tapMode, setTapMode] = useState<TapMode>('plus');
  const [viewMode, setViewMode] = useState<CountViewMode>(readStoredViewMode);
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

  const fallbackDefs = useMemo(
    () => matchedMachine?.counterDefs ?? [],
    [matchedMachine]
  );

  const payload = useMemo<SessionCounterPayload>(() => {
    const saved = parseSessionCounterPayload(counterRecord);
    return mergeCounterDefsWithPayload(fallbackDefs, saved);
  }, [counterRecord, fallbackDefs]);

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

  // 開始G / 現在G / 消化G の同期更新
  const effectiveStartGames = payload.startGames ?? 0;
  const effectiveCurrentGames =
    payload.currentGames !== null && payload.currentGames !== undefined
      ? payload.currentGames
      : payload.totalGames !== null
        ? effectiveStartGames + payload.totalGames
        : null;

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
    deltaHits: number
  ) => {
    triggerFlash(defId, deltaTrials < 0 || deltaHits < 0 ? 'minus' : 'plus');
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
    await mutateSessionCounterPayload(session.id, fallbackDefs, (cur) => {
      const nextItems: SessionCounterItem[] = cur.items.map((item) => {
        if (item.defId !== defId) return item;
        return { ...item, count: Math.max(0, item.count + delta) };
      });
      return { ...cur, items: nextItems };
    });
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

  const handleSaveMemo = async () => {
    setSavingMemo(true);
    try {
      await updateActiveSessionMeta(session.id, { memo });
      onNotify('実戦メモを保存しました');
    } finally {
      setSavingMemo(false);
    }
  };

  const rateItems = payload.items.filter((i) => i.kind === 'rate');
  const countItems = payload.items.filter((i) => i.kind === 'count');
  const combinedSummaries = useMemo(
    () => buildCombinedCounterSummaries(payload.items),
    [payload.items]
  );
  const itemsWithRef = payload.items.filter((i) => Boolean(i.referenceText));
  const hasAnyGuide = itemsWithRef.length > 0 || Boolean(matchedMachine?.memo);
  const isMinus = tapMode === 'minus';

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* 上部コントロールバー（±モード切替 / タイル・リスト切替 / 解析） */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-hairline bg-panel px-3 py-2">
        <div className="inline-flex rounded-[7px] border border-hairline bg-obsidian p-0.5 text-[12px] font-bold">
          <button
            type="button"
            onClick={() => setTapMode('plus')}
            className={`rounded-[5px] px-2.5 py-1 transition-colors ${
              !isMinus ? 'bg-brass text-obsidian' : 'text-pewter'
            }`}
          >
            ＋ 加算
          </button>
          <button
            type="button"
            onClick={() => setTapMode('minus')}
            className={`rounded-[5px] px-2.5 py-1 transition-colors ${
              isMinus ? 'bg-crimson text-obsidian' : 'text-pewter'
            }`}
          >
            − 修正
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {countItems.length > 0 && (
            <div className="inline-flex rounded-[7px] border border-hairline bg-obsidian p-0.5">
              <button
                type="button"
                onClick={() => handleSetViewMode('tile')}
                aria-label="2列タイル表示"
                className={`flex h-7 items-center gap-1 rounded-[5px] px-2 text-[11px] font-semibold ${
                  viewMode === 'tile' ? 'bg-panel-raised text-chalk' : 'text-pewter'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>タイル</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode('list')}
                aria-label="詳細リスト表示"
                className={`flex h-7 items-center gap-1 rounded-[5px] px-2 text-[11px] font-semibold ${
                  viewMode === 'list' ? 'bg-panel-raised text-chalk' : 'text-pewter'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span>リスト</span>
              </button>
            </div>
          )}

          {hasAnyGuide && (
            <button
              type="button"
              onClick={() => setShowAllRefSheet(true)}
              className="inline-flex h-8 items-center gap-1 rounded-[6px] border border-hairline bg-panel px-2 text-[11px] font-semibold text-brass active:bg-panel-raised"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>解析</span>
            </button>
          )}
        </div>
      </div>

      {/* 修正モード中の警告帯 */}
      {isMinus && (
        <div className="shrink-0 border-b border-crimson/40 bg-crimson/15 px-3 py-1.5 text-center text-[11px] font-semibold text-crimson">
          修正（−1）モード中：タップするとカウントが減ります
        </div>
      )}

      {/* メインスクロール領域 */}
      <div className="flex-1 space-y-4 overflow-y-auto px-3.5 py-3.5 pb-10">
        {/* 確定・推定設定のクイック記録パネル */}
        <section className="rounded-[10px] border border-hairline bg-panel">
          <button
            type="button"
            onClick={() => setSettingOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="text-[11px] font-semibold text-pewter">確定・推定設定</span>
              {session.confirmedSetting || session.estimatedSetting ? (
                <SettingBadges
                  confirmedSetting={session.confirmedSetting}
                  estimatedSetting={session.estimatedSetting}
                  size="sm"
                />
              ) : (
                <span className="text-[11px] text-pewter/65">タップで記録</span>
              )}
            </div>
            {settingOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-pewter" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-pewter" />
            )}
          </button>
          {settingOpen && (
            <div className="border-t border-hairline px-3 py-2.5">
              <SettingTagSelector
                compact
                confirmedSetting={session.confirmedSetting}
                estimatedSetting={session.estimatedSetting}
                onChange={(next) =>
                  void updateActiveSessionMeta(session.id, {
                    confirmedSetting: next.confirmedSetting,
                    estimatedSetting: next.estimatedSetting,
                  })
                }
              />
            </div>
          )}
        </section>

        {/* 開始G → 現在G → 消化G 自動計算パネル */}
        <section className="rounded-[10px] border border-hairline bg-panel p-2.5">
          <div className="flex items-center justify-between text-[11px] text-pewter">
            <span>消化ゲーム数（開始G→現在Gで自動算出）</span>
            <span className="font-num text-[14px] font-bold text-brass">
              {payload.totalGames !== null
                ? `消化 ${payload.totalGames.toLocaleString('ja-JP')}G`
                : '消化 —G'}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-12 items-end gap-1.5">
            <div className="col-span-4">
              <label htmlFor="counter-start-games" className="block text-[10px] text-pewter">
                開始G
              </label>
              <input
                id="counter-start-games"
                type="number"
                inputMode="numeric"
                value={payload.startGames === null || payload.startGames === undefined ? '0' : String(payload.startGames)}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^\d]/g, '');
                  const nextStart = raw === '' ? 0 : Number.parseInt(raw, 10);
                  void updateGameRange(nextStart, effectiveCurrentGames);
                }}
                className="mt-0.5 h-9 w-full rounded-[6px] border border-hairline bg-obsidian px-2 text-right font-num text-[15px] font-semibold text-chalk focus:border-brass focus:outline-none"
              />
            </div>
            <div className="col-span-1 pb-2 text-center text-[11px] text-pewter">→</div>
            <div className="col-span-4">
              <label htmlFor="counter-current-games" className="block text-[10px] text-pewter">
                現在G
              </label>
              <input
                id="counter-current-games"
                type="number"
                inputMode="numeric"
                value={effectiveCurrentGames === null ? '' : String(effectiveCurrentGames)}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^\d]/g, '');
                  const nextCur = raw === '' ? null : Number.parseInt(raw, 10);
                  void updateGameRange(effectiveStartGames, nextCur);
                }}
                placeholder="現在G"
                className="mt-0.5 h-9 w-full rounded-[6px] border border-hairline bg-obsidian px-2 text-right font-num text-[15px] font-semibold text-chalk placeholder:font-sans placeholder:text-[11px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
            </div>
            <div className="col-span-3 flex gap-1">
              <HapticTapControl
                vibrateMs={10}
                ariaLabel="現在Gに100加算"
                onTap={() => void incrementCurrentGames(100)}
                className="tactile-key flex h-9 flex-1 items-center justify-center rounded-[6px] border border-hairline bg-panel-raised font-num text-[11px] font-semibold text-chalk"
              >
                +100
              </HapticTapControl>
              <HapticTapControl
                vibrateMs={10}
                ariaLabel="現在Gに500加算"
                onTap={() => void incrementCurrentGames(500)}
                className="tactile-key flex h-9 flex-1 items-center justify-center rounded-[6px] border border-hairline bg-panel-raised font-num text-[11px] font-semibold text-chalk"
              >
                +500
              </HapticTapControl>
            </div>
          </div>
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
                          : 'tactile-brass bg-brass text-obsidian active:bg-brass-pressed'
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
                <span>「{matchedMachine.name}」のプリセットにも保存する</span>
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
                className="h-10 flex-1 rounded-[6px] bg-brass text-[13px] font-semibold text-obsidian"
              >
                追加する
              </button>
            </div>
          </div>
        )}

        {/* 実戦中の自由メモ */}
        <section className="border-t border-hairline pt-4">
          <label
            htmlFor="active-session-memo"
            className="block text-[12px] font-medium text-pewter"
          >
            挙動・示唆メモ（終了画面・トロフィーなど）
          </label>
          <textarea
            id="active-session-memo"
            rows={3}
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="例：AT終了画面デフォルト多め、銅トロフィー確認"
            className="mt-1.5 w-full rounded-[8px] border border-hairline bg-panel px-3 py-2 text-[13px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
          />
          <button
            type="button"
            disabled={savingMemo}
            onClick={handleSaveMemo}
            className="mt-2 h-10 w-full rounded-[8px] border border-hairline bg-panel-raised text-[13px] font-medium text-chalk active:bg-panel"
          >
            {savingMemo ? '保存中…' : 'メモを保存'}
          </button>
        </section>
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
            className="h-11 w-full rounded-[8px] bg-brass text-[14px] font-bold text-obsidian active:bg-brass-pressed"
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
