import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronDown, ChevronLeft, ChevronUp, Clock, Info, Sun, Trash2 } from 'lucide-react';
import { db } from '../../db/database';
import type { SessionRecord } from '../../db/types';
import {
  CUSTOM_COUNTER_PLUGIN_ID,
  adjustSessionInvestment,
  deleteSession,
  undoLastSessionInvestment,
  updateActiveSessionMeta,
} from '../../db/repositories';
import {
  SettingBadges,
  SettingTagSelector,
  type SettingSelection,
} from '../../components/SettingTagSelector';
import { useHorizontalSwipe } from '../../components/useHorizontalSwipe';
import { formatElapsed, formatTimeHM, formatYen } from './calculations';
import { InvestmentKeypad } from './InvestmentKeypad';
import { CounterTabPlaceholder } from '../counter/CounterTabPlaceholder';
import { HitHistoryTab } from '../counter/HitHistoryTab';
import { parseSessionCounterPayload } from '../counter/counterHelpers';

type ActiveTab = 'investment' | 'history' | 'counter';
const TAB_ORDER: ActiveTab[] = ['investment', 'history', 'counter'];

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
  const [activeTab, setActiveTab] = useState<ActiveTab>('investment');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showReplayNote, setShowReplayNote] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [settingPanelOpen, setSettingPanelOpen] = useState(false);
  const [wakeLockEnabled, setWakeLockEnabled] = useState(false);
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

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const recentLogs = session.investmentLogs.slice(-6).reverse();
  const lastLog = session.investmentLogs[session.investmentLogs.length - 1];
  const undoAmount = lastLog && lastLog.amount > 0 ? lastLog.amount : 1000;
  const undoLabel = `-${undoAmount >= 1000 && undoAmount % 1000 === 0 ? `${undoAmount / 1000}k` : `${undoAmount}`}`;

  const hasHallInfo =
    Boolean(session.hallSnapshot.exchangeRateLabel) || Boolean(session.hallSnapshot.replayMemo);

  const moveTab = (delta: number) => {
    setActiveTab((prev) => {
      const idx = TAB_ORDER.indexOf(prev);
      const next = Math.min(TAB_ORDER.length - 1, Math.max(0, idx + delta));
      return TAB_ORDER[next];
    });
  };

  // 左スワイプで次のタブ（収支→当たり履歴→設定判別）、右スワイプで前のタブ
  const tabSwipe = useHorizontalSwipe({
    onSwipeLeft: () => moveTab(1),
    onSwipeRight: () => moveTab(-1),
    edgeGuardPx: 16,
    thresholdPx: 60,
  });

  const handleAdjust = async (delta: number) => {
    await adjustSessionInvestment(session.id, delta);
  };

  const handleUndo = async () => {
    const undone = await undoLastSessionInvestment(session.id);
    if (undone > 0) {
      onNotify(`${formatYen(undone)} を取り消しました`);
    }
  };

  const handleDiscardNow = async () => {
    await deleteSession(session.id);
    setConfirmDiscard(false);
    onDiscarded();
    onNotify('進行中の実戦を取り消しました');
  };

  const handleChangeSetting = async (next: SettingSelection) => {
    await updateActiveSessionMeta(session.id, {
      confirmedSetting: next.confirmedSetting,
      estimatedSetting: next.estimatedSetting,
    });
  };

  return (
    <div className="flex h-[100dvh] flex-col bg-obsidian">
      {/* ヘッダー */}
      <header className="safe-top border-b border-hairline bg-panel">
        <div className="flex items-center gap-2 px-3 py-2.5">
          <button
            type="button"
            onClick={onMinimize}
            aria-label="ホームへ戻る"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-obsidian text-chalk active:bg-panel-raised"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-[16px] font-semibold text-chalk">
                {session.machineName}
              </h1>
            </div>
            <div className="mt-0.5 flex items-center gap-2.5 text-[12px] text-pewter">
              <span className="truncate">{session.hallSnapshot.name}</span>
              {session.hallSnapshot.exchangeRateLabel && (
                <span className="shrink-0 text-brass">
                  {session.hallSnapshot.exchangeRateLabel}
                </span>
              )}
              <span className="inline-flex shrink-0 items-center gap-1 font-num">
                <Clock className="h-3 w-3" />
                {formatElapsed(session.startedAt, nowMs)}
              </span>
            </div>
          </div>

          {supportsWakeLock && (
            <button
              type="button"
              onClick={() => {
                const next = !wakeLockEnabled;
                setWakeLockEnabled(next);
                onNotify(next ? '画面の常時点灯をONにしました' : '画面の常時点灯をOFFにしました');
              }}
              aria-label="画面スリープ防止の切替"
              className={`flex h-10 shrink-0 items-center gap-1 rounded-[8px] border px-2 text-[11px] font-semibold ${
                wakeLockEnabled
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-obsidian text-pewter'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>{wakeLockEnabled ? '点灯' : '自動'}</span>
            </button>
          )}

          {hasHallInfo && (
            <button
              type="button"
              onClick={() => {
                setConfirmDiscard(false);
                setShowReplayNote((v) => !v);
              }}
              aria-label="店舗メモを表示"
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border ${
                showReplayNote
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-obsidian text-pewter'
              }`}
            >
              <Info className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setShowReplayNote(false);
              setConfirmDiscard((v) => !v);
            }}
            aria-label="この実戦を取り消す"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border ${
              confirmDiscard
                ? 'border-crimson bg-crimson/20 text-crimson'
                : 'border-hairline bg-obsidian text-pewter active:border-crimson/60 active:text-crimson'
            }`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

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

        {/* 3タブ構造：収支・投資 / 当たり履歴 / 設定判別 */}
        <div className="grid grid-cols-3 border-t border-hairline">
          <button
            type="button"
            onClick={() => setActiveTab('investment')}
            className={`h-10 text-[13px] font-semibold transition-colors ${
              activeTab === 'investment'
                ? 'border-b-2 border-brass text-chalk'
                : 'text-pewter active:text-chalk'
            }`}
          >
            収支・投資
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`flex h-10 items-center justify-center gap-1 text-[13px] font-semibold transition-colors ${
              activeTab === 'history'
                ? 'border-b-2 border-brass text-chalk'
                : 'text-pewter active:text-chalk'
            }`}
          >
            <span>当たり履歴</span>
            {hitCount > 0 && (
              <span className="rounded-full bg-brass/15 px-1.5 py-0.2 font-num text-[11px] font-semibold text-brass">
                {hitCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('counter')}
            className={`h-10 text-[13px] font-semibold transition-colors ${
              activeTab === 'counter'
                ? 'border-b-2 border-brass text-chalk'
                : 'text-pewter active:text-chalk'
            }`}
          >
            設定判別
          </button>
        </div>
      </header>

      {/* メイン領域（左右スワイプでタブ移動） */}
      <div {...tabSwipe.handlers} className="flex min-h-0 flex-1 flex-col">
      {activeTab === 'investment' ? (
        <>
          <div className="flex flex-1 flex-col justify-between overflow-y-auto px-4 py-4">
            {/* 中央：自分の総投資ディスプレイ */}
            <div className="my-auto py-3 text-center">
              <div className="text-[13px] font-medium text-pewter">
                自分の総投資（{formatTimeHM(session.startedAt)} 開始）
              </div>
              <div className="mt-2 font-num text-[60px] font-bold leading-none tracking-tight text-chalk">
                {formatYen(session.myInvestment)}
              </div>
              <div className="mt-2.5 text-[12px] text-pewter">
                {session.investmentLogs.length === 0
                  ? '下のボタンで投資額を加算（自動保存）'
                  : `打刻 ${session.investmentLogs.length}回`}
              </div>
            </div>

            {/* 確定・推定設定のクイック記録バー */}
            <div className="mb-3 rounded-[9px] border border-hairline bg-panel">
              <button
                type="button"
                onClick={() => setSettingPanelOpen((v) => !v)}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="text-[11px] font-semibold text-pewter">設定メモ</span>
                  {session.confirmedSetting || session.estimatedSetting ? (
                    <SettingBadges
                      confirmedSetting={session.confirmedSetting}
                      estimatedSetting={session.estimatedSetting}
                      size="sm"
                    />
                  ) : (
                    <span className="text-[11px] text-pewter/65">
                      タップして確定・推定を記録
                    </span>
                  )}
                </div>
                {settingPanelOpen ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-pewter" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-pewter" />
                )}
              </button>
              {settingPanelOpen && (
                <div className="border-t border-hairline px-3 py-2.5">
                  <SettingTagSelector
                    compact
                    confirmedSetting={session.confirmedSetting}
                    estimatedSetting={session.estimatedSetting}
                    onChange={(next) => void handleChangeSetting(next)}
                  />
                </div>
              )}
            </div>

            {/* 直近の打刻ログ（誤操作・押し忘れ確認用） */}
            <div className="border-t border-hairline pt-3">
              <div className="flex items-center justify-between text-[11px] text-pewter">
                <span>直近の投資ログ</span>
                <span>自動保存済み</span>
              </div>
              {recentLogs.length === 0 ? (
                <p className="mt-1.5 text-[12px] text-pewter/60">まだ投資の記録はありません</p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {recentLogs.map((log) => (
                    <span
                      key={log.id}
                      className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-panel px-2 py-1 font-num text-[12px]"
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
          </div>

          {/* 下部：親指操作キーパッド */}
          <InvestmentKeypad
            canUndo={session.myInvestment > 0}
            undoLabel={undoLabel}
            onAdjust={handleAdjust}
            onUndo={() => void handleUndo()}
            onFinish={onOpenFinish}
          />
        </>
      ) : activeTab === 'history' ? (
        <HitHistoryTab session={session} onNotify={onNotify} />
      ) : (
        <CounterTabPlaceholder session={session} onNotify={onNotify} />
      )}
      </div>
    </div>
  );
}
