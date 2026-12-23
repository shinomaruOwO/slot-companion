import { useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronRight,
  Coins,
  ExternalLink,
  Flame,
  Plus,
  Settings2,
  Sparkles,
  Store,
} from 'lucide-react';
import { AmountText } from '../../components/AmountText';
import { CompactSelect } from '../../components/CompactSelect';
import { sanitizeExternalHttpUrl } from '../../db/normalize';
import {
  buildEventMediaUrl,
  DEFAULT_EVENT_MEDIA_URLS,
  getEventMediaCustomUrls,
  getMachineInfoOpenMode,
  setEventMediaCustomUrl,
  type EventMediaId,
} from '../../db/uiPrefs';
import type { HallPreset } from '../../db/types';
import { detectStrongMediaKind, type DayHallHighlight } from '../mylist/hallEvents';
import { formatMedals } from '../session/calculations';

interface HomeEventsViewProps {
  year: number;
  monthIndex: number;
  todayDateKey: string;
  isCurrentMonth: boolean;
  halls: HallPreset[];
  monthHighlights: Map<string, DayHallHighlight[]>;
  dailyTotals: Map<string, { profit: number; count: number }>;
  onSelectHall: (hallId: string) => void;
  onAddEventForDate: (dateKey?: string) => void;
  onJumpToDateCalendar: (dateKey: string) => void;
  onOpenMyList?: () => void;
}

type EventKindFilter = 'all' | 'scheduled' | 'special';

const WEEKDAYS_SHORT = ['日', '月', '火', '水', '木', '金', '土'] as const;

function parseLocalDate(dateKey: string): Date {
  const [y = 2026, m = 1, d = 1] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function formatDateHeading(dateKey: string): { label: string; weekdayIndex: number } {
  const dt = parseLocalDate(dateKey);
  const wd = dt.getDay();
  return {
    label: `${dt.getMonth() + 1}/${dt.getDate()}（${WEEKDAYS_SHORT[wd] ?? ''}）`,
    weekdayIndex: wd,
  };
}

function diffDaysFromToday(dateKey: string, todayDateKey: string): number {
  const target = parseLocalDate(dateKey);
  const today = parseLocalDate(todayDateKey);
  target.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function weekdayTextClass(weekdayIndex: number): string {
  if (weekdayIndex === 0) return 'text-crimson/90';
  if (weekdayIndex === 6) return 'text-saturday';
  return 'text-chalk';
}

const EVENT_MEDIA_ITEMS: readonly {
  id: EventMediaId;
  label: string;
  sub: string;
  cardClass: string;
  titleClass: string;
}[] = [
  {
    id: 'slopachi',
    label: 'スロパチステーション来店',
    sub: 'いそまる・よしき・じゃんじゃん等',
    cardClass: 'border-crimson/40 bg-crimson/10 active:bg-crimson/18',
    titleClass: 'text-crimson',
  },
  {
    id: 'sevens',
    label: 'セブンズTV来店',
    sub: 'ytr・ワロス・司芭扶・ティナ等',
    cardClass: 'border-brass/50 bg-brass/12 active:bg-brass/20',
    titleClass: 'text-brass',
  },
] as const;

export function HomeEventsView({
  year,
  monthIndex,
  todayDateKey,
  isCurrentMonth,
  halls,
  monthHighlights,
  dailyTotals,
  onSelectHall,
  onAddEventForDate,
  onJumpToDateCalendar,
  onOpenMyList,
}: HomeEventsViewProps) {
  const [kindFilter, setKindFilter] = useState<EventKindFilter>('all');
  const [upcomingOnly, setUpcomingOnly] = useState(true);
  const [selectedHallId, setSelectedHallId] = useState<string>('all');
  const [urlConfigOpen, setUrlConfigOpen] = useState(false);
  const [customUrls, setCustomUrls] = useState<Partial<Record<EventMediaId, string>>>(() =>
    getEventMediaCustomUrls()
  );
  const [urlDrafts, setUrlDrafts] = useState<Record<EventMediaId, string>>(() => {
    const saved = getEventMediaCustomUrls();
    return {
      slopachi: saved.slopachi ?? '',
      sevens: saved.sevens ?? '',
    };
  });
  const [urlError, setUrlError] = useState<string | null>(null);

  const openMode = getMachineInfoOpenMode();
  const linkTargetProps =
    openMode === 'chrome' ? {} : { target: '_blank' as const, rel: 'noopener noreferrer' };

  const handleSaveMediaUrl = (id: EventMediaId) => {
    const raw = urlDrafts[id].trim();
    if (raw && !sanitizeExternalHttpUrl(raw)) {
      setUrlError('http:// または https:// から始まるURLを入力してください');
      return;
    }
    setUrlError(null);
    setEventMediaCustomUrl(id, raw);
    setCustomUrls(getEventMediaCustomUrls());
    setUrlDrafts((prev) => ({ ...prev, [id]: raw }));
  };

  const hallById = useMemo(() => {
    const map = new Map<string, HallPreset>();
    for (const h of halls) map.set(h.id, h);
    return map;
  }, [halls]);

  const monthEntries = useMemo(() => {
    return Array.from(monthHighlights.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [monthHighlights]);

  const activeHallOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const [, list] of monthEntries) {
      for (const h of list) {
        if (!seen.has(h.hallId)) seen.set(h.hallId, h.hallName);
      }
    }
    return Array.from(seen.entries());
  }, [monthEntries]);

  const effectiveSelectedHallId =
    selectedHallId !== 'all' && activeHallOptions.some(([id]) => id === selectedHallId)
      ? selectedHallId
      : 'all';

  const summaryCounts = useMemo(() => {
    let scheduledTotal = 0;
    for (const [, list] of monthEntries) {
      for (const h of list) {
        scheduledTotal += h.scheduledEvents.length;
      }
    }
    return {
      dayCount: monthEntries.length,
      scheduledTotal,
    };
  }, [monthEntries]);

  const filteredEntries = useMemo(() => {
    const applyUpcoming = isCurrentMonth && upcomingOnly;
    const rows: Array<{ dateKey: string; items: DayHallHighlight[] }> = [];

    for (const [dateKey, list] of monthEntries) {
      if (applyUpcoming && dateKey < todayDateKey) continue;
      const items = list.filter((h) => {
        if (effectiveSelectedHallId !== 'all' && h.hallId !== effectiveSelectedHallId) return false;
        if (kindFilter === 'scheduled') return h.scheduledEvents.length > 0;
        if (kindFilter === 'special') return h.specialDayLabels.length > 0;
        return true;
      });
      if (items.length > 0) {
        rows.push({ dateKey, items });
      }
    }
    return rows;
  }, [monthEntries, isCurrentMonth, upcomingOnly, todayDateKey, effectiveSelectedHallId, kindFilter]);

  const hallSelectOptions = useMemo(
    () => [
      { value: 'all', label: `全店舗（${activeHallOptions.length}店）` },
      ...activeHallOptions.map(([hallId, hallName]) => ({ value: hallId, label: hallName })),
    ],
    [activeHallOptions]
  );

  const listHeading = isCurrentMonth ? '今月のイベント日' : `${monthIndex + 1}月のイベント日`;
  const hasPastEntriesHidden =
    isCurrentMonth && upcomingOnly && monthEntries.length > 0 && filteredEntries.length === 0;
  const fallbackAddDateKey = isCurrentMonth
    ? todayDateKey
    : `${year}-${String(monthIndex + 1).padStart(2, '0')}-01`;

  return (
    <div className="mx-auto w-full max-w-[1040px] space-y-3 px-3 pt-3 pb-4 lg:px-6 lg:py-4">
      {/* 上部見出し・サマリー・追加ボタン */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <h2 className="text-[15px] font-bold text-chalk">{listHeading}</h2>
            {summaryCounts.dayCount > 0 && (
              <span className="truncate font-num text-[12px] text-pewter">
                {summaryCounts.dayCount}日
                {summaryCounts.scheduledTotal > 0 ? ` · 取材${summaryCounts.scheduledTotal}件` : ''}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          disabled={halls.length === 0}
          onClick={() => onAddEventForDate(fallbackAddDateKey)}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[10px] bg-brass px-3.5 text-[13px] font-bold text-on-brass shadow-xs active:bg-brass-pressed disabled:opacity-45"
        >
          <Plus className="h-4 w-4" />
          <span>取材/予定</span>
        </button>
      </div>

      {/* 来店・取材チェック（1タップで公式スケジュールへ直通） */}
      <section className="space-y-2 rounded-[16px] border border-hairline bg-panel p-3 shadow-[var(--ios-card-shadow)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-chalk">
            <ExternalLink className="h-3.5 w-3.5 text-brass" />
            <span>来店・取材チェック</span>
          </div>
          <button
            type="button"
            aria-expanded={urlConfigOpen}
            onClick={() => {
              setUrlError(null);
              setUrlConfigOpen((v) => !v);
            }}
            className={`inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold transition-colors ${
              urlConfigOpen
                ? 'border-brass bg-brass/15 text-brass'
                : 'border-hairline bg-obsidian text-pewter active:text-chalk'
            }`}
          >
            <Settings2 className="h-3 w-3" />
            <span>{urlConfigOpen ? '閉じる' : 'URL設定'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {EVENT_MEDIA_ITEMS.map((item) => {
            const href = buildEventMediaUrl(item.id, openMode);
            const hasCustom = Boolean(customUrls[item.id]);
            return (
              <a
                key={item.id}
                href={href}
                {...linkTargetProps}
                className={`flex items-center justify-between gap-2 rounded-[10px] border px-3 py-2 transition-colors ${item.cardClass}`}
              >
                <div className="min-w-0">
                  <div className={`flex items-center gap-1 truncate text-[12.5px] font-bold ${item.titleClass}`}>
                    {item.id === 'slopachi' && <Flame className="h-3.5 w-3.5 shrink-0" />}
                    {item.id === 'sevens' && <Sparkles className="h-3.5 w-3.5 shrink-0" />}
                    <span className="truncate">{item.label}</span>
                  </div>
                  <div className="mt-0.5 truncate text-[10.5px] text-pewter">
                    {hasCustom ? '設定済みURLを開く' : item.sub}
                  </div>
                </div>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-pewter" />
              </a>
            );
          })}
        </div>

        {urlConfigOpen && (
          <div className="space-y-2 border-t border-hairline/70 pt-2.5">
            <p className="text-[11px] text-pewter">
              都道府県ページなど、よく見るURLを保存しておくと次から1タップで開けます（空欄で保存すると標準URLに戻ります）。
            </p>
            {EVENT_MEDIA_ITEMS.map((item) => (
              <div key={`cfg-${item.id}`} className="space-y-1">
                <label
                  htmlFor={`event-media-url-${item.id}`}
                  className="block text-[11px] font-semibold text-chalk"
                >
                  {item.label}
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id={`event-media-url-${item.id}`}
                    type="url"
                    value={urlDrafts[item.id]}
                    onChange={(e) => {
                      setUrlDrafts((prev) => ({ ...prev, [item.id]: e.target.value }));
                      if (urlError) setUrlError(null);
                    }}
                    placeholder={DEFAULT_EVENT_MEDIA_URLS[item.id]}
                    className="h-9 min-w-0 flex-1 rounded-[7px] border border-hairline bg-obsidian px-2.5 text-[12px] text-chalk placeholder:text-pewter/45 focus:border-brass focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveMediaUrl(item.id)}
                    className="h-9 shrink-0 rounded-[7px] bg-brass px-3 text-[11.5px] font-bold text-on-brass active:bg-brass-pressed"
                  >
                    保存
                  </button>
                </div>
              </div>
            ))}
            {urlError && <p className="text-[11px] font-medium text-crimson">{urlError}</p>}
          </div>
        )}
      </section>

      {/* 絞り込みバー（イベントが1件以上あるときのみ表示） */}
      {monthEntries.length > 0 && (
        <div className="space-y-2">
          <div className="ui-segment-track grid grid-cols-3">
            {(
              [
                ['all', 'すべて'],
                ['scheduled', '取材・予定'],
                ['special', '特定日'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setKindFilter(key)}
                className={`h-10 whitespace-nowrap px-2 text-[13px] font-semibold transition-colors ${
                  kindFilter === key ? 'bg-panel text-chalk' : 'text-pewter active:text-chalk'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {(activeHallOptions.length >= 2 || isCurrentMonth) && (
            <div className="flex items-center gap-2">
              {activeHallOptions.length >= 2 && (
                <CompactSelect
                  ariaLabel="店舗で絞り込み"
                  value={effectiveSelectedHallId}
                  onChange={setSelectedHallId}
                  options={hallSelectOptions}
                  className="h-10 min-w-0 flex-1 rounded-[10px] border border-hairline bg-panel px-3 text-chalk"
                  textClassName="text-[13px] font-semibold"
                />
              )}

              {isCurrentMonth && (
                <button
                  type="button"
                  aria-pressed={upcomingOnly}
                  onClick={() => setUpcomingOnly((v) => !v)}
                  className={`inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3.5 text-[12.5px] font-semibold transition-colors ${
                    activeHallOptions.length < 2 ? 'w-full' : ''
                  } ${
                    upcomingOnly
                      ? 'border-jade/50 bg-jade/14 text-jade'
                      : 'border-hairline bg-panel text-pewter active:text-chalk'
                  }`}
                >
                  {upcomingOnly && <Check className="h-3.5 w-3.5 shrink-0" />}
                  <span>今日以降のみ</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* タイムライン本体 / 空状態 */}
      {halls.length === 0 ? (
        <div className="flex flex-col items-center gap-2.5 rounded-[18px] bg-panel px-4 py-10 text-center shadow-[var(--ios-card-shadow)]">
          <Store className="h-8 w-8 text-brass/80" />
          <div className="text-[13.5px] font-semibold text-chalk">
            まだ店舗が登録されていません
          </div>
          <p className="max-w-[280px] text-[12px] leading-relaxed text-pewter">
            マイリストにマイホールを登録し、特定日（5の付く日・ゾロ目など）や取材予定を入れると、この画面に一覧表示されます。
          </p>
          {onOpenMyList && (
            <button
              type="button"
              onClick={onOpenMyList}
              className="mt-1 inline-flex h-9 items-center gap-1.5 rounded-full bg-brass px-4 text-[12px] font-semibold text-on-brass active:bg-brass-pressed"
            >
              <Store className="h-3.5 w-3.5" />
              <span>マイリストで店舗を登録</span>
            </button>
          )}
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="flex flex-col items-center gap-2.5 rounded-[18px] bg-panel px-4 py-8 text-center shadow-[var(--ios-card-shadow)]">
          <Sparkles className="h-7 w-7 text-brass/75" />
          <div className="text-[13px] font-semibold text-chalk">
            {hasPastEntriesHidden
              ? '今日以降のイベント日はまだありません'
              : monthEntries.length === 0
                ? 'この月の特定日・取材予定はありません'
                : '条件に一致する予定がありません'}
          </div>

          {hasPastEntriesHidden ? (
            <button
              type="button"
              onClick={() => setUpcomingOnly(false)}
              className="mt-1 inline-flex h-9 items-center gap-1 rounded-full border border-jade/45 bg-jade/12 px-4 text-[12px] font-semibold text-jade active:opacity-80"
            >
              今月の過去日も表示する
            </button>
          ) : monthEntries.length === 0 ? (
            <>
              <p className="max-w-[300px] text-[11.5px] leading-relaxed text-pewter">
                取材予定を追加するか、下の店舗をタップして特定日ルール（5の付く日・ゾロ目・曜日）を設定できます。
              </p>
              <button
                type="button"
                onClick={() => onAddEventForDate(fallbackAddDateKey)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brass/15 px-4 text-[12px] font-semibold text-brass active:bg-brass/25"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>取材・予定を追加する</span>
              </button>
              <div className="mt-1 flex max-w-full flex-wrap justify-center gap-1.5">
                {halls.slice(0, 6).map((hall) => (
                  <button
                    key={hall.id}
                    type="button"
                    onClick={() => onSelectHall(hall.id)}
                    className="inline-flex h-8 max-w-[180px] items-center gap-1 rounded-full border border-hairline bg-obsidian px-3 text-[11.5px] font-medium text-chalk active:border-brass"
                  >
                    <Store className="h-3 w-3 shrink-0 text-brass" />
                    <span className="truncate">{hall.name}</span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setKindFilter('all');
                setSelectedHallId('all');
                setUpcomingOnly(false);
              }}
              className="mt-1 inline-flex h-9 items-center rounded-full border border-hairline bg-obsidian px-4 text-[12px] font-semibold text-pewter active:text-chalk"
            >
              絞り込みをリセット
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
          {filteredEntries.map(({ dateKey, items }) => {
            const { label, weekdayIndex } = formatDateHeading(dateKey);
            const diffDays = diffDaysFromToday(dateKey, todayDateKey);
            const isToday = diffDays === 0;
            const isTomorrow = diffDays === 1;
            const isPast = diffDays < 0;
            const dayStat = dailyTotals.get(dateKey);

            return (
              <section
                key={dateKey}
                className={`overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)] ${
                  isToday ? 'ring-1 ring-brass/45' : ''
                }`}
              >
                {/* 日付ヘッダー帯 */}
                <div className="flex items-center justify-between gap-2 border-b border-hairline bg-panel-raised/30 px-3.5 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`shrink-0 whitespace-nowrap font-num text-[13.5px] font-bold ${weekdayTextClass(
                        weekdayIndex
                      )}`}
                    >
                      {label}
                    </span>

                    {isToday ? (
                      <span className="shrink-0 rounded-full bg-brass px-2 py-0.5 text-[10px] font-bold text-on-brass">
                        今日
                      </span>
                    ) : isTomorrow ? (
                      <span className="shrink-0 rounded-full bg-jade/18 px-2 py-0.5 text-[10px] font-bold text-jade">
                        明日
                      </span>
                    ) : diffDays > 1 ? (
                      <span className="shrink-0 font-num text-[11px] font-medium text-pewter">
                        あと{diffDays}日
                      </span>
                    ) : dayStat ? (
                      <button
                        type="button"
                        onClick={() => onJumpToDateCalendar(dateKey)}
                        className="inline-flex min-w-0 items-center gap-1 rounded-full bg-obsidian/70 px-2 py-0.5 text-[10.5px] font-semibold active:opacity-80"
                      >
                        <AmountText amount={dayStat.profit} className="font-num font-bold" />
                        <span className="shrink-0 text-pewter">実戦</span>
                      </button>
                    ) : (
                      <span className="shrink-0 text-[10.5px] text-pewter/75">終了</span>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {!isPast && dayStat && (
                      <button
                        type="button"
                        onClick={() => onJumpToDateCalendar(dateKey)}
                        className="inline-flex h-9 items-center gap-1 rounded-[8px] bg-obsidian/80 px-2.5 text-[12px] font-semibold text-chalk active:opacity-80"
                      >
                        <CalendarDays className="h-3.5 w-3.5 text-brass" />
                        <AmountText amount={dayStat.profit} className="font-num" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onAddEventForDate(dateKey)}
                      aria-label={`${label}に取材・予定を追加`}
                      className="inline-flex h-9 items-center gap-1 rounded-[8px] border border-brass/35 bg-brass/12 px-3 text-[12px] font-semibold text-brass active:bg-brass/20"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>予定</span>
                    </button>
                  </div>
                </div>

                {/* 店舗ごとのイベント一覧 */}
                <ul className="divide-y divide-hairline">
                  {items.map((item) => {
                    const hall = hallById.get(item.hallId);
                    const storedMedals = hall?.storedMedals ?? 0;
                    const tendencyMemo = hall?.tendencyMemo?.trim();

                    return (
                      <li key={`${dateKey}-${item.hallId}`}>
                        <button
                          type="button"
                          onClick={() => onSelectHall(item.hallId)}
                          className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left transition-colors active:bg-panel-raised/60"
                        >
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="truncate text-[14px] font-semibold text-chalk">
                                {item.hallName}
                              </span>
                              {hall?.exchangeRateLabel && (
                                <span className="shrink-0 text-[10.5px] text-pewter">
                                  {hall.exchangeRateLabel}
                                </span>
                              )}
                              {storedMedals > 0 && (
                                <span className="inline-flex shrink-0 items-center gap-0.5 font-num text-[10.5px] font-medium text-jade">
                                  <Coins className="h-3 w-3" />
                                  <span>貯{formatMedals(storedMedals)}</span>
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {item.scheduledEvents.map((ev) => {
                                const mediaKind = detectStrongMediaKind(ev.title);
                                const badgeClass =
                                  mediaKind === 'slopachi'
                                    ? 'border border-crimson/45 bg-crimson/15 text-crimson'
                                    : mediaKind === 'sevens'
                                      ? 'border border-brass/60 bg-brass/22 text-brass'
                                      : 'bg-brass/16 text-brass';
                                return (
                                  <span
                                    key={ev.id}
                                    className={`inline-flex max-w-full items-center gap-1 rounded-[6px] px-2 py-0.5 text-[11px] font-bold ${badgeClass}`}
                                  >
                                    {mediaKind === 'slopachi' ? (
                                      <Flame className="h-3 w-3 shrink-0" />
                                    ) : (
                                      <Sparkles className="h-3 w-3 shrink-0" />
                                    )}
                                    <span className="truncate">{ev.title}</span>
                                  </span>
                                );
                              })}
                              {item.specialDayLabels.map((spLabel) => (
                                <span
                                  key={spLabel}
                                  className="inline-flex items-center rounded-[6px] bg-jade/12 px-2 py-0.5 text-[11px] font-semibold text-jade"
                                >
                                  {spLabel}
                                </span>
                              ))}
                            </div>

                            {item.scheduledEvents.some((ev) => ev.memo) && (
                              <div className="space-y-0.5">
                                {item.scheduledEvents
                                  .filter((ev) => ev.memo)
                                  .map((ev) => (
                                    <p
                                      key={`${ev.id}-memo`}
                                      className="truncate text-[11px] text-chalk/80"
                                    >
                                      {ev.title}: {ev.memo}
                                    </p>
                                  ))}
                              </div>
                            )}

                            {tendencyMemo && (
                              <p className="truncate text-[11px] text-pewter">
                                傾向：{tendencyMemo}
                              </p>
                            )}
                          </div>
                          <ChevronRight
                            className="h-4 w-4 shrink-0 text-pewter/50"
                            aria-hidden="true"
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
