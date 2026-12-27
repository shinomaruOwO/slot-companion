import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Pencil } from 'lucide-react';
import {
  renameHallAcrossSessions,
  renameMachineAcrossSessions,
} from '../../db/repositories';
import type { SessionRecord } from '../../db/types';
import { AmountText } from '../../components/AmountText';
import { BottomSheet } from '../../components/BottomSheet';
import { formatYen } from '../session/calculations';
import {
  buildCumulativeSeriesFromSessions,
  calcSessionBestWorst,
  type BreakdownItem,
  type ProfitBasis,
} from './analytics';
import { SlumpLineChart } from './SlumpLineChart';
import { SessionCompactList } from './AnalyticsBreakdowns';

export interface DrilldownTarget {
  kind: 'machine' | 'hall';
  label: string;
}

interface BreakdownDrilldownSheetProps {
  drilldown: DrilldownTarget | null;
  scopeTitle: string;
  profitBasis: ProfitBasis;
  stat: BreakdownItem | null;
  sessions: SessionRecord[];
  isUnlinkedMachine?: boolean;
  isUnlinkedHall?: boolean;
  onRequestCatalogMigrate?: (sourceMachineName: string) => void;
  onRequestHallCatalogMigrate?: (sourceHallName: string) => void;
  onClose: () => void;
  onRenamed: (nextLabel: string) => void;
  onSelectSession: (session: SessionRecord) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function BreakdownDrilldownSheet({
  drilldown,
  scopeTitle,
  profitBasis,
  stat,
  sessions,
  isUnlinkedMachine = false,
  isUnlinkedHall = false,
  onRequestCatalogMigrate,
  onRequestHallCatalogMigrate,
  onClose,
  onRenamed,
  onSelectSession,
  onNotify,
}: BreakdownDrilldownSheetProps) {
  const [renaming, setRenaming] = useState(false);
  const [renameText, setRenameText] = useState('');

  useEffect(() => {
    setRenaming(false);
    setRenameText(drilldown?.label ?? '');
  }, [drilldown]);

  const series = useMemo(
    () => buildCumulativeSeriesFromSessions(sessions, profitBasis),
    [sessions, profitBasis]
  );

  const sessionExtremes = useMemo(
    () => calcSessionBestWorst(sessions, profitBasis),
    [sessions, profitBasis]
  );

  const handleRenameSubmit = async () => {
    if (!drilldown) return;
    const next = renameText.trim();
    if (!next || next === drilldown.label) {
      setRenaming(false);
      return;
    }
    const updatedCount =
      drilldown.kind === 'machine'
        ? await renameMachineAcrossSessions(drilldown.label, next)
        : await renameHallAcrossSessions(drilldown.label, next);
    setRenaming(false);
    onRenamed(next);
    onNotify(`${updatedCount}件の記録を「${next}」に統一しました`);
  };

  return (
    <BottomSheet
      open={drilldown !== null}
      onClose={onClose}
      title={drilldown?.label ?? ''}
      subtitle={`${scopeTitle}・${drilldown?.kind === 'machine' ? '機種別詳細' : '店舗別詳細'}（${profitBasis === 'personal' ? '個人実収支' : '台収支'}）`}
    >
      {drilldown && !stat && (
        <div className="rounded-[10px] border border-dashed border-hairline bg-obsidian/60 px-4 py-8 text-center text-[13px] text-pewter">
          この期間の実戦履歴はまだありません
        </div>
      )}
      {drilldown && stat && (
        <div className="space-y-4">
          {drilldown.kind === 'machine' && isUnlinkedMachine && onRequestCatalogMigrate && (
            <div
              className="rounded-[10px] border p-3"
              style={{
                borderColor: 'var(--warn-border)',
                backgroundColor: 'var(--warn-bg)',
              }}
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: 'var(--warn-text)' }}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-bold" style={{ color: 'var(--warn-text)' }}>
                    機種一覧に未連携の機種名です
                  </div>
                  <p className="mt-0.5 text-[11.5px] leading-snug text-pewter">
                    全期間の同じ機種名を機種一覧の正式名へまとめて変更できます（お気に入りへの自動登録は行いません）。
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onRequestCatalogMigrate(drilldown.label)}
                className="mt-2.5 h-10 w-full rounded-[8px] bg-brass px-3.5 text-[13px] font-bold text-on-brass active:bg-brass-pressed"
              >
                この台に変更する（機種一覧から選択）
              </button>
            </div>
          )}

          {drilldown.kind === 'hall' && isUnlinkedHall && onRequestHallCatalogMigrate && (
            <div
              className="rounded-[10px] border p-3"
              style={{
                borderColor: 'var(--warn-border)',
                backgroundColor: 'var(--warn-bg)',
              }}
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: 'var(--warn-text)' }}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-bold" style={{ color: 'var(--warn-text)' }}>
                    店舗一覧に未連携の店舗名です
                  </div>
                  <p className="mt-0.5 text-[11.5px] leading-snug text-pewter">
                    全期間の同じ店舗名を店舗一覧の正式名へまとめて変更できます（お気に入りへの自動登録は行いません）。
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onRequestHallCatalogMigrate(drilldown.label)}
                className="mt-2.5 h-10 w-full rounded-[8px] bg-brass px-3.5 text-[13px] font-bold text-on-brass active:bg-brass-pressed"
              >
                この店舗に変更する（店舗一覧から選択）
              </button>
            </div>
          )}

          {/* 名寄せ（表記統一・一括リネーム） */}
          <div className="rounded-[8px] border border-hairline bg-obsidian p-3">
            {!renaming ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] text-pewter">表記ゆれの整理・統合</span>
                <button
                  type="button"
                  onClick={() => {
                    setRenameText(drilldown.label);
                    setRenaming(true);
                  }}
                  className="inline-flex h-9 items-center gap-1 rounded-[8px] border border-hairline bg-panel px-3 text-[12px] font-medium text-brass"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  名称を一括変更
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-[11px] text-pewter">
                  全期間の同じ名称をまとめて変更（既存名にすると統合されます）
                </label>
                <input
                  type="text"
                  value={renameText}
                  onChange={(e) => setRenameText(e.target.value)}
                  className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk focus:border-brass focus:outline-none"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setRenaming(false)}
                    className="h-9 flex-1 rounded-[6px] border border-hairline bg-panel text-[12px] text-pewter"
                  >
                    キャンセル
                  </button>
                  <button
                    type="button"
                    onClick={handleRenameSubmit}
                    className="h-9 flex-1 rounded-[6px] bg-brass text-[12px] font-bold text-on-brass"
                  >
                    一括変更する
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* サマリー */}
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[8px] border border-hairline bg-hairline">
            <div className="bg-obsidian px-3.5 py-2.5">
              <div className="text-[11px] text-pewter">合計収支</div>
              <AmountText amount={stat.profit} className="mt-0.5 block text-[20px] font-bold" />
            </div>
            <div className="bg-obsidian px-3.5 py-2.5">
              <div className="text-[11px] text-pewter">勝率 / 平均</div>
              <div className="mt-0.5 font-num text-[14px] font-semibold text-chalk">
                {stat.winRate}%（{stat.wins}勝{stat.losses}敗）
              </div>
              <div className="font-num text-[11px] text-pewter">
                平均 {formatYen(stat.avgProfit, { showSign: true })}
              </div>
            </div>
            <div className="bg-obsidian px-3.5 py-2">
              <div className="text-[11px] text-pewter">
                {drilldown.kind === 'machine' && sessions.some((s) => (s.carryInMedals ?? 0) > 0)
                  ? '実質投資 / 実質回収'
                  : '総投資 / 総回収'}
              </div>
              <div className="mt-0.5 font-num text-[12px] text-chalk">
                {formatYen(stat.investment)} / {formatYen(stat.recovery)}
              </div>
            </div>
            <div className="bg-obsidian px-3.5 py-2">
              <div className="text-[11px] text-pewter">回収率</div>
              <div
                className={`mt-0.5 font-num text-[15px] font-semibold ${
                  stat.returnRate === null
                    ? 'text-pewter'
                    : stat.returnRate >= 100
                      ? 'text-jade'
                      : 'text-crimson'
                }`}
              >
                {stat.returnRate === null ? '—' : `${stat.returnRate.toFixed(1)}%`}
              </div>
            </div>
            <button
              type="button"
              disabled={!sessionExtremes.bestSessionWin}
              onClick={() =>
                sessionExtremes.bestSessionWin &&
                onSelectSession(sessionExtremes.bestSessionWin.session)
              }
              className="bg-obsidian px-3.5 py-2 text-left active:bg-panel disabled:cursor-default"
            >
              <div className="text-[11px] text-pewter">最高勝ち（1台）</div>
              {sessionExtremes.bestSessionWin ? (
                <>
                  <AmountText
                    amount={sessionExtremes.bestSessionWin.profit}
                    className="mt-0.5 block text-[15px] font-bold"
                  />
                  <div className="mt-0.5 truncate font-num text-[10px] text-pewter">
                    {sessionExtremes.bestSessionWin.dateKey}
                    {drilldown.kind === 'hall'
                      ? ` / ${sessionExtremes.bestSessionWin.machineName}`
                      : ''}
                  </div>
                </>
              ) : (
                <div className="mt-0.5 font-num text-[14px] text-pewter">—</div>
              )}
            </button>
            <button
              type="button"
              disabled={!sessionExtremes.worstSessionLoss}
              onClick={() =>
                sessionExtremes.worstSessionLoss &&
                onSelectSession(sessionExtremes.worstSessionLoss.session)
              }
              className="bg-obsidian px-3.5 py-2 text-left active:bg-panel disabled:cursor-default"
            >
              <div className="text-[11px] text-pewter">最大負け（1台）</div>
              {sessionExtremes.worstSessionLoss ? (
                <>
                  <AmountText
                    amount={sessionExtremes.worstSessionLoss.profit}
                    className="mt-0.5 block text-[15px] font-bold"
                  />
                  <div className="mt-0.5 truncate font-num text-[10px] text-pewter">
                    {sessionExtremes.worstSessionLoss.dateKey}
                    {drilldown.kind === 'hall'
                      ? ` / ${sessionExtremes.worstSessionLoss.machineName}`
                      : ''}
                  </div>
                </>
              ) : (
                <div className="mt-0.5 font-num text-[14px] text-pewter">—</div>
              )}
            </button>
          </div>

          {/* 推移グラフ */}
          {series.length >= 2 && (
            <div className="overflow-hidden rounded-[8px] border border-hairline">
              <SlumpLineChart points={series} />
            </div>
          )}

          {/* 実戦一覧 */}
          <div>
            <h3 className="mb-2 text-[12px] font-semibold text-pewter">
              実戦履歴（{sessions.length}件・タップで編集）
            </h3>
            <SessionCompactList
              sessions={sessions}
              basis={profitBasis}
              onSelect={onSelectSession}
            />
          </div>
        </div>
      )}
    </BottomSheet>
  );
}
