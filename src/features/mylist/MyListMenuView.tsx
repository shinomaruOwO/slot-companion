import {
  ChevronRight,
  Cpu,
  MapPin,
  Store,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';

export type MyListMenuTarget =
  | 'profile'
  | 'halls'
  | 'machines'
  | 'members'
  | 'ranking';

interface MyListMenuViewProps {
  activityAreasSummary: string;
  myNickname: string;
  hallCount: number;
  unlinkedHallCount: number;
  machineCount: number;
  favoriteMachineCount: number;
  pendingCatalogUpdateCount: number;
  unlinkedMachineCount: number;
  memberCount: number;
  onOpenSubPage: (target: MyListMenuTarget) => void;
}

export function MyListMenuView({
  activityAreasSummary,
  myNickname,
  hallCount,
  unlinkedHallCount,
  machineCount,
  favoriteMachineCount,
  pendingCatalogUpdateCount,
  unlinkedMachineCount,
  memberCount,
  onOpenSubPage,
}: MyListMenuViewProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="shrink-0 bg-obsidian px-4 pt-2.5 pb-1.5 lg:px-6 lg:pt-4">
        <div className="mx-auto w-full max-w-[860px]">
          <h1 className="text-[18px] font-bold tracking-tight text-chalk">マイページ</h1>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4 pb-28 lg:px-6 lg:py-5 lg:pb-8">
        <div className="mx-auto w-full max-w-[860px] space-y-5">
          {/* マイ設定 */}
          <section className="space-y-2">
            <h2 className="px-3 text-[12px] font-medium text-pewter">マイ設定</h2>
            <div className="overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]">
              <button
                type="button"
                onClick={() => onOpenSubPage('profile')}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors active:bg-panel-raised lg:hover:bg-panel-raised"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-brass/12 text-brass">
                    <MapPin className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-chalk">
                      活動エリア・ニックネーム
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      エリア：{activityAreasSummary}
                      {myNickname ? ` ／ ${myNickname}` : ''}
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />
              </button>
            </div>
          </section>

          {/* お気に入り・登録 */}
          <section className="space-y-2">
            <h2 className="px-3 text-[12px] font-medium text-pewter">お気に入り・登録</h2>
            <div className="divide-y divide-hairline overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]">
              <button
                type="button"
                onClick={() => onOpenSubPage('halls')}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors active:bg-panel-raised lg:hover:bg-panel-raised"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-brass/12 text-brass">
                    <Store className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-semibold text-chalk">お気に入り店舗</span>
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
                    </div>
                    <div className="mt-0.5 truncate font-num text-[11px] text-pewter">
                      登録 {hallCount}店舗・特定日・取材カレンダー
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />
              </button>

              <button
                type="button"
                onClick={() => onOpenSubPage('machines')}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors active:bg-panel-raised lg:hover:bg-panel-raised"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-jade/12 text-jade">
                    <Cpu className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[14px] font-semibold text-chalk">お気に入り機種</span>
                      {pendingCatalogUpdateCount > 0 && (
                        <span className="rounded-[4px] bg-jade/14 px-1.5 py-0.5 font-num text-[10px] font-bold text-jade">
                          更新 {pendingCatalogUpdateCount}
                        </span>
                      )}
                      {unlinkedMachineCount > 0 && (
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
                      )}
                    </div>
                    <div className="mt-0.5 truncate font-num text-[11px] text-pewter">
                      登録 {machineCount}件（★お気に入り {favoriteMachineCount}件）
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />
              </button>

              <button
                type="button"
                onClick={() => onOpenSubPage('members')}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors active:bg-panel-raised lg:hover:bg-panel-raised"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-brass/12 text-brass">
                    <Users className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[14px] font-semibold text-chalk">ノリ打ちメンバー</span>
                      {memberCount > 0 && (
                        <UserCheck className="h-3.5 w-3.5 text-pewter/70" aria-hidden="true" />
                      )}
                    </div>
                    <div className="mt-0.5 truncate font-num text-[11px] text-pewter">
                      登録 {memberCount}名・ノリ打ち精算用
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />
              </button>
            </div>
          </section>

          {/* ランキング */}
          <section className="space-y-2">
            <h2 className="px-3 text-[12px] font-medium text-pewter">ランキング</h2>
            <div className="overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]">
              <button
                type="button"
                onClick={() => onOpenSubPage('ranking')}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors active:bg-panel-raised lg:hover:bg-panel-raised"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-obsidian text-brass">
                    <Trophy className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-chalk">
                      マイ機種ランキング（TOP5）
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-pewter">
                      スロット・パチンコの年代別お気に入り＆シェア
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-pewter" />
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
