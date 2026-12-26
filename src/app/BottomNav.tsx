import { BarChart3, Bookmark, CalendarDays, Play, Settings } from 'lucide-react';
import type { SessionRecord } from '../db/types';
import { formatYen } from '../features/session/calculations';

export type NavRoute = 'home' | 'analytics' | 'halls' | 'settings';

interface BottomNavProps {
  route: NavRoute;
  activeSession: SessionRecord | null;
  settingsHasError?: boolean;
  onNavigate: (route: NavRoute) => void;
  onStartOrResume: () => void;
}

export function BottomNav({
  route,
  activeSession,
  settingsHasError = false,
  onNavigate,
  onStartOrResume,
}: BottomNavProps) {
  const activeTabClass = 'font-semibold text-brass';
  const inactiveTabClass = 'text-pewter active:text-chalk';
  const tabItemRadiusClass = 'rounded-[20px]';

  return (
    <nav
      aria-label="メインナビゲーション"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[calc(env(safe-area-inset-bottom,0px)+10px)] lg:hidden"
    >
      <div className="pointer-events-auto ios-glass ui-bottom-nav-shell flex w-full max-w-[440px] items-center gap-1 rounded-[28px] border px-2 py-1.5 shadow-[0_8px_28px_rgba(0,0,0,0.28)]">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          aria-current={route === 'home' ? 'page' : undefined}
          data-active={route === 'home' ? 'true' : undefined}
          className={`ui-bottom-nav-item flex h-12 min-w-0 flex-1 flex-col items-center justify-center ${tabItemRadiusClass} text-[11px] font-medium ${
            route === 'home' ? activeTabClass : inactiveTabClass
          }`}
        >
          <CalendarDays className="h-[22px] w-[22px]" />
          <span className="mt-0.5 truncate">カレンダー</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('analytics')}
          aria-current={route === 'analytics' ? 'page' : undefined}
          data-active={route === 'analytics' ? 'true' : undefined}
          className={`ui-bottom-nav-item flex h-12 min-w-0 flex-1 flex-col items-center justify-center ${tabItemRadiusClass} text-[11px] font-medium ${
            route === 'analytics' ? activeTabClass : inactiveTabClass
          }`}
        >
          <BarChart3 className="h-[22px] w-[22px]" />
          <span className="mt-0.5 truncate">データ</span>
        </button>

        <div className="flex shrink-0 items-center justify-center px-0.5">
          <button
            type="button"
            onClick={onStartOrResume}
            className={`ui-bottom-nav-cta flex h-10 items-center justify-center gap-1 rounded-full bg-brass px-2.5 text-on-brass shadow-sm transition-colors active:bg-brass-pressed ${
              activeSession ? 'w-[102px] sm:w-[116px]' : 'w-[86px] sm:w-[98px]'
            }`}
          >
            {activeSession ? (
              <>
                <span className="h-2 w-2 shrink-0 rounded-full bg-on-brass" />
                <div className="min-w-0 text-left leading-tight">
                  <div className="truncate text-[10.5px] font-bold">実戦中</div>
                  <div className="truncate font-num text-[9.5px] font-semibold opacity-90">
                    {formatYen(activeSession.myInvestment)}
                  </div>
                </div>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 shrink-0 fill-on-brass" />
                <span className="whitespace-nowrap text-[12px] font-bold tracking-tight">実戦</span>
              </>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('halls')}
          aria-current={route === 'halls' ? 'page' : undefined}
          data-active={route === 'halls' ? 'true' : undefined}
          className={`ui-bottom-nav-item flex h-12 min-w-0 flex-1 flex-col items-center justify-center ${tabItemRadiusClass} text-[11px] font-medium ${
            route === 'halls' ? activeTabClass : inactiveTabClass
          }`}
        >
          <Bookmark className="h-[22px] w-[22px]" />
          <span className="mt-0.5 truncate">マイページ</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          aria-current={route === 'settings' ? 'page' : undefined}
          data-active={route === 'settings' ? 'true' : undefined}
          aria-label={settingsHasError ? '設定（同期エラーあり）' : '設定'}
          className={`ui-bottom-nav-item relative flex h-12 min-w-0 flex-1 flex-col items-center justify-center ${tabItemRadiusClass} text-[11px] font-medium ${
            route === 'settings' ? activeTabClass : inactiveTabClass
          }`}
        >
          <span className="relative">
            <Settings className="h-[22px] w-[22px]" />
            {settingsHasError && (
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-crimson ring-2 ring-panel"
              />
            )}
          </span>
          <span className="mt-0.5 truncate">設定</span>
        </button>
      </div>
    </nav>
  );
}
