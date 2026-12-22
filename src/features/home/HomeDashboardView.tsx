import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, Plus, Users } from 'lucide-react';
import { db } from '../../db/database';
import { normalizeCompareKey } from '../../db/normalize';
import type { SessionRecord } from '../../db/types';
import { AmountText } from '../../components/AmountText';
import { FavoriteStar } from '../../components/FavoriteStar';
import { SessionPhotoBadge } from '../../components/SessionPhotoBadge';
import { SettingBadges } from '../../components/SettingTagSelector';
import {
  formatTimeHM,
  formatYen,
  isLegacyGroupAdjustmentName,
  type EffectiveDayResult,
  type MonthSummary,
} from '../session/calculations';

interface HomeDashboardViewProps {
  monthIndex: number;
  isCurrentMonth: boolean;
  summary: MonthSummary;
  effectiveDays: EffectiveDayResult[];
  photoCountsBySession?: Map<string, number>;
  loading?: boolean;
  onSelectSession: (session: SessionRecord) => void;
  onAddPastSession: (dateKey?: string) => void;
  onOpenGroupSettlement: (dateKey: string) => void;
}

const WEEKDAYS_SHORT = ['日', '月', '火', '水', '木', '金', '土'] as const;

function formatShortDate(dateKey: string): { label: string; weekdayIndex: number } {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  const wd = dt.getDay();
  return { label: `${m}/${d}（${WEEKDAYS_SHORT[wd]}）`, weekdayIndex: wd };
}

function weekdayClass(weekdayIndex: number): string {
  return weekdayIndex === 0
    ? 'text-crimson/90'
    : weekdayIndex === 6
      ? 'text-saturday'
      : 'text-pewter';
}

/**
 * 通常日の台タイルは連続する日をまとめて1つのグリッドに並べ、
 * ノリ精算のある日だけ「見出し帯＋その日の台」のブロックとして区切る。
 */
type Segment =
  | { kind: 'plain'; key: string; sessions: SessionRecord[] }
  | { kind: 'settled'; key: string; day: EffectiveDayResult; sessions: SessionRecord[] };

export function HomeDashboardView({
  monthIndex,
  isCurrentMonth,
  summary,
  effectiveDays,
  photoCountsBySession,
  loading = false,
  onSelectSession,
  onAddPastSession,
  onOpenGroupSettlement,
}: HomeDashboardViewProps) {
  const machines = useLiveQuery(() => db.machines.toArray(), []) ?? [];
  const favoriteLookup = useMemo(() => {
    const ids = new Set<string>();
    const names = new Set<string>();
    for (const m of machines) {
      if (!m.isFavorite) continue;
      ids.add(m.id);
      const key = normalizeCompareKey(m.name);
      if (key) names.add(key);
    }
    return { ids, names };
  }, [machines]);

  const segments = useMemo(() => {
    const daysDesc = [...effectiveDays].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
    const list: Segment[] = [];
    for (const day of daysDesc) {
      const sessions = [...day.playSessions].sort((a, b) => b.startedAt - a.startedAt);
      if (day.daySettlement) {
        list.push({ kind: 'settled', key: `settled-${day.dateKey}`, day, sessions });
        continue;
      }
      const last = list[list.length - 1];
      if (last && last.kind === 'plain') {
        last.sessions.push(...sessions);
      } else if (sessions.length > 0) {
        list.push({ kind: 'plain', key: `plain-${day.dateKey}`, sessions: [...sessions] });
      }
    }
    return list;
  }, [effectiveDays]);

  const listHeading = isCurrentMonth ? '今月の実戦' : `${monthIndex + 1}月の実戦`;

  const renderTile = (s: SessionRecord, grouped: boolean) => {
    const { label, weekdayIndex } = formatShortDate(s.dateKey);
    const accent =
      s.netProfit > 0 ? 'bg-jade' : s.netProfit < 0 ? 'bg-crimson' : 'bg-pewter/50';
    const isFavoriteMachine =
      (s.machineId ? favoriteLookup.ids.has(s.machineId) : false) ||
      favoriteLookup.names.has(normalizeCompareKey(s.machineName));
    const photoCount = photoCountsBySession?.get(s.id) ?? 0;

    return (
      <button
        key={s.id}
        type="button"
        onClick={() => onSelectSession(s)}
        className="relative flex w-full items-center gap-3 overflow-hidden rounded-[10px] border border-hairline bg-panel py-2.5 pr-3 pl-4 text-left active:bg-panel-raised"
      >
        <span
          aria-hidden="true"
          className={`session-accent-bar absolute inset-y-0 left-0 w-[4px] ${accent}`}
        />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`shrink-0 whitespace-nowrap font-num text-[11px] font-semibold ${weekdayClass(weekdayIndex)}`}>
              {grouped ? formatTimeHM(s.startedAt) : `${label} ${formatTimeHM(s.startedAt)}`}
            </span>
            <SettingBadges
              confirmedSetting={s.confirmedSetting}
              estimatedSetting={s.estimatedSetting}
            />
            <SessionPhotoBadge count={photoCount} />
          </div>

          <div className="mt-0.5 flex items-center gap-1.5">
            {isFavoriteMachine && <FavoriteStar aria-label="お気に入り台" size="md" />}
            <span className="min-w-0 truncate text-[14px] font-semibold leading-snug text-chalk">
              {s.machineName}
            </span>
          </div>

          {!isLegacyGroupAdjustmentName(s) && s.hallSnapshot.name && (
            <div className="mt-0.5 truncate text-[10.5px] text-pewter">{s.hallSnapshot.name}</div>
          )}
        </div>

        <div className="shrink-0 text-right">
          <AmountText
            amount={s.netProfit}
            className="block text-[19px] font-bold leading-none"
          />
          <div className="mt-1 whitespace-nowrap font-num text-[10px] text-pewter">
            投資 {formatYen(s.myInvestment)}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-2.5 px-3.5 pt-3 pb-4">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-baseline gap-2">
          <h2 className="text-[13px] font-semibold text-chalk">{listHeading}</h2>
          <span className="font-num text-[11px] text-pewter">
            新しい順 · {summary.activeDays}日 / {summary.count}台
          </span>
        </div>
        <button
          type="button"
          onClick={() => onAddPastSession()}
          className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-hairline bg-panel px-2.5 text-[11.5px] font-semibold text-brass active:bg-panel-raised"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>実戦を追加</span>
        </button>
      </div>

      {loading ? (
        <div className="py-8" aria-hidden="true" />
      ) : segments.length === 0 ? (
        <div className="rounded-[12px] border border-hairline bg-panel px-4 py-8 text-center">
          <p className="text-[13px] text-pewter">この月の実戦記録はまだありません</p>
          <button
            type="button"
            onClick={() => onAddPastSession()}
            className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-brass/40 bg-brass/12 px-3.5 text-[12.5px] font-semibold text-brass active:bg-brass/20"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>過去の実戦を追加する</span>
          </button>
        </div>
      ) : (
        segments.map((seg) => {
          if (seg.kind === 'plain') {
            return (
              <div key={seg.key} className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-2.5">
                {seg.sessions.map((s) => renderTile(s, false))}
              </div>
            );
          }

          // ノリ精算日：日付と精算結果を1行の帯にまとめ、その日の台を枠内に収める
          const { day } = seg;
          const { label, weekdayIndex } = formatShortDate(day.dateKey);
          const transferText =
            day.transferAmount > 0
              ? `受取 ${formatYen(day.transferAmount)}`
              : day.transferAmount < 0
                ? `支払 ${formatYen(Math.abs(day.transferAmount))}`
                : '差額なし';

          return (
            <section
              key={seg.key}
              className="overflow-hidden rounded-[14px] border border-brass/45 bg-brass/6"
            >
              <button
                type="button"
                onClick={() => onOpenGroupSettlement(day.dateKey)}
                className="flex w-full items-center justify-between gap-2 border-b border-brass/30 bg-brass/12 px-3 py-2 text-left active:bg-brass/20"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 shrink-0 text-brass" />
                  <span className={`font-num text-[12px] font-bold ${weekdayClass(weekdayIndex)}`}>
                    {label}
                  </span>
                  <span className="truncate text-[11px] font-semibold text-brass">
                    ノリ{day.daySettlement?.headcount}人 · {transferText}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <span className="text-[10px] text-pewter">取り分</span>
                  <AmountText amount={day.finalProfit} className="text-[15px] font-bold" />
                  <ChevronRight className="h-3.5 w-3.5 text-brass/70" />
                </div>
              </button>

              {seg.sessions.length > 0 && (
                <div className="grid grid-cols-1 gap-1.5 p-2 lg:grid-cols-2 lg:gap-2">
                  {seg.sessions.map((s) => renderTile(s, true))}
                </div>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}
