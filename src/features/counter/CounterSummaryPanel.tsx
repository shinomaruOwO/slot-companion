import { BookOpen, Coins, LayoutGrid, List, RotateCcw } from 'lucide-react';
import { SettingBadges } from '../../components/SettingTagSelector';
import type { SessionCounterPayload, SessionRecord } from '../../db/types';
import {
  formatMedals,
  formatTimeHM,
  formatYen,
  type SameDayInvestmentSummary,
} from '../session/calculations';
import { HapticTapControl } from './haptics';

interface CounterSummaryPanelProps {
  session: SessionRecord;
  payload: SessionCounterPayload;
  sameDayInvestment: SameDayInvestmentSummary;
  gamesEditorOpen: boolean;
  medalsEditorOpen: boolean;
  medalsText: string;
  carryInMedals: number | null;
  currentMedals: number | null;
  estimatedMedalYen: number | null;
  undoCount: number;
  isMinus: boolean;
  hasCountItems: boolean;
  viewMode: 'tile' | 'list';
  showSpecButton: boolean;
  logsDrawerOpen: boolean;
  startGamesText: string;
  currentGamesText: string;
  effectiveStartGames: number;
  effectiveCurrentGames: number | null;
  recentLogs: SessionRecord['investmentLogs'];
  onOpenRecords?: () => void;
  onToggleGamesEditor: () => void;
  onToggleMedalsEditor: () => void;
  onChangeMedalsText: (value: string) => void;
  onCommitMedalsText: (value: string) => void;
  onSetZeroMedals: () => void;
  onAdjustMedals: (delta: number) => void;
  onIncrementGames: (delta: number) => void;
  onUndo: () => void;
  onToggleTapMode: () => void;
  onToggleViewMode: () => void;
  onOpenSpecOrRef: () => void;
  onToggleLogsDrawer: () => void;
  onFocusStartGames: () => void;
  onChangeStartGamesText: (value: string) => void;
  onBlurStartGames: () => void;
  onFocusCurrentGames: () => void;
  onChangeCurrentGamesText: (value: string) => void;
  onBlurCurrentGames: () => void;
}

export function CounterSummaryPanel({
  session,
  payload,
  sameDayInvestment,
  gamesEditorOpen,
  medalsEditorOpen,
  medalsText,
  carryInMedals,
  currentMedals,
  estimatedMedalYen,
  undoCount,
  isMinus,
  hasCountItems,
  viewMode,
  showSpecButton,
  logsDrawerOpen,
  startGamesText,
  currentGamesText,
  recentLogs,
  onOpenRecords,
  onToggleGamesEditor,
  onToggleMedalsEditor,
  onChangeMedalsText,
  onCommitMedalsText,
  onSetZeroMedals,
  onAdjustMedals,
  onIncrementGames,
  onUndo,
  onToggleTapMode,
  onToggleViewMode,
  onOpenSpecOrRef,
  onToggleLogsDrawer,
  onFocusStartGames,
  onChangeStartGamesText,
  onBlurStartGames,
  onFocusCurrentGames,
  onChangeCurrentGamesText,
  onBlurCurrentGames,
}: CounterSummaryPanelProps) {
  return (
    <section className="rounded-[10px] border border-hairline bg-panel p-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-pewter">
            <span>
              {sameDayInvestment.otherMachineCount > 0
                ? `この台の投資（${formatTimeHM(session.startedAt)}〜）`
                : `総投資（${formatTimeHM(session.startedAt)}〜）`}
            </span>
            {(session.confirmedSetting || session.estimatedSetting) && (
              <button
                type="button"
                onClick={onOpenRecords}
                className="inline-flex items-center"
                aria-label="履歴・設定メモを開く"
              >
                <SettingBadges
                  confirmedSetting={session.confirmedSetting}
                  estimatedSetting={session.estimatedSetting}
                  size="sm"
                />
              </button>
            )}
          </div>
          <div className="mt-1 font-num text-[26px] font-bold leading-none tracking-tight text-chalk">
            {formatYen(session.myInvestment)}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px]">
            <span
              className={
                sameDayInvestment.otherMachineCount > 0
                  ? 'font-semibold text-brass'
                  : 'text-pewter'
              }
            >
              本日総投資{' '}
              <span className="font-num font-bold">
                {formatYen(sameDayInvestment.totalInvestment)}
              </span>
            </span>
            {sameDayInvestment.otherMachineCount > 0 && (
              <span className="font-num text-[10px] text-pewter">
                （{sameDayInvestment.currentMachineIndex}台目・他台{' '}
                {formatYen(sameDayInvestment.otherInvestment)}）
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleGamesEditor}
          className="shrink-0 rounded-[7px] border border-transparent px-1.5 py-0.5 text-right active:border-hairline active:bg-obsidian"
          aria-label="開始G・現在Gの入力欄を開閉"
        >
          <div className="text-[11px] text-pewter">
            消化G数 <span className="text-[10px] text-brass">{gamesEditorOpen ? '▲' : '編集'}</span>
          </div>
          <div className="mt-1 flex items-baseline justify-end gap-1 font-num">
            <span className="text-[26px] font-bold leading-none text-jade">
              {payload.totalGames !== null ? payload.totalGames.toLocaleString('ja-JP') : '—'}
            </span>
            <span className="text-[12px] text-pewter">G</span>
          </div>
        </button>
      </div>

      {/* 持ちメダルバー */}
      <button
        type="button"
        onClick={onToggleMedalsEditor}
        aria-label="持ちメダルの入力欄を開閉"
        className="mt-2 flex w-full items-center justify-between gap-2 rounded-[7px] border border-hairline bg-obsidian/70 px-2.5 py-1.5 text-left active:border-brass/60"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <Coins className="h-3.5 w-3.5 shrink-0 text-brass" />
          <span className="text-[11px] font-medium text-pewter">持ちメダル</span>
          {carryInMedals !== null && (
            <span className="truncate rounded-[4px] border border-brass/35 bg-brass/10 px-1.5 py-0.2 font-num text-[10px] font-semibold text-brass">
              持込 {formatMedals(carryInMedals)}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-baseline gap-1.5 font-num">
          <span className="text-[15px] font-bold text-chalk">
            {currentMedals !== null ? formatMedals(currentMedals) : '—枚'}
          </span>
          {estimatedMedalYen !== null && (
            <span className="text-[11px] text-pewter">≒ {formatYen(estimatedMedalYen)}</span>
          )}
          <span className="font-sans text-[10px] text-brass">
            {medalsEditorOpen ? '▲' : '編集'}
          </span>
        </div>
      </button>

      {/* 展開：持ちメダルの直接入力＆クイック増減 */}
      {medalsEditorOpen && (
        <div className="mt-2 space-y-2 rounded-[7px] border border-brass/30 bg-obsidian/90 p-2">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <input
                id="counter-current-medals"
                type="text"
                inputMode="numeric"
                value={medalsText}
                onChange={(e) => onChangeMedalsText(e.target.value.replace(/[^\d]/g, ''))}
                onBlur={() => onCommitMedalsText(medalsText)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                }}
                placeholder="現在の持ちメダル（枚）"
                className="h-9 w-full rounded-[6px] border border-hairline bg-panel pr-7 pl-2.5 text-right font-num text-[15px] font-semibold text-chalk placeholder:font-sans placeholder:text-[11px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
              <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-pewter">
                枚
              </span>
            </div>
            <button
              type="button"
              onClick={onSetZeroMedals}
              className="h-9 shrink-0 rounded-[6px] border border-hairline bg-panel px-2.5 text-[11px] font-semibold text-pewter active:text-chalk"
            >
              0枚
            </button>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {([-500, -100, 100, 500, 1000] as const).map((delta) => (
              <HapticTapControl
                key={delta}
                vibrateMs={10}
                ariaLabel={`持ちメダルを${delta > 0 ? `+${delta}` : delta}枚`}
                onTap={() => onAdjustMedals(delta)}
                className={`tactile-key flex h-8 items-center justify-center rounded-[6px] border font-num text-[11px] font-semibold ${
                  delta < 0
                    ? 'border-hairline bg-panel text-pewter active:text-chalk'
                    : 'border-brass/35 bg-brass/10 text-chalk active:bg-brass/20'
                }`}
              >
                {delta > 0 ? `+${delta}` : delta}
              </HapticTapControl>
            ))}
          </div>
        </div>
      )}

      {/* ツール行 */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-hairline pt-2">
        <div className="flex items-center gap-1">
          <HapticTapControl
            vibrateMs={10}
            ariaLabel="現在Gを100減算"
            onTap={() => onIncrementGames(-100)}
            className="tactile-key flex h-7 items-center justify-center rounded-[6px] border border-hairline bg-obsidian px-1.5 font-num text-[11px] font-semibold text-pewter active:text-chalk"
          >
            -100
          </HapticTapControl>
          <HapticTapControl
            vibrateMs={10}
            ariaLabel="現在Gに50加算"
            onTap={() => onIncrementGames(50)}
            className="tactile-key flex h-7 items-center justify-center rounded-[6px] border border-hairline bg-panel-raised px-1.5 font-num text-[11px] font-semibold text-chalk"
          >
            +50
          </HapticTapControl>
          <HapticTapControl
            vibrateMs={10}
            ariaLabel="現在Gに100加算"
            onTap={() => onIncrementGames(100)}
            className="tactile-key flex h-7 items-center justify-center rounded-[6px] border border-hairline bg-panel-raised px-2 font-num text-[11px] font-semibold text-chalk"
          >
            +100G
          </HapticTapControl>
          <HapticTapControl
            vibrateMs={10}
            ariaLabel="現在Gに500加算"
            onTap={() => onIncrementGames(500)}
            className="tactile-key flex h-7 items-center justify-center rounded-[6px] border border-hairline bg-panel-raised px-2 font-num text-[11px] font-semibold text-chalk"
          >
            +500G
          </HapticTapControl>
        </div>

        <div className="flex items-center gap-1">
          {undoCount > 0 && (
            <button
              type="button"
              onClick={onUndo}
              aria-label="直前のカウントを取り消す"
              className="inline-flex h-7 items-center gap-0.5 rounded-[6px] border border-hairline bg-obsidian px-2 text-[11px] font-semibold text-pewter active:text-chalk"
            >
              <RotateCcw className="h-3 w-3" />
              <span>戻す</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleTapMode}
            className={`flex h-7 items-center rounded-[6px] border px-2 text-[11px] font-semibold transition-colors ${
              isMinus
                ? 'border-crimson bg-crimson/20 text-crimson'
                : 'border-hairline bg-obsidian text-pewter active:text-chalk'
            }`}
          >
            −1
          </button>

          {hasCountItems && (
            <button
              type="button"
              onClick={onToggleViewMode}
              aria-label={viewMode === 'tile' ? '詳細リスト表示へ切替' : '2列タイル表示へ切替'}
              className="flex h-7 items-center justify-center rounded-[6px] border border-hairline bg-obsidian px-2 text-pewter active:text-chalk"
            >
              {viewMode === 'tile' ? (
                <List className="h-3.5 w-3.5" />
              ) : (
                <LayoutGrid className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          {showSpecButton && (
            <button
              type="button"
              onClick={onOpenSpecOrRef}
              className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-brass/50 bg-brass/12 px-2 text-[11px] font-semibold text-brass active:bg-brass/20"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>解析・詳細</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleLogsDrawer}
            className={`inline-flex h-7 items-center gap-1 rounded-[6px] border px-2 text-[11px] font-semibold ${
              logsDrawerOpen
                ? 'border-brass bg-brass/15 text-brass'
                : 'border-hairline bg-obsidian text-pewter active:text-chalk'
            }`}
          >
            <span>ログ</span>
            <span className="font-num">{session.investmentLogs.length}</span>
          </button>
        </div>
      </div>

      {/* 展開：開始G → 現在G の直接入力 */}
      {gamesEditorOpen && (
        <div className="mt-2 grid grid-cols-11 items-end gap-1.5 border-t border-hairline pt-2">
          <div className="col-span-5">
            <label htmlFor="counter-start-games" className="block text-[10px] text-pewter">
              開始G
            </label>
            <input
              id="counter-start-games"
              type="text"
              inputMode="numeric"
              value={startGamesText}
              onFocus={onFocusStartGames}
              onChange={(e) => onChangeStartGamesText(e.target.value.replace(/[^\d]/g, ''))}
              onBlur={onBlurStartGames}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              }}
              className="mt-0.5 h-9 w-full rounded-[6px] border border-hairline bg-obsidian px-2 text-right font-num text-[14px] font-semibold text-chalk focus:border-brass focus:outline-none"
            />
          </div>
          <div className="col-span-1 pb-2 text-center text-[11px] text-pewter">→</div>
          <div className="col-span-5">
            <label htmlFor="counter-current-games" className="block text-[10px] text-pewter">
              現在G
            </label>
            <input
              id="counter-current-games"
              type="text"
              inputMode="numeric"
              value={currentGamesText}
              onFocus={onFocusCurrentGames}
              onChange={(e) => onChangeCurrentGamesText(e.target.value.replace(/[^\d]/g, ''))}
              onBlur={onBlurCurrentGames}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              }}
              placeholder="現在G"
              className="mt-0.5 h-9 w-full rounded-[6px] border border-hairline bg-obsidian px-2 text-right font-num text-[14px] font-semibold text-chalk placeholder:font-sans placeholder:text-[11px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* 展開：直近の投資ログ */}
      {logsDrawerOpen && (
        <div className="mt-2 border-t border-hairline pt-2">
          <div className="flex items-center justify-between text-[10px] text-pewter">
            <span>直近の投資ログ</span>
            <span>自動保存済み</span>
          </div>
          {recentLogs.length === 0 ? (
            <p className="mt-1 text-[11px] text-pewter/60">まだ投資の記録はありません</p>
          ) : (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {recentLogs.map((log) => (
                <span
                  key={log.id}
                  className="inline-flex items-center gap-1 rounded-[5px] border border-hairline bg-obsidian px-1.5 py-0.5 font-num text-[11px]"
                >
                  <span className="text-pewter">{formatTimeHM(log.at)}</span>
                  <span className={log.amount > 0 ? 'font-semibold text-chalk' : 'text-crimson'}>
                    {log.amount > 0 ? `+${log.amount / 1000}k` : `${log.amount / 1000}k`}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
