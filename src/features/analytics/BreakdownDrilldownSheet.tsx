import { useEffect, useMemo, useState } from 'react';
import { Pencil } from 'lucide-react';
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
      {drilldown && stat && (
        <div className="space-y-4">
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
                  className="inline-flex items-center gap-1 rounded-[6px] border border-hairline bg-panel px-2.5 py-1 text-[12px] font-medium text-brass"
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
                    className="h-9 flex-1 rounded-[6px] bg-brass text-[12px] font-bold text-obsidian"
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
              <div className="text-[11px] text-pewter">総投資 / 総回収</div>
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
