import {
  ChevronRight,
  Cpu,
  Images,
  MapPin,
  Settings,
  Store,
  Trophy,
  Users,
} from 'lucide-react';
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
  settingsHasError?: boolean;
  hasUnreadChangelog?: boolean;
  onOpenSubPage: (target: MyListMenuTarget) => void;
  onOpenPhotoAlbum?: () => void;
  onOpenSettings?: () => void;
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
  settingsHasError = false,
  hasUnreadChangelog = false,
  onOpenSubPage,
  onOpenPhotoAlbum,
  onOpenSettings,
}: MyListMenuViewProps) {
  const activityAreasSummary = formatActivityAreasSummary(useActivityAreas());

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="shrink-0 bg-obsidian px-4 pt-2.5 pb-1.5 lg:px-6 lg:pt-4">
        <div className="mx-auto flex w-full max-w-[860px] items-center justify-between gap-2">
          <h1 className="text-[18px] font-bold tracking-tight text-chalk">マイページ</h1>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label={settingsHasError ? '設定を開く（同期エラーあり）' : '設定を開く'}
              className="hit-44 relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] border border-hairline bg-panel px-3 text-[12.5px] font-semibold text-chalk shadow-xs transition-colors active:bg-panel-raised lg:hover:bg-panel-raised"
            >
              <Settings className="h-4 w-4 text-pewter" />
              <span>設定</span>
              {settingsHasError ? (
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-crimson"
                />
              ) : hasUnreadChangelog ? (
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-brass"
                />
              ) : null}
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-3.5 pb-28 lg:px-6 lg:py-5 lg:pb-8">
        <div className="mx-auto w-full max-w-[860px] space-y-3.5">
          {/* 自分の資産管理に特化した 2×3 グリッド（PCでは3×2） */}
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3 lg:gap-3">
            {/* 1. マイ店舗 */}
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

            {/* 2. マイ機種 */}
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

            {/* 3. ギャラリー */}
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

            {/* 5. ノリ打ち */}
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

            {/* 6. 活動エリア・プロフィール */}
            <button
              type="button"
              onClick={() => onOpenSubPage('profile')}
              className={TILE_CARD_CLASS}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-pewter">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-brass" />
                  <span>活動エリア</span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-pewter" />
              </div>
              <div className="mt-2.5 truncate text-[14.5px] font-bold leading-tight text-chalk">
                {activityAreasSummary}
              </div>
              <div className="mt-1 text-[11px] text-pewter">ニックネーム・地域</div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
