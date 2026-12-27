import { useState } from 'react';
import { CalendarDays, Coins, Flame, Pencil, Play, Plus, Sparkles, Trash2 } from 'lucide-react';
import { SubPageHeader } from '../../components/SubPageHeader';
import { useEdgeSwipeBack } from '../../hooks/useEdgeSwipeBack';
import { addHallScheduledEvent, deleteHallScheduledEvent } from '../../db/repositories/halls';
import type { HallPreset } from '../../db/types';
import {
  detectStrongMediaKind,
  formatSpecialDayRuleLabel,
  serializeSpecialDayRuleKey,
} from './hallEvents';
import { HallFormSheet } from './HallFormSheet';
import { HallGuideCalendarSection } from './HallGuideCalendarSection';

interface HallGuideSubPageProps {
  hall: HallPreset;
  defaultDateKey?: string;
  onBack: () => void;
  onStartSessionAtHall?: (hallId: string) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

/**
 * 店舗ごとの特定日・取材カレンダー＆手動イベント登録（全画面 SubPage）
 */
export function HallGuideSubPage({
  hall,
  defaultDateKey,
  onBack,
  onStartSessionAtHall,
  onNotify,
}: HallGuideSubPageProps) {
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

  const edgeBack = useEdgeSwipeBack({
    enabled: !editSheetOpen,
    onBack,
  });

  return (
    <div
      {...edgeBack.handlers}
      style={{
        transform: edgeBack.dragOffset > 0 ? `translateX(${edgeBack.dragOffset}px)` : undefined,
        transition: edgeBack.isSwiping ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className="fixed inset-0 z-[45] flex flex-col bg-obsidian"
    >
      <div aria-hidden="true" className="safe-top shrink-0 bg-obsidian lg:hidden" />

      <SubPageHeader
        title={hall.name}
        subtitle={
          hall.prefecture || hall.area
            ? `${[hall.prefecture, hall.area].filter(Boolean).join(' ')}・特定日・取材カレンダー`
            : '特定日・取材カレンダー'
        }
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
          {/* 基本スペック・貯メダル・特定日バッジ（交換率・貯メダルはタップで即編集） */}
          <div className="flex flex-wrap items-center gap-1.5">
            {hall.exchangeRateLabel && (
              <button
                type="button"
                onClick={() => setEditSheetOpen(true)}
                aria-label="交換率・店舗情報を編集"
                className="hit-44 inline-flex h-9 items-center gap-1 rounded-[7px] border border-hairline bg-panel px-2.5 text-[12px] font-semibold text-brass active:bg-panel-raised"
              >
                <span>{hall.exchangeRateLabel}</span>
                <Pencil className="h-3 w-3 opacity-70" />
              </button>
            )}
            {(hall.storedMedals ?? 0) > 0 && (
              <button
                type="button"
                onClick={() => setEditSheetOpen(true)}
                aria-label="貯メダル残高を編集"
                className="hit-44 inline-flex h-9 items-center gap-1 rounded-[7px] border border-jade/35 bg-jade/10 px-2.5 font-num text-[12px] font-semibold text-jade active:bg-jade/20"
              >
                <Coins className="h-3.5 w-3.5" />
                <span>貯 {(hall.storedMedals ?? 0).toLocaleString('ja-JP')}枚</span>
              </button>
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

          {onStartSessionAtHall && (
            <button
              type="button"
              onClick={() => onStartSessionAtHall(hall.id)}
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-[10px] bg-brass/14 text-[13px] font-bold text-brass active:bg-brass/22"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>この店舗で実戦を開始</span>
            </button>
          )}

          {hall.replayMemo.trim() && (
            <div className="rounded-[14px] bg-panel px-4 py-3 text-[12.5px] text-pewter shadow-[var(--ios-card-shadow)]">
              <span className="font-semibold text-chalk/85">再プレイ・メモ：</span>
              <span className="whitespace-pre-wrap text-chalk">{hall.replayMemo}</span>
            </div>
          )}

          {/* この店舗の特定日・取材カレンダー */}
          <HallGuideCalendarSection
            hall={hall}
            defaultDateKey={defaultDateKey}
            onNotify={onNotify}
          />

          {/* 単発イベント・取材予定（手動追加） */}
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
