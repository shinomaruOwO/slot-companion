import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowRightLeft,
  Banknote,
  Check,
  ChevronDown,
  Clock,
  Coins,
  Cpu,
  Flag,
  MapPin,
  Sun,
  Users,
} from 'lucide-react';
import { db } from '../../db/database';
import { buildHallSnapshotFromPreset, sortPresetsByOrder } from '../../db/normalize';
import { getKeepScreenAwakePref, setKeepScreenAwakePref } from '../../db/uiPrefs';
import type { HallPreset, InvestmentSource, SessionRecord } from '../../db/types';
import {
  CUSTOM_COUNTER_PLUGIN_ID,
  adjustSessionInvestment,
  undoLastSessionInvestment,
  updateActiveSessionMeta,
} from '../../db/repositories';
import { BottomSheet } from '../../components/BottomSheet';
import { ToggleSwitch } from '../../components/ToggleSwitch';
import { shouldShowStoredMedalKeypadToggle } from '../../domain/uxVisibility';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { useWakeLock } from '../../hooks/useWakeLock';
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
  onOpenMove: () => void;
  onOpenFinish: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function ActiveSessionScreen({
  session,
  onMinimize,
  onOpenMove,
  onOpenFinish,
  onNotify,
}: ActiveSessionScreenProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('play');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [configSheetView, setConfigSheetView] = useState<null | 'menu' | 'hall'>(null);
  const [machinePickerOpen, setMachinePickerOpen] = useState(false);
  const carryInMedals =
    session.carryInMedals && session.carryInMedals > 0 ? session.carryInMedals : 0;
  const carryInUsedMedals = Math.min(
    carryInMedals,
    Math.max(0, Math.round(session.carryInUsedMedals ?? 0))
  );
  const remainingCarryMedals = Math.max(0, carryInMedals - carryInUsedMedals);

  const [investSource, setInvestSource] = useState<InvestmentSource>(() => {
    const last = session.investmentLogs[session.investmentLogs.length - 1];
    if (last?.source) {
      if (last.source === 'carry' && remainingCarryMedals <= 0) return 'cash';
      return last.source;
    }
    return remainingCarryMedals > 0 ? 'carry' : 'cash';
  });
  const [syncedSessionId, setSyncedSessionId] = useState(session.id);
  if (session.id !== syncedSessionId) {
    setSyncedSessionId(session.id);
    const last = session.investmentLogs[session.investmentLogs.length - 1];
    const nextSource: InvestmentSource = last?.source
      ? last.source === 'carry' && remainingCarryMedals <= 0
        ? 'cash'
        : last.source
      : remainingCarryMedals > 0
        ? 'carry'
        : 'cash';
    setInvestSource(nextSource);
  }
  const [keepScreenAwake, setKeepScreenAwake] = useState(() => getKeepScreenAwakePref());
  const wakeLock = useWakeLock(keepScreenAwake);
  const [investReceipt, setInvestReceipt] = useState<{
    id: number;
    text: string;
    tone: 'plus' | 'minus';
  } | null>(null);
  const receiptTimerRef = useRef<number | null>(null);
  const minimizedOnceRef = useRef(false);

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
    return () => {
      window.clearInterval(timer);
      if (receiptTimerRef.current !== null) {
        window.clearTimeout(receiptTimerRef.current);
      }
    };
  }, []);

  const showSourceToggle = shouldShowStoredMedalKeypadToggle({
    source: investSource,
    hallStoredMedals: matchedHall?.storedMedals ?? null,
    sessionStoredInvestment: session.storedMedalInvestment ?? 0,
    carryInMedals,
  });
  const hasStoredOption =
    investSource === 'stored' ||
    (matchedHall?.storedMedals ?? 0) > 0 ||
    (session.storedMedalInvestment ?? 0) > 0;

  const lastLog = session.investmentLogs[session.investmentLogs.length - 1];
  const undoLabel = (() => {
    if (lastLog && (lastLog.source === 'stored' || lastLog.source === 'carry') && (lastLog.medals ?? 0) > 0) {
      return `-${lastLog.medals}枚`;
    }
    const amt = lastLog && lastLog.amount > 0 ? lastLog.amount : 1000;
    return `-${amt >= 1000 && amt % 1000 === 0 ? `${amt / 1000}k` : `${amt}`}`;
  })();

  const handleSelectHall = async (hall: HallPreset | null) => {
    setConfigSheetView(null);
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

  const currentTabIndex = TAB_ORDER.indexOf(activeTab);

  // 左スワイプで次のタブ（実戦・カウント→履歴・設定メモ）、右スワイプで前のタブ
  const tabSwipe = useHorizontalSwipe({
    canSwipeLeft: currentTabIndex < TAB_ORDER.length - 1,
    canSwipeRight: currentTabIndex > 0,
    onSwipeLeft: () => moveTab(1),
    onSwipeRight: () => moveTab(-1),
    edgeGuardPx: 24,
    thresholdPx: 60,
  });

  const triggerInvestReceipt = (text: string, tone: 'plus' | 'minus') => {
    if (receiptTimerRef.current !== null) {
      window.clearTimeout(receiptTimerRef.current);
    }
    setInvestReceipt({ id: Date.now(), text, tone });
    receiptTimerRef.current = window.setTimeout(() => {
      setInvestReceipt(null);
      receiptTimerRef.current = null;
    }, 850);
  };

  const handlePushInvestment = async (pushes: number, exactMedals?: number) => {
    if (investSource === 'carry') {
      const outcome = await adjustSessionInvestment(session.id, {
        source: 'carry',
        pushes,
        loanMedals,
        exchangeMedals,
        exactMedals,
      });
      if (outcome.actualMedals > 0) {
        triggerInvestReceipt(`持+${outcome.actualMedals}枚`, 'plus');
        if (outcome.remainingCarryMedals === 0) {
          setInvestSource('cash');
          onNotify('持ち玉を使い切ったため現金モードへ切り替えました');
        }
      }
      return;
    }
    const receiptText =
      investSource === 'stored'
        ? `+${Math.round(pushes * loanMedals)}枚`
        : `+${formatYen(pushes * 1000)}`;
    triggerInvestReceipt(receiptText, 'plus');
    await adjustSessionInvestment(session.id, {
      source: investSource,
      pushes,
      loanMedals,
      exchangeMedals,
    });
  };

  const handleUndo = async () => {
    const undone = await undoLastSessionInvestment(session.id);
    if (undone.source === 'carry' && undone.medals > 0) {
      triggerInvestReceipt(`持-${undone.medals}枚`, 'minus');
      onNotify(`持ち玉投資 ${formatMedals(undone.medals)} を取り消しました`);
    } else if (undone.source === 'stored' && undone.medals > 0) {
      triggerInvestReceipt(`-${undone.medals}枚`, 'minus');
      onNotify(`貯メダル ${formatMedals(undone.medals)} を取り消しました`);
    } else if (undone.amount > 0) {
      triggerInvestReceipt(`-${formatYen(undone.amount)}`, 'minus');
      onNotify(`現金 ${formatYen(undone.amount)} を取り消しました`);
    }
  };

  const handleSafeMinimize = () => {
    if (!minimizedOnceRef.current) {
      minimizedOnceRef.current = true;
      onNotify('実戦は継続したままホームへ戻ります（下の「実戦中」から復帰）');
    }
    onMinimize();
  };

  const handleTogglePlayStyle = async () => {
    const nextStyle = session.playStyle === 'group' ? 'solo' : 'group';
    await updateActiveSessionMeta(session.id, { playStyle: nextStyle });
    onNotify(nextStyle === 'group' ? 'ノリ打ちモードに切り替えました' : 'ピンモードに切り替えました');
  };

  return (
    <div className="flex h-[100dvh] flex-col bg-obsidian">
      {/* ヘッダー（iOSすりガラス＋標準セグメント） */}
      <header className="safe-top ios-glass border-b">
        <div className="flex items-center gap-1.5 px-3 pt-2 pb-2">
          <button
            type="button"
            onClick={handleSafeMinimize}
            aria-label="ホームへ一時退避（実戦は継続）"
            className="hit-44 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-panel-raised/70 text-brass active:opacity-70"
          >
            <ChevronDown className="h-5 w-5" />
          </button>

          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setConfigSheetView('menu')}
              aria-label="稼働設定・機種や店舗を変更"
              className="hit-44 flex w-full min-w-0 flex-col items-start rounded-[8px] px-1.5 py-0.5 text-left active:bg-panel-raised/60"
            >
              <div className="flex max-w-full min-w-0 items-center gap-1">
                <h1 className="truncate text-[14.5px] font-bold leading-tight text-chalk">
                  {session.machineName}
                </h1>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-brass" />
              </div>
              <div className="mt-0.5 flex max-w-full min-w-0 items-center gap-1.5 text-[10.5px] text-pewter">
                <span className="truncate">
                  {session.hallSnapshot.name || '店舗未設定'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex shrink-0 items-center gap-0.5 font-num">
                  <Clock className="h-2.5 w-2.5" />
                  {formatElapsed(session.startedAt, nowMs)}
                </span>
                {wakeLock.active && (
                  <Sun
                    aria-label="画面常時点灯中"
                    className="h-2.5 w-2.5 shrink-0 text-brass"
                  />
                )}
                {session.playStyle === 'group' && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[4px] bg-brass/18 px-1.5 py-0.2 text-[9.5px] font-bold text-brass">
                    <Users className="h-2.5 w-2.5 shrink-0" />
                    ノリ
                  </span>
                )}
              </div>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenMove}
              className="flex h-10 shrink-0 items-center gap-1 rounded-[10px] border border-brass/40 bg-brass/12 px-2.5 text-[12px] font-bold text-brass active:bg-brass/20"
            >
              <ArrowRightLeft className="h-3.5 w-3.5 shrink-0" />
              <span>台移動</span>
            </button>

            <button
              type="button"
              onClick={onOpenFinish}
              aria-label="実戦終了"
              className="flex h-10 shrink-0 items-center gap-1 rounded-[10px] bg-brass px-3 text-[12.5px] font-bold text-on-brass active:bg-brass-pressed"
            >
              <Flag className="h-3.5 w-3.5 shrink-0" />
              <span>終了</span>
            </button>
          </div>
        </div>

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
      <div
        {...tabSwipe.handlers}
        style={{
          transform: tabSwipe.dragOffset !== 0 ? `translateX(${tabSwipe.dragOffset}px)` : undefined,
          transition: tabSwipe.isSwiping ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="flex min-h-0 flex-1 flex-col overflow-x-clip"
      >
        {activeTab === 'play' ? (
          <>
            <CounterTab
              session={session}
              investReceipt={investReceipt}
              onOpenRecords={() => setActiveTab('records')}
              onNotify={onNotify}
            />
            <InvestmentKeypad
              source={investSource}
              onChangeSource={setInvestSource}
              showSourceToggle={showSourceToggle}
              hasStoredOption={hasStoredOption}
              carryInMedals={carryInMedals}
              remainingCarryMedals={remainingCarryMedals}
              loanMedals={loanMedals}
              hallStoredMedals={matchedHall?.storedMedals ?? null}
              canUndo={
                session.myInvestment > 0 ||
                (session.storedMedalInvestment ?? 0) > 0 ||
                carryInUsedMedals > 0
              }
              undoLabel={undoLabel}
              onPush={(pushes, exactMedals) => void handlePushInvestment(pushes, exactMedals)}
              onUndo={() => void handleUndo()}
            />
          </>
        ) : activeTab === 'spec' ? (
          <MachineSpecTab session={session} />
        ) : (
          <HitHistoryTab session={session} onNotify={onNotify} />
        )}
      </div>

      {/* 稼働設定・変更統合シート */}
      <BottomSheet
        open={configSheetView !== null}
        onClose={() => setConfigSheetView(null)}
        title={configSheetView === 'hall' ? '店舗を選択・変更' : '稼働設定・変更'}
        subtitle={
          configSheetView === 'hall'
            ? session.machineName
            : `${session.machineName}（${session.hallSnapshot.name || '店舗未設定'}）`
        }
        headerAction={
          configSheetView === 'hall' ? (
            <button
              type="button"
              onClick={() => setConfigSheetView('menu')}
              className="hit-44 h-8 rounded-[8px] bg-panel-raised px-2.5 text-[12px] font-semibold text-brass active:opacity-75"
            >
              メニューへ
            </button>
          ) : undefined
        }
      >
        {configSheetView === 'menu' ? (
          <div className="space-y-3">
            <div className="divide-y divide-hairline overflow-hidden rounded-[14px] border border-hairline bg-obsidian/65">
              <button
                type="button"
                onClick={() => {
                  setConfigSheetView(null);
                  setMachinePickerOpen(true);
                }}
                className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left active:bg-panel-raised/50"
              >
                <span className="flex items-center gap-2 text-[13.5px] font-semibold text-chalk">
                  <Cpu className="h-4 w-4 text-brass" />
                  <span>機種を変更する</span>
                </span>
                <span className="max-w-[180px] truncate text-[12px] text-pewter">
                  {session.machineName}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setConfigSheetView('hall')}
                className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left active:bg-panel-raised/50"
              >
                <span className="flex items-center gap-2 text-[13.5px] font-semibold text-chalk">
                  <MapPin className="h-4 w-4 text-brass" />
                  <span>店舗を変更する</span>
                </span>
                <span className="max-w-[180px] truncate text-[12px] text-pewter">
                  {session.hallSnapshot.name || '店舗未設定'}
                </span>
              </button>
            </div>

            <div className="space-y-2 rounded-[14px] border border-hairline bg-obsidian/65 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-chalk">
                  <Users className="h-4 w-4 text-brass" />
                  <span>稼働スタイル</span>
                </span>
                <div className="ui-segment-track grid grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (session.playStyle !== 'solo') void handleTogglePlayStyle();
                    }}
                    className={`h-9 rounded-[7px] px-3 text-[12px] font-semibold ${
                      session.playStyle === 'solo'
                        ? 'bg-panel text-chalk'
                        : 'text-pewter active:text-chalk'
                    }`}
                  >
                    ピン
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (session.playStyle !== 'group') void handleTogglePlayStyle();
                    }}
                    className={`h-9 rounded-[7px] px-3 text-[12px] font-semibold ${
                      session.playStyle === 'group'
                        ? 'bg-panel text-brass'
                        : 'text-pewter active:text-chalk'
                    }`}
                  >
                    ノリ打ち
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-hairline pt-2.5">
                <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-chalk">
                  {investSource === 'stored' ? (
                    <Coins className="h-4 w-4 text-jade" />
                  ) : (
                    <Banknote className="h-4 w-4 text-crimson" />
                  )}
                  <span>投資原資</span>
                </span>
                <div className="ui-segment-track grid grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      setInvestSource('cash');
                      onNotify('投資原資を「現金」に切り替えました');
                    }}
                    className={`h-9 rounded-[7px] px-3 text-[12px] font-semibold ${
                      investSource === 'cash'
                        ? 'bg-panel text-chalk'
                        : 'text-pewter active:text-chalk'
                    }`}
                  >
                    現金
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInvestSource('stored');
                      onNotify('投資原資を「貯メダル」に切り替えました');
                    }}
                    className={`h-9 rounded-[7px] px-3 text-[12px] font-semibold ${
                      investSource === 'stored'
                        ? 'bg-panel text-jade'
                        : 'text-pewter active:text-chalk'
                    }`}
                  >
                    貯メダル
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-hairline pt-2.5">
                <div className="min-w-0">
                  <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-chalk">
                    <Sun className="h-4 w-4 shrink-0 text-brass" />
                    <span>画面の常時点灯（実戦中）</span>
                  </span>
                  {!wakeLock.supported && (
                    <p className="mt-0.5 text-[10.5px] text-pewter">
                      このブラウザでは端末設定に従います
                    </p>
                  )}
                </div>
                <ToggleSwitch
                  checked={keepScreenAwake}
                  ariaLabel="実戦中に画面を常時点灯する"
                  onChange={(next) => {
                    setKeepScreenAwake(next);
                    setKeepScreenAwakePref(next);
                    onNotify(
                      next
                        ? '実戦中の画面常時点灯をONにしました'
                        : '実戦中の画面常時点灯をOFFにしました'
                    );
                  }}
                />
              </div>
            </div>
          </div>
        ) : (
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
        )}
      </BottomSheet>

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
