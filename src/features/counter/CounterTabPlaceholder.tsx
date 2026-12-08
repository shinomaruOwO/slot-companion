import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, Info, LayoutGrid, List, Plus, Sparkles } from 'lucide-react';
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
  saveSessionCounterPayload,
  updateActiveSessionMeta,
  updateMachinePreset,
} from '../../db/repositories';
import { BottomSheet } from '../../components/BottomSheet';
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

function pulseHaptic() {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(10);
  }
}

interface CounterTabPlaceholderProps {
  session: SessionRecord;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function CounterTabPlaceholder({ session, onNotify }: CounterTabPlaceholderProps) {
  const matchedPlugin = findCounterPluginForMachine(session.machineName);

  const matchedMachine = useLiveQuery(
    () =>
      db.machines
        .filter((m) => m.name.trim() === session.machineName.trim())
        .first(),
    [session.machineName]
  );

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

  // 操作モード・表示モード・発光フィードバック
  const [tapMode, setTapMode] = useState<TapMode>('plus');
  const [viewMode, setViewMode] = useState<CountViewMode>(readStoredViewMode);
  const [flashState, setFlashState] = useState<{
    id: string;
    tone: TapMode;
    seq: number;
  } | null>(null);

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

  const payload = useMemo<SessionCounterPayload>(() => {
    const saved = parseSessionCounterPayload(counterRecord);
    const defs = matchedMachine?.counterDefs ?? [];
    return mergeCounterDefsWithPayload(defs, saved);
  }, [counterRecord, matchedMachine]);

  if (matchedPlugin) {
    const PluginComponent = matchedPlugin.Component;
    return <PluginComponent session={session} />;
  }

  const persistPayload = async (next: SessionCounterPayload) => {
    await saveSessionCounterPayload(session.id, next);
  };

  const triggerFlash = (id: string, tone: TapMode) => {
    pulseHaptic();
    setFlashState((prev) => ({ id, tone, seq: (prev?.seq ?? 0) + 1 }));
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
    await persistPayload({
      ...payload,
      startGames: safeStart,
      currentGames: safeCurrent,
      totalGames: computedPlayed,
    });
  };

  const handleAdjustRate = async (
    defId: string,
    deltaTrials: number,
    deltaHits: number
  ) => {
    triggerFlash(defId, deltaTrials < 0 || deltaHits < 0 ? 'minus' : 'plus');
    const nextItems: SessionCounterItem[] = payload.items.map((item) => {
      if (item.defId !== defId) return item;
      const nextCount = Math.max(0, item.count + deltaTrials);
      const rawHits = Math.max(0, item.hits + deltaHits);
      const nextHits = Math.min(nextCount, rawHits);
      return { ...item, count: nextCount, hits: nextHits };
    });
    await persistPayload({ ...payload, items: nextItems });
  };

  const handleTapCountItem = async (defId: string) => {
    const delta = tapMode === 'minus' ? -1 : 1;
    triggerFlash(defId, tapMode);
    const nextItems: SessionCounterItem[] = payload.items.map((item) => {
      if (item.defId !== defId) return item;
      return { ...item, count: Math.max(0, item.count + delta) };
    });
    await persistPayload({ ...payload, items: nextItems });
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

    await persistPayload({
      ...payload,
      items: [...payload.items, nextItem],
    });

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
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-hairline bg-[#181B20] px-3 py-2">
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
              <button
                type="button"
                onClick={() =>
                  void updateGameRange(
                    effectiveStartGames,
                    (effectiveCurrentGames ?? effectiveStartGames) + 100
                  )
                }
                className="tactile-key h-9 flex-1 rounded-[6px] border border-hairline bg-panel-raised font-num text-[11px] font-semibold text-chalk"
              >
                +100
              </button>
              <button
                type="button"
                onClick={() =>
                  void updateGameRange(
                    effectiveStartGames,
                    (effectiveCurrentGames ?? effectiveStartGames) + 500
                  )
                }
                className="tactile-key h-9 flex-1 rounded-[6px] border border-hairline bg-panel-raised font-num text-[11px] font-semibold text-chalk"
              >
                +500
              </button>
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
                  key={`${item.defId}-${isFlashing ? flashState.seq : 0}`}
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
                    <button
                      type="button"
                      onClick={() =>
                        handleAdjustRate(item.defId, isMinus ? -1 : 1, 0)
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
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleAdjustRate(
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
                    </button>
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
                    <button
                      key={`${item.defId}-${isFlashing ? flashState.seq : 0}`}
                      type="button"
                      onClick={() => void handleTapCountItem(item.defId)}
                      className={`tactile-key relative flex flex-col justify-between rounded-[11px] border p-2.5 text-left ${flashClass} ${
                        isMinus
                          ? 'border-crimson/70 bg-[#25181A]'
                          : isStrong
                            ? 'border-brass/65 bg-[#1F2127]'
                            : 'border-hairline bg-panel'
                      }`}
                      style={
                        !isMinus
                          ? {
                              borderTopWidth: '2.5px',
                              borderTopColor: isStrong ? '#DFA94B' : meta.color,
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
                                ? '#DFA94B'
                                : meta.color
                              : '#8D96A3',
                          }}
                        >
                          {probText}
                        </span>
                      </div>
                    </button>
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
                    <button
                      key={`${item.defId}-${isFlashing ? flashState.seq : 0}`}
                      type="button"
                      onClick={() => void handleTapCountItem(item.defId)}
                      className={`tactile-key flex w-full items-center justify-between gap-2.5 rounded-[10px] border px-3 py-2.5 text-left ${flashClass} ${
                        isMinus
                          ? 'border-crimson/70 bg-[#25181A]'
                          : isStrong
                            ? 'border-brass/65 bg-[#1F2127]'
                            : 'border-hairline bg-panel'
                      }`}
                      style={
                        !isMinus
                          ? {
                              borderLeftWidth: '3px',
                              borderLeftColor: isStrong ? '#DFA94B' : meta.color,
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
                                  ? '#DFA94B'
                                  : meta.color
                                : '#8D96A3',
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
                    </button>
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
                  className="h-4 w-4 accent-[#DFA94B]"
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
                  className="h-4 w-4 accent-[#DFA94B]"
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
