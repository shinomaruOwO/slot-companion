import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react';
import { createId, db } from '../../db/database';
import { resolveCatalogEntry } from '../../db/presetCatalog';
import type { HitLogEntry, SessionCounterPayload, SessionRecord } from '../../db/types';
import {
  CUSTOM_COUNTER_PLUGIN_ID,
  mutateSessionCounterPayload,
  updateActiveSessionMeta,
} from '../../db/repositories';
import { BottomSheet } from '../../components/BottomSheet';
import { SessionPhotoGallery } from '../../components/SessionPhotoGallery';
import {
  SettingBadges,
  SettingTagSelector,
  type SettingSelection,
} from '../../components/SettingTagSelector';
import { formatTimeHM } from '../session/calculations';
import {
  calcAverageHitGames,
  getHitSuggestionsForMachine,
  mergeCounterDefsWithPayload,
  parseSessionCounterPayload,
} from './counterHelpers';

interface HitHistoryTabProps {
  session: SessionRecord;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

function parseOptionalInt(text: string): number | null {
  const digits = text.replace(/[^\d]/g, '');
  if (!digits) return null;
  const parsed = Number.parseInt(digits, 10);
  return Number.isNaN(parsed) ? null : parsed;
}

export function HitHistoryTab({ session, onNotify }: HitHistoryTabProps) {
  const matchedMachine = useLiveQuery(async () => {
    if (session.machineId) {
      const byId = await db.machines.get(session.machineId);
      if (byId) return byId;
    }
    return db.machines
      .filter((m) => m.name.trim() === session.machineName.trim())
      .first();
  }, [session.machineId, session.machineName]);

  const counterRecord = useLiveQuery(
    () =>
      db.counterRecords
        .where('[sessionId+pluginId]')
        .equals([session.id, CUSTOM_COUNTER_PLUGIN_ID])
        .first(),
    [session.id]
  );

  const fallbackDefs = useMemo(
    () =>
      matchedMachine?.counterDefs ??
      resolveCatalogEntry(session.machineName, matchedMachine?.catalogId)?.counterDefs ??
      [],
    [matchedMachine, session.machineName]
  );

  const payload = useMemo<SessionCounterPayload>(() => {
    const saved = parseSessionCounterPayload(counterRecord);
    return mergeCounterDefsWithPayload(fallbackDefs, saved);
  }, [counterRecord, fallbackDefs]);

  const hitLogs = payload.hitLogs ?? [];
  const avgGames = useMemo(() => calcAverageHitGames(hitLogs), [hitLogs]);
  const suggestions = useMemo(
    () => getHitSuggestionsForMachine(session.machineName, session.machineCategory ?? matchedMachine?.category),
    [session.machineName, session.machineCategory, matchedMachine?.category]
  );

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [gamesText, setGamesText] = useState('');
  const [hitType, setHitType] = useState('');
  const [trigger, setTrigger] = useState('');
  const [medalsText, setMedalsText] = useState('');
  const [memo, setMemo] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notesPanelOpen, setNotesPanelOpen] = useState(false);

  // 実戦中の挙動・示唆メモ（タブ切替・スワイプ離脱でも消失しないよう自動保存）
  const [sessionMemo, setSessionMemo] = useState(session.memo);
  const [savingSessionMemo, setSavingSessionMemo] = useState(false);
  const [syncedSessionId, setSyncedSessionId] = useState(session.id);
  if (session.id !== syncedSessionId) {
    setSyncedSessionId(session.id);
    setSessionMemo(session.memo);
  }

  const latestMemoRef = useRef({ sessionId: session.id, draft: sessionMemo, saved: session.memo });
  latestMemoRef.current = { sessionId: session.id, draft: sessionMemo, saved: session.memo };

  // デバウンス自動保存（入力停止後 600ms）
  useEffect(() => {
    if (sessionMemo === session.memo) return;
    const timer = window.setTimeout(() => {
      void updateActiveSessionMeta(session.id, { memo: sessionMemo });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [session.id, session.memo, sessionMemo]);

  // タブ切替等でアンマウントされる直前に未保存分を即フラッシュ
  useEffect(() => {
    return () => {
      const { sessionId, draft, saved } = latestMemoRef.current;
      if (draft !== saved) {
        void updateActiveSessionMeta(sessionId, { memo: draft });
      }
    };
  }, []);

  const handleChangeSetting = async (next: SettingSelection) => {
    await updateActiveSessionMeta(session.id, {
      confirmedSetting: next.confirmedSetting,
      estimatedSetting: next.estimatedSetting,
    });
  };

  const handleSaveSessionMemo = async () => {
    setSavingSessionMemo(true);
    try {
      await updateActiveSessionMeta(session.id, { memo: sessionMemo });
      onNotify('挙動・示唆メモを保存しました');
    } finally {
      setSavingSessionMemo(false);
    }
  };

  const openAddSheet = () => {
    setEditingId(null);
    setGamesText('');
    setHitType(suggestions.hitTypes[0] ?? 'AT');
    setTrigger('');
    setMedalsText('');
    setMemo('');
    setConfirmDelete(false);
    setSheetOpen(true);
  };

  const openEditSheet = (entry: HitLogEntry) => {
    setEditingId(entry.id);
    setGamesText(entry.games !== null ? String(entry.games) : '');
    setHitType(entry.hitType);
    setTrigger(entry.trigger);
    setMedalsText(entry.medals !== null ? String(entry.medals) : '');
    setMemo(entry.memo);
    setConfirmDelete(false);
    setSheetOpen(true);
  };

  const persistHitLogs = async (nextLogs: HitLogEntry[]) => {
    await mutateSessionCounterPayload(session.id, fallbackDefs, (current) => ({
      ...current,
      hitLogs: nextLogs,
    }));
  };

  const handleSave = async () => {
    const games = parseOptionalInt(gamesText);
    const medals = parseOptionalInt(medalsText);
    const trimmedType = hitType.trim();
    const trimmedTrigger = trigger.trim();
    const trimmedMemo = memo.trim();

    if (games === null && !trimmedType && !trimmedTrigger && !trimmedMemo) {
      onNotify('ゲーム数か当選契機を入力してください', 'error');
      return;
    }

    if (editingId) {
      const nextLogs = hitLogs.map((entry) =>
        entry.id === editingId
          ? {
              ...entry,
              games,
              hitType: trimmedType || '当たり',
              trigger: trimmedTrigger,
              medals,
              memo: trimmedMemo,
            }
          : entry
      );
      await persistHitLogs(nextLogs);
      onNotify('当たり履歴を更新しました');
    } else {
      const nextEntry: HitLogEntry = {
        id: createId(),
        games,
        hitType: trimmedType || '当たり',
        trigger: trimmedTrigger,
        medals,
        memo: trimmedMemo,
        at: Date.now(),
      };
      await persistHitLogs([...hitLogs, nextEntry]);
      onNotify('当たり履歴を記録しました');
    }

    setSheetOpen(false);
  };

  const handleDelete = async () => {
    if (!editingId) return;
    const nextLogs = hitLogs.filter((entry) => entry.id !== editingId);
    await persistHitLogs(nextLogs);
    setSheetOpen(false);
    onNotify('当たり履歴を削除しました');
  };

  const hasSettingOrMemo = Boolean(
    session.confirmedSetting || session.estimatedSetting || sessionMemo.trim()
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex-1 space-y-4 overflow-y-auto px-3.5 py-3.5 pb-10">
        {/* 当たり履歴セクション（最上部・メイン） */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[12.5px] font-semibold text-chalk">初当たり・当選履歴</h2>
            <span className="text-[11px] text-pewter">自動保存</span>
          </div>

          {/* サマリーストリップ */}
          <section className="grid grid-cols-2 gap-px overflow-hidden rounded-[8px] border border-hairline bg-hairline">
            <div className="bg-panel px-3.5 py-2.5">
              <div className="text-[11px] text-pewter">記録件数</div>
              <div className="mt-0.5 flex items-baseline gap-1">
                <span className="font-num text-[24px] font-bold leading-none text-chalk">
                  {hitLogs.length}
                </span>
                <span className="text-[11px] text-pewter">回</span>
              </div>
            </div>
            <div className="bg-panel px-3.5 py-2.5">
              <div className="text-[11px] text-pewter">平均当選G</div>
              <div className="mt-0.5 flex items-baseline gap-1">
                <span className="font-num text-[24px] font-bold leading-none text-brass">
                  {avgGames !== null ? avgGames.toLocaleString('ja-JP') : '—'}
                </span>
                {avgGames !== null && <span className="text-[11px] text-pewter">G</span>}
              </div>
            </div>
          </section>

          {/* 追加ボタン */}
          <button
            type="button"
            onClick={openAddSheet}
            className="tactile-brass flex h-11 w-full items-center justify-center gap-1.5 rounded-[8px] bg-brass text-[14px] font-bold text-on-brass active:bg-brass-pressed"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>当たりを記録する</span>
          </button>

        {/* 履歴一覧 */}
        {hitLogs.length === 0 ? (
          <div className="rounded-[8px] border border-hairline bg-panel px-4 py-8 text-center">
            <p className="text-[13px] font-medium text-chalk">まだ当たり履歴がありません</p>
            <p className="mt-1.5 text-[12px] leading-relaxed text-pewter">
              「何Gで・何の契機で当たったか」を時系列で残せます。上のボタンからすぐ記録できます。
            </p>
          </div>
        ) : (
          <section className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-pewter">
              <span>当選タイムライン（タップで編集）</span>
              <span>自動保存済み</span>
            </div>

            <div className="divide-y divide-hairline overflow-hidden rounded-[8px] border border-hairline bg-panel">
              {hitLogs.map((entry, index) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => openEditSheet(entry)}
                  className="flex w-full items-start gap-3 px-3.5 py-3 text-left active:bg-panel-raised"
                >
                  <div className="w-7 shrink-0 pt-0.5 font-num text-[12px] font-semibold text-pewter">
                    #{index + 1}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-num text-[17px] font-bold leading-none text-chalk">
                        {entry.games !== null ? `${entry.games.toLocaleString('ja-JP')}G` : '—G'}
                      </span>
                      {entry.hitType && (
                        <span className="rounded-[4px] border border-brass/40 bg-brass/10 px-1.5 py-0.5 text-[11px] font-semibold text-brass">
                          {entry.hitType}
                        </span>
                      )}
                      {entry.trigger && (
                        <span className="text-[13px] font-medium text-chalk">{entry.trigger}</span>
                      )}
                    </div>

                    {entry.memo && (
                      <p className="mt-1 text-[12px] leading-snug text-pewter">{entry.memo}</p>
                    )}
                  </div>

                  <div className="shrink-0 text-right">
                    {entry.medals !== null && (
                      <div className="font-num text-[13px] font-semibold text-jade">
                        {entry.medals.toLocaleString('ja-JP')}枚
                      </div>
                    )}
                    <div className="mt-0.5 flex items-center justify-end gap-1 font-num text-[11px] text-pewter/80">
                      <span>{formatTimeHM(entry.at)}</span>
                      <Pencil className="h-3 w-3 opacity-60" />
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
        </div>

        {/* 確定系・挙動メモ（折りたたみ式） */}
        <section className="overflow-hidden rounded-[10px] border border-hairline bg-panel">
          <button
            type="button"
            aria-expanded={notesPanelOpen}
            onClick={() => setNotesPanelOpen((prev) => !prev)}
            className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left active:bg-panel-raised"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12.5px] font-semibold text-chalk">
                  確定系・挙動メモ
                </span>
                {session.confirmedSetting || session.estimatedSetting ? (
                  <SettingBadges
                    confirmedSetting={session.confirmedSetting}
                    estimatedSetting={session.estimatedSetting}
                    size="sm"
                  />
                ) : null}
                {sessionMemo.trim() && (
                  <span className="rounded-[4px] border border-hairline bg-obsidian px-1.5 py-0.5 text-[10px] font-medium text-pewter">
                    メモあり
                  </span>
                )}
              </div>
              {!notesPanelOpen && (
                <p className="mt-0.5 truncate text-[11px] text-pewter/80">
                  {sessionMemo.trim()
                    ? sessionMemo.trim()
                    : hasSettingOrMemo
                      ? 'タップして設定タグ・メモを編集'
                      : '終了画面・トロフィー・設定確定タグを記録（タップで開く）'}
                </p>
              )}
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-pewter transition-transform ${
                notesPanelOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {notesPanelOpen && (
            <div className="space-y-3 border-t border-hairline px-3.5 py-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-chalk">確定・推定設定</span>
                  {!session.confirmedSetting && !session.estimatedSetting && (
                    <span className="text-[11px] text-pewter/70">未設定</span>
                  )}
                </div>
                <SettingTagSelector
                  compact
                  confirmedSetting={session.confirmedSetting}
                  estimatedSetting={session.estimatedSetting}
                  onChange={(next) => void handleChangeSetting(next)}
                />
              </div>

              <div className="space-y-2 border-t border-hairline/70 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="active-session-memo"
                    className="text-[12px] font-semibold text-chalk"
                  >
                    挙動・示唆メモ
                  </label>
                  <span className="text-[10.5px] text-pewter">終了画面・トロフィーなど</span>
                </div>
                <textarea
                  id="active-session-memo"
                  rows={2}
                  value={sessionMemo}
                  onChange={(e) => setSessionMemo(e.target.value)}
                  placeholder="例：AT終了画面デフォルト多め、銅トロフィー確認"
                  className="w-full rounded-[8px] border border-hairline bg-obsidian px-3 py-2 text-[16px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none sm:text-[13px]"
                />
                <button
                  type="button"
                  disabled={savingSessionMemo}
                  onClick={() => void handleSaveSessionMemo()}
                  className="h-9 w-full rounded-[8px] border border-hairline bg-panel-raised text-[12.5px] font-semibold text-chalk active:bg-obsidian"
                >
                  {savingSessionMemo ? '保存中…' : 'メモを保存'}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* 実戦写真・メモ画像（端末ローカル専用） */}
        <SessionPhotoGallery sessionId={session.id} onNotify={onNotify} />
      </div>

      {/* 追加・編集ボトムシート */}
      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editingId ? '当たり履歴を編集' : '当たりを記録'}
        subtitle={session.machineName}
        footer={
          <div className="flex gap-2">
            {editingId &&
              (confirmDelete ? (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="h-12 flex-1 rounded-[8px] bg-crimson text-[14px] font-semibold text-on-brass"
                >
                  本当に削除
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  aria-label="この履歴を削除"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-panel text-crimson active:bg-panel-raised"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              ))}
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              className="h-12 flex-1 rounded-[8px] border border-hairline bg-panel text-[14px] font-medium text-chalk"
            >
              キャンセル
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="h-12 flex-[2] rounded-[8px] bg-brass text-[15px] font-bold text-on-brass active:bg-brass-pressed"
            >
              {editingId ? '更新する' : '記録する'}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* 当選G数 & 獲得枚数 */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="hit-games" className="block text-[12px] text-pewter">
                当選ゲーム数（G）
              </label>
              <input
                id="hit-games"
                type="number"
                inputMode="numeric"
                value={gamesText}
                onChange={(e) => setGamesText(e.target.value)}
                placeholder="例: 128"
                className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[20px] font-semibold text-chalk placeholder:font-sans placeholder:text-[13px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="hit-medals" className="block text-[12px] text-pewter">
                獲得枚数（任意）
              </label>
              <input
                id="hit-medals"
                type="number"
                inputMode="numeric"
                value={medalsText}
                onChange={(e) => setMedalsText(e.target.value)}
                placeholder="例: 450"
                className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[20px] font-semibold text-chalk placeholder:font-sans placeholder:text-[13px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
            </div>
          </div>

          {/* 当選種別 */}
          <div>
            <label htmlFor="hit-type" className="block text-[12px] text-pewter">
              種別（AT / ボーナス / CZ など）
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {suggestions.hitTypes.map((label) => {
                const active = hitType.trim() === label;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setHitType(label)}
                    className={`rounded-[6px] border px-2.5 py-1.5 text-[12px] font-medium ${
                      active
                        ? 'border-brass bg-brass/15 text-brass'
                        : 'border-hairline bg-obsidian text-chalk active:border-brass'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <input
              id="hit-type"
              type="text"
              value={hitType}
              onChange={(e) => setHitType(e.target.value)}
              placeholder="自由入力も可"
              className="mt-2 h-10 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[16px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none sm:text-[14px]"
            />
          </div>

          {/* 当選契機 */}
          <div>
            <label htmlFor="hit-trigger" className="block text-[12px] text-pewter">
              当選契機（何で当たったか）
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {suggestions.triggers.map((label) => {
                const active = trigger.trim() === label;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setTrigger(label)}
                    className={`rounded-[6px] border px-2.5 py-1.5 text-[12px] font-medium ${
                      active
                        ? 'border-brass bg-brass/15 text-brass'
                        : 'border-hairline bg-obsidian text-chalk active:border-brass'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <input
              id="hit-trigger"
              type="text"
              value={trigger}
              onChange={(e) => setTrigger(e.target.value)}
              placeholder="例：規定pt、スイカ、CZ成功、強チェリーなど"
              className="mt-2 h-10 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[16px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none sm:text-[14px]"
            />
          </div>

          {/* ひとことメモ */}
          <div>
            <label htmlFor="hit-memo" className="block text-[12px] text-pewter">
              メモ（任意・示唆や終了画面など）
            </label>
            <input
              id="hit-memo"
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="例：天国、終了画面デフォルト、赤文字"
              className="mt-1 h-10 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[16px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none sm:text-[14px]"
            />
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
