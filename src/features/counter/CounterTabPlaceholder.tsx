import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, Info, Minus, Plus, RotateCcw } from 'lucide-react';
import { createId, db } from '../../db/database';
import type {
  CounterItemKind,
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
  formatPerGameProb,
  formatRatePercent,
  mergeCounterDefsWithPayload,
  parseSessionCounterPayload,
} from './counterHelpers';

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

  // タップで開く解析・戻しUIの状態
  const [expandedRefIds, setExpandedRefIds] = useState<Record<string, boolean>>({});
  const [expandedUndoIds, setExpandedUndoIds] = useState<Record<string, boolean>>({});
  const [showAllRefSheet, setShowAllRefSheet] = useState(false);

  // 実戦中クイック項目追加フォーム
  const [addingItem, setAddingItem] = useState(false);
  const [newKind, setNewKind] = useState<CounterItemKind>('count');
  const [newLabel, setNewLabel] = useState('');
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

  const toggleRef = (defId: string) => {
    setExpandedRefIds((prev) => ({ ...prev, [defId]: !prev[defId] }));
  };

  const toggleUndo = (defId: string) => {
    setExpandedUndoIds((prev) => ({ ...prev, [defId]: !prev[defId] }));
  };

  const handleUpdateTotalGames = async (nextGames: number | null) => {
    await persistPayload({
      ...payload,
      totalGames: nextGames !== null ? Math.max(0, nextGames) : null,
    });
  };

  const handleAdjustRate = async (
    defId: string,
    deltaTrials: number,
    deltaHits: number
  ) => {
    const nextItems: SessionCounterItem[] = payload.items.map((item) => {
      if (item.defId !== defId) return item;
      const nextCount = Math.max(0, item.count + deltaTrials);
      const rawHits = Math.max(0, item.hits + deltaHits);
      const nextHits = Math.min(nextCount, rawHits);
      return { ...item, count: nextCount, hits: nextHits };
    });
    await persistPayload({ ...payload, items: nextItems });
  };

  const handleAdjustCount = async (defId: string, delta: number) => {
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
      denomLabel: newKind === 'rate' ? newDenomLabel.trim() || '試行' : undefined,
      numerLabel: newKind === 'rate' ? newNumerLabel.trim() || '当選' : undefined,
      showPerGame: newKind === 'count' ? newShowPerGame : undefined,
      referenceText: newRefText.trim(),
    };

    const nextItem: SessionCounterItem = {
      defId: newDef.id,
      label: newDef.label,
      kind: newDef.kind,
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
  const hasPerGameItem = countItems.some((i) => i.showPerGame);
  const itemsWithRef = payload.items.filter((i) => Boolean(i.referenceText));
  const hasAnyGuide = itemsWithRef.length > 0 || Boolean(matchedMachine?.memo);

  return (
    <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 pb-10">
      {/* 総G数 & 解析一覧ボタンバー */}
      {(hasPerGameItem || payload.totalGames !== null || hasAnyGuide) && (
        <section className="space-y-2.5">
          {hasAnyGuide && (
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-pewter">1タップ自動保存</span>
              <button
                type="button"
                onClick={() => setShowAllRefSheet(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-hairline bg-panel px-2.5 text-[12px] font-medium text-brass active:bg-panel-raised"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>設定解析・機種メモ</span>
              </button>
            </div>
          )}

          {(hasPerGameItem || payload.totalGames !== null) && (
            <div className="rounded-[8px] border border-hairline bg-panel px-3 py-2.5">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="counter-total-games"
                  className="shrink-0 text-[12px] font-medium text-pewter"
                >
                  総G数
                </label>
                <input
                  id="counter-total-games"
                  type="number"
                  inputMode="numeric"
                  value={payload.totalGames === null ? '' : String(payload.totalGames)}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/[^\d]/g, '');
                    void handleUpdateTotalGames(raw === '' ? null : Number.parseInt(raw, 10));
                  }}
                  placeholder="任意入力"
                  className="h-9 min-w-0 flex-1 rounded-[6px] border border-hairline bg-obsidian px-2.5 text-right font-num text-[17px] font-semibold text-chalk placeholder:font-sans placeholder:text-[12px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                />
                <span className="shrink-0 font-num text-[12px] text-pewter">G</span>
                <button
                  type="button"
                  onClick={() => handleUpdateTotalGames((payload.totalGames ?? 0) + 100)}
                  className="h-9 shrink-0 rounded-[6px] border border-hairline bg-obsidian px-2 font-num text-[11px] font-semibold text-chalk active:bg-panel-raised"
                >
                  +100
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateTotalGames((payload.totalGames ?? 0) + 500)}
                  className="h-9 shrink-0 rounded-[6px] border border-hairline bg-obsidian px-2 font-num text-[11px] font-semibold text-chalk active:bg-panel-raised"
                >
                  +500
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 当選率・発光率カウンター */}
      {rateItems.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-[12px] font-semibold text-pewter">当選率・発光率</h2>

          {rateItems.map((item) => {
            const denomLabel = item.denomLabel || '試行';
            const numerLabel = item.numerLabel || '当選';
            const pctText = formatRatePercent(item.hits, item.count);
            const refOpen = Boolean(expandedRefIds[item.defId]);
            const undoOpen = Boolean(expandedUndoIds[item.defId]);

            return (
              <div
                key={item.defId}
                className="rounded-[10px] border border-hairline bg-panel p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <h3 className="truncate text-[14px] font-semibold text-chalk">{item.label}</h3>
                    {item.referenceText && (
                      <button
                        type="button"
                        onClick={() => toggleRef(item.defId)}
                        aria-label={`${item.label}の解析値を見る`}
                        aria-expanded={refOpen}
                        className={`inline-flex h-6 shrink-0 items-center gap-1 rounded-[5px] border px-1.5 text-[11px] font-medium transition-colors ${
                          refOpen
                            ? 'border-brass bg-brass/15 text-brass'
                            : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                        }`}
                      >
                        <Info className="h-3 w-3" />
                        <span>解析</span>
                      </button>
                    )}
                  </div>

                  <div className="flex shrink-0 items-baseline gap-2">
                    <span className="font-num text-[12px] text-pewter">
                      {item.hits}/{item.count}
                    </span>
                    <span className="font-num text-[22px] font-bold leading-none text-brass">
                      {pctText}
                    </span>
                  </div>
                </div>

                {/* タップ時のみ展開される解析目安 */}
                {refOpen && item.referenceText && (
                  <div className="mt-2 rounded-[6px] border border-brass/30 bg-obsidian px-2.5 py-2 text-[12px] leading-relaxed text-chalk">
                    {item.referenceText}
                  </div>
                )}

                {/* 親指ワンタップ操作：外れ(分母+1) / 当選(分母+1・分子+1) */}
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleAdjustRate(item.defId, 1, 0)}
                    className="tactile-key flex h-11 flex-1 items-center justify-center rounded-[8px] border border-hairline bg-panel-raised px-2 text-[13px] font-semibold text-chalk active:bg-obsidian"
                  >
                    <span className="truncate">{denomLabel}のみ +1</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdjustRate(item.defId, 1, 1)}
                    className="tactile-brass flex h-11 flex-1 items-center justify-center rounded-[8px] bg-brass px-2 text-[13px] font-bold text-obsidian active:bg-brass-pressed"
                  >
                    <span className="truncate">{numerLabel} +1</span>
                  </button>
                  {item.count > 0 && (
                    <button
                      type="button"
                      onClick={() => toggleUndo(item.defId)}
                      aria-label={`${item.label}のカウントを戻す`}
                      aria-expanded={undoOpen}
                      className={`flex h-11 w-10 shrink-0 items-center justify-center rounded-[8px] border ${
                        undoOpen
                          ? 'border-brass bg-brass/15 text-brass'
                          : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                      }`}
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* 誤タップ戻し（戻すアイコンを押したときだけ展開） */}
                {undoOpen && item.count > 0 && (
                  <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5 border-t border-hairline pt-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => handleAdjustRate(item.defId, -1, 0)}
                      className="rounded-[5px] border border-hairline bg-obsidian px-2 py-1 text-pewter active:text-chalk"
                    >
                      {denomLabel} −1
                    </button>
                    {item.hits > 0 && (
                      <button
                        type="button"
                        onClick={() => handleAdjustRate(item.defId, 0, -1)}
                        className="rounded-[5px] border border-hairline bg-obsidian px-2 py-1 text-pewter active:text-chalk"
                      >
                        {numerLabel}のみ −1
                      </button>
                    )}
                    {item.hits > 0 && (
                      <button
                        type="button"
                        onClick={() => handleAdjustRate(item.defId, -1, -1)}
                        className="rounded-[5px] border border-crimson/40 bg-crimson/10 px-2 py-1 text-crimson"
                      >
                        {numerLabel}取消
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* 小役・単純カウント */}
      {countItems.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-[12px] font-semibold text-pewter">小役・回数カウント</h2>

          {countItems.map((item) => {
            const probText = item.showPerGame
              ? formatPerGameProb(item.count, payload.totalGames)
              : null;
            const refOpen = Boolean(expandedRefIds[item.defId]);

            return (
              <div
                key={item.defId}
                className="rounded-[10px] border border-hairline bg-panel p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <h3 className="truncate text-[14px] font-semibold text-chalk">{item.label}</h3>
                    {item.referenceText && (
                      <button
                        type="button"
                        onClick={() => toggleRef(item.defId)}
                        aria-label={`${item.label}の解析値を見る`}
                        aria-expanded={refOpen}
                        className={`inline-flex h-6 shrink-0 items-center gap-1 rounded-[5px] border px-1.5 text-[11px] font-medium transition-colors ${
                          refOpen
                            ? 'border-brass bg-brass/15 text-brass'
                            : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                        }`}
                      >
                        <Info className="h-3 w-3" />
                        <span>解析</span>
                      </button>
                    )}
                  </div>

                  <div className="flex shrink-0 items-baseline gap-2">
                    {probText && (
                      <span className="font-num text-[13px] font-semibold text-brass">
                        {probText}
                      </span>
                    )}
                    <div className="flex items-baseline gap-0.5">
                      <span className="font-num text-[24px] font-bold leading-none text-chalk">
                        {item.count}
                      </span>
                      <span className="text-[11px] text-pewter">回</span>
                    </div>
                  </div>
                </div>

                {/* タップ時のみ展開される解析目安 */}
                {refOpen && item.referenceText && (
                  <div className="mt-2 rounded-[6px] border border-brass/30 bg-obsidian px-2.5 py-2 text-[12px] leading-relaxed text-chalk">
                    {item.referenceText}
                  </div>
                )}

                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    disabled={item.count <= 0}
                    onClick={() => handleAdjustCount(item.defId, -1)}
                    aria-label={`${item.label}を1減らす`}
                    className="flex h-10 w-12 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-obsidian text-pewter active:bg-panel-raised disabled:opacity-35"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdjustCount(item.defId, 1)}
                    className="tactile-key flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-hairline bg-panel-raised text-[14px] font-bold text-chalk active:bg-obsidian"
                  >
                    <Plus className="h-4 w-4 text-brass" />
                    <span>+1</span>
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* 項目がまだ無いときの案内 */}
      {payload.items.length === 0 && !addingItem && (
        <div className="rounded-[8px] border border-hairline bg-panel px-4 py-5 text-center">
          <p className="text-[13px] text-chalk">
            「{session.machineName}」のカウンター項目はまだ登録されていません
          </p>
          <p className="mt-1 text-[12px] text-pewter">
            下のボタンから当選率や小役カウントをすぐ追加できます。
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
              onClick={() => setNewKind('rate')}
              className={`h-9 rounded-[6px] border text-[12px] font-semibold ${
                newKind === 'rate'
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-obsidian text-pewter'
              }`}
            >
              当選率・発光率（%）
            </button>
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
          </div>

          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder={
              newKind === 'rate'
                ? '項目名（例：スイカ → CZ当選）'
                : '項目名（例：弱チェリー、確定画面）'
            }
            className="h-10 w-full rounded-[6px] border border-hairline bg-obsidian px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
          />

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
              <span>総G数から確率（1/○）を計算</span>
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
            value={newRefText}
            onChange={(e) => setNewRefText(e.target.value)}
            placeholder="参考解析メモ（任意・例：設定1 20% 〜 設定6 33%）"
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
