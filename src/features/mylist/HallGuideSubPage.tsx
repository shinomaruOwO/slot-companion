import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarDays, Coins, Flame, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { AmountText } from '../../components/AmountText';
import { SubPageHeader } from '../../components/SubPageHeader';
import { db } from '../../db/database';
import { normalizeCompareKey } from '../../db/normalize';
import { addHallScheduledEvent, deleteHallScheduledEvent } from '../../db/repositories/halls';
import type { HallPreset } from '../../db/types';
import { formatYen, isLegacyGroupAdjustmentName } from '../session/calculations';
import {
  detectStrongMediaKind,
  formatSpecialDayRuleLabel,
  serializeSpecialDayRuleKey,
} from './hallEvents';
import { EventMediaQuickPicker } from './EventMediaQuickPicker';
import { HallFormSheet } from './HallFormSheet';
import { HallGuideCalendarSection } from './HallGuideCalendarSection';

interface HallGuideSubPageProps {
  hall: HallPreset;
  defaultDateKey?: string;
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

/**
 * 店舗攻略ノート（全画面 SubPage：特定日・傾向メモ・通算戦績・取材予定）
 */
export function HallGuideSubPage({
  hall,
  defaultDateKey,
  onBack,
  onNotify,
}: HallGuideSubPageProps) {
  const sessions = useLiveQuery(() => db.sessions.toArray(), []) ?? [];

  const [eventDateKey, setEventDateKey] = useState(
    () => defaultDateKey ?? new Date().toISOString().slice(0, 10)
  );
  const [eventTitle, setEventTitle] = useState('');
  const [addingEvent, setAddingEvent] = useState(false);
  const [editSheetOpen, setEditSheetOpen] = useState(false);

  const [syncedKey, setSyncedKey] = useState('');
  const currentKey = `${hall.id}:${defaultDateKey ?? ''}`;
  if (currentKey !== syncedKey) {
    setSyncedKey(currentKey);
    if (defaultDateKey) setEventDateKey(defaultDateKey);
    setEventTitle('');
  }

  const hallStats = useMemo(() => {
    const hallKey = normalizeCompareKey(hall.name);
    const matched = sessions.filter(
      (s) =>
        s.status === 'completed' &&
        !isLegacyGroupAdjustmentName(s) &&
        (s.hallId === hall.id || normalizeCompareKey(s.hallSnapshot.name) === hallKey)
    );
    const totalProfit = matched.reduce((sum, s) => sum + s.netProfit, 0);
    const wins = matched.filter((s) => s.netProfit > 0).length;
    const winRate = matched.length > 0 ? Math.round((wins / matched.length) * 100) : 0;

    const machineMap = new Map<string, { name: string; count: number; profit: number }>();
    for (const s of matched) {
      const mName = s.machineName.trim() || '未設定';
      const prev = machineMap.get(mName);
      if (prev) {
        prev.count += 1;
        prev.profit += s.netProfit;
      } else {
        machineMap.set(mName, { name: mName, count: 1, profit: s.netProfit });
      }
    }
    const topMachines = Array.from(machineMap.values())
      .sort((a, b) => b.count - a.count || b.profit - a.profit)
      .slice(0, 3);

    return {
      count: matched.length,
      totalProfit,
      winRate,
      topMachines,
    };
  }, [hall, sessions]);

  const rules = hall.specialDayRules ?? [];
  const events = [...(hall.scheduledEvents ?? [])].sort((a, b) =>
    b.dateKey.localeCompare(a.dateKey)
  );

  const handleAddEvent = async () => {
    if (!eventTitle.trim()) {
      onNotify('イベント・取材名を入力してください', 'error');
      return;
    }
    setAddingEvent(true);
    try {
      const created = await addHallScheduledEvent(hall.id, {
        dateKey: eventDateKey,
        title: eventTitle,
      });
      if (created) {
        setEventTitle('');
        onNotify(`「${created.title}」を予定に追加しました`);
      }
    } finally {
      setAddingEvent(false);
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    await deleteHallScheduledEvent(hall.id, eventId);
    onNotify('予定を削除しました');
  };

  return (
    <div className="fixed inset-0 z-[45] flex flex-col bg-obsidian">
      <div aria-hidden="true" className="safe-top shrink-0 bg-obsidian lg:hidden" />

      <SubPageHeader
        title={hall.name}
        subtitle="店舗攻略ノート・戦績"
        onBack={onBack}
        maxWidthClass="max-w-[860px]"
        rightSlot={
          <button
            type="button"
            onClick={() => setEditSheetOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-brass/50 bg-brass/12 px-3.5 text-[13px] font-semibold text-brass active:bg-brass/20"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>編集</span>
          </button>
        }
      />

      <div className="flex-1 overflow-y-auto px-4 py-4 pb-28 lg:px-6 lg:py-5 lg:pb-8">
        <div className="mx-auto w-full max-w-[860px] space-y-4">
          {/* 基本スペック・貯メダル・特定日バッジ */}
          <div className="flex flex-wrap items-center gap-1.5">
            {hall.exchangeRateLabel && (
              <span className="rounded-[5px] border border-hairline bg-panel px-2.5 py-1 text-[11.5px] font-semibold text-brass">
                {hall.exchangeRateLabel}
              </span>
            )}
            {(hall.storedMedals ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1 rounded-[5px] border border-jade/35 bg-jade/10 px-2.5 py-1 font-num text-[11.5px] font-semibold text-jade">
                <Coins className="h-3.5 w-3.5" />
                貯 {(hall.storedMedals ?? 0).toLocaleString('ja-JP')}枚
              </span>
            )}
            {rules.map((rule) => (
              <span
                key={serializeSpecialDayRuleKey(rule)}
                className="inline-flex items-center gap-1 rounded-[5px] border border-brass/35 bg-brass/10 px-2.5 py-1 text-[11.5px] font-semibold text-brass"
              >
                <Sparkles className="h-3 w-3" />
                {formatSpecialDayRuleLabel(rule)}
              </span>
            ))}
          </div>

          {/* この店舗の熱い日カレンダー */}
          <HallGuideCalendarSection
            hall={hall}
            defaultDateKey={defaultDateKey}
            onNotify={onNotify}
          />

          {/* 傾向・強い取材メモ */}
          <section className="rounded-[18px] bg-panel p-4 shadow-[var(--ios-card-shadow)]">
            <div className="text-[12px] font-semibold text-brass">傾向・強い取材・狙い目</div>
            {hall.tendencyMemo?.trim() ? (
              <p className="mt-1.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-chalk">
                {hall.tendencyMemo}
              </p>
            ) : (
              <p className="mt-1.5 text-[12.5px] text-pewter/75">
                まだ傾向メモはありません。「編集」から強い取材名や狙い目機種を残せます。
              </p>
            )}
            {hall.replayMemo.trim() && (
              <div className="mt-3 border-t border-hairline/70 pt-2.5 text-[12.5px] text-pewter">
                <span className="font-semibold text-chalk/80">再プレイ・メモ: </span>
                {hall.replayMemo}
              </div>
            )}
          </section>

          {/* この店舗の過去戦績 */}
          <section className="rounded-[18px] bg-panel p-4 shadow-[var(--ios-card-shadow)]">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-pewter">この店舗の通算戦績</span>
              <span className="font-num text-[11.5px] text-pewter">
                {hallStats.count}台 / 勝率 {hallStats.winRate}%
              </span>
            </div>
            <div className="mt-1">
              <AmountText amount={hallStats.totalProfit} className="text-[24px] font-bold" />
            </div>
            {hallStats.topMachines.length > 0 && (
              <div className="mt-3 space-y-1.5 border-t border-hairline/70 pt-2.5">
                <div className="text-[11px] font-medium text-pewter">よく打つ機種 TOP3</div>
                {hallStats.topMachines.map((m) => (
                  <div
                    key={m.name}
                    className="flex items-center justify-between gap-2 text-[12.5px]"
                  >
                    <span className="min-w-0 flex-1 truncate text-chalk">
                      {m.name} <span className="font-num text-pewter">({m.count}回)</span>
                    </span>
                    <span
                      className={`shrink-0 font-num font-semibold ${
                        m.profit > 0
                          ? 'text-jade'
                          : m.profit < 0
                            ? 'text-crimson'
                            : 'text-pewter'
                      }`}
                    >
                      {formatYen(m.profit, { showSign: true })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 単発イベント・取材予定 */}
          <section className="space-y-3 rounded-[18px] bg-panel p-4 shadow-[var(--ios-card-shadow)]">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-chalk">
              <CalendarDays className="h-4 w-4 text-brass" />
              <span>取材・単発イベント予定</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                value={eventDateKey}
                onChange={(e) => setEventDateKey(e.target.value)}
                className="h-10 rounded-[8px] border border-hairline bg-obsidian px-2.5 font-num text-[13px] text-chalk focus:border-brass focus:outline-none"
              />
              <input
                type="text"
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder="例：DMM取材"
                className="h-10 min-w-[120px] flex-1 rounded-[8px] border border-hairline bg-obsidian px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
              <button
                type="button"
                disabled={addingEvent}
                onClick={() => void handleAddEvent()}
                className="inline-flex h-10 shrink-0 items-center gap-1 rounded-[10px] bg-brass px-3.5 text-[13px] font-bold text-on-brass active:bg-brass-pressed disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>追加</span>
              </button>
            </div>

            <EventMediaQuickPicker value={eventTitle} onChange={setEventTitle} />

            {events.length > 0 ? (
              <ul className="divide-y divide-hairline overflow-hidden rounded-[12px] border border-hairline bg-obsidian">
                {events.map((ev) => {
                  const mediaKind = detectStrongMediaKind(ev.title);
                  return (
                    <li
                      key={ev.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 text-[12.5px]"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="shrink-0 font-num text-[11.5px] font-semibold text-brass">
                          {ev.dateKey}
                        </span>
                        {mediaKind ? (
                          <span
                            className={`inline-flex min-w-0 items-center gap-1 rounded-[5px] border px-2 py-0.5 text-[11px] font-bold ${
                              mediaKind === 'slopachi'
                                ? 'border-crimson/45 bg-crimson/15 text-crimson'
                                : 'border-brass/60 bg-brass/20 text-brass'
                            }`}
                          >
                            {mediaKind === 'slopachi' ? (
                              <Flame className="h-3 w-3 shrink-0" />
                            ) : (
                              <Sparkles className="h-3 w-3 shrink-0" />
                            )}
                            <span className="truncate">{ev.title}</span>
                          </span>
                        ) : (
                          <span className="min-w-0 truncate text-chalk">{ev.title}</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteEvent(ev.id)}
                        aria-label={`「${ev.title}」を削除`}
                        className="hit-44 inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] border border-crimson/35 bg-crimson/10 px-2.5 text-[12px] font-semibold text-crimson active:bg-crimson/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>削除</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-[12px] text-pewter/70">
                登録済みの取材予定はありません。日付と取材名を入れて追加できます。
              </p>
            )}
          </section>
        </div>
      </div>

      <HallFormSheet
        open={editSheetOpen}
        editingHall={hall}
        onClose={() => setEditSheetOpen(false)}
        onNotify={onNotify}
      />
    </div>
  );
}
