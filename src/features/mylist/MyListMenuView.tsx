import {
  CalendarSearch,
  ChevronRight,
  Cpu,
  Images,
  MapPin,
  Newspaper,
  Store,
  Trophy,
  Users,
} from 'lucide-react';
import { formatNewsShortDate } from '../../db/catalogNews';
import { formatActivityAreasSummary } from '../../db/uiPrefs';
import { useActivityAreas } from '../../hooks/useUserProfile';

export type MyListMenuTarget =
  | 'events'
  | 'profile'
  | 'halls'
  | 'machines'
  | 'members'
  | 'ranking';

interface MyListMenuViewProps {
  hallCount: number;
  unlinkedHallCount: number;
  machineCount: number;
  pendingCatalogUpdateCount: number;
  unlinkedMachineCount: number;
  memberCount: number;
  photoCount?: number;
  hasUnreadNews?: boolean;
  latestNewsDate?: string | null;
  latestNewsTitle?: string | null;
  onOpenSubPage: (target: MyListMenuTarget) => void;
  onOpenPhotoAlbum?: () => void;
  onOpenNews?: () => void;
}

const TILE_CARD_CLASS =
  'flex flex-col justify-between rounded-[16px] border border-hairline bg-panel p-3.5 text-left shadow-[var(--ios-card-shadow)] transition-colors active:bg-panel-raised lg:hover:bg-panel-raised';

export function MyListMenuView({
  hallCount,
  unlinkedHallCount,
  machineCount,
  pendingCatalogUpdateCount,
  unlinkedMachineCount,
  memberCount,
  photoCount = 0,
  hasUnreadNews = false,
  latestNewsDate = null,
  latestNewsTitle = null,
  onOpenSubPage,
  onOpenPhotoAlbum,
  onOpenNews,
}: MyListMenuViewProps) {
  const activityAreasSummary = formatActivityAreasSummary(useActivityAreas());
  const headline = latestNewsTitle?.trim() || '週刊パチスロニュース・カタログ更新';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="shrink-0 bg-obsidian px-4 pt-2.5 pb-1.5 lg:px-6 lg:pt-4">
        <div className="mx-auto flex w-full max-w-[860px] items-center justify-between gap-2">
          <h1 className="text-[18px] font-bold tracking-tight text-chalk">マイページ</h1>
          <button
            type="button"
            onClick={() => onOpenSubPage('profile')}
            aria-label={`活動エリア設定（現在：${activityAreasSummary}）`}
            className="hit-44 inline-flex h-9 max-w-[200px] items-center gap-1 rounded-[8px] px-2 text-[11.5px] font-medium text-pewter transition-colors active:bg-panel-raised lg:hover:bg-panel-raised lg:hover:text-chalk"
          >
            <MapPin className="h-3.5 w-3.5 shrink-0 text-brass" />
            <span className="truncate">{activityAreasSummary}</span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" />
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-3.5 pb-28 lg:px-6 lg:py-5 lg:pb-8">
        <div className="mx-auto w-full max-w-[860px] space-y-3.5">
          {/* 最上部ワイドカード：ニュース・お知らせ */}
          {onOpenNews && (
            <button
              type="button"
              onClick={onOpenNews}
              className="w-full rounded-[18px] border border-jade/35 bg-gradient-to-br from-jade/12 via-panel to-panel p-4 text-left shadow-[var(--ios-card-shadow)] transition-opacity active:opacity-90"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-[5px] bg-jade/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-jade">
                    <Newspaper className="h-3 w-3" />
                    <span>NEWS</span>
                  </span>
                  {hasUnreadNews && (
                    <span className="rounded-[4px] bg-crimson/15 px-1.5 py-0.5 text-[10px] font-bold text-crimson">
                      未読
                    </span>
                  )}
                </div>
                <span className="font-num text-[11px] text-pewter">
                  {formatNewsShortDate(latestNewsDate)}
                </span>
              </div>

              <div className="mt-2 line-clamp-2 text-[14.5px] font-bold leading-snug text-chalk">
                {headline}
              </div>

              <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-pewter">週刊パチスロニュース</span>
                <span className="inline-flex items-center gap-0.5 font-semibold text-jade">
                  <span>読む</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </button>
          )}

          {/* 2×3 フルグリッド（PCでは3×2） */}
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3 lg:gap-3">
            {/* 1. イベント・来店 */}
            <button
              type="button"
              onClick={() => onOpenSubPage('events')}
              className={TILE_CARD_CLASS}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-pewter">
                  <CalendarSearch className="h-3.5 w-3.5 shrink-0 text-brass" />
                  <span>イベント・来店</span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-pewter" />
              </div>
              <div className="mt-2.5 text-[15px] font-bold leading-tight text-brass">
                特定日・取材
              </div>
              <div className="mt-1 text-[11px] text-pewter">カレンダーへ登録</div>
            </button>

            {/* 2. マイ店舗 */}
            <button
              type="button"
              onClick={() => onOpenSubPage('halls')}
              className={TILE_CARD_CLASS}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-pewter">
                  <Store className="h-3.5 w-3.5 shrink-0 text-brass" />
                  <span>マイ店舗</span>
                </span>
                {unlinkedHallCount > 0 ? (
                  <span
                    className="shrink-0 rounded-[4px] border px-1.5 py-0.5 font-num text-[10px] font-bold"
                    style={{
                      color: 'var(--warn-text)',
                      borderColor: 'var(--warn-border)',
                      backgroundColor: 'var(--warn-bg)',
                    }}
                  >
                    未連携 {unlinkedHallCount}
                  </span>
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-pewter" />
                )}
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="font-num text-[24px] font-bold leading-none text-chalk">
                  {hallCount}
                </span>
                <span className="text-[11px] text-pewter">店舗</span>
              </div>
              <div className="mt-1 text-[11px] text-pewter">特定日・攻略メモ</div>
            </button>

            {/* 3. マイ機種 */}
            <button
              type="button"
              onClick={() => onOpenSubPage('machines')}
              className={TILE_CARD_CLASS}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-pewter">
                  <Cpu className="h-3.5 w-3.5 shrink-0 text-jade" />
                  <span>マイ機種</span>
                </span>
                {pendingCatalogUpdateCount > 0 ? (
                  <span className="shrink-0 rounded-[4px] bg-jade/14 px-1.5 py-0.5 font-num text-[10px] font-bold text-jade">
                    更新 {pendingCatalogUpdateCount}
                  </span>
                ) : unlinkedMachineCount > 0 ? (
                  <span
                    className="shrink-0 rounded-[4px] border px-1.5 py-0.5 font-num text-[10px] font-bold"
                    style={{
                      color: 'var(--warn-text)',
                      borderColor: 'var(--warn-border)',
                      backgroundColor: 'var(--warn-bg)',
                    }}
                  >
                    未連携 {unlinkedMachineCount}
                  </span>
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-pewter" />
                )}
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="font-num text-[24px] font-bold leading-none text-chalk">
                  {machineCount}
                </span>
                <span className="text-[11px] text-pewter">機種</span>
              </div>
              <div className="mt-1 text-[11px] text-pewter">
                {pendingCatalogUpdateCount > 0 && unlinkedMachineCount > 0
                  ? `未連携 ${unlinkedMachineCount}件あり`
                  : '小役・解析リンク'}
              </div>
            </button>

            {/* 4. マイランキング */}
            <button
              type="button"
              onClick={() => onOpenSubPage('ranking')}
              className={TILE_CARD_CLASS}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-pewter">
                  <Trophy
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--tag-over6-accent)' }}
                  />
                  <span>マイランキング</span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-pewter" />
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span
                  className="font-num text-[21px] font-bold leading-none"
                  style={{ color: 'var(--tag-over6-accent)' }}
                >
                  TOP10
                </span>
                <span className="text-[11px] text-pewter">総合・年代別</span>
              </div>
              <div className="mt-1 text-[11px] text-pewter">推し機種＆シェア</div>
            </button>

            {/* 5. ギャラリー */}
            {onOpenPhotoAlbum && (
              <button
                type="button"
                onClick={onOpenPhotoAlbum}
                className={TILE_CARD_CLASS}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-pewter">
                    <Images className="h-3.5 w-3.5 shrink-0 text-brass" />
                    <span>ギャラリー</span>
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-pewter" />
                </div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="font-num text-[24px] font-bold leading-none text-chalk">
                    {photoCount}
                  </span>
                  <span className="text-[11px] text-pewter">枚</span>
                </div>
                <div className="mt-1 text-[11px] text-pewter">確定画面・思い出</div>
              </button>
            )}

            {/* 6. ノリ打ち */}
            <button
              type="button"
              onClick={() => onOpenSubPage('members')}
              className={TILE_CARD_CLASS}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-pewter">
                  <Users className="h-3.5 w-3.5 shrink-0 text-brass" />
                  <span>ノリ打ち</span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-pewter" />
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="font-num text-[24px] font-bold leading-none text-chalk">
                  {memberCount}
                </span>
                <span className="text-[11px] text-pewter">名</span>
              </div>
              <div className="mt-1 text-[11px] text-pewter">メンバー管理</div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
