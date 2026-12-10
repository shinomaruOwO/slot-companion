import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pencil, Plus, Trash2, User, Users } from 'lucide-react';
import { createId, db } from '../../db/database';
import { buildHallSnapshotFromPreset } from '../../db/normalize';
import {
  CUSTOM_COUNTER_PLUGIN_ID,
  deleteSession,
  saveSessionCounterPayload,
  updateCompletedSession,
} from '../../db/repositories';
import type {
  ConfirmedSettingTag,
  EstimatedSetting,
  GroupSettlement,
  HitLogEntry,
  PlayStyle,
  SessionCounterItem,
  SessionRecord,
} from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';
import { AmountText } from '../../components/AmountText';
import { SettingBadges, SettingTagSelector } from '../../components/SettingTagSelector';
import {
  calcAverageHitGames,
  formatPerGameProb,
  formatRatePercent,
  mergeCounterDefsWithPayload,
  parseSessionCounterPayload,
} from '../counter/counterHelpers';
import {
  buildMachineSuggestions,
  calcDetailedGroupSettlement,
  calcRoughTotalSettlement,
  formatTimeHM,
  formatYen,
  isLegacyGroupAdjustmentName,
} from './calculations';

type GroupEditMode = 'detailed' | 'rough_total' | 'rough_mine';

interface MemberDraft {
  id: string;
  name: string;
  sign: 1 | -1;
  amountText: string;
}

interface SessionDetailModalProps {
  session: SessionRecord | null;
  onClose: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

function parseNonNegativeInt(text: string): number {
  const digits = text.replace(/[^\d]/g, '');
  if (!digits) return 0;
  return Number.parseInt(digits, 10) || 0;
}

export function SessionDetailModal({ session, onClose, onNotify }: SessionDetailModalProps) {
  const halls = useLiveQuery(() => db.halls.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const machines =
    useLiveQuery(() => db.machines.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const allSessions = useLiveQuery(() => db.sessions.toArray(), []) ?? [];
  const counterRecord = useLiveQuery(
    () =>
      session
        ? db.counterRecords
            .where('[sessionId+pluginId]')
            .equals([session.id, CUSTOM_COUNTER_PLUGIN_ID])
            .first()
        : undefined,
    [session?.id]
  );

  const savedCounterPayload = useMemo(
    () => parseSessionCounterPayload(counterRecord),
    [counterRecord]
  );

  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // 編集フォーム状態
  const [dateKey, setDateKey] = useState('');
  const [hallId, setHallId] = useState<string>('keep');
  const [machineName, setMachineName] = useState('');
  const [playStyle, setPlayStyle] = useState<PlayStyle>('solo');
  const [investmentText, setInvestmentText] = useState('0');
  const [recoveryText, setRecoveryText] = useState('0');
  const [confirmedSetting, setConfirmedSetting] = useState<ConfirmedSettingTag | null>(null);
  const [estimatedSetting, setEstimatedSetting] = useState<EstimatedSetting | null>(null);
  const [memo, setMemo] = useState('');
  const [editTotalGamesText, setEditTotalGamesText] = useState('');
  const [editCounterItems, setEditCounterItems] = useState<SessionCounterItem[]>([]);
  const [editHitLogs, setEditHitLogs] = useState<HitLogEntry[]>([]);

  const [groupMode, setGroupMode] = useState<GroupEditMode>('detailed');
  const [members, setMembers] = useState<MemberDraft[]>([]);
  const [roughTotalSign, setRoughTotalSign] = useState<1 | -1>(1);
  const [roughTotalText, setRoughTotalText] = useState('');
  const [roughHeadcountText, setRoughHeadcountText] = useState('2');
  const [roughMineSign, setRoughMineSign] = useState<1 | -1>(1);
  const [roughMineText, setRoughMineText] = useState('');

  const [syncedId, setSyncedId] = useState<string | null>(null);
  if (session && session.id !== syncedId) {
    setSyncedId(session.id);
    setEditing(false);
    setConfirmDelete(false);
  }
  if (!session && syncedId !== null) {
    setSyncedId(null);
  }

  const startEditing = () => {
    if (!session) return;
    setDateKey(session.dateKey);
    setHallId(session.hallId ?? 'keep');
    setMachineName(session.machineName);
    setPlayStyle(session.playStyle);
    setInvestmentText(String(session.myInvestment));
    setRecoveryText(String(session.myRecovery));
    setConfirmedSetting(session.confirmedSetting ?? null);
    setEstimatedSetting(session.estimatedSetting ?? null);
    setMemo(session.memo);

    const preset =
      (session.machineId ? machines.find((m) => m.id === session.machineId) : undefined) ??
      machines.find((m) => m.name.trim() === session.machineName.trim());
    const mergedCounter = mergeCounterDefsWithPayload(
      preset?.counterDefs ?? [],
      savedCounterPayload
    );
    setEditTotalGamesText(
      mergedCounter.totalGames !== null ? String(mergedCounter.totalGames) : ''
    );
    setEditCounterItems(mergedCounter.items.map((i) => ({ ...i })));
    setEditHitLogs((mergedCounter.hitLogs ?? []).map((h) => ({ ...h })));

    if (session.groupSettlement?.mode === 'detailed') {
      setGroupMode('detailed');
      setMembers(
        session.groupSettlement.members.map((m) => ({
          id: m.id,
          name: m.name,
          sign: m.netProfit >= 0 ? 1 : -1,
          amountText: String(Math.abs(m.netProfit)),
        }))
      );
    } else if (session.groupSettlement?.mode === 'rough_total') {
      setGroupMode('rough_total');
      setRoughTotalSign(session.groupSettlement.groupTotalProfit >= 0 ? 1 : -1);
      setRoughTotalText(String(Math.abs(session.groupSettlement.groupTotalProfit)));
      setRoughHeadcountText(String(session.groupSettlement.headcount));
      setMembers([{ id: createId(), name: '友達A', sign: 1, amountText: '' }]);
    } else if (session.groupSettlement?.mode === 'rough_mine') {
      setGroupMode('rough_mine');
      setRoughMineSign(session.groupSettlement.myFinalProfit >= 0 ? 1 : -1);
      setRoughMineText(String(Math.abs(session.groupSettlement.myFinalProfit)));
      setMembers([{ id: createId(), name: '友達A', sign: 1, amountText: '' }]);
    } else {
      setGroupMode('detailed');
      setMembers([{ id: createId(), name: '友達A', sign: 1, amountText: '' }]);
      setRoughTotalSign(1);
      setRoughTotalText('');
      setRoughHeadcountText('2');
      setRoughMineSign(session.netProfit >= 0 ? 1 : -1);
      setRoughMineText(String(Math.abs(session.netProfit)));
    }

    setConfirmDelete(false);
    setEditing(true);
  };

  const myInvestment = parseNonNegativeInt(investmentText);
  const myRecovery = parseNonNegativeInt(recoveryText);

  const detailedCalc = useMemo(() => {
    const parsedMembers = members.map((m) => ({
      id: m.id,
      name: m.name.trim() || 'メンバー',
      netProfit: m.sign * parseNonNegativeInt(m.amountText),
    }));
    return {
      parsedMembers,
      ...calcDetailedGroupSettlement(myInvestment, myRecovery, parsedMembers),
    };
  }, [myInvestment, myRecovery, members]);

  const roughTotalCalc = useMemo(() => {
    const total = roughTotalSign * parseNonNegativeInt(roughTotalText);
    const count = Math.max(2, parseNonNegativeInt(roughHeadcountText) || 2);
    return calcRoughTotalSettlement(total, count);
  }, [roughTotalSign, roughTotalText, roughHeadcountText]);

  const roughMineProfit = roughMineSign * parseNonNegativeInt(roughMineText);

  const editPreviewProfit = useMemo(() => {
    if (playStyle === 'solo') return myRecovery - myInvestment;
    if (groupMode === 'detailed') return detailedCalc.perPersonProfit;
    if (groupMode === 'rough_total') return roughTotalCalc.perPersonProfit;
    return roughMineProfit;
  }, [playStyle, myRecovery, myInvestment, groupMode, detailedCalc, roughTotalCalc, roughMineProfit]);

  const machineSuggestions = useMemo(
    () => buildMachineSuggestions(allSessions, machines).slice(0, 12),
    [allSessions, machines]
  );

  if (!session) return null;

  const isViewGroupAdjustment = isLegacyGroupAdjustmentName(session);
  const isEditGroupAdjustment =
    playStyle === 'group' && machineName.trim() === 'ノリ打ち精算';

  const handleSaveEdit = async () => {
    if (!machineName.trim()) {
      onNotify('機種名を入力してください', 'error');
      return;
    }

    let nextHallId = session.hallId;
    let nextSnapshot = session.hallSnapshot;
    if (isEditGroupAdjustment) {
      nextHallId = null;
      nextSnapshot = { name: '', exchangeRateLabel: '', replayMemo: '' };
    } else if (hallId === 'none') {
      nextHallId = null;
      nextSnapshot = { name: '店舗未設定', exchangeRateLabel: '', replayMemo: '' };
    } else if (hallId !== 'keep') {
      const found = halls.find((h) => h.id === hallId);
      if (found) {
        nextHallId = found.id;
        nextSnapshot = buildHallSnapshotFromPreset(found);
      }
    }

    let groupSettlement: GroupSettlement | null = null;
    let finalNetProfit = myRecovery - myInvestment;
    let finalRecovery = myRecovery;

    if (playStyle === 'group') {
      if (groupMode === 'detailed') {
        groupSettlement = {
          mode: 'detailed',
          members: detailedCalc.parsedMembers,
          groupTotalProfit: detailedCalc.groupTotalProfit,
          perPersonProfit: detailedCalc.perPersonProfit,
          myTransferAmount: detailedCalc.myTransferAmount,
        };
        finalNetProfit = detailedCalc.perPersonProfit;
      } else if (groupMode === 'rough_total') {
        groupSettlement = {
          mode: 'rough_total',
          groupTotalProfit: roughTotalCalc.groupTotalProfit,
          headcount: roughTotalCalc.headcount,
          perPersonProfit: roughTotalCalc.perPersonProfit,
        };
        finalNetProfit = roughTotalCalc.perPersonProfit;
        finalRecovery = Math.max(0, myInvestment + finalNetProfit);
      } else {
        groupSettlement = {
          mode: 'rough_mine',
          myFinalProfit: roughMineProfit,
        };
        finalNetProfit = roughMineProfit;
        finalRecovery = Math.max(0, myInvestment + finalNetProfit);
      }
    }

    await updateCompletedSession(session.id, {
      dateKey: dateKey || session.dateKey,
      hallId: nextHallId,
      hallSnapshot: nextSnapshot,
      machineName,
      playStyle,
      myInvestment,
      myRecovery: finalRecovery,
      groupSettlement,
      netProfit: finalNetProfit,
      confirmedSetting,
      estimatedSetting,
      memo,
    });

    const parsedGames =
      editTotalGamesText.trim() === '' ? null : parseNonNegativeInt(editTotalGamesText);
    const cleanedHitLogs = editHitLogs
      .map((h) => ({
        ...h,
        hitType: h.hitType.trim(),
        trigger: h.trigger.trim(),
        memo: h.memo.trim(),
      }))
      .filter((h) => h.games !== null || h.hitType || h.trigger || h.memo);
    const hasAnyCounterInput =
      parsedGames !== null ||
      editCounterItems.some((i) => i.count > 0 || i.hits > 0) ||
      cleanedHitLogs.length > 0 ||
      Boolean(savedCounterPayload);
    if (hasAnyCounterInput) {
      // 既存の startGames / currentGames を保持（総G数が変わった場合は currentGames を追従）
      const prevStart = savedCounterPayload?.startGames ?? null;
      const nextCurrent =
        parsedGames !== null
          ? prevStart !== null
            ? prevStart + parsedGames
            : savedCounterPayload?.totalGames === parsedGames
              ? (savedCounterPayload?.currentGames ?? null)
              : parsedGames
          : null;
      await saveSessionCounterPayload(session.id, {
        totalGames: parsedGames,
        startGames: parsedGames !== null ? prevStart : null,
        currentGames: nextCurrent,
        items: editCounterItems.map((i) => ({
          ...i,
          count: Math.max(0, i.count),
          hits: i.kind === 'rate' ? Math.min(Math.max(0, i.hits), Math.max(0, i.count)) : 0,
        })),
        hitLogs: cleanedHitLogs,
      });
    }

    setEditing(false);
    onNotify('実戦記録を更新しました');
    onClose();
  };

  const handleDelete = async () => {
    await deleteSession(session.id);
    onNotify('実戦記録を削除しました');
    onClose();
  };

  return (
    <BottomSheet
      open={Boolean(session)}
      onClose={onClose}
      title={editing ? '実戦記録を編集' : session.machineName}
      subtitle={
        editing
          ? isEditGroupAdjustment
            ? `${dateKey || session.dateKey} / ノリ打ち精算`
            : session.hallSnapshot.name || '店舗未設定'
          : isViewGroupAdjustment || !session.hallSnapshot.name
            ? session.dateKey
            : `${session.dateKey} / ${session.hallSnapshot.name}`
      }
      footer={
        editing ? (
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between px-1">
              <span className="text-[12px] text-pewter">更新後の収支</span>
              <AmountText amount={editPreviewProfit} className="text-[24px] font-bold" />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="h-12 flex-1 rounded-[8px] border border-hairline bg-panel text-[14px] font-medium text-chalk"
              >
                戻る
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                className="h-12 flex-[2] rounded-[8px] bg-brass text-[15px] font-bold text-obsidian active:bg-brass-pressed"
              >
                変更を保存
              </button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2.5">
            {confirmDelete ? (
              <button
                type="button"
                onClick={handleDelete}
                className="h-12 flex-1 rounded-[8px] bg-crimson text-[14px] font-semibold text-obsidian"
              >
                本当に削除する
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="flex h-12 items-center justify-center gap-1.5 rounded-[8px] border border-hairline bg-panel px-4 text-[14px] font-medium text-crimson active:bg-panel-raised"
              >
                <Trash2 className="h-4 w-4" />
                削除
              </button>
            )}
            <button
              type="button"
              onClick={startEditing}
              className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-brass text-[15px] font-bold text-obsidian active:bg-brass-pressed"
            >
              <Pencil className="h-4 w-4" />
              編集する
            </button>
          </div>
        )
      }
    >
      {!editing ? (
        <div className="space-y-4">
          {/* 確定収支 */}
          <div className="flex items-baseline justify-between rounded-[8px] border border-hairline bg-obsidian px-4 py-3.5">
            <div>
              <div className="text-[12px] text-pewter">
                {session.playStyle === 'group' ? '自分の最終取り分' : '収支'}
              </div>
              <div className="mt-0.5 text-[12px] text-pewter">
                {session.playStyle === 'group' ? 'ノリ打ち' : 'ピン（1人）'} /{' '}
                {formatTimeHM(session.startedAt)}
                {session.endedAt ? ` - ${formatTimeHM(session.endedAt)}` : ''}
              </div>
              {(session.confirmedSetting || session.estimatedSetting) && (
                <div className="mt-1.5">
                  <SettingBadges
                    confirmedSetting={session.confirmedSetting}
                    estimatedSetting={session.estimatedSetting}
                    size="sm"
                  />
                </div>
              )}
            </div>
            <AmountText amount={session.netProfit} className="text-[32px] font-bold" />
          </div>

          {/* 基本明細 */}
          <div className="divide-y divide-hairline rounded-[8px] border border-hairline bg-obsidian text-[13px]">
            {!isViewGroupAdjustment && session.hallSnapshot.name && (
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-pewter">店舗</span>
                <span className="text-chalk">
                  {session.hallSnapshot.name}
                  {session.hallSnapshot.exchangeRateLabel
                    ? `（${session.hallSnapshot.exchangeRateLabel}）`
                    : ''}
                </span>
              </div>
            )}
            <div className="flex justify-between px-3.5 py-2.5">
              <span className="text-pewter">自分の投資</span>
              <span className="font-num text-[15px] font-semibold text-chalk">
                {formatYen(session.myInvestment)}
              </span>
            </div>
            {session.playStyle === 'solo' && (
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-pewter">自分の回収</span>
                <span className="font-num text-[15px] font-semibold text-chalk">
                  {formatYen(session.myRecovery)}
                </span>
              </div>
            )}
          </div>

          {/* ノリ打ち内訳 */}
          {session.playStyle === 'group' && session.groupSettlement && (
            <div className="divide-y divide-hairline rounded-[8px] border border-hairline bg-obsidian text-[13px]">
              <div className="px-3.5 py-2 text-[12px] font-semibold text-brass">
                ノリ打ち精算内訳
              </div>
              {session.groupSettlement.mode === 'detailed' && (
                <>
                  <div className="flex justify-between px-3.5 py-2.5">
                    <span className="text-pewter">自分の手元収支</span>
                    <AmountText
                      amount={session.myRecovery - session.myInvestment}
                      className="text-[15px] font-semibold"
                    />
                  </div>
                  {session.groupSettlement.members.map((m) => (
                    <div key={m.id} className="flex justify-between px-3.5 py-2.5">
                      <span className="text-pewter">{m.name}</span>
                      <AmountText amount={m.netProfit} className="text-[15px] font-semibold" />
                    </div>
                  ))}
                  <div className="flex justify-between px-3.5 py-2.5">
                    <span className="text-pewter">
                      全体収支（{1 + session.groupSettlement.members.length}人）
                    </span>
                    <AmountText
                      amount={session.groupSettlement.groupTotalProfit}
                      className="text-[15px] font-semibold"
                    />
                  </div>
                  <div className="flex justify-between px-3.5 py-2.5">
                    <span className="text-chalk">精算</span>
                    <span className="font-num font-semibold text-brass">
                      {session.groupSettlement.myTransferAmount > 0
                        ? `${formatYen(session.groupSettlement.myTransferAmount)} 受け取り`
                        : session.groupSettlement.myTransferAmount < 0
                          ? `${formatYen(Math.abs(session.groupSettlement.myTransferAmount))} 支払い`
                          : '精算なし'}
                    </span>
                  </div>
                </>
              )}

              {session.groupSettlement.mode === 'rough_total' && (
                <>
                  <div className="flex justify-between px-3.5 py-2.5">
                    <span className="text-pewter">
                      全体収支（{session.groupSettlement.headcount}人）
                    </span>
                    <AmountText
                      amount={session.groupSettlement.groupTotalProfit}
                      className="text-[15px] font-semibold"
                    />
                  </div>
                  <div className="flex justify-between px-3.5 py-2.5">
                    <span className="text-pewter">1人あたりの取り分</span>
                    <AmountText
                      amount={session.groupSettlement.perPersonProfit}
                      className="text-[15px] font-semibold"
                    />
                  </div>
                </>
              )}

              {session.groupSettlement.mode === 'rough_mine' && (
                <div className="flex justify-between px-3.5 py-2.5">
                  <span className="text-pewter">入力方式</span>
                  <span className="text-chalk">自分の取り分のみ直接入力</span>
                </div>
              )}
            </div>
          )}

          {/* 当たり履歴 */}
          {savedCounterPayload?.hitLogs && savedCounterPayload.hitLogs.length > 0 && (() => {
            const logs = savedCounterPayload.hitLogs;
            const avgGames = calcAverageHitGames(logs);
            return (
              <div className="divide-y divide-hairline rounded-[8px] border border-hairline bg-obsidian text-[13px]">
                <div className="flex items-center justify-between px-3.5 py-2">
                  <span className="text-[12px] font-semibold text-brass">
                    当たり履歴（{logs.length}回）
                  </span>
                  {avgGames !== null && (
                    <span className="font-num text-[12px] text-pewter">
                      平均 {avgGames.toLocaleString('ja-JP')}G
                    </span>
                  )}
                </div>
                {logs.map((entry, idx) => (
                  <div key={entry.id} className="flex items-start gap-2.5 px-3.5 py-2.5">
                    <span className="w-6 shrink-0 font-num text-[11px] text-pewter">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-num text-[14px] font-semibold text-chalk">
                          {entry.games !== null ? `${entry.games.toLocaleString('ja-JP')}G` : '—G'}
                        </span>
                        {entry.hitType && (
                          <span className="rounded-[4px] border border-brass/40 bg-brass/10 px-1.5 py-0.2 text-[11px] font-medium text-brass">
                            {entry.hitType}
                          </span>
                        )}
                        {entry.trigger && <span className="text-chalk">{entry.trigger}</span>}
                      </div>
                      {entry.memo && (
                        <p className="mt-0.5 text-[11px] text-pewter">{entry.memo}</p>
                      )}
                    </div>
                    {entry.medals !== null && (
                      <span className="shrink-0 font-num text-[12px] font-semibold text-jade">
                        {entry.medals.toLocaleString('ja-JP')}枚
                      </span>
                    )}
                  </div>
                ))}
              </div>
            );
          })()}

          {/* 設定判別・小役ログ */}
          {savedCounterPayload &&
            (savedCounterPayload.totalGames !== null ||
              savedCounterPayload.items.some((i) => i.count > 0 || i.hits > 0)) && (
              <div className="divide-y divide-hairline rounded-[8px] border border-hairline bg-obsidian text-[13px]">
                <div className="flex items-center justify-between px-3.5 py-2">
                  <span className="text-[12px] font-semibold text-brass">設定判別・小役ログ</span>
                  {savedCounterPayload.totalGames !== null && (
                    <span className="font-num text-[12px] text-pewter">
                      総 {savedCounterPayload.totalGames.toLocaleString('ja-JP')}G
                    </span>
                  )}
                </div>
                {savedCounterPayload.items
                  .filter((i) => i.count > 0 || i.hits > 0)
                  .map((item) => {
                    const prob =
                      item.kind === 'count' && item.showPerGame
                        ? formatPerGameProb(item.count, savedCounterPayload.totalGames)
                        : null;
                    return (
                      <div key={item.defId} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                        <span className="min-w-0 truncate text-pewter">{item.label}</span>
                        {item.kind === 'rate' ? (
                          <span className="shrink-0 font-num text-[14px] font-semibold text-chalk">
                            {item.hits}/{item.count}{' '}
                            <span className="text-brass">
                              ({formatRatePercent(item.hits, item.count)})
                            </span>
                          </span>
                        ) : (
                          <span className="shrink-0 font-num text-[14px] font-semibold text-chalk">
                            {item.count}回
                            {prob && <span className="ml-1.5 text-brass">{prob}</span>}
                          </span>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}

          {/* メモ */}
          {session.memo && (
            <div className="rounded-[8px] border border-hairline bg-obsidian px-3.5 py-3">
              <div className="text-[11px] text-pewter">メモ</div>
              <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-chalk">
                {session.memo}
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* 日付・店舗（iOS日付入力の横はみ出し重なり防止のため縦並び・幅100%） */}
          <div className="space-y-3">
            <div className="min-w-0">
              <label htmlFor="edit-date" className="block text-[12px] text-pewter">
                日付
              </label>
              <input
                id="edit-date"
                type="date"
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                className="mt-1 block h-11 w-full max-w-full min-w-0 appearance-none rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[15px] text-chalk focus:border-brass focus:outline-none"
              />
            </div>

            {!isEditGroupAdjustment && (
              <div className="min-w-0">
                <label htmlFor="edit-hall" className="block text-[12px] text-pewter">
                  店舗{playStyle === 'group' ? '（任意）' : ''}
                </label>
                <select
                  id="edit-hall"
                  value={hallId}
                  onChange={(e) => setHallId(e.target.value)}
                  className="mt-1 h-11 w-full min-w-0 rounded-[8px] border border-hairline bg-obsidian px-3 text-[15px] text-chalk focus:border-brass focus:outline-none"
                >
                  {session.hallSnapshot.name && (
                    <option value="keep">{session.hallSnapshot.name}（現在）</option>
                  )}
                  <option value="none">店舗を指定しない</option>
                  {halls.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.exchangeRateLabel ? `${h.name}（${h.exchangeRateLabel}）` : h.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="edit-machine" className="block text-[12px] text-pewter">
              機種名
            </label>
            <input
              id="edit-machine"
              type="text"
              value={machineName}
              onChange={(e) => setMachineName(e.target.value)}
              className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[15px] text-chalk focus:border-brass focus:outline-none"
            />
            {machineSuggestions.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {machineSuggestions.map((name) => {
                  const selected = machineName.trim() === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setMachineName(name)}
                      className={`rounded-[6px] border px-2.5 py-1 text-[12px] ${
                        selected
                          ? 'border-brass bg-brass/15 font-medium text-brass'
                          : 'border-hairline bg-obsidian text-chalk active:border-brass active:text-brass'
                      }`}
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPlayStyle('solo')}
              className={`flex h-10 items-center justify-center gap-1.5 rounded-[8px] border text-[13px] font-semibold ${
                playStyle === 'solo'
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-obsidian text-pewter'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              ピン
            </button>
            <button
              type="button"
              onClick={() => setPlayStyle('group')}
              className={`flex h-10 items-center justify-center gap-1.5 rounded-[8px] border text-[13px] font-semibold ${
                playStyle === 'group'
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-obsidian text-pewter'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              ノリ打ち
            </button>
          </div>

          {playStyle === 'group' && (
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['detailed', 'メンバー別'],
                  ['rough_total', '全体＋人数'],
                  ['rough_mine', '取り分のみ'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setGroupMode(mode)}
                  className={`h-9 rounded-[6px] border text-[12px] font-semibold ${
                    groupMode === mode
                      ? 'border-brass bg-brass/15 text-brass'
                      : 'border-hairline bg-obsidian text-pewter'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {(playStyle === 'solo' || groupMode === 'detailed') && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-invest" className="block text-[12px] text-pewter">
                  自分の投資（円）
                </label>
                <input
                  id="edit-invest"
                  type="number"
                  inputMode="numeric"
                  value={investmentText}
                  onChange={(e) => setInvestmentText(e.target.value)}
                  className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[18px] font-semibold text-chalk focus:border-brass focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="edit-recovery" className="block text-[12px] text-pewter">
                  自分の回収（円）
                </label>
                <input
                  id="edit-recovery"
                  type="number"
                  inputMode="numeric"
                  value={recoveryText}
                  onChange={(e) => setRecoveryText(e.target.value)}
                  className="mt-1 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[18px] font-semibold text-chalk focus:border-brass focus:outline-none"
                />
              </div>
            </div>
          )}

          {playStyle === 'group' && groupMode === 'detailed' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[12px] text-pewter">参加メンバー</span>
                <button
                  type="button"
                  onClick={() =>
                    setMembers((prev) => [
                      ...prev,
                      {
                        id: createId(),
                        name: `友達${prev.length + 1}`,
                        sign: 1,
                        amountText: '',
                      },
                    ])
                  }
                  className="flex items-center gap-1 text-[12px] font-medium text-brass"
                >
                  <Plus className="h-3.5 w-3.5" />
                  追加
                </button>
              </div>
              {members.map((m) => (
                <div key={m.id} className="space-y-1.5 rounded-[8px] border border-hairline bg-obsidian p-2.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={m.name}
                      onChange={(e) =>
                        setMembers((prev) =>
                          prev.map((x) => (x.id === m.id ? { ...x, name: e.target.value } : x))
                        )
                      }
                      className="h-9 flex-1 rounded-[6px] border border-hairline bg-panel px-2.5 text-[13px] text-chalk"
                    />
                    {members.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setMembers((prev) => prev.filter((x) => x.id !== m.id))}
                        className="flex h-9 w-9 items-center justify-center rounded-[6px] border border-hairline bg-panel text-pewter"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setMembers((prev) =>
                          prev.map((x) =>
                            x.id === m.id ? { ...x, sign: x.sign === 1 ? -1 : 1 } : x
                          )
                        )
                      }
                      className={`h-9 w-20 shrink-0 rounded-[6px] border text-[12px] font-semibold ${
                        m.sign === 1
                          ? 'border-jade/50 bg-jade/15 text-jade'
                          : 'border-crimson/50 bg-crimson/15 text-crimson'
                      }`}
                    >
                      {m.sign === 1 ? '勝ち +' : '負け −'}
                    </button>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={m.amountText}
                      onChange={(e) =>
                        setMembers((prev) =>
                          prev.map((x) =>
                            x.id === m.id ? { ...x, amountText: e.target.value } : x
                          )
                        )
                      }
                      className="h-9 min-w-0 flex-1 rounded-[6px] border border-hairline bg-panel px-2.5 font-num text-[16px] text-chalk"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {playStyle === 'group' && groupMode === 'rough_total' && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setRoughTotalSign((s) => (s === 1 ? -1 : 1))}
                  className={`h-11 w-24 shrink-0 rounded-[8px] border text-[13px] font-semibold ${
                    roughTotalSign === 1
                      ? 'border-jade/50 bg-jade/15 text-jade'
                      : 'border-crimson/50 bg-crimson/15 text-crimson'
                  }`}
                >
                  {roughTotalSign === 1 ? '勝ち +' : '負け −'}
                </button>
                <input
                  type="number"
                  inputMode="numeric"
                  value={roughTotalText}
                  onChange={(e) => setRoughTotalText(e.target.value)}
                  placeholder="全体収支"
                  className="h-11 min-w-0 flex-1 rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[18px] text-chalk"
                />
              </div>
              <div>
                <label htmlFor="edit-headcount" className="block text-[12px] text-pewter">
                  参加人数
                </label>
                <input
                  id="edit-headcount"
                  type="number"
                  inputMode="numeric"
                  min={2}
                  value={roughHeadcountText}
                  onChange={(e) => setRoughHeadcountText(e.target.value)}
                  className="mt-1 h-11 w-28 rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[18px] text-chalk"
                />
              </div>
            </div>
          )}

          {playStyle === 'group' && groupMode === 'rough_mine' && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRoughMineSign((s) => (s === 1 ? -1 : 1))}
                className={`h-11 w-24 shrink-0 rounded-[8px] border text-[13px] font-semibold ${
                  roughMineSign === 1
                    ? 'border-jade/50 bg-jade/15 text-jade'
                    : 'border-crimson/50 bg-crimson/15 text-crimson'
                }`}
              >
                {roughMineSign === 1 ? '勝ち +' : '負け −'}
              </button>
              <input
                type="number"
                inputMode="numeric"
                value={roughMineText}
                onChange={(e) => setRoughMineText(e.target.value)}
                placeholder="自分の最終取り分"
                className="h-11 min-w-0 flex-1 rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[18px] text-chalk"
              />
            </div>
          )}

          {/* 当たり履歴の後から編集 */}
          <div className="space-y-2 rounded-[8px] border border-hairline bg-obsidian p-3">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-brass">
                当たり履歴（{editHitLogs.length}件）
              </span>
              <button
                type="button"
                onClick={() =>
                  setEditHitLogs((prev) => [
                    ...prev,
                    {
                      id: createId(),
                      games: null,
                      hitType: 'AT',
                      trigger: '',
                      medals: null,
                      memo: '',
                      at: Date.now(),
                    },
                  ])
                }
                className="flex items-center gap-1 text-[12px] font-medium text-brass"
              >
                <Plus className="h-3.5 w-3.5" />
                追加
              </button>
            </div>

            {editHitLogs.length === 0 ? (
              <p className="text-[11px] text-pewter">
                当たり履歴はまだありません。「追加」からG数や当選契機を追記できます。
              </p>
            ) : (
              <div className="space-y-2">
                {editHitLogs.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className="space-y-1.5 rounded-[6px] border border-hairline bg-panel p-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-num text-[11px] font-semibold text-pewter">
                        #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditHitLogs((prev) => prev.filter((x) => x.id !== entry.id))
                        }
                        aria-label={`当たり履歴 #${idx + 1} を削除`}
                        className="text-pewter active:text-crimson"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        inputMode="numeric"
                        value={entry.games === null ? '' : String(entry.games)}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/[^\d]/g, '');
                          const games = raw === '' ? null : Number.parseInt(raw, 10);
                          setEditHitLogs((prev) =>
                            prev.map((x) => (x.id === entry.id ? { ...x, games } : x))
                          );
                        }}
                        placeholder="G数（例: 128）"
                        className="h-8 rounded-[5px] border border-hairline bg-obsidian px-2 font-num text-[13px] text-chalk placeholder:font-sans placeholder:text-[11px]"
                      />
                      <input
                        type="text"
                        value={entry.hitType}
                        onChange={(e) =>
                          setEditHitLogs((prev) =>
                            prev.map((x) =>
                              x.id === entry.id ? { ...x, hitType: e.target.value } : x
                            )
                          )
                        }
                        placeholder="種別（AT/ボーナス等）"
                        className="h-8 rounded-[5px] border border-hairline bg-obsidian px-2 text-[12px] text-chalk placeholder:text-[11px]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        value={entry.trigger}
                        onChange={(e) =>
                          setEditHitLogs((prev) =>
                            prev.map((x) =>
                              x.id === entry.id ? { ...x, trigger: e.target.value } : x
                            )
                          )
                        }
                        placeholder="当選契機（規定G数等）"
                        className="h-8 rounded-[5px] border border-hairline bg-obsidian px-2 text-[12px] text-chalk placeholder:text-[11px]"
                      />
                      <input
                        type="number"
                        inputMode="numeric"
                        value={entry.medals === null ? '' : String(entry.medals)}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/[^\d]/g, '');
                          const medals = raw === '' ? null : Number.parseInt(raw, 10);
                          setEditHitLogs((prev) =>
                            prev.map((x) => (x.id === entry.id ? { ...x, medals } : x))
                          );
                        }}
                        placeholder="枚数（任意）"
                        className="h-8 rounded-[5px] border border-hairline bg-obsidian px-2 font-num text-[13px] text-chalk placeholder:font-sans placeholder:text-[11px]"
                      />
                    </div>
                    <input
                      type="text"
                      value={entry.memo}
                      onChange={(e) =>
                        setEditHitLogs((prev) =>
                          prev.map((x) => (x.id === entry.id ? { ...x, memo: e.target.value } : x))
                        )
                      }
                      placeholder="メモ（任意）"
                      className="h-8 w-full rounded-[5px] border border-hairline bg-obsidian px-2 text-[12px] text-chalk placeholder:text-[11px]"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 判別・小役数値の後から編集 */}
          {editCounterItems.length > 0 && (
            <div className="space-y-2.5 rounded-[8px] border border-hairline bg-obsidian p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-brass">設定判別・小役データ</span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-pewter">総G数</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={editTotalGamesText}
                    onChange={(e) => setEditTotalGamesText(e.target.value)}
                    placeholder="任意"
                    className="h-8 w-22 rounded-[6px] border border-hairline bg-panel px-2 text-right font-num text-[14px] text-chalk"
                  />
                </div>
              </div>

              <div className="space-y-2">
                {editCounterItems.map((item) => (
                  <div
                    key={item.defId}
                    className="rounded-[6px] border border-hairline bg-panel px-2.5 py-2"
                  >
                    <div className="text-[12px] font-medium text-chalk">{item.label}</div>
                    {item.kind === 'rate' ? (
                      <div className="mt-1.5 grid grid-cols-2 gap-2">
                        <label className="flex items-center justify-between gap-1 text-[11px] text-pewter">
                          <span>{item.numerLabel || '当選'}</span>
                          <input
                            type="number"
                            inputMode="numeric"
                            value={String(item.hits)}
                            onChange={(e) => {
                              const hits = parseNonNegativeInt(e.target.value);
                              setEditCounterItems((prev) =>
                                prev.map((x) =>
                                  x.defId === item.defId
                                    ? { ...x, hits, count: Math.max(x.count, hits) }
                                    : x
                                )
                              );
                            }}
                            className="h-8 w-16 rounded-[5px] border border-hairline bg-obsidian px-2 text-right font-num text-[14px] text-chalk"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-1 text-[11px] text-pewter">
                          <span>{item.denomLabel || '試行'}</span>
                          <input
                            type="number"
                            inputMode="numeric"
                            value={String(item.count)}
                            onChange={(e) => {
                              const count = parseNonNegativeInt(e.target.value);
                              setEditCounterItems((prev) =>
                                prev.map((x) =>
                                  x.defId === item.defId
                                    ? { ...x, count, hits: Math.min(x.hits, count) }
                                    : x
                                )
                              );
                            }}
                            className="h-8 w-16 rounded-[5px] border border-hairline bg-obsidian px-2 text-right font-num text-[14px] text-chalk"
                          />
                        </label>
                      </div>
                    ) : (
                      <div className="mt-1.5 flex items-center justify-between">
                        <span className="text-[11px] text-pewter">回数</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          value={String(item.count)}
                          onChange={(e) => {
                            const count = parseNonNegativeInt(e.target.value);
                            setEditCounterItems((prev) =>
                              prev.map((x) => (x.defId === item.defId ? { ...x, count } : x))
                            );
                          }}
                          className="h-8 w-20 rounded-[5px] border border-hairline bg-obsidian px-2 text-right font-num text-[14px] text-chalk"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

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

          <div>
            <label htmlFor="edit-memo" className="block text-[12px] text-pewter">
              メモ
            </label>
            <textarea
              id="edit-memo"
              rows={3}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              className="mt-1 w-full rounded-[8px] border border-hairline bg-obsidian px-3 py-2 text-[14px] text-chalk focus:border-brass focus:outline-none"
            />
          </div>
        </div>
      )}
    </BottomSheet>
  );
}
