import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, BarChart3, ChevronDown, Pencil, Play, Store, Trash2 } from 'lucide-react';
import { db } from '../../db/database';
import {
  fetchMachineCatalog,
  getCachedMachineCatalog,
  isMachineNameUnlinked,
  type CatalogMachineEntry,
} from '../../db/presetCatalog';
import { CUSTOM_COUNTER_PLUGIN_ID, deleteSession } from '../../db/repositories';
import type { SessionRecord } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';
import { AmountText } from '../../components/AmountText';
import { SessionPhotoGallery } from '../../components/SessionPhotoGallery';
import { SettingBadges } from '../../components/SettingTagSelector';
import {
  calcAverageHitGames,
  formatPerGameProb,
  formatRatePercent,
  parseSessionCounterPayload,
} from '../counter/counterHelpers';
import { CounterIconBadge, inferCounterIcon, inferCounterRarity } from '../counter/CounterIcons';
import { hasUnresolvedRecoveryMedals } from '../../domain/sessionDraft';
import {
  calcSessionEffectiveMetrics,
  formatMedals,
  formatSignedMedals,
  formatTimeHM,
  formatYen,
  isLegacyGroupAdjustmentName,
} from './calculations';
import { SessionEditScreen } from './SessionEditScreen';

interface SessionDetailModalProps {
  session: SessionRecord | null;
  onClose: () => void;
  onRepeatSession?: (session: SessionRecord) => void;
  onOpenMachineHistory?: (machineName: string) => void;
  onOpenHallGuide?: (hallId: string) => void;
  onSettleUnresolved?: (session: SessionRecord) => void;
  onFixCarryOut?: (sessionId: string, medals: number) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function SessionDetailModal({
  session: initialSession,
  onClose,
  onRepeatSession,
  onOpenMachineHistory,
  onOpenHallGuide,
  onSettleUnresolved,
  onFixCarryOut,
  onNotify,
}: SessionDetailModalProps) {
  const liveSession = useLiveQuery(
    () => (initialSession ? db.sessions.get(initialSession.id) : undefined),
    [initialSession?.id]
  );
  const session = liveSession ?? initialSession;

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
  const [hitLogsOpen, setHitLogsOpen] = useState(false);
  const [catalogEntries, setCatalogEntries] = useState<CatalogMachineEntry[] | null>(
    () => getCachedMachineCatalog()?.machines ?? null
  );

  useEffect(() => {
    if (!session || catalogEntries !== null) return;
    let cancelled = false;
    void fetchMachineCatalog(false)
      .then((payload) => {
        if (!cancelled) setCatalogEntries(payload.machines);
      })
      .catch(() => {
        // 読込失敗時は注意バーを非表示のままにする
      });
    return () => {
      cancelled = true;
    };
  }, [session, catalogEntries]);

  const [syncedId, setSyncedId] = useState<string | null>(null);
  if (session && session.id !== syncedId) {
    setSyncedId(session.id);
    setEditing(false);
    setConfirmDelete(false);
    setHitLogsOpen(false);
  }
  if (!session && syncedId !== null) {
    setSyncedId(null);
  }

  if (!session) return null;

  if (editing) {
    return (
      <SessionEditScreen
        session={session}
        savedCounterPayload={savedCounterPayload}
        onBack={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
        }}
        onNotify={onNotify}
      />
    );
  }

  const isViewGroupAdjustment = isLegacyGroupAdjustmentName(session);
  const isUnlinkedMachine =
    !isViewGroupAdjustment &&
    catalogEntries !== null &&
    isMachineNameUnlinked(session.machineName, catalogEntries);
  const metrics = calcSessionEffectiveMetrics(session);
  const isUnresolvedRecovery =
    !isViewGroupAdjustment &&
    !session.groupSettlement &&
    hasUnresolvedRecoveryMedals({
      recoveryMedals: session.recoveryMedals,
      myRecovery: session.myRecovery,
      storedOutMedals: session.storedOutMedals,
      carriedOutToNext: session.carriedOutToNext,
    });

  const handleDelete = async () => {
    await deleteSession(session.id);
    onNotify('実戦記録を削除しました');
    onClose();
  };

  return (
    <BottomSheet
      open={Boolean(session)}
      onClose={onClose}
      title={session.machineName}
      subtitle={
        isViewGroupAdjustment || !session.hallSnapshot.name
          ? session.dateKey
          : `${session.dateKey} / ${session.hallSnapshot.name}`
      }
      footer={
        <div className="flex gap-2.5">
          {!isViewGroupAdjustment && onRepeatSession && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onRepeatSession(session);
              }}
              className="flex h-12 items-center justify-center gap-1.5 rounded-[12px] border border-brass/35 bg-brass/14 px-4 text-[14px] font-bold text-brass active:bg-brass/24"
            >
              <Play className="h-4 w-4 fill-current" />
              この台で実戦
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setConfirmDelete(false);
              setEditing(true);
            }}
            className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-brass text-[15px] font-bold text-on-brass active:bg-brass-pressed"
          >
            <Pencil className="h-4 w-4" />
            編集する
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {isUnresolvedRecovery && (session.recoveryMedals ?? 0) > 0 && (
          <div
            className="space-y-2 rounded-[10px] border px-3 py-2.5 text-[12px]"
            style={{
              borderColor: 'var(--warn-border)',
              backgroundColor: 'var(--warn-bg)',
            }}
          >
            <div className="flex items-start gap-2">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                style={{ color: 'var(--warn-text)' }}
              />
              <span className="leading-snug text-chalk">
                回収枚数 {formatMedals(session.recoveryMedals ?? 0)} が換金・貯メダル・台移動に未反映（回収 ¥0 扱い）になっています。
              </span>
            </div>
            <div className="flex flex-wrap gap-2 pl-6">
              {onSettleUnresolved && (
                <button
                  type="button"
                  onClick={() => onSettleUnresolved(session)}
                  className="h-9 rounded-[8px] bg-brass px-3 text-[12px] font-bold text-on-brass active:bg-brass-pressed"
                >
                  換金・貯メダルを確定
                </button>
              )}
              {onFixCarryOut && (
                <button
                  type="button"
                  onClick={() => onFixCarryOut(session.id, session.recoveryMedals ?? 0)}
                  className="h-9 rounded-[8px] border border-brass/50 bg-obsidian px-3 text-[12px] font-semibold text-brass active:bg-panel-raised"
                >
                  台移動（{formatMedals(session.recoveryMedals ?? 0)}）に修正
                </button>
              )}
            </div>
          </div>
        )}

        {isUnlinkedMachine && (
          <div
            className="flex items-center justify-between gap-2.5 rounded-[10px] border px-3 py-2.5"
            style={{
              borderColor: 'var(--warn-border)',
              backgroundColor: 'var(--warn-bg)',
            }}
          >
            <div className="flex min-w-0 items-center gap-2">
              <AlertTriangle
                className="h-4 w-4 shrink-0"
                style={{ color: 'var(--warn-text)' }}
              />
              <span className="text-[12px] font-semibold text-chalk">
                機種一覧に未連携の機種名です
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(false);
                setEditing(true);
              }}
              className="h-9 shrink-0 rounded-[8px] bg-brass px-3 text-[12px] font-bold text-on-brass active:bg-brass-pressed"
            >
              編集で変更
            </button>
          </div>
        )}

        {/* 確定収支 */}
        <div className="flex items-baseline justify-between rounded-[8px] border border-hairline bg-obsidian px-4 py-3.5">
          <div>
            <div className="text-[12px] text-pewter">
              {session.playStyle === 'group' && session.groupSettlement
                ? '自分の最終取り分'
                : '収支'}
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
          <div className="text-right">
            <AmountText amount={session.netProfit} className="block text-[32px] font-bold leading-none" />
            {metrics.diffMedals !== null && (
              <div
                className={`mt-1 font-num text-[12px] font-bold ${
                  metrics.diffMedals > 0
                    ? 'text-jade'
                    : metrics.diffMedals < 0
                      ? 'text-crimson'
                      : 'text-pewter'
                }`}
              >
                差枚 {formatSignedMedals(metrics.diffMedals)}
              </div>
            )}
          </div>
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
            <span className="text-pewter">
              {metrics.carryInMedals > 0 ? '新規投資（財布）' : '自分の投資'}
            </span>
            <span className="text-right font-num text-[15px] font-semibold text-chalk">
              {formatYen(session.myInvestment)}
              {(session.storedMedalInvestment ?? 0) > 0 ? (
                <span className="ml-1.5 text-[11px] font-normal text-jade">
                  (現金{formatYen(session.cashInvestment ?? 0)}＋貯
                  {formatMedals(session.storedMedalInvestment ?? 0)})
                </span>
              ) : metrics.diffMedals !== null && metrics.newInputMedals !== null && metrics.newInputMedals > 0 ? (
                <span className="ml-1.5 text-[11px] font-normal text-pewter">
                  ({formatMedals(metrics.newInputMedals)})
                </span>
              ) : null}
            </span>
          </div>
          {metrics.carryInMedals > 0 ? (
            <>
              <div className="flex justify-between px-3.5 py-2.5">
                <span className="text-pewter">前の台からの持込メダル</span>
                <span className="font-num text-[15px] font-semibold text-brass">
                  {formatMedals(metrics.carryInMedals)}
                  <span className="ml-1.5 text-[11px] font-normal text-pewter">
                    ({formatYen(metrics.carryInYen)}相当)
                  </span>
                </span>
              </div>
              {metrics.carryInUsedMedals !== null && (
                <>
                  <div className="flex justify-between px-3.5 py-2.5">
                    <span className="text-pewter">うち台へ移した投資枚数</span>
                    <span className="font-num text-[15px] font-semibold text-chalk">
                      {formatMedals(metrics.machineInvestMedals ?? metrics.carryInUsedMedals)}
                      <span className="ml-1.5 text-[11px] font-normal text-pewter">
                        (カード未使用残 {formatMedals(metrics.unusedCarryInMedals)})
                      </span>
                    </span>
                  </div>
                  {metrics.machineWonMedals !== null && (
                    <div className="flex justify-between px-3.5 py-2.5">
                      <span className="text-pewter">この台の獲得出玉</span>
                      <span className="font-num text-[15px] font-semibold text-jade">
                        {formatMedals(metrics.machineWonMedals)}
                      </span>
                    </div>
                  )}
                </>
              )}
              <div className="flex justify-between bg-brass/8 px-3.5 py-2.5">
                <span className="font-semibold text-chalk">この台の実質投資合計</span>
                <span className="font-num text-[15px] font-bold text-chalk">
                  {formatYen(metrics.effectiveInvestment)}
                  {metrics.machineInvestMedals !== null && (
                    <span className="ml-1.5 text-[11px] font-normal text-brass">
                      ({formatMedals(metrics.machineInvestMedals)})
                    </span>
                  )}
                </span>
              </div>
            </>
          ) : null}
          {!isViewGroupAdjustment && !session.groupSettlement && (
            <div className="flex justify-between px-3.5 py-2.5">
              <span className="text-pewter">自分の回収</span>
              <span className="font-num text-[15px] font-semibold text-chalk">
                {formatYen(session.myRecovery)}
              </span>
            </div>
          )}
          {(session.storedOutMedals ?? 0) > 0 && (
            <div className="flex justify-between px-3.5 py-2.5">
              <span className="text-pewter">貯メダル預入</span>
              <span className="font-num text-[15px] font-semibold text-jade">
                {formatMedals(session.storedOutMedals ?? 0)}
              </span>
            </div>
          )}
          {session.recoveryMedals !== null && session.recoveryMedals !== undefined && (
            <div className="flex justify-between px-3.5 py-2.5">
              <span className="text-pewter">
                {session.carriedOutToNext ? '持ちメダル（次の台へ移動）' : '回収枚数'}
              </span>
              <span
                className={`font-num text-[15px] font-semibold ${
                  session.carriedOutToNext ? 'text-brass' : 'text-chalk'
                }`}
              >
                {formatMedals(session.recoveryMedals)}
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
            <div className="overflow-hidden rounded-[8px] border border-hairline bg-obsidian text-[13px]">
              <button
                type="button"
                onClick={() => setHitLogsOpen((v) => !v)}
                aria-expanded={hitLogsOpen}
                className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left active:bg-panel-raised/50"
              >
                <span className="text-[12px] font-semibold text-brass">
                  当たり履歴（{logs.length}回）
                </span>
                <span className="flex items-center gap-1.5 font-num text-[12px] text-pewter">
                  {avgGames !== null && <span>平均 {avgGames.toLocaleString('ja-JP')}G</span>}
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                      hitLogsOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </span>
              </button>
              {hitLogsOpen && (
                <div className="divide-y divide-hairline border-t border-hairline">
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
              )}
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
                    <div
                      key={item.defId}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <CounterIconBadge
                          icon={item.icon ?? inferCounterIcon(item.label)}
                          rarity={item.rarity ?? inferCounterRarity(item.label)}
                          size="sm"
                        />
                        <span className="min-w-0 truncate text-pewter">{item.label}</span>
                      </div>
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

        {/* 実戦写真・メモ画像 */}
        <SessionPhotoGallery sessionId={session.id} onNotify={onNotify} />

        {/* OOUX オブジェクト横断リンク */}
        {!isViewGroupAdjustment &&
          (onOpenMachineHistory || (session.hallId && onOpenHallGuide)) && (
            <div className="space-y-2 rounded-[12px] border border-hairline bg-surface-container p-3">
              <div className="text-[11px] font-medium text-pewter">関連アクション</div>
              <div className="grid grid-cols-2 gap-2">
                {onOpenMachineHistory && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMachineHistory(session.machineName);
                    }}
                    className="flex h-10 items-center justify-center gap-1.5 rounded-[10px] border border-hairline bg-panel px-2.5 text-[12px] font-semibold text-chalk active:bg-panel-raised"
                  >
                    <BarChart3 className="h-3.5 w-3.5 shrink-0 text-brass" />
                    <span className="truncate">機種成績</span>
                  </button>
                )}
                {session.hallId && onOpenHallGuide && (
                  <button
                    type="button"
                    onClick={() => {
                      const hallId = session.hallId as string;
                      onClose();
                      onOpenHallGuide(hallId);
                    }}
                    className="flex h-10 items-center justify-center gap-1.5 rounded-[10px] border border-hairline bg-panel px-2.5 text-[12px] font-semibold text-chalk active:bg-panel-raised"
                  >
                    <Store className="h-3.5 w-3.5 shrink-0 text-brass" />
                    <span className="truncate">店舗攻略</span>
                  </button>
                )}
              </div>
            </div>
          )}

        {/* 破壊的操作（誤タップ防止のためスクロール末尾へ配置） */}
        <div className="mt-4 border-t border-hairline/70 pt-3">
          {confirmDelete ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="h-11 flex-1 rounded-[10px] border border-hairline bg-panel text-[13px] font-semibold text-chalk active:bg-panel-raised"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="h-11 flex-1 rounded-[10px] bg-crimson text-[13px] font-bold text-on-brass"
              >
                本当に削除する
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-[10px] border border-crimson/30 bg-crimson/10 text-[13px] font-semibold text-crimson active:bg-crimson/20"
            >
              <Trash2 className="h-4 w-4" />
              この実戦記録を削除
            </button>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
