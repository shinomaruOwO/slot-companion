import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, Clock, Info, Sun } from 'lucide-react';
import { db } from '../../db/database';
import type { SessionRecord } from '../../db/types';
import { CUSTOM_COUNTER_PLUGIN_ID, adjustSessionInvestment } from '../../db/repositories';
import { formatElapsed, formatTimeHM, formatYen } from './calculations';
import { InvestmentKeypad } from './InvestmentKeypad';
import { CounterTabPlaceholder } from '../counter/CounterTabPlaceholder';
import { HitHistoryTab } from '../counter/HitHistoryTab';
import { parseSessionCounterPayload } from '../counter/counterHelpers';

type ActiveTab = 'investment' | 'history' | 'counter';

interface ActiveSessionScreenProps {
  session: SessionRecord;
  onMinimize: () => void;
  onOpenFinish: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function ActiveSessionScreen({
  session,
  onMinimize,
  onOpenFinish,
  onNotify,
}: ActiveSessionScreenProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('investment');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showReplayNote, setShowReplayNote] = useState(false);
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
        // 権限やバッテリー節約モード等で取得できない場合は無視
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
  }, [wakeLockEnabled, supportsWakeLock]);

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
  const hasHallInfo =
    Boolean(session.hallSnapshot.exchangeRateLabel) || Boolean(session.hallSnapshot.replayMemo);

  const handleAdjust = async (delta: number) => {
    await adjustSessionInvestment(session.id, delta);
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
              onClick={() => setShowReplayNote((v) => !v)}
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
        </div>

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

      {/* メイン領域 */}
      {activeTab === 'investment' ? (
        <>
          <div className="flex flex-1 flex-col justify-between overflow-y-auto px-4 py-5">
            {/* 中央：自分の総投資ディスプレイ */}
            <div className="my-auto py-4 text-center">
              <div className="text-[13px] font-medium text-pewter">
                自分の総投資（{formatTimeHM(session.startedAt)} 開始）
              </div>
              <div className="mt-2 font-num text-[62px] font-bold leading-none tracking-tight text-chalk">
                {formatYen(session.myInvestment)}
              </div>
              <div className="mt-3 text-[12px] text-pewter">
                {session.investmentLogs.length === 0
                  ? '下のボタンで投資額を加算（自動保存）'
                  : `打刻 ${session.investmentLogs.length}回`}
              </div>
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
            onAdjust={handleAdjust}
            onFinish={onOpenFinish}
          />
        </>
      ) : activeTab === 'history' ? (
        <HitHistoryTab session={session} onNotify={onNotify} />
      ) : (
        <CounterTabPlaceholder session={session} onNotify={onNotify} />
      )}
    </div>
  );
}
