import { BarChart3, Bookmark, CalendarDays, Play, Settings } from 'lucide-react';
import type { SessionRecord } from '../db/types';
import { formatYen } from '../features/session/calculations';
import { useDesignPref } from '../hooks/useDesignPref';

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
  const isRefined = useDesignPref() === 'refined';
  const activeTabClass = isRefined ? 'font-semibold text-chalk' : 'font-semibold text-brass';
  const inactiveTabClass = 'text-pewter active:text-chalk';

  return (
    <nav
      aria-label="メインナビゲーション"
      className="nav-surface safe-bottom fixed inset-x-0 bottom-0 z-40 flex justify-center border-t border-hairline bg-panel/95 backdrop-blur-sm lg:hidden"
    >
      <div className="flex w-full max-w-[480px] items-center gap-1 px-2 py-1.5 md:max-w-[640px]">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          aria-current={route === 'home' ? 'page' : undefined}
          className={`flex h-11 w-12 shrink-0 flex-col items-center justify-center rounded-[8px] text-[10px] font-medium ${
            route === 'home' ? activeTabClass : inactiveTabClass
          }`}
        >
          <CalendarDays className="h-5 w-5" />
          <span className="mt-0.5">収支</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('analytics')}
          aria-current={route === 'analytics' ? 'page' : undefined}
          className={`flex h-11 w-12 shrink-0 flex-col items-center justify-center rounded-[8px] text-[10px] font-medium ${
            route === 'analytics' ? activeTabClass : inactiveTabClass
          }`}
        >
          <BarChart3 className="h-5 w-5" />
          <span className="mt-0.5">データ</span>
        </button>

        <div className="flex flex-1 items-center justify-center px-1">
          <button
            type="button"
            onClick={onStartOrResume}
            className="flex h-11 w-full items-center justify-center gap-1.5 rounded-[10px] bg-brass px-2.5 text-on-brass transition-colors active:bg-brass-pressed"
          >
            {activeSession ? (
              <>
                <span className="h-2 w-2 shrink-0 rounded-full bg-on-brass" />
                <div className="min-w-0 text-left leading-tight">
                  <div className="truncate text-[11px] font-bold">実戦中へ戻る</div>
                  <div className="truncate font-num text-[10px] font-semibold opacity-90">
                    投資 {formatYen(activeSession.myInvestment)}
                  </div>
                </div>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-on-brass" />
                <span className="text-[13px] font-bold tracking-tight">実戦開始</span>
              </>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('halls')}
          aria-current={route === 'halls' ? 'page' : undefined}
          className={`flex h-11 w-13 shrink-0 flex-col items-center justify-center rounded-[8px] text-[10px] font-medium ${
            route === 'halls' ? activeTabClass : inactiveTabClass
          }`}
        >
          <Bookmark className="h-5 w-5" />
          <span className="mt-0.5">マイリスト</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          aria-current={route === 'settings' ? 'page' : undefined}
          aria-label={settingsHasError ? '設定（同期エラーあり）' : '設定'}
          className={`relative flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-[8px] text-[10px] font-medium ${
            route === 'settings' ? activeTabClass : inactiveTabClass
          }`}
        >
          <span className="relative">
            <Settings className="h-5 w-5" />
            {settingsHasError && (
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-crimson ring-2 ring-panel"
              />
            )}
          </span>
          <span className="mt-0.5">設定</span>
        </button>
      </div>
    </nav>
  );
}
