import { LayoutGrid, List, Plus, RotateCcw } from 'lucide-react';
import { SettingBadges } from '../../components/SettingTagSelector';
import type { SessionCounterPayload, SessionRecord } from '../../db/types';
import {
  formatMedals,
  formatTimeHM,
  formatYen,
  type SameDayInvestmentSummary,
} from '../session/calculations';
import { HapticTapControl } from './haptics';

export type SummaryOverlaySheet = 'invest' | 'games' | 'medals' | null;

interface CounterSummaryPanelProps {
  session: SessionRecord;
  payload: SessionCounterPayload;
  sameDayInvestment: SameDayInvestmentSummary;
  activeSheet: SummaryOverlaySheet;
  medalsText: string;
  carryInMedals: number | null;
  currentMedals: number | null;
  estimatedMedalYen: number | null;
  undoCount: number;
  isMinus: boolean;
  hasCountItems: boolean;
  viewMode: 'tile' | 'list';
  addingItem: boolean;
  startGamesText: string;
  currentGamesText: string;
  recentLogs: SessionRecord['investmentLogs'];
  onOpenRecords?: () => void;
  onChangeActiveSheet: (sheet: SummaryOverlaySheet) => void;
  onToggleAddItem: () => void;
  onChangeMedalsText: (value: string) => void;
  onCommitMedalsText: (value: string) => void;
  onSetZeroMedals: () => void;
  onAdjustMedals: (delta: number) => void;
  onIncrementGames: (delta: number) => void;
  onUndo: () => void;
  onToggleTapMode: () => void;
  onToggleViewMode: () => void;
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
  activeSheet,
  medalsText,
  carryInMedals,
  currentMedals,
  estimatedMedalYen,
  undoCount,
  isMinus,
  hasCountItems,
  viewMode,
  addingItem,
  startGamesText,
  currentGamesText,
  recentLogs,
  onOpenRecords,
  onChangeActiveSheet,
  onToggleAddItem,
  onChangeMedalsText,
  onCommitMedalsText,
  onSetZeroMedals,
  onAdjustMedals,
  onIncrementGames,
  onUndo,
  onToggleTapMode,
  onToggleViewMode,
  onFocusStartGames,
  onChangeStartGamesText,
  onBlurStartGames,
  onFocusCurrentGames,
  onChangeCurrentGamesText,
  onBlurCurrentGames,
}: CounterSummaryPanelProps) {
  const sheetTitle =
    activeSheet === 'invest'
      ? `投資履歴（${formatTimeHM(session.startedAt)}〜）`
      : activeSheet === 'games'
        ? '消化G数の調整'
        : '持ちメダルの調整';

  return (
    <>
      {/* 1行3列コンパクトサマリー */}
      <section className="grid grid-cols-3 divide-x divide-hairline overflow-hidden rounded-[14px] border border-hairline bg-panel shadow-[var(--ios-card-shadow)]">
        <button
          type="button"
          onClick={() => onChangeActiveSheet('invest')}
          aria-label="総投資・履歴を開く"
          className="px-2.5 py-2 text-left active:bg-panel-raised"
        >
          <div className="flex items-center justify-between gap-1 text-[10px] text-pewter">
            <span className="truncate">
              {sameDayInvestment.otherMachineCount > 0 ? 'この台' : '総投資'}
            </span>
            <span className="shrink-0 text-brass">▾</span>
          </div>
          <div className="mt-0.5 truncate font-num text-[17px] font-bold leading-tight text-chalk">
            {formatYen(session.myInvestment)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeActiveSheet('games')}
          aria-label="消化G数を編集"
          className="px-2.5 py-2 text-left active:bg-panel-raised"
        >
          <div className="flex items-center justify-between gap-1 text-[10px] text-pewter">
            <span>消化G</span>
            <span className="shrink-0 text-brass">編集</span>
          </div>
          <div className="mt-0.5 truncate font-num text-[17px] font-bold leading-tight text-jade">
            {payload.totalGames !== null ? payload.totalGames.toLocaleString('ja-JP') : '—'}
            <span className="ml-0.5 text-[10px] font-normal text-pewter">G</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeActiveSheet('medals')}
          aria-label="持ちメダルを編集"
          className="px-2.5 py-2 text-left active:bg-panel-raised"
        >
          <div className="flex items-center justify-between gap-1 text-[10px] text-pewter">
            <span>持ち玉</span>
            <span className="shrink-0 text-brass">編集</span>
          </div>
          <div className="mt-0.5 truncate font-num text-[17px] font-bold leading-tight text-chalk">
            {currentMedals !== null ? currentMedals.toLocaleString('ja-JP') : '—'}
            <span className="ml-0.5 text-[10px] font-normal text-pewter">枚</span>
          </div>
        </button>
      </section>

      {/* コンパクト操作行（1行） */}
      <div className="flex items-center justify-between gap-1.5 px-0.5">
        <div className="flex min-w-0 items-center gap-1.5">
          {isMinus ? (
            <span className="truncate text-[11px] font-semibold text-crimson">
              −1 修正モード中
            </span>
          ) : (session.confirmedSetting || session.estimatedSetting) && onOpenRecords ? (
            <button
              type="button"
              onClick={onOpenRecords}
              aria-label="履歴・設定メモを開く"
              className="inline-flex items-center"
            >
              <SettingBadges
                confirmedSetting={session.confirmedSetting}
                estimatedSetting={session.estimatedSetting}
                size="sm"
              />
            </button>
          ) : (
            <span className="truncate text-[11px] font-semibold text-pewter">
              小役・判別
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={undoCount === 0}
            onClick={onUndo}
            aria-label="直前のカウントを取り消す"
            className="hit-44 inline-flex h-8 items-center gap-1 rounded-[7px] border border-hairline bg-panel px-2.5 text-[11px] font-semibold text-pewter active:text-chalk disabled:opacity-40"
          >
            <RotateCcw className="h-3 w-3" />
            <span>戻す</span>
          </button>

          <button
            type="button"
            onClick={onToggleTapMode}
            className={`hit-44 flex h-8 items-center rounded-[7px] border px-2.5 text-[11px] font-semibold transition-colors ${
              isMinus
                ? 'border-crimson bg-crimson/20 text-crimson'
                : 'border-hairline bg-panel text-pewter active:text-chalk'
            }`}
          >
            {isMinus ? '−1中' : '−1'}
          </button>

          {hasCountItems && (
            <button
              type="button"
              onClick={onToggleViewMode}
              aria-label={viewMode === 'tile' ? '詳細リスト表示へ切替' : 'タイル表示へ切替'}
              className="hit-44 flex h-8 w-8 items-center justify-center rounded-[7px] border border-hairline bg-panel text-pewter active:text-chalk"
            >
              {viewMode === 'tile' ? (
                <List className="h-3.5 w-3.5" />
              ) : (
                <LayoutGrid className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleAddItem}
            className={`hit-44 inline-flex h-8 items-center gap-0.5 rounded-[7px] border px-2.5 text-[11px] font-semibold ${
              addingItem
                ? 'border-brass bg-brass/15 text-brass'
                : 'border-hairline bg-panel text-brass active:bg-panel-raised'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>追加</span>
          </button>
        </div>
      </div>

      {/* サマリーセルタップ時の軽量オーバーレイシート */}
      {activeSheet !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={sheetTitle}
          onClick={() => onChangeActiveSheet(null)}
          className="sheet-backdrop fixed inset-0 z-40 flex items-end justify-center bg-black/55"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="sheet-panel safe-bottom w-full max-w-[480px] space-y-3 rounded-t-[20px] border-t border-hairline bg-panel p-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[14px] font-bold text-chalk">{sheetTitle}</h3>
              <button
                type="button"
                onClick={() => onChangeActiveSheet(null)}
                className="hit-44 h-8 rounded-full bg-obsidian px-3 text-[12px] font-semibold text-pewter active:text-chalk"
              >
                閉じる
              </button>
            </div>

            {activeSheet === 'invest' && (
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between rounded-[10px] border border-hairline bg-obsidian px-3 py-2.5">
                  <span className="text-[12px] text-pewter">本日総投資</span>
                  <span className="font-num text-[18px] font-bold text-chalk">
                    {formatYen(sameDayInvestment.totalInvestment)}
                  </span>
                </div>
                {sameDayInvestment.otherMachineCount > 0 && (
                  <p className="font-num text-[11.5px] text-brass">
                    {sameDayInvestment.currentMachineIndex}台目（他台{' '}
                    {formatYen(sameDayInvestment.otherInvestment)}）
                  </p>
                )}
                {recentLogs.length === 0 ? (
                  <p className="py-2 text-center text-[12px] text-pewter">
                    まだ投資の記録はありません
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {recentLogs.map((log) => (
                      <span
                        key={log.id}
                        className="inline-flex items-center gap-1 rounded-[6px] border border-hairline bg-obsidian px-2 py-1 font-num text-[11.5px]"
                      >
                        <span className="text-pewter">{formatTimeHM(log.at)}</span>
                        <span
                          className={
                            log.amount > 0 ? 'font-semibold text-chalk' : 'text-crimson'
                          }
                        >
                          {log.amount > 0 ? `+${log.amount / 1000}k` : `${log.amount / 1000}k`}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeSheet === 'games' && (
              <div className="space-y-3">
                <div className="grid grid-cols-11 items-end gap-1.5">
                  <div className="col-span-5">
                    <label htmlFor="counter-start-games" className="block text-[11px] text-pewter">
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
                      className="mt-1 h-10 w-full rounded-[8px] border border-hairline bg-obsidian px-2.5 text-right font-num text-[15px] font-semibold text-chalk focus:border-brass focus:outline-none"
                    />
                  </div>
                  <div className="col-span-1 pb-2.5 text-center text-[12px] text-pewter">→</div>
                  <div className="col-span-5">
                    <label htmlFor="counter-current-games" className="block text-[11px] text-pewter">
                      現在G
                    </label>
                    <input
                      id="counter-current-games"
                      type="text"
                      inputMode="numeric"
                      value={currentGamesText}
                      onFocus={onFocusCurrentGames}
                      onChange={(e) =>
                        onChangeCurrentGamesText(e.target.value.replace(/[^\d]/g, ''))
                      }
                      onBlur={onBlurCurrentGames}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                      }}
                      placeholder="現在G"
                      className="mt-1 h-10 w-full rounded-[8px] border border-hairline bg-obsidian px-2.5 text-right font-num text-[15px] font-semibold text-chalk placeholder:font-sans placeholder:text-[11px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  <HapticTapControl
                    vibrateMs={10}
                    ariaLabel="現在Gを100減算"
                    onTap={() => onIncrementGames(-100)}
                    className="tactile-key flex h-10 items-center justify-center rounded-[8px] border border-hairline bg-obsidian font-num text-[12px] font-semibold text-pewter active:text-chalk"
                  >
                    -100G
                  </HapticTapControl>
                  <HapticTapControl
                    vibrateMs={10}
                    ariaLabel="現在Gに50加算"
                    onTap={() => onIncrementGames(50)}
                    className="tactile-key flex h-10 items-center justify-center rounded-[8px] border border-hairline bg-panel-raised font-num text-[12px] font-semibold text-chalk"
                  >
                    +50G
                  </HapticTapControl>
                  <HapticTapControl
                    vibrateMs={10}
                    ariaLabel="現在Gに100加算"
                    onTap={() => onIncrementGames(100)}
                    className="tactile-key flex h-10 items-center justify-center rounded-[8px] border border-hairline bg-panel-raised font-num text-[12px] font-semibold text-chalk"
                  >
                    +100G
                  </HapticTapControl>
                  <HapticTapControl
                    vibrateMs={10}
                    ariaLabel="現在Gに500加算"
                    onTap={() => onIncrementGames(500)}
                    className="tactile-key flex h-10 items-center justify-center rounded-[8px] border border-hairline bg-panel-raised font-num text-[12px] font-semibold text-chalk"
                  >
                    +500G
                  </HapticTapControl>
                </div>
              </div>
            )}

            {activeSheet === 'medals' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  {carryInMedals !== null && (
                    <span className="rounded-[5px] border border-brass/35 bg-brass/10 px-2 py-0.5 font-num font-semibold text-brass">
                      持込 {formatMedals(carryInMedals)}
                    </span>
                  )}
                  {estimatedMedalYen !== null && (
                    <span className="ml-auto font-num text-pewter">
                      換算 ≒ {formatYen(estimatedMedalYen)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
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
                      className="h-10 w-full rounded-[8px] border border-hairline bg-obsidian pr-8 pl-3 text-right font-num text-[16px] font-semibold text-chalk placeholder:font-sans placeholder:text-[12px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[12px] text-pewter">
                      枚
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onSetZeroMedals}
                    className="h-10 shrink-0 rounded-[8px] border border-hairline bg-obsidian px-3 text-[12px] font-semibold text-pewter active:text-chalk"
                  >
                    0枚
                  </button>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {([-500, -100, 100, 500, 1000] as const).map((delta) => (
                    <HapticTapControl
                      key={delta}
                      vibrateMs={10}
                      ariaLabel={`持ちメダルを${delta > 0 ? `+${delta}` : delta}枚`}
                      onTap={() => onAdjustMedals(delta)}
                      className={`tactile-key flex h-9 items-center justify-center rounded-[7px] border font-num text-[11.5px] font-semibold ${
                        delta < 0
                          ? 'border-hairline bg-obsidian text-pewter active:text-chalk'
                          : 'border-brass/35 bg-brass/12 text-chalk active:bg-brass/20'
                      }`}
                    >
                      {delta > 0 ? `+${delta}` : delta}
                    </HapticTapControl>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
