import { Users } from 'lucide-react';
import { AmountText } from '../../components/AmountText';
import { FavoriteStar } from '../../components/FavoriteStar';
import { useDesignPref } from '../../hooks/useDesignPref';
import { formatYen } from '../session/calculations';
import type { GroupAffinitySummary } from './analytics';

interface GroupAffinityPanelProps {
  affinity: GroupAffinitySummary;
}

export function GroupAffinityPanel({ affinity }: GroupAffinityPanelProps) {
  const isRefined = useDesignPref() === 'refined';
  if (affinity.groupDaysCount === 0) {
    return (
      <div className="border-b border-hairline bg-obsidian px-4 py-10 text-center">
        <p className="text-[13px] text-pewter">この期間のノリ打ちデータはまだありません</p>
        <p className="mt-1 text-[11px] text-pewter/70">
          マイリスト画面でメンバー登録し、当日リストの「ノリ精算」から記録すると相性が集計されます
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 border-b border-hairline bg-obsidian px-4 py-4 lg:grid lg:grid-cols-[minmax(320px,0.9fr)_minmax(0,1.4fr)] lg:items-start lg:gap-4 lg:space-y-0 lg:border-b-0 lg:p-5">
      {/* ノリ打ち累計精算バランス */}
      <div className="overflow-hidden rounded-[8px] border border-hairline bg-panel">
        <div className="flex items-center justify-between border-b border-hairline px-3.5 py-2.5">
          <div className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-brass" />
            <span className="text-[12px] font-semibold text-chalk">
              ノリ打ち通算（{affinity.groupDaysCount}日）
            </span>
          </div>
          <span className="font-num text-[12px] text-pewter">
            {affinity.wins}勝{affinity.losses}敗（勝率{affinity.winRate}%）
          </span>
        </div>

        <div className="grid grid-cols-2 gap-px bg-hairline">
          <div className="bg-obsidian/80 px-3.5 py-2.5">
            <div className="text-[10px] text-pewter">ノリ日 最終取り分合計</div>
            <AmountText
              amount={affinity.totalFinalProfit}
              className="mt-0.5 block text-[18px] font-bold"
            />
          </div>
          <div className="bg-obsidian/80 px-3.5 py-2.5">
            <div className="text-[10px] text-pewter">累計精算バランス</div>
            <AmountText
              amount={affinity.netTransfer}
              className="mt-0.5 block text-[18px] font-bold"
            />
            <div className="mt-0.5 text-[10px] text-pewter">
              {affinity.netTransfer > 0
                ? 'トータル受取超過'
                : affinity.netTransfer < 0
                  ? 'トータル支払超過（貢献中）'
                  : '精算トントン'}
            </div>
          </div>
          <div className="flex items-baseline justify-between bg-obsidian/80 px-3.5 py-2 text-[11px]">
            <span className="text-pewter">精算受取 累計</span>
            <span className="font-num font-semibold text-jade">
              +{formatYen(affinity.totalReceived)}
            </span>
          </div>
          <div className="flex items-baseline justify-between bg-obsidian/80 px-3.5 py-2 text-[11px]">
            <span className="text-pewter">精算支払 累計</span>
            <span className="font-num font-semibold text-crimson">
              -{formatYen(affinity.totalPaid)}
            </span>
          </div>
        </div>
      </div>

      {/* メンバー別の相性ランキング */}
      <div className="overflow-hidden rounded-[8px] border border-hairline bg-panel">
        <div className="border-b border-hairline px-3.5 py-2">
          <h3 className="text-[12px] font-semibold text-chalk">メンバー別 相性ランキング</h3>
          <p className="mt-0.5 text-[10px] text-pewter">
            「メンバー別」方式で精算した日の最終取り分・勝率を集計
          </p>
        </div>

        {affinity.members.length === 0 ? (
          <div className="px-3.5 py-6 text-center text-[12px] text-pewter">
            メンバー名付きの精算データがありません（メンバー別方式で登録すると表示されます）
          </div>
        ) : (
          <div className="divide-y divide-hairline">
            {(() => {
              const maxMemberAbs = Math.max(
                1,
                ...affinity.members.map((m) => Math.abs(m.totalFinalProfit))
              );
              return affinity.members.map((m) => {
                const barPct = Math.min(
                  100,
                  Math.max(4, (Math.abs(m.totalFinalProfit) / maxMemberAbs) * 100)
                );
                const barBg =
                  m.totalFinalProfit > 0
                    ? 'bg-jade/12'
                    : m.totalFinalProfit < 0
                      ? 'bg-crimson/12'
                      : 'bg-pewter/8';
                return (
                  <div key={m.key} className="relative overflow-hidden px-3.5 py-3">
                    {isRefined && m.totalFinalProfit !== 0 && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-y-1 left-0 rounded-r-[3px] ${barBg}`}
                        style={{ width: `${barPct}%` }}
                      />
                    )}
                    <div className="relative flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {m.isPreset && <FavoriteStar aria-label="登録済みメンバー" size="sm" />}
                          <span className="truncate text-[14px] font-semibold text-chalk">
                            {m.name}
                          </span>
                          <span className="shrink-0 font-num text-[11px] text-pewter">
                            {m.days}回（{m.wins}勝{m.losses}敗 / {m.winRate}%）
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-num text-[11px] text-pewter">
                          <span>
                            平均取り分 {formatYen(m.avgFinalProfit, { showSign: true })}
                          </span>
                          <span>
                            相手平均 {formatYen(m.avgMemberOwnProfit, { showSign: true })}
                          </span>
                          <span>
                            精算差額 {formatYen(m.totalTransfer, { showSign: true })}
                          </span>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-[10px] text-pewter">自分の取り分計</div>
                        <AmountText amount={m.totalFinalProfit} className="text-[16px] font-bold" />
                      </div>
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        )}
      </div>
    </div>
  );
}
