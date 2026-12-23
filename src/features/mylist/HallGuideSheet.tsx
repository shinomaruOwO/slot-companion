import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CalendarDays,
  Coins,
  Flame,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AmountText } from '../../components/AmountText';
import { BottomSheet } from '../../components/BottomSheet';
import { CompactSelect } from '../../components/CompactSelect';
import { db } from '../../db/database';
import { normalizeCompareKey } from '../../db/normalize';
import {
  addHallScheduledEvent,
  createHallPreset,
  deleteHallScheduledEvent,
} from '../../db/repositories/halls';
import type { HallPreset } from '../../db/types';
import { formatYen, isLegacyGroupAdjustmentName } from '../session/calculations';
import {
  detectStrongMediaKind,
  formatSpecialDayRuleLabel,
  serializeSpecialDayRuleKey,
  STRONG_MEDIA_PRESETS,
  togglePerformerInEventTitle,
} from './hallEvents';
import { HallFormSheet } from './HallFormSheet';

function EventMediaQuickPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (nextTitle: string) => void;
}) {
  const detected = detectStrongMediaKind(value);
  const orderedPresets = detected
    ? [...STRONG_MEDIA_PRESETS].sort((a, b) =>
        a.id === detected ? -1 : b.id === detected ? 1 : 0
      )
    : STRONG_MEDIA_PRESETS;

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        {STRONG_MEDIA_PRESETS.map((preset) => {
          const active = detected === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChange(preset.label)}
              className={`inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[11px] font-bold transition-colors ${
                preset.id === 'slopachi'
                  ? active
                    ? 'border-crimson bg-crimson/20 text-crimson'
                    : 'border-crimson/40 bg-crimson/10 text-crimson active:bg-crimson/20'
                  : active
                    ? 'border-brass bg-brass/25 text-brass'
                    : 'border-brass/45 bg-brass/12 text-brass active:bg-brass/20'
              }`}
            >
              {preset.id === 'slopachi' ? (
                <Flame className="h-3 w-3 shrink-0" />
              ) : (
                <Sparkles className="h-3 w-3 shrink-0" />
              )}
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {orderedPresets.map((preset) =>
          preset.performers.map((performer) => {
            const active = detected === preset.id && value.includes(performer);
            return (
              <button
                key={`${preset.id}-${performer}`}
                type="button"
                onClick={() =>
                  onChange(togglePerformerInEventTitle(value, preset.label, performer))
                }
                className={`h-6 rounded-[5px] border px-2 text-[10.5px] font-medium transition-colors ${
                  active
                    ? preset.id === 'slopachi'
                      ? 'border-crimson/60 bg-crimson/18 text-crimson'
                      : 'border-brass/60 bg-brass/20 text-brass'
                    : 'border-hairline bg-panel text-pewter active:border-brass active:text-chalk'
                }`}
              >
                {performer}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export {
  collectHallEventsForDate,
  collectHallEventsForMonth,
  type DayHallHighlight,
} from './hallEvents';

interface HallGuideSheetProps {
  open: boolean;
  hall: HallPreset | null;
  defaultDateKey?: string;
  onClose: () => void;
  onEditHall?: (hall: HallPreset) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

/**
 * 店舗攻略ノート（特定日・傾向メモ・過去戦績・取材予定）
 */
export function HallGuideSheet({
  open,
  hall,
  defaultDateKey,
  onClose,
  onEditHall,
  onNotify,
}: HallGuideSheetProps) {
  const sessions = useLiveQuery(() => db.sessions.toArray(), []) ?? [];

  const [eventDateKey, setEventDateKey] = useState(
    () => defaultDateKey ?? new Date().toISOString().slice(0, 10)
  );
  const [eventTitle, setEventTitle] = useState('');
  const [addingEvent, setAddingEvent] = useState(false);
  const [inlineEditOpen, setInlineEditOpen] = useState(false);

  const [syncedKey, setSyncedKey] = useState('');
  const currentKey = open && hall ? `${hall.id}:${defaultDateKey ?? ''}` : '';
  if (open && hall && currentKey !== syncedKey) {
    setSyncedKey(currentKey);
    if (defaultDateKey) setEventDateKey(defaultDateKey);
    setEventTitle('');
  }

  const hallStats = useMemo(() => {
    if (!hall) return null;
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

  if (!hall) return null;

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
    <>
    <BottomSheet
      open={open}
      onClose={onClose}
      title={hall.name}
      subtitle="店舗攻略ノート・戦績"
      footer={
        <button
          type="button"
          onClick={() => {
            if (onEditHall) {
              onClose();
              onEditHall(hall);
            } else {
              setInlineEditOpen(true);
            }
          }}
          className="flex h-11 w-full items-center justify-center gap-1.5 rounded-[8px] border border-brass/50 bg-brass/12 text-[14px] font-bold text-brass active:bg-brass/20"
        >
          <Pencil className="h-4 w-4" />
          <span>店舗情報・特定日・傾向を編集</span>
        </button>
      }
    >
      <div className="space-y-4">
        {/* 基本スペック・貯メダル */}
        <div className="flex flex-wrap items-center gap-1.5">
          {hall.exchangeRateLabel && (
            <span className="rounded-[5px] border border-hairline bg-obsidian px-2 py-1 text-[11.5px] font-semibold text-brass">
              {hall.exchangeRateLabel}
            </span>
          )}
          {(hall.storedMedals ?? 0) > 0 && (
            <span className="inline-flex items-center gap-1 rounded-[5px] border border-jade/35 bg-jade/10 px-2 py-1 font-num text-[11.5px] font-semibold text-jade">
              <Coins className="h-3.5 w-3.5" />
              貯 {(hall.storedMedals ?? 0).toLocaleString('ja-JP')}枚
            </span>
          )}
          {rules.map((rule) => (
            <span
              key={serializeSpecialDayRuleKey(rule)}
              className="inline-flex items-center gap-1 rounded-[5px] border border-brass/35 bg-brass/10 px-2 py-1 text-[11.5px] font-semibold text-brass"
            >
              <Sparkles className="h-3 w-3" />
              {formatSpecialDayRuleLabel(rule)}
            </span>
          ))}
        </div>

        {/* 傾向・強い取材メモ */}
        <section className="rounded-[9px] border border-hairline bg-obsidian p-3">
          <div className="text-[11.5px] font-semibold text-brass">傾向・強い取材・狙い目</div>
          {hall.tendencyMemo?.trim() ? (
            <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-chalk">
              {hall.tendencyMemo}
            </p>
          ) : (
            <p className="mt-1.5 text-[12px] text-pewter/75">
              まだ傾向メモはありません。「編集」から強い取材名や狙い目機種を残せます。
            </p>
          )}
          {hall.replayMemo.trim() && (
            <div className="mt-2.5 border-t border-hairline/70 pt-2 text-[12px] text-pewter">
              <span className="font-semibold text-chalk/80">再プレイ・メモ: </span>
              {hall.replayMemo}
            </div>
          )}
        </section>

        {/* この店舗の過去戦績 */}
        {hallStats && (
          <section className="rounded-[9px] border border-hairline bg-obsidian p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] font-semibold text-pewter">この店舗の通算戦績</span>
              <span className="font-num text-[11px] text-pewter">
                {hallStats.count}台 / 勝率 {hallStats.winRate}%
              </span>
            </div>
            <div className="mt-1">
              <AmountText amount={hallStats.totalProfit} className="text-[22px] font-bold" />
            </div>
            {hallStats.topMachines.length > 0 && (
              <div className="mt-2.5 space-y-1 border-t border-hairline/70 pt-2">
                <div className="text-[10.5px] text-pewter">よく打つ機種 TOP3</div>
                {hallStats.topMachines.map((m) => (
                  <div
                    key={m.name}
                    className="flex items-center justify-between gap-2 text-[12px]"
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
        )}

        {/* 単発イベント・取材予定 */}
        <section className="space-y-2.5 rounded-[9px] border border-hairline bg-obsidian p-3">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-chalk">
            <CalendarDays className="h-3.5 w-3.5 text-brass" />
            <span>取材・単発イベント予定</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="date"
              value={eventDateKey}
              onChange={(e) => setEventDateKey(e.target.value)}
              className="h-9 rounded-[6px] border border-hairline bg-panel px-2 font-num text-[12.5px] text-chalk focus:border-brass focus:outline-none"
            />
            <input
              type="text"
              value={eventTitle}
              onChange={(e) => setEventTitle(e.target.value)}
              placeholder="例：DMM取材"
              className="h-9 min-w-[120px] flex-1 rounded-[6px] border border-hairline bg-panel px-2.5 text-[13px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
            />
            <button
              type="button"
              disabled={addingEvent}
              onClick={() => void handleAddEvent()}
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[6px] bg-brass px-3 text-[12px] font-bold text-on-brass active:bg-brass-pressed disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>追加</span>
            </button>
          </div>

          <EventMediaQuickPicker value={eventTitle} onChange={setEventTitle} />

          {events.length > 0 ? (
            <ul className="divide-y divide-hairline overflow-hidden rounded-[7px] border border-hairline bg-panel">
              {events.map((ev) => {
                const mediaKind = detectStrongMediaKind(ev.title);
                return (
                  <li
                    key={ev.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 text-[12px]"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="shrink-0 font-num text-[11px] font-semibold text-brass">
                        {ev.dateKey}
                      </span>
                      {mediaKind ? (
                        <span
                          className={`inline-flex min-w-0 items-center gap-1 rounded-[5px] border px-1.5 py-0.5 text-[11px] font-bold ${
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
                      aria-label="予定を削除"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] text-pewter hover:text-crimson"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-[11.5px] text-pewter/70">
              登録済みの取材予定はありません。日付と取材名を入れて追加できます。
            </p>
          )}
        </section>
      </div>
    </BottomSheet>
    {!onEditHall && (
      <HallFormSheet
        open={inlineEditOpen}
        editingHall={hall}
        onClose={() => setInlineEditOpen(false)}
        onNotify={onNotify}
      />
    )}
    </>
  );
}

const CREATE_HALL_OPTION_VALUE = '__create_hall__';

interface DayEventAddSheetProps {
  open: boolean;
  dateKey: string;
  halls: HallPreset[];
  initialTitle?: string;
  initialHallName?: string;
  onClose: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

/**
 * カレンダーの日付から直接「店舗＋取材・イベント予定」を登録するシート
 */
export function DayEventAddSheet({
  open,
  dateKey,
  halls,
  initialTitle,
  initialHallName,
  onClose,
  onNotify,
}: DayEventAddSheetProps) {
  const [hallId, setHallId] = useState<string>(() => halls[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);

  const trimmedInitialHallName = initialHallName?.trim() ?? '';
  const matchedInitialHall = trimmedInitialHallName
    ? halls.find((h) => normalizeCompareKey(h.name) === normalizeCompareKey(trimmedInitialHallName))
    : undefined;
  const offerCreateHall = Boolean(trimmedInitialHallName && !matchedInitialHall);

  const [syncedKey, setSyncedKey] = useState('');
  const currentKey = open
    ? `${dateKey}|${initialTitle ?? ''}|${trimmedInitialHallName}|${halls[0]?.id ?? ''}`
    : '';
  if (open && currentKey !== syncedKey) {
    setSyncedKey(currentKey);
    if (matchedInitialHall) {
      setHallId(matchedInitialHall.id);
    } else if (offerCreateHall) {
      setHallId(CREATE_HALL_OPTION_VALUE);
    } else if (!hallId || !halls.some((h) => h.id === hallId)) {
      setHallId(halls[0]?.id ?? '');
    }
    setTitle(initialTitle ?? '');
  }

  const selectOptions = [
    ...(offerCreateHall
      ? [
          {
            value: CREATE_HALL_OPTION_VALUE,
            label: `＋「${trimmedInitialHallName}」を店舗登録して追加`,
          },
        ]
      : []),
    ...halls.map((h) => ({ value: h.id, label: h.name })),
  ];

  const handleSave = async () => {
    if (!hallId) {
      onNotify('店舗を選択してください', 'error');
      return;
    }
    if (!title.trim()) {
      onNotify('イベント・取材名を入力してください', 'error');
      return;
    }
    setSaving(true);
    try {
      let targetHallId = hallId;
      if (hallId === CREATE_HALL_OPTION_VALUE && trimmedInitialHallName) {
        const createdHall = await createHallPreset({
          name: trimmedInitialHallName,
          exchangeRateType: 'none',
          replayMemo: '',
        });
        targetHallId = createdHall.id;
      }
      const created = await addHallScheduledEvent(targetHallId, {
        dateKey,
        title,
      });
      if (created) {
        onNotify(`「${created.title}」を登録しました`);
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="取材・イベント予定を登録"
      subtitle={dateKey}
      footer={
        <button
          type="button"
          disabled={saving || (halls.length === 0 && !offerCreateHall)}
          onClick={() => void handleSave()}
          className="h-11 w-full rounded-[8px] bg-brass text-[14px] font-bold text-on-brass active:bg-brass-pressed disabled:opacity-50"
        >
          {saving ? '保存中…' : '予定を登録'}
        </button>
      }
    >
      <div className="space-y-4">
        {halls.length === 0 && !offerCreateHall ? (
          <p className="text-[13px] text-pewter">
            先に「マイリスト」から店舗を登録すると、取材・イベント予定を紐づけられます。
          </p>
        ) : (
          <>
            <div>
              <label className="mb-1.5 block text-[12.5px] font-medium text-pewter">店舗</label>
              <CompactSelect
                ariaLabel="店舗を選択"
                value={hallId}
                onChange={setHallId}
                options={selectOptions}
                className="h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-chalk"
                textClassName="text-[14px] font-medium"
              />
            </div>

            <div>
              <label htmlFor="day-event-title" className="mb-1.5 block text-[12.5px] font-medium text-pewter">
                取材・イベント名
              </label>
              <input
                id="day-event-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例：DMMぱちタウン取材、スロパチ取材"
                className="h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[15px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
              <div className="mt-2">
                <EventMediaQuickPicker value={title} onChange={setTitle} />
              </div>
            </div>
          </>
        )}
      </div>
    </BottomSheet>
  );
}
