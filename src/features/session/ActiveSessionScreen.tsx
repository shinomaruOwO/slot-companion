import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, Clock, Flag, Info, MoreHorizontal, Sun, Trash2 } from 'lucide-react';
import { db } from '../../db/database';
import type { InvestmentSource, SessionRecord } from '../../db/types';
import {
  CUSTOM_COUNTER_PLUGIN_ID,
  adjustSessionInvestment,
  deleteSession,
  undoLastSessionInvestment,
} from '../../db/repositories';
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
  const [showReplayNote, setShowReplayNote] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [investSource, setInvestSource] = useState<InvestmentSource>(() => {
    const last = session.investmentLogs[session.investmentLogs.length - 1];
    return last?.source ?? 'cash';
  });
  const [wakeLockEnabled, setWakeLockEnabled] = useState(() => {
    try {
      return window.localStorage.getItem('slot-companion-wakelock') === '1';
    } catch {
      return false;
    }
  });
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const supportsWakeLock =
    typeof navigator !== 'undefined' && 'wakeLock' in navigator;

  useEffect(() => {
    if (!supportsWakeLock) return;
    let cancelled = false;

    const acquire = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        const sentinel = await nav.wakeLock?.request('screen');
        if (cancelled) {
          await sentinel?.release();
          return;
        }
        wakeLockRef.current = sentinel ?? null;
      } catch {
        // 権限やバッテリー節約モード等で取得できない場合はUI状態もOFFに戻す
        if (!cancelled) {
          setWakeLockEnabled(false);
          onNotify('画面の常時点灯を有効にできませんでした', 'error');
        }
      }
    };

    const release = async () => {
      try {
        await wakeLockRef.current?.release();
      } catch {
        // 無視
      } finally {
        wakeLockRef.current = null;
      }
    };

    if (wakeLockEnabled) {
      void acquire();
    } else {
      void release();
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && wakeLockEnabled) {
        void acquire();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      void release();
    };
  }, [wakeLockEnabled, supportsWakeLock, onNotify]);

  const counterRecord = useLiveQuery(
    () =>
      db.counterRecords
        .where('[sessionId+pluginId]')
        .equals([session.id, CUSTOM_COUNTER_PLUGIN_ID])
        .first(),
    [session.id]
  );
  const hitCount = parseSessionCounterPayload(counterRecord)?.hitLogs?.length ?? 0;

  const matchedHall = useLiveQuery(
    async () => (session.hallId ? db.halls.get(session.hallId) : undefined),
    [session.hallId]
  );
  const loanMedals = resolveLoanMedalsPerPush(session.hallSnapshot);
  const exchangeMedals = resolveExchangeMedalsPerThousandValue(session.hallSnapshot);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const lastLog = session.investmentLogs[session.investmentLogs.length - 1];
  const undoLabel = (() => {
    if (lastLog && lastLog.source === 'stored' && (lastLog.medals ?? 0) > 0) {
      return `-${lastLog.medals}枚`;
    }
    const amt = lastLog && lastLog.amount > 0 ? lastLog.amount : 1000;
    return `-${amt >= 1000 && amt % 1000 === 0 ? `${amt / 1000}k` : `${amt}`}`;
  })();

  const hasHallInfo =
    Boolean(session.hallSnapshot.exchangeRateLabel) || Boolean(session.hallSnapshot.replayMemo);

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
      {/* ヘッダー */}
      <header className="safe-top border-b border-hairline bg-panel">
        <div className="flex items-center gap-2 px-2.5 pt-2 pb-1.5">
          <button
            type="button"
            onClick={onMinimize}
            aria-label="ホームへ戻る"
            className="hit-44 flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-control-border bg-obsidian text-chalk active:bg-panel-raised"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[14.5px] font-bold leading-tight text-chalk">
              {session.machineName}
            </h1>
            <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[10.5px] text-pewter">
              {session.hallSnapshot.name && (
                <span className="min-w-0 truncate">{session.hallSnapshot.name}</span>
              )}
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
              onClick={() => {
                setMenuOpen(false);
                onOpenFinish();
              }}
              className="flex h-9 shrink-0 items-center gap-1 rounded-[8px] bg-brass px-2.5 text-[12px] font-bold text-on-brass active:bg-brass-pressed"
            >
              <Flag className="h-3.5 w-3.5" />
              <span>実戦終了</span>
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-label="その他の操作メニュー"
              className={`hit-44 flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border ${
                menuOpen || confirmDiscard || showReplayNote
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-control-border bg-obsidian text-pewter active:text-chalk'
              }`}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-hairline bg-obsidian/90 px-3 py-2">
            {supportsWakeLock && (
              <button
                type="button"
                onClick={() => {
                  const next = !wakeLockEnabled;
                  setWakeLockEnabled(next);
                  try {
                    window.localStorage.setItem('slot-companion-wakelock', next ? '1' : '0');
                  } catch {
                    // 無視
                  }
                  setMenuOpen(false);
                  onNotify(next ? '画面の常時点灯をONにしました' : '画面の常時点灯をOFFにしました');
                }}
                className={`flex h-9 items-center gap-1.5 rounded-[8px] border px-3 text-[12px] font-semibold ${
                  wakeLockEnabled
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-control-border bg-panel text-chalk'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span>常時点灯: {wakeLockEnabled ? 'ON' : '自動'}</span>
              </button>
            )}

            {hasHallInfo && (
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscard(false);
                  setShowReplayNote((v) => !v);
                  setMenuOpen(false);
                }}
                className={`flex h-9 items-center gap-1.5 rounded-[8px] border px-3 text-[12px] font-semibold ${
                  showReplayNote
                    ? 'border-brass bg-brass/15 text-brass'
                    : 'border-control-border bg-panel text-chalk'
                }`}
              >
                <Info className="h-3.5 w-3.5" />
                <span>{showReplayNote ? '店舗メモを閉じる' : '店舗メモ'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setShowReplayNote(false);
                setConfirmDiscard(true);
                setMenuOpen(false);
              }}
              className="ml-auto flex h-9 items-center gap-1.5 rounded-[8px] border border-crimson/50 bg-crimson/12 px-3 text-[12px] font-semibold text-crimson active:bg-crimson/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>実戦を取り消す</span>
            </button>
          </div>
        )}

        {confirmDiscard && (
          <div className="flex items-center justify-between gap-2 border-t border-crimson/50 bg-crimson/15 px-3.5 py-2 text-[12px]">
            <span className="font-medium text-chalk">この実戦を記録せず取り消しますか？</span>
            <div className="flex shrink-0 gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="h-8 rounded-[6px] border border-hairline bg-obsidian px-2.5 text-[12px] text-pewter"
              >
                戻る
              </button>
              <button
                type="button"
                onClick={() => void handleDiscardNow()}
                className="h-8 rounded-[6px] bg-crimson px-3 text-[12px] font-bold text-on-brass"
              >
                取り消す
              </button>
            </div>
          </div>
        )}

        {showReplayNote && hasHallInfo && (
          <div className="border-t border-hairline bg-obsidian px-4 py-2 text-[12px] text-pewter">
            <span className="font-medium text-brass">
              {session.hallSnapshot.exchangeRateLabel || '交換率未設定'}
            </span>
            {session.hallSnapshot.replayMemo && (
              <span className="ml-2 text-chalk">{session.hallSnapshot.replayMemo}</span>
            )}
          </div>
        )}

        {/* 3タブ構造：実戦・カウント / 解析・台詳細 / 履歴・設定メモ */}
        <div className="grid grid-cols-3 border-t border-hairline">
          <button
            type="button"
            onClick={() => setActiveTab('play')}
            className={`h-9 text-[12px] font-semibold transition-colors ${
              activeTab === 'play'
                ? 'border-b-2 border-brass text-chalk'
                : 'text-pewter active:text-chalk'
            }`}
          >
            実戦・カウント
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('spec')}
            className={`h-9 text-[12px] font-semibold transition-colors ${
              activeTab === 'spec'
                ? 'border-b-2 border-brass text-chalk'
                : 'text-pewter active:text-chalk'
            }`}
          >
            解析・台詳細
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('records')}
            className={`flex h-9 items-center justify-center gap-1 text-[12px] font-semibold transition-colors ${
              activeTab === 'records'
                ? 'border-b-2 border-brass text-chalk'
                : 'text-pewter active:text-chalk'
            }`}
          >
            <span>履歴・メモ</span>
            {hitCount > 0 && (
              <span className="rounded-full bg-brass/15 px-1.5 py-0.2 font-num text-[10.5px] font-semibold text-brass">
                {hitCount}
              </span>
            )}
          </button>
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
    </div>
  );
}
