import { BarChart3, Bookmark, CalendarDays, Play, Settings } from 'lucide-react';
import type { SessionRecord } from '../db/types';
import { formatYen } from '../features/session/calculations';

export type NavRoute = 'home' | 'analytics' | 'halls' | 'settings';

interface BottomNavProps {
  route: NavRoute;
  activeSession: SessionRecord | null;
  onNavigate: (route: NavRoute) => void;
  onStartOrResume: () => void;
}

export function BottomNav({
  route,
  activeSession,
  onNavigate,
  onStartOrResume,
}: BottomNavProps) {
  return (
    <nav
      aria-label="メインナビゲーション"
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 flex justify-center border-t border-hairline bg-panel/95 backdrop-blur-sm"
    >
      <div className="flex w-full max-w-[480px] items-center gap-1 px-2 py-2">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-[8px] text-[10px] font-medium ${
            route === 'home' ? 'text-brass' : 'text-pewter active:text-chalk'
          }`}
        >
          <CalendarDays className="h-5 w-5" />
          <span className="mt-0.5">収支</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('analytics')}
          className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-[8px] text-[10px] font-medium ${
            route === 'analytics' ? 'text-brass' : 'text-pewter active:text-chalk'
          }`}
        >
          <BarChart3 className="h-5 w-5" />
          <span className="mt-0.5">データ</span>
        </button>

        <button
          type="button"
          onClick={onStartOrResume}
          className="tactile-brass flex h-12 flex-1 items-center justify-center gap-1.5 rounded-[10px] bg-brass px-2.5 text-obsidian active:bg-brass-pressed"
        >
          {activeSession ? (
            <>
              <span className="h-2 w-2 shrink-0 rounded-full bg-obsidian" />
              <div className="min-w-0 text-left leading-tight">
                <div className="truncate text-[12px] font-bold">実戦中へ戻る</div>
                <div className="truncate font-num text-[11px] font-semibold opacity-85">
                  投資 {formatYen(activeSession.myInvestment)}
                </div>
              </div>
            </>
          ) : (
            <>
              <Play className="h-4 w-4 fill-obsidian" />
              <span className="text-[14px] font-bold tracking-tight">実戦開始</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('halls')}
          className={`flex h-12 w-13 shrink-0 flex-col items-center justify-center rounded-[8px] text-[10px] font-medium ${
            route === 'halls' ? 'text-brass' : 'text-pewter active:text-chalk'
          }`}
        >
          <Bookmark className="h-5 w-5" />
          <span className="mt-0.5">プリセット</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className={`flex h-12 w-11 shrink-0 flex-col items-center justify-center rounded-[8px] text-[10px] font-medium ${
            route === 'settings' ? 'text-brass' : 'text-pewter active:text-chalk'
          }`}
        >
          <Settings className="h-5 w-5" />
          <span className="mt-0.5">設定</span>
        </button>
      </div>
    </nav>
  );
}
