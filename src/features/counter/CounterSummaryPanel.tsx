import { ChevronRight, LayoutGrid, List, Plus, RotateCcw, Users } from 'lucide-react';
import { BottomSheet } from '../../components/BottomSheet';
import { SettingBadges } from '../../components/SettingTagSelector';
import type { SessionCounterPayload, SessionRecord } from '../../db/types';
import {
  formatMedals,
  formatYen,
  type SameDayPlaySummary,
} from '../session/calculations';
import { SameDayProgressSheet } from '../session/SameDayProgressSheet';
import { HapticTapControl } from './haptics';

export type SummaryOverlaySheet = 'invest' | 'games' | 'medals' | null;

interface CounterSummaryPanelProps {
  session: SessionRecord;
  payload: SessionCounterPayload;
  sameDayPlay: SameDayPlaySummary;
  investReceipt?: { id: number; text: string; tone: 'plus' | 'minus' } | null;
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
  hideToolbar?: boolean;
  startGamesText: string;
  currentGamesText: string;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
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
  sameDayPlay,
  investReceipt = null,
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
  hideToolbar = false,
  startGamesText,
  currentGamesText,
  onNotify,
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
    activeSheet === 'games' ? '消化G数の調整' : '持ちメダルの調整';
  const isMultiMachine = sameDayPlay.otherMachineCount > 0;
  const showDayStrip =
    isMultiMachine ||
    sameDayPlay.isGroupDay ||
    carryInMedals !== null ||
    sameDayPlay.storedMedalInvestment > 0;
  const medalDiff =
    carryInMedals !== null && currentMedals !== null ? currentMedals - carryInMedals : null;

  return (
    <>
      {/* 1行3列コンパクトサマリー（iOS Inset Grouped）＋ 本日トータル帯 */}
      <section className="overflow-hidden rounded-[18px] bg-panel shadow-[var(--ios-card-shadow)]">
        {showDayStrip && (
          <button
            type="button"
            onClick={() => onChangeActiveSheet('invest')}
            aria-label="本日の投資・稼働タイムラインを開く"
            className="flex w-full items-center justify-between gap-2 border-b border-hairline bg-brass/10 px-3 py-1.5 text-left active:bg-brass/16"
          >
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
              <span className="inline-flex shrink-0 items-center gap-1 font-bold text-brass">
                {sameDayPlay.isGroupDay && <Users className="h-3 w-3 shrink-0" />}
                <span>
                  {sameDayPlay.isGroupDay ? 'ノリ打ち' : '本日'} {sameDayPlay.currentMachineIndex}台目
                </span>
              </span>
              {isMultiMachine && (
                <span className="truncate font-num text-pewter">
                  この台 {formatYen(session.myInvestment)}
                </span>
              )}
              {sameDayPlay.storedMedalInvestment > 0 && (
                <span className="truncate font-num text-jade">
                  現金{formatYen(sameDayPlay.cashInvestment)}＋貯{formatMedals(sameDayPlay.storedMedalInvestment)}
                </span>
              )}
              {sameDayPlay.confirmedRecoveryTotalYen > 0 && (
                <span className="truncate font-num text-jade">
                  回収済 {formatYen(sameDayPlay.confirmedRecoveryTotalYen)}
                </span>
              )}
            </div>
            <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-brass">
              <span>内訳</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </span>
          </button>
        )}

        <div className="grid grid-cols-3 divide-x divide-hairline">
          <button
            type="button"
            onClick={() => onChangeActiveSheet('invest')}
            aria-label="本日総投資・稼働タイムラインを開く"
            className={`relative px-3 py-2.5 text-left transition-colors active:bg-panel-raised/60 ${
              investReceipt
                ? investReceipt.tone === 'minus'
                  ? 'counter-flash-minus'
                  : 'counter-flash-plus'
                : ''
            }`}
          >
            <div className="flex items-center justify-between gap-1 text-[10.5px] font-medium text-pewter">
              <span className="truncate">
                {isMultiMachine ? '本日総投資' : '総投資'}
              </span>
              {investReceipt ? (
                <span
                  key={investReceipt.id}
                  className={`shrink-0 rounded-[4px] px-1 py-0.2 font-num text-[9.5px] font-bold ${
                    investReceipt.tone === 'minus'
                      ? 'bg-crimson/18 text-crimson'
                      : 'bg-brass/18 text-brass'
                  }`}
                >
                  {investReceipt.text}
                </span>
              ) : (
                <span className="shrink-0 text-brass">▾</span>
              )}
            </div>
            <div className="mt-0.5 truncate font-num text-[17px] font-bold leading-tight text-chalk">
              {formatYen(sameDayPlay.totalInvestment)}
            </div>
            {isMultiMachine && (
              <div className="mt-0.5 truncate font-num text-[10px] text-pewter">
                他台 {formatYen(sameDayPlay.otherInvestment)}
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() => onChangeActiveSheet('games')}
            aria-label="消化G数を編集"
            className="px-3 py-2.5 text-left transition-colors active:bg-panel-raised/60"
          >
            <div className="flex items-center justify-between gap-1 text-[10.5px] font-medium text-pewter">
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
            className="px-3 py-2.5 text-left transition-colors active:bg-panel-raised/60"
          >
            <div className="flex items-center justify-between gap-1 text-[10.5px] font-medium text-pewter">
              <span>持ち玉</span>
              <span className="shrink-0 text-brass">編集</span>
            </div>
            <div className="mt-0.5 truncate font-num text-[17px] font-bold leading-tight text-chalk">
              {currentMedals !== null ? currentMedals.toLocaleString('ja-JP') : '—'}
              <span className="ml-0.5 text-[10px] font-normal text-pewter">枚</span>
            </div>
            {carryInMedals !== null && (
              <div className="mt-0.5 truncate font-num text-[10px] text-pewter">
                持込{carryInMedals.toLocaleString('ja-JP')}
                {medalDiff !== null && (
                  <span
                    className={`ml-1 font-semibold ${
                      medalDiff >= 0 ? 'text-jade' : 'text-crimson'
                    }`}
                  >
                    ({medalDiff >= 0 ? '+' : ''}
                    {medalDiff.toLocaleString('ja-JP')})
                  </span>
                )}
              </div>
            )}
          </button>
        </div>
      </section>

      {/* コンパクト操作行（hideToolbar 時は親側で下部親指ゾーンに配置） */}
      {!hideToolbar && (
      <div className="flex items-center justify-between gap-1.5 px-1">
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
          ) : onOpenRecords ? (
            <button
              type="button"
              onClick={onOpenRecords}
              aria-label="設定推測・履歴メモを開く"
              className="hit-44 inline-flex h-9 items-center gap-1 rounded-[8px] px-2 text-[11.5px] font-semibold text-brass active:bg-panel"
            >
              <span>設定・メモ</span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          ) : (
            <span className="truncate text-[11.5px] font-medium text-pewter">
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
            className="hit-44 inline-flex h-9 items-center gap-1 rounded-[8px] bg-panel px-2.5 text-[12px] font-semibold text-pewter shadow-xs active:opacity-75 disabled:opacity-35"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>戻す</span>
          </button>

          <button
            type="button"
            onClick={onToggleTapMode}
            className={`hit-44 flex h-9 items-center rounded-[8px] px-2.5 text-[12px] font-semibold shadow-xs transition-colors ${
              isMinus
                ? 'bg-crimson/18 text-crimson ring-1 ring-crimson/40'
                : 'bg-panel text-pewter active:text-chalk'
            }`}
          >
            {isMinus ? '−1中' : '−1'}
          </button>

          {hasCountItems && (
            <button
              type="button"
              onClick={onToggleViewMode}
              aria-label={viewMode === 'tile' ? '詳細リスト表示へ切替' : 'タイル表示へ切替'}
              className="hit-44 flex h-9 w-9 items-center justify-center rounded-[8px] bg-panel text-pewter shadow-xs active:text-chalk"
            >
              {viewMode === 'tile' ? (
                <List className="h-4 w-4" />
              ) : (
                <LayoutGrid className="h-4 w-4" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleAddItem}
            className={`hit-44 inline-flex h-9 items-center gap-0.5 rounded-[8px] px-2.5 text-[12px] font-semibold shadow-xs ${
              addingItem
                ? 'bg-brass/18 text-brass'
                : 'bg-panel text-brass active:opacity-75'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>追加</span>
          </button>
        </div>
      </div>
      )}

      {/* 投資タップ時：本日の投資・稼働タイムラインシート */}
      <SameDayProgressSheet
        open={activeSheet === 'invest'}
        session={session}
        summary={sameDayPlay}
        onClose={() => onChangeActiveSheet(null)}
        onNotify={onNotify}
      />

      {/* 消化G・持ち玉タップ時の統一 BottomSheet */}
      <BottomSheet
        open={activeSheet === 'games' || activeSheet === 'medals'}
        onClose={() => onChangeActiveSheet(null)}
        title={sheetTitle}
        footer={
          <button
            type="button"
            onClick={() => {
              if (activeSheet === 'games') {
                onBlurStartGames();
                onBlurCurrentGames();
              } else if (activeSheet === 'medals') {
                onCommitMedalsText(medalsText);
              }
              onChangeActiveSheet(null);
            }}
            className="h-11 w-full rounded-[10px] bg-brass text-[14px] font-bold text-on-brass active:bg-brass-pressed"
          >
            完了
          </button>
        }
      >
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
                  className="mt-1 h-10 w-full rounded-[10px] border border-hairline bg-obsidian px-2.5 text-right font-num text-[15px] font-semibold text-chalk focus:border-brass focus:outline-none"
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
                  className="mt-1 h-10 w-full rounded-[10px] border border-hairline bg-obsidian px-2.5 text-right font-num text-[15px] font-semibold text-chalk placeholder:font-sans placeholder:text-[11px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              <HapticTapControl
                vibrateMs={10}
                ariaLabel="現在Gを100減算"
                onTap={() => onIncrementGames(-100)}
                className="flex h-10 items-center justify-center rounded-[12px] bg-panel-raised/60 font-num text-[12px] font-semibold text-pewter active:scale-95 active:text-chalk"
              >
                -100G
              </HapticTapControl>
              <HapticTapControl
                vibrateMs={10}
                ariaLabel="現在Gに50加算"
                onTap={() => onIncrementGames(50)}
                className="flex h-10 items-center justify-center rounded-[12px] bg-brass/14 font-num text-[12px] font-semibold text-brass active:scale-95"
              >
                +50G
              </HapticTapControl>
              <HapticTapControl
                vibrateMs={10}
                ariaLabel="現在Gに100加算"
                onTap={() => onIncrementGames(100)}
                className="flex h-10 items-center justify-center rounded-[12px] bg-brass/14 font-num text-[12px] font-semibold text-brass active:scale-95"
              >
                +100G
              </HapticTapControl>
              <HapticTapControl
                vibrateMs={10}
                ariaLabel="現在Gに500加算"
                onTap={() => onIncrementGames(500)}
                className="flex h-10 items-center justify-center rounded-[12px] bg-brass/14 font-num text-[12px] font-semibold text-brass active:scale-95"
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
                <span className="rounded-full bg-brass/12 px-2.5 py-0.5 font-num font-semibold text-brass">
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
                  className="h-10 w-full rounded-[10px] border border-hairline bg-obsidian pr-8 pl-3 text-right font-num text-[16px] font-semibold text-chalk placeholder:font-sans placeholder:text-[12px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[12px] text-pewter">
                  枚
                </span>
              </div>
              <button
                type="button"
                onClick={onSetZeroMedals}
                className="h-10 shrink-0 rounded-[10px] bg-panel-raised/70 px-3 text-[12px] font-semibold text-pewter active:text-chalk"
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
                  className={`flex h-9 items-center justify-center rounded-[10px] font-num text-[11.5px] font-semibold active:scale-95 ${
                    delta < 0
                      ? 'bg-panel-raised/60 text-pewter active:text-chalk'
                      : 'bg-brass/14 text-brass'
                  }`}
                >
                  {delta > 0 ? `+${delta}` : delta}
                </HapticTapControl>
              ))}
            </div>
          </div>
        )}
      </BottomSheet>
    </>
  );
}
