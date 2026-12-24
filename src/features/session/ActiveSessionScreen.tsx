import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, ChevronDown, ChevronLeft, Clock, Flag, MapPin, X } from 'lucide-react';
import { db } from '../../db/database';
import { buildHallSnapshotFromPreset, sortPresetsByOrder } from '../../db/normalize';
import type { HallPreset, InvestmentSource, SessionRecord } from '../../db/types';
import {
  CUSTOM_COUNTER_PLUGIN_ID,
  adjustSessionInvestment,
  deleteSession,
  undoLastSessionInvestment,
  updateActiveSessionMeta,
} from '../../db/repositories';
import { isTopOverlay, pushOverlay, removeOverlay } from '../../components/overlayStack';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import {
  formatElapsed,
  formatMedals,
  formatYen,
  resolveExchangeMedalsPerThousandValue,
  resolveLoanMedalsPerPush,
} from './calculations';
import { InvestmentKeypad } from './InvestmentKeypad';
import { MachineSpecTab } from './MachineSpecTab';
import { MachinePickerSheet } from './MachinePickerSheet';
import type { MachineSelectionResult } from './useMachinePicker';
import { CounterTab } from '../counter/CounterTab';
import { HitHistoryTab } from '../counter/HitHistoryTab';
import { parseSessionCounterPayload } from '../counter/counterHelpers';

type ActiveTab = 'play' | 'spec' | 'records';
const TAB_ORDER: ActiveTab[] = ['play', 'spec', 'records'];

interface ActiveSessionScreenProps {
  session: SessionRecord;
  onMinimize: () => void;
  onOpenFinish: () => void;
  onDiscarded: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function ActiveSessionScreen({
  session,
  onMinimize,
  onOpenFinish,
  onDiscarded,
  onNotify,
}: ActiveSessionScreenProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('play');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [hallPickerOpen, setHallPickerOpen] = useState(false);
  const [machinePickerOpen, setMachinePickerOpen] = useState(false);
  const hallPickerTokenRef = useRef<symbol>(Symbol('active-hall-picker'));
  const [investSource, setInvestSource] = useState<InvestmentSource>(() => {
    const last = session.investmentLogs[session.investmentLogs.length - 1];
    return last?.source ?? 'cash';
  });

  const counterRecord = useLiveQuery(
    () =>
      db.counterRecords
        .where('[sessionId+pluginId]')
        .equals([session.id, CUSTOM_COUNTER_PLUGIN_ID])
        .first(),
    [session.id]
  );
  const hitCount = parseSessionCounterPayload(counterRecord)?.hitLogs?.length ?? 0;

  const rawHalls = useLiveQuery(() => db.halls.toArray(), []) ?? [];
  const halls = useMemo(() => sortPresetsByOrder(rawHalls), [rawHalls]);
  const matchedHall = useMemo(
    () => (session.hallId ? halls.find((h) => h.id === session.hallId) : undefined),
    [halls, session.hallId]
  );
  const loanMedals = resolveLoanMedalsPerPush(session.hallSnapshot);
  const exchangeMedals = resolveExchangeMedalsPerThousandValue(session.hallSnapshot);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!hallPickerOpen) return;
    const token = hallPickerTokenRef.current;
    pushOverlay(token);
    const handleKey = (e: KeyboardEvent) => {
      if (!isTopOverlay(token)) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        setHallPickerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      removeOverlay(token);
      window.removeEventListener('keydown', handleKey);
    };
  }, [hallPickerOpen]);

  const lastLog = session.investmentLogs[session.investmentLogs.length - 1];
  const undoLabel = (() => {
    if (lastLog && lastLog.source === 'stored' && (lastLog.medals ?? 0) > 0) {
      return `-${lastLog.medals}枚`;
    }
    const amt = lastLog && lastLog.amount > 0 ? lastLog.amount : 1000;
    return `-${amt >= 1000 && amt % 1000 === 0 ? `${amt / 1000}k` : `${amt}`}`;
  })();

  const handleSelectHall = async (hall: HallPreset | null) => {
    setHallPickerOpen(false);
    if (!hall) {
      await updateActiveSessionMeta(session.id, {
        hallId: null,
        hallSnapshot: { name: '', exchangeRateLabel: '', replayMemo: '' },
      });
      onNotify('店舗を未設定に変更しました');
      return;
    }
    await updateActiveSessionMeta(session.id, {
      hallId: hall.id,
      hallSnapshot: buildHallSnapshotFromPreset(hall),
    });
    onNotify(`店舗を「${hall.name}」に変更しました`);
  };

  const handleSelectMachine = async (result: MachineSelectionResult) => {
    await updateActiveSessionMeta(session.id, {
      machineId: result.machineId,
      machineName: result.machineName,
      machineCategory: result.machineCategory,
    });
    onNotify(`機種を「${result.machineName}」に変更しました`);
  };

  const moveTab = (delta: number) => {
    setActiveTab((prev) => {
      const idx = TAB_ORDER.indexOf(prev);
      const next = Math.min(TAB_ORDER.length - 1, Math.max(0, idx + delta));
      return TAB_ORDER[next] ?? prev;
    });
  };

  // 左スワイプで次のタブ（実戦・カウント→履歴・設定メモ）、右スワイプで前のタブ
  const tabSwipe = useHorizontalSwipe({
    onSwipeLeft: () => moveTab(1),
    onSwipeRight: () => moveTab(-1),
    edgeGuardPx: 16,
    thresholdPx: 60,
  });

  const handlePushInvestment = async (pushes: number) => {
    await adjustSessionInvestment(session.id, {
      source: investSource,
      pushes,
      loanMedals,
      exchangeMedals,
    });
  };

  const handleUndo = async () => {
    const undone = await undoLastSessionInvestment(session.id);
    if (undone.source === 'stored' && undone.medals > 0) {
      onNotify(`貯メダル ${formatMedals(undone.medals)} を取り消しました`);
    } else if (undone.amount > 0) {
      onNotify(`現金 ${formatYen(undone.amount)} を取り消しました`);
    }
  };

  const handleDiscardNow = async () => {
    await deleteSession(session.id);
    setConfirmDiscard(false);
    onDiscarded();
    onNotify('進行中の実戦を取り消しました');
  };

  return (
    <div className="flex h-[100dvh] flex-col bg-obsidian">
      {/* ヘッダー（iOSすりガラス＋標準セグメント） */}
      <header className="safe-top ios-glass border-b">
        <div className="flex items-center gap-2 px-3 pt-2 pb-2">
          <button
            type="button"
            onClick={onMinimize}
            aria-label="ホームへ戻る"
            className="hit-44 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-panel-raised/70 text-brass active:opacity-70"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMachinePickerOpen(true)}
              aria-label="機種を選択・変更"
              className="hit-44 flex max-w-full min-w-0 items-center gap-1 rounded-[6px] text-left active:opacity-75"
            >
              <h1 className="truncate text-[14.5px] font-bold leading-tight text-chalk">
                {session.machineName}
              </h1>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-brass" />
            </button>
            <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[10.5px] text-pewter">
              <button
                type="button"
                onClick={() => setHallPickerOpen(true)}
                aria-label="店舗を選択・変更"
                className="hit-44 inline-flex min-w-0 items-center gap-0.5 rounded-[6px] bg-panel-raised/55 px-2 py-0.5 text-left active:opacity-75"
              >
                <span className="truncate font-medium text-chalk/90">
                  {session.hallSnapshot.name || '店舗を選択'}
                </span>
                <ChevronDown className="h-3 w-3 shrink-0 text-brass" />
              </button>
              {session.hallSnapshot.exchangeRateLabel && (
                <span className="shrink-0 text-brass">
                  {session.hallSnapshot.exchangeRateLabel}
                </span>
              )}
              <span className="ml-auto inline-flex shrink-0 items-center gap-0.5 font-num">
                <Clock className="h-2.5 w-2.5" />
                {formatElapsed(session.startedAt, nowMs)}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenFinish}
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-[10px] bg-brass px-3.5 text-[13px] font-bold text-on-brass active:bg-brass-pressed"
            >
              <Flag className="h-3.5 w-3.5" />
              <span>実戦終了</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmDiscard((v) => !v)}
              aria-expanded={confirmDiscard}
              aria-label="この実戦を取り消す"
              className={`hit-44 flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] transition-colors ${
                confirmDiscard
                  ? 'bg-crimson/20 text-crimson'
                  : 'bg-panel-raised/70 text-pewter active:text-crimson'
              }`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {confirmDiscard && (
          <div className="flex items-center justify-between gap-2 border-t border-crimson/40 bg-crimson/15 px-3.5 py-2 text-[12px]">
            <span className="font-medium text-chalk">この実戦を記録せず取り消しますか？</span>
            <div className="flex shrink-0 gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="h-9 rounded-[8px] bg-panel px-3 text-[12px] text-pewter"
              >
                戻る
              </button>
              <button
                type="button"
                onClick={() => void handleDiscardNow()}
                className="h-9 rounded-[8px] bg-crimson px-3.5 text-[12px] font-bold text-on-brass"
              >
                取り消す
              </button>
            </div>
          </div>
        )}

        {/* 3タブ構造（iOS標準セグメント） */}
        <div className="px-3 pb-2">
          <div className="ui-segment-track grid grid-cols-3">
            <button
              type="button"
              onClick={() => setActiveTab('play')}
              className={`h-9 text-[12px] font-semibold ${
                activeTab === 'play' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
              }`}
            >
              実戦・カウント
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('spec')}
              className={`h-9 text-[12px] font-semibold ${
                activeTab === 'spec' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
              }`}
            >
              解析・台詳細
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('records')}
              className={`flex h-9 items-center justify-center gap-1 text-[12px] font-semibold ${
                activeTab === 'records' ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
              }`}
            >
              <span>履歴・メモ</span>
              {hitCount > 0 && (
                <span className="rounded-full bg-brass/18 px-1.5 py-0.2 font-num text-[10.5px] font-bold text-brass">
                  {hitCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* メイン領域（左右スワイプでタブ移動） */}
      <div {...tabSwipe.handlers} className="flex min-h-0 flex-1 flex-col">
        {activeTab === 'play' ? (
          <>
            <CounterTab
              session={session}
              onOpenRecords={() => setActiveTab('records')}
              onNotify={onNotify}
            />
            <InvestmentKeypad
              source={investSource}
              onChangeSource={setInvestSource}
              loanMedals={loanMedals}
              hallStoredMedals={matchedHall?.storedMedals ?? null}
              canUndo={session.myInvestment > 0 || (session.storedMedalInvestment ?? 0) > 0}
              undoLabel={undoLabel}
              onPush={(pushes) => void handlePushInvestment(pushes)}
              onUndo={() => void handleUndo()}
            />
          </>
        ) : activeTab === 'spec' ? (
          <MachineSpecTab session={session} />
        ) : (
          <HitHistoryTab session={session} onNotify={onNotify} />
        )}
      </div>

      {/* 店舗選択・変更シート */}
      {hallPickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="店舗を選択"
          onClick={() => setHallPickerOpen(false)}
          className="sheet-backdrop fixed inset-0 z-40 flex items-end justify-center bg-black/55"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="sheet-panel safe-bottom flex max-h-[75dvh] w-full max-w-[480px] flex-col rounded-t-[24px] bg-panel p-4 shadow-2xl"
          >
            <div className="mx-auto mb-2 h-1 w-9 shrink-0 rounded-full bg-pewter/30" aria-hidden="true" />
            <div className="flex shrink-0 items-center justify-between pb-3">
              <div className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-brass" />
                <h3 className="text-[15px] font-bold text-chalk">店舗を選択・変更</h3>
              </div>
              <button
                type="button"
                onClick={() => setHallPickerOpen(false)}
                className="hit-44 h-9 rounded-[8px] bg-panel-raised/70 px-3 text-[12px] font-semibold text-pewter active:text-chalk"
              >
                閉じる
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="divide-y divide-hairline overflow-hidden rounded-[16px] bg-obsidian/65">
                <button
                  type="button"
                  onClick={() => void handleSelectHall(null)}
                  className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left active:bg-panel-raised/50"
                >
                  <span
                    className={`text-[13.5px] font-semibold ${
                      !session.hallId && !session.hallSnapshot.name ? 'text-brass' : 'text-pewter'
                    }`}
                  >
                    店舗未設定
                  </span>
                  {!session.hallId && !session.hallSnapshot.name && (
                    <Check className="h-4 w-4 shrink-0 text-brass" />
                  )}
                </button>

                {halls.map((hall) => {
                  const selected = session.hallId === hall.id;
                  return (
                    <button
                      key={hall.id}
                      type="button"
                      onClick={() => void handleSelectHall(hall)}
                      className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left active:bg-panel-raised/50"
                    >
                      <div className="min-w-0 flex-1">
                        <div
                          className={`truncate text-[14px] font-semibold ${
                            selected ? 'text-brass' : 'text-chalk'
                          }`}
                        >
                          {hall.name}
                        </div>
                        {(hall.exchangeRateLabel || (hall.storedMedals ?? 0) > 0) && (
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-pewter">
                            {hall.exchangeRateLabel && (
                              <span className="text-brass">{hall.exchangeRateLabel}</span>
                            )}
                            {(hall.storedMedals ?? 0) > 0 && (
                              <span className="font-num text-jade">
                                貯 {(hall.storedMedals ?? 0).toLocaleString('ja-JP')}枚
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      {selected && <Check className="h-4 w-4 shrink-0 text-brass" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 機種選択・変更シート */}
      <MachinePickerSheet
        open={machinePickerOpen}
        title="機種を選択・変更"
        currentMachineId={session.machineId}
        currentMachineName={session.machineName}
        allowCustomName
        confirmLabelPrefix="に変更"
        onClose={() => setMachinePickerOpen(false)}
        onSelect={(result) => void handleSelectMachine(result)}
        onNotify={onNotify}
      />
    </div>
  );
}
