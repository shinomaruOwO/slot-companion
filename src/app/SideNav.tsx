import { BarChart3, Bookmark, CalendarDays, Play, Settings } from 'lucide-react';
import type { SessionRecord } from '../db/types';
import { formatYen } from '../features/session/calculations';
import type { NavRoute } from './BottomNav';

interface SideNavProps {
  route: NavRoute;
  activeSession: SessionRecord | null;
  settingsHasError?: boolean;
  onNavigate: (route: NavRoute) => void;
  onStartOrResume: () => void;
}

const NAV_ITEMS: { key: NavRoute; label: string; description: string; icon: typeof CalendarDays }[] = [
  { key: 'home', label: '収支', description: 'カレンダー・日別履歴', icon: CalendarDays },
  { key: 'analytics', label: 'データ', description: 'グラフ・機種/店舗分析', icon: BarChart3 },
  { key: 'halls', label: 'マイリスト', description: '店舗・機種・メンバー・TOP5', icon: Bookmark },
  { key: 'settings', label: '設定', description: '同期・バックアップ・外観', icon: Settings },
];

export function SideNav({
  route,
  activeSession,
  settingsHasError = false,
  onNavigate,
  onStartOrResume,
}: SideNavProps) {
  return (
    <aside
      aria-label="サイドナビゲーション"
      className="hidden h-full w-[236px] shrink-0 flex-col border-r border-hairline bg-panel lg:flex"
    >
      {/* ブランドヘッダー */}
      <div className="flex items-center gap-3 border-b border-hairline px-4 py-4">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-3 text-left transition-opacity hover:opacity-90"
        >
          <img
            src="./icons/icon-192.png?v=2"
            alt="スロログ"
            className="h-9 w-9 shrink-0 rounded-[9px] border border-hairline/80 shadow-xs"
          />
          <div className="min-w-0">
            <div className="text-[16px] font-bold tracking-tight text-chalk">スロログ</div>
            <div className="text-[10.5px] text-pewter">収支管理・設定判別</div>
          </div>
        </button>
      </div>

      {/* 実戦開始 / 実戦中へ戻る CTA */}
      <div className="px-3.5 pt-4 pb-2">
        <button
          type="button"
          onClick={onStartOrResume}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-brass px-3 text-on-brass shadow-xs transition-colors hover:bg-brass-pressed active:bg-brass-pressed"
        >
          {activeSession ? (
            <>
              <span className="h-2 w-2 shrink-0 rounded-full bg-on-brass" />
              <div className="min-w-0 text-left leading-tight">
                <div className="truncate text-[12px] font-bold">実戦中へ戻る</div>
                <div className="truncate font-num text-[10.5px] font-semibold opacity-90">
                  投資 {formatYen(activeSession.myInvestment)}
                </div>
              </div>
            </>
          ) : (
            <>
              <Play className="h-4 w-4 fill-on-brass" />
              <span className="text-[13.5px] font-bold tracking-tight">実戦開始</span>
            </>
          )}
        </button>
      </div>

      {/* メインメニュー */}
      <nav aria-label="メインナビゲーション" className="flex-1 space-y-1 px-2.5 py-2">
        {NAV_ITEMS.map(({ key, label, description, icon: Icon }) => {
          const active = route === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onNavigate(key)}
              aria-current={active ? 'page' : undefined}
              className={`group relative flex w-full items-center gap-3 rounded-[9px] px-3 py-2.5 text-left transition-colors ${
                active
                  ? 'bg-brass/12 text-brass'
                  : 'text-pewter hover:bg-panel-raised hover:text-chalk'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-brass"
                />
              )}
              <span className="relative shrink-0">
                <Icon className={`h-[18px] w-[18px] ${active ? 'text-brass' : ''}`} />
                {key === 'settings' && settingsHasError && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-crimson ring-2 ring-panel"
                  />
                )}
              </span>
              <div className="min-w-0">
                <div className={`text-[13px] leading-tight ${active ? 'font-bold text-chalk' : 'font-medium text-chalk/90'}`}>
                  {label}
                </div>
                <div className="mt-0.5 truncate text-[10.5px] text-pewter">{description}</div>
              </div>
            </button>
          );
        })}
      </nav>

      {/* フッター */}
      <div className="border-t border-hairline px-4 py-3 font-num text-[11px] text-pewter/70">
        スロログ {__APP_VERSION__}
      </div>
    </aside>
  );
}
