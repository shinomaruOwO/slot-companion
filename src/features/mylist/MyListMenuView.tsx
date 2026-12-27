import type { RefObject } from 'react';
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
  scrollContainerRef?: RefObject<HTMLDivElement | null>;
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

const ROW_BUTTON_CLASS =
  'flex w-full min-h-[56px] items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors active:bg-panel-raised lg:hover:bg-panel-raised';

export function MyListMenuView({
  scrollContainerRef,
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
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-crimson" />
              ) : hasUnreadChangelog ? (
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-brass" />
              ) : null}
            </button>
          )}
        </div>
      </header>

      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto px-4 py-4 pb-28 lg:px-6 lg:py-5 lg:pb-8"
      >
        <div className="mx-auto w-full max-w-[860px] space-y-5">
          {/* セクション1：マイデータ管理 */}
          <section className="space-y-2">
            <h2 className="px-3 text-[12px] font-medium text-pewter">マイデータ管理</h2>
            <div className="divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]">
              <button
                type="button"
                onClick={() => onOpenSubPage('halls')}
                className={ROW_BUTTON_CLASS}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-brass/12 text-brass">
                    <Store className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-chalk">マイ店舗</div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      特定日・貯メダル・攻略メモ
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {unlinkedHallCount > 0 && (
                    <span
                      className="rounded-[4px] border px-1.5 py-0.5 font-num text-[10px] font-bold"
                      style={{
                        color: 'var(--warn-text)',
                        borderColor: 'var(--warn-border)',
                        backgroundColor: 'var(--warn-bg)',
                      }}
                    >
                      未連携 {unlinkedHallCount}
                    </span>
                  )}
                  <span className="font-num text-[12.5px] font-semibold text-pewter">
                    {hallCount}店舗
                  </span>
                  <ChevronRight className="h-4 w-4 text-pewter" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => onOpenSubPage('machines')}
                className={ROW_BUTTON_CLASS}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-jade/12 text-jade">
                    <Cpu className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-chalk">マイ機種</div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      小役カウンター・解析リンク
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {pendingCatalogUpdateCount > 0 ? (
                    <span className="rounded-[4px] bg-jade/14 px-1.5 py-0.5 font-num text-[10px] font-bold text-jade">
                      更新 {pendingCatalogUpdateCount}
                    </span>
                  ) : unlinkedMachineCount > 0 ? (
                    <span
                      className="rounded-[4px] border px-1.5 py-0.5 font-num text-[10px] font-bold"
                      style={{
                        color: 'var(--warn-text)',
                        borderColor: 'var(--warn-border)',
                        backgroundColor: 'var(--warn-bg)',
                      }}
                    >
                      未連携 {unlinkedMachineCount}
                    </span>
                  ) : null}
                  <span className="font-num text-[12.5px] font-semibold text-pewter">
                    {machineCount}機種
                  </span>
                  <ChevronRight className="h-4 w-4 text-pewter" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => onOpenSubPage('members')}
                className={ROW_BUTTON_CLASS}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-brass/12 text-brass">
                    <Users className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-chalk">ノリ打ちメンバー</div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      精算・相性分析の登録メンバー
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="font-num text-[12.5px] font-semibold text-pewter">
                    {memberCount}名
                  </span>
                  <ChevronRight className="h-4 w-4 text-pewter" />
                </div>
              </button>
            </div>
          </section>

          {/* セクション2：コレクション・プロフィール */}
          <section className="space-y-2">
            <h2 className="px-3 text-[12px] font-medium text-pewter">コレクション・プロフィール</h2>
            <div className="divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]">
              {onOpenPhotoAlbum && (
                <button
                  type="button"
                  onClick={onOpenPhotoAlbum}
                  className={ROW_BUTTON_CLASS}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-brass/12 text-brass">
                      <Images className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-chalk">思い出ギャラリー</div>
                      <div className="mt-0.5 truncate text-[11px] text-pewter">
                        確定画面・実戦写真のアルバム
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-num text-[12.5px] font-semibold text-pewter">
                      {photoCount}枚
                    </span>
                    <ChevronRight className="h-4 w-4 text-pewter" />
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => onOpenSubPage('ranking')}
                className={ROW_BUTTON_CLASS}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-obsidian"
                    style={{ color: 'var(--tag-over6-accent)' }}
                  >
                    <Trophy className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-chalk">マイランキング</div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      総合TOP10・年代別TOP5＆シェア
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className="font-num text-[12px] font-bold"
                    style={{ color: 'var(--tag-over6-accent)' }}
                  >
                    TOP10
                  </span>
                  <ChevronRight className="h-4 w-4 text-pewter" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => onOpenSubPage('profile')}
                className={ROW_BUTTON_CLASS}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-brass/12 text-brass">
                    <MapPin className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-semibold text-chalk">
                      活動エリア
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      活動地域・ニックネーム設定
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="max-w-[120px] truncate text-[12px] font-medium text-pewter">
                    {activityAreasSummary}
                  </span>
                  <ChevronRight className="h-4 w-4 text-pewter" />
                </div>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
