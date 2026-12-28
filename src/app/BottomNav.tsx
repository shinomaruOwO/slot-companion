import { BarChart3, CalendarDays, Compass, Play, UserRound } from 'lucide-react';
import type { SessionRecord } from '../db/types';
import { formatYen } from '../features/session/calculations';

export type NavRoute = 'home' | 'analytics' | 'info' | 'halls' | 'settings';

interface BottomNavProps {
  route: NavRoute;
  activeSession: SessionRecord | null;
  activeSameDayInvestment?: number;
  settingsHasError?: boolean;
  hasUnreadInfo?: boolean;
  onNavigate: (route: NavRoute) => void;
  onStartOrResume: () => void;
}

export function BottomNav({
  route,
  activeSession,
  activeSameDayInvestment,
  settingsHasError = false,
  hasUnreadInfo = false,
  onNavigate,
  onStartOrResume,
}: BottomNavProps) {
  const activeDisplayInvestment =
    activeSameDayInvestment !== undefined
      ? activeSameDayInvestment
      : (activeSession?.myInvestment ?? 0);
  const myPageActive = route === 'halls' || route === 'settings';

  const getTabPillClass = (active: boolean) =>
    `relative flex h-7 w-[52px] items-center justify-center rounded-full transition-colors duration-200 ${
      active ? 'bg-brass/14 text-brass' : 'text-pewter'
    }`;

  const getTabLabelClass = (active: boolean) =>
    `mt-0.5 truncate text-[10.5px] leading-tight ${
      active ? 'font-bold text-brass' : 'font-medium text-pewter'
    }`;

  return (
    <nav
      aria-label="メインナビゲーション"
      className="safe-bottom relative z-30 shrink-0 border-t border-hairline bg-panel/95 backdrop-blur-md lg:hidden"
    >
      <div className="mx-auto flex w-full max-w-[480px] items-center gap-0.5 px-2 pt-1.5 pb-1.5">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          aria-current={route === 'home' ? 'page' : undefined}
          className="flex h-[52px] min-w-0 flex-1 flex-col items-center justify-center rounded-[16px] active:bg-panel-raised/60"
        >
          <span className={getTabPillClass(route === 'home')}>
            <CalendarDays className="h-[20px] w-[20px]" />
          </span>
          <span className={getTabLabelClass(route === 'home')}>カレンダー</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('analytics')}
          aria-current={route === 'analytics' ? 'page' : undefined}
          className="flex h-[52px] min-w-0 flex-1 flex-col items-center justify-center rounded-[16px] active:bg-panel-raised/60"
        >
          <span className={getTabPillClass(route === 'analytics')}>
            <BarChart3 className="h-[20px] w-[20px]" />
          </span>
          <span className={getTabLabelClass(route === 'analytics')}>データ</span>
        </button>

        <div className="flex shrink-0 items-center justify-center px-1">
          <button
            type="button"
            onClick={onStartOrResume}
            className={`flex h-11 items-center justify-center gap-1 rounded-[16px] bg-brass px-3 text-on-brass shadow-[0_2px_10px_rgba(0,122,255,0.28)] transition-transform active:scale-95 active:bg-brass-pressed ${
              activeSession ? 'w-[100px] sm:w-[114px]' : 'w-[84px] sm:w-[96px]'
            }`}
          >
            {activeSession ? (
              <>
                <span className="h-2 w-2 shrink-0 rounded-full bg-on-brass" />
                <div className="min-w-0 text-left leading-tight">
                  <div className="truncate text-[10.5px] font-bold">実戦中</div>
                  <div className="truncate font-num text-[10px] font-semibold opacity-95">
                    {formatYen(activeDisplayInvestment)}
                  </div>
                </div>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 shrink-0 fill-on-brass" />
                <span className="whitespace-nowrap text-[12.5px] font-bold tracking-tight">実戦</span>
              </>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('info')}
          aria-current={route === 'info' ? 'page' : undefined}
          aria-label={hasUnreadInfo ? '情報（未読あり）' : '情報'}
          className="flex h-[52px] min-w-0 flex-1 flex-col items-center justify-center rounded-[16px] active:bg-panel-raised/60"
        >
          <span className={getTabPillClass(route === 'info')}>
            <Compass className="h-[20px] w-[20px]" />
            {hasUnreadInfo && (
              <span
                aria-hidden="true"
                className="absolute top-1 right-2.5 h-2 w-2 rounded-full bg-brass ring-2 ring-panel"
              />
            )}
          </span>
          <span className={getTabLabelClass(route === 'info')}>情報</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('halls')}
          aria-current={myPageActive ? 'page' : undefined}
          aria-label={settingsHasError ? 'マイページ（設定に同期エラーあり）' : 'マイページ'}
          className="flex h-[52px] min-w-0 flex-1 flex-col items-center justify-center rounded-[16px] active:bg-panel-raised/60"
        >
          <span className={getTabPillClass(myPageActive)}>
            <UserRound className="h-[20px] w-[20px]" />
            {settingsHasError && (
              <span
                aria-hidden="true"
                className="absolute top-1 right-2.5 h-2 w-2 rounded-full bg-crimson ring-2 ring-panel"
              />
            )}
          </span>
          <span className={getTabLabelClass(myPageActive)}>マイページ</span>
        </button>
      </div>
    </nav>
  );
}
