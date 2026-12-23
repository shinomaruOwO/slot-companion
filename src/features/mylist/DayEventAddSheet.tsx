import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { BottomSheet } from '../../components/BottomSheet';
import {
  addScheduledEventForHallName,
  deleteHallScheduledEventWithCleanup,
} from '../../db/repositories/halls';
import type { HallPreset } from '../../db/types';
import { collectHallEventsForDate } from './hallEvents';
import { EventMediaQuickPicker } from './EventMediaQuickPicker';

function getLocalTodayDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function shiftDateKey(baseDateKey: string, deltaDays: number): string {
  const [y = 2026, m = 1, d = 1] = baseDateKey.split('-').map(Number);
  const next = new Date(y || 2026, (m || 1) - 1, (d || 1) + deltaDays);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(
    next.getDate()
  ).padStart(2, '0')}`;
}

function formatShortDateLabel(dateKey: string): string {
  const [, m = '', d = ''] = dateKey.split('-');
  return `${Number(m)}/${Number(d)}`;
}

interface DayEventAddSheetProps {
  open: boolean;
  dateKey: string;
  todayDateKey?: string;
  halls: HallPreset[];
  onDeleteScheduledEvent?: (
    hallId: string,
    eventId: string,
    title: string
  ) => Promise<void> | void;
  onClose: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

/**
 * カレンダーの日付から直接「日付・店舗・取材予定」を登録・確認・削除するシート
 */
export function DayEventAddSheet({
  open,
  dateKey,
  todayDateKey,
  halls,
  onDeleteScheduledEvent,
  onClose,
  onNotify,
}: DayEventAddSheetProps) {
  const effectiveToday = todayDateKey ?? getLocalTodayDateKey();
  const tomorrowDateKey = shiftDateKey(effectiveToday, 1);

  const [eventDateKey, setEventDateKey] = useState(dateKey);
  const [hallMode, setHallMode] = useState<'select' | 'custom'>(() =>
    halls.length > 0 ? 'select' : 'custom'
  );
  const [hallId, setHallId] = useState<string>(() => halls[0]?.id ?? '');
  const [customHallName, setCustomHallName] = useState('');
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);

  const [syncedKey, setSyncedKey] = useState('');
  const currentKey = open ? `${dateKey}|${halls.length > 0 ? 'has' : 'none'}` : '';
  if (open && currentKey !== syncedKey) {
    setSyncedKey(currentKey);
    setEventDateKey(dateKey);
    setHallMode(halls.length > 0 ? 'select' : 'custom');
    if (halls.length > 0 && (!hallId || !halls.some((h) => h.id === hallId))) {
      setHallId(halls[0]?.id ?? '');
    }
    setCustomHallName('');
    setTitle('');
  }

  const existingEventsForDay = useMemo(() => {
    if (!eventDateKey) return [];
    const highlights = collectHallEventsForDate(eventDateKey, halls);
    const list: Array<{ hallId: string; hallName: string; id: string; title: string }> = [];
    for (const h of highlights) {
      for (const ev of h.scheduledEvents) {
        list.push({ hallId: h.hallId, hallName: h.hallName, id: ev.id, title: ev.title });
      }
    }
    return list;
  }, [eventDateKey, halls]);

  const handleSave = async () => {
    if (!eventDateKey) {
      onNotify('日付を選択してください', 'error');
      return;
    }
    if (hallMode === 'select' && !hallId) {
      onNotify('店舗を選択してください', 'error');
      return;
    }
    if (hallMode === 'custom' && !customHallName.trim()) {
      onNotify('店舗名を入力してください', 'error');
      return;
    }
    if (!title.trim()) {
      onNotify('イベント・取材名を入力してください', 'error');
      return;
    }

    setSaving(true);
    try {
      const res =
        hallMode === 'select'
          ? await addScheduledEventForHallName({
              hallId,
              dateKey: eventDateKey,
              title,
            })
          : await addScheduledEventForHallName({
              hallName: customHallName,
              dateKey: eventDateKey,
              title,
            });
      if (res) {
        onNotify(`${formatShortDateLabel(eventDateKey)}「${res.event.title}」を登録しました`);
        onClose();
      } else {
        onNotify('予定の登録に失敗しました', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExisting = async (item: {
    hallId: string;
    id: string;
    title: string;
  }) => {
    if (onDeleteScheduledEvent) {
      await onDeleteScheduledEvent(item.hallId, item.id, item.title);
      return;
    }
    const res = await deleteHallScheduledEventWithCleanup(item.hallId, item.id);
    if (res.deleted) {
      onNotify(`「${item.title}」を削除しました`);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="取材・イベント予定を登録"
      subtitle="日付・店舗・予定を選んで保存"
      footer={
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="h-11 w-full rounded-[10px] bg-brass text-[14px] font-bold text-on-brass active:bg-brass-pressed disabled:opacity-50"
        >
          {saving ? '保存中…' : '予定を登録'}
        </button>
      }
    >
      <div className="space-y-4">
        {/* 1. 日付選択 */}
        <div>
          <label
            htmlFor="day-event-date"
            className="mb-1.5 block text-[12.5px] font-medium text-pewter"
          >
            日付
          </label>
          <div className="flex items-center gap-2">
            <input
              id="day-event-date"
              type="date"
              value={eventDateKey}
              onChange={(e) => setEventDateKey(e.target.value)}
              className="h-11 min-w-0 flex-1 rounded-[8px] border border-hairline bg-obsidian px-3 font-num text-[14px] text-chalk focus:border-brass focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setEventDateKey(effectiveToday)}
              className={`h-11 shrink-0 rounded-[8px] border px-3 text-[12.5px] font-semibold transition-colors ${
                eventDateKey === effectiveToday
                  ? 'border-brass bg-brass/18 text-brass'
                  : 'border-hairline bg-obsidian text-pewter active:text-chalk'
              }`}
            >
              今日
            </button>
            <button
              type="button"
              onClick={() => setEventDateKey(tomorrowDateKey)}
              className={`h-11 shrink-0 rounded-[8px] border px-3 text-[12.5px] font-semibold transition-colors ${
                eventDateKey === tomorrowDateKey
                  ? 'border-brass bg-brass/18 text-brass'
                  : 'border-hairline bg-obsidian text-pewter active:text-chalk'
              }`}
            >
              明日
            </button>
          </div>
        </div>

        {/* 2. 店舗選択・新規入力 */}
        <div>
          <span className="mb-1.5 block text-[12.5px] font-medium text-pewter">店舗</span>
          {halls.length > 0 && (
            <div className="mb-2 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
              {halls.map((h) => {
                const active = hallMode === 'select' && hallId === h.id;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      setHallMode('select');
                      setHallId(h.id);
                    }}
                    className={`inline-flex h-9 max-w-full items-center rounded-[8px] border px-3 text-[12.5px] font-semibold transition-colors ${
                      active
                        ? 'border-brass bg-brass/18 text-brass'
                        : 'border-hairline bg-obsidian text-chalk active:border-brass/60'
                    }`}
                  >
                    <span className="truncate">{h.name}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setHallMode('custom')}
                className={`inline-flex h-9 items-center gap-1 rounded-[8px] border px-3 text-[12.5px] font-semibold transition-colors ${
                  hallMode === 'custom'
                    ? 'border-brass bg-brass/18 text-brass'
                    : 'border-dashed border-hairline bg-obsidian text-pewter active:text-chalk'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>別の店舗を入力</span>
              </button>
            </div>
          )}

          {hallMode === 'custom' && (
            <input
              id="day-event-hall-name"
              type="text"
              value={customHallName}
              onChange={(e) => setCustomHallName(e.target.value)}
              placeholder="例：マルハン〇〇店"
              aria-label="店舗名を入力"
              className="h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[15px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
            />
          )}
        </div>

        {/* 3. 取材・イベント名 */}
        <div>
          <label
            htmlFor="day-event-title"
            className="mb-1.5 block text-[12.5px] font-medium text-pewter"
          >
            取材・イベント名
          </label>
          <input
            id="day-event-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="例：スロパチ取材、セブンズTV来店"
            className="h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[15px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
          />
          <div className="mt-2">
            <EventMediaQuickPicker value={title} onChange={setTitle} />
          </div>
        </div>

        {/* 4. 選択日の登録済み予定 */}
        {existingEventsForDay.length > 0 && (
          <div className="space-y-1.5 border-t border-hairline pt-3">
            <div className="text-[11.5px] font-semibold text-pewter">
              {formatShortDateLabel(eventDateKey)} の登録済み予定（{existingEventsForDay.length}件）
            </div>
            <ul className="divide-y divide-hairline overflow-hidden rounded-[8px] border border-hairline bg-obsidian">
              {existingEventsForDay.map((ev) => (
                <li
                  key={`${ev.hallId}-${ev.id}`}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-chalk">{ev.title}</div>
                    <div className="truncate text-[11px] text-pewter">{ev.hallName}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteExisting(ev)}
                    aria-label={`「${ev.title}」を削除`}
                    className="hit-44 inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] border border-crimson/35 bg-crimson/10 px-2.5 text-[12px] font-semibold text-crimson active:bg-crimson/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>削除</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
