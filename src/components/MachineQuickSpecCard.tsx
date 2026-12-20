import type { MachineQuickSpec } from '../db/types';

interface MachineQuickSpecCardProps {
  quickSpec: MachineQuickSpec;
  isPachinko?: boolean;
}

/**
 * 共通カタログの簡易スペック・設定差ポイントを見やすく表示するカード
 */
export function MachineQuickSpecCard({
  quickSpec,
  isPachinko = false,
}: MachineQuickSpecCardProps) {
  const hasTopRow = Boolean(quickSpec.specType || quickSpec.coinPrice);
  const rows: { label: string; value: string }[] = [];
  if (quickSpec.firstHit) {
    rows.push({
      label: isPachinko ? '大当り確率' : '初当り・ボーナス確率',
      value: quickSpec.firstHit,
    });
  }
  if (quickSpec.payoutOrBorder) {
    rows.push({
      label: isPachinko ? 'ボーダー目安' : '機械割・出玉率',
      value: quickSpec.payoutOrBorder,
    });
  }
  if (quickSpec.ceilingAndQuit) {
    rows.push({
      label: isPachinko ? '遊タイム・やめどき' : '天井・リセット・やめどき',
      value: quickSpec.ceilingAndQuit,
    });
  }
  const metrics = quickSpec.keyMetrics ?? [];
  const settingTable = quickSpec.settingTable ?? [];
  const hasSettingTable = settingTable.length > 0;
  const showFirstHitCol = settingTable.some((r) => Boolean(r.firstHit));
  const showSubProbCol = settingTable.some((r) => Boolean(r.subProb));
  const showPayoutCol = settingTable.some((r) => Boolean(r.payout));

  if (!hasTopRow && rows.length === 0 && metrics.length === 0 && !hasSettingTable) {
    return null;
  }

  return (
    <section className="overflow-hidden rounded-[10px] border border-hairline bg-panel">
      <div className="flex items-center justify-between border-b border-hairline px-3.5 py-2">
        <span className="text-[12px] font-semibold text-brass">簡易スペック・台詳細</span>
        {quickSpec.coinPrice && (
          <span className="rounded-[5px] border border-brass/35 bg-brass/12 px-2 py-0.5 font-num text-[11px] font-semibold text-brass">
            コイン単価 {quickSpec.coinPrice}
          </span>
        )}
      </div>

      <div className="divide-y divide-hairline">
        {quickSpec.specType && (
          <div className="px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-pewter">スペック概要</div>
            <div className="mt-0.5 text-[13px] font-medium leading-relaxed text-chalk">
              {quickSpec.specType}
            </div>
          </div>
        )}

        {rows.map((row) => (
          <div key={row.label} className="px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-pewter">{row.label}</div>
            <div className="mt-0.5 whitespace-pre-wrap font-num text-[13px] leading-relaxed text-chalk">
              {row.value}
            </div>
          </div>
        ))}

        {hasSettingTable && (
          <div className="px-3.5 py-2.5">
            <div className="mb-1.5 text-[11px] font-medium text-pewter">
              設定別スペック表（設定1〜6）
            </div>
            <div className="overflow-hidden rounded-[7px] border border-hairline bg-obsidian">
              <table className="w-full border-collapse text-center font-num text-[12px]">
                <thead>
                  <tr className="border-b border-hairline bg-panel/70 text-[10.5px] font-semibold text-pewter">
                    <th className="px-2 py-1.5">設定</th>
                    {showFirstHitCol && (
                      <th className="px-2 py-1.5">
                        {quickSpec.settingTableLabels?.firstHit ?? '初当り'}
                      </th>
                    )}
                    {showSubProbCol && (
                      <th className="px-2 py-1.5">
                        {quickSpec.settingTableLabels?.subProb ?? 'AT・REG'}
                      </th>
                    )}
                    {showPayoutCol && (
                      <th className="px-2 py-1.5">
                        {quickSpec.settingTableLabels?.payout ?? '機械割'}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline/70">
                  {settingTable.map((row) => {
                    const isHigh = row.setting >= 5;
                    return (
                      <tr
                        key={row.setting}
                        className={isHigh ? 'bg-brass/6 text-chalk' : 'text-chalk/90'}
                      >
                        <td
                          className={`px-2 py-1.5 font-bold ${
                            row.setting === 6
                              ? 'text-brass'
                              : row.setting === 5
                                ? 'text-jade'
                                : 'text-pewter'
                          }`}
                        >
                          {row.setting}
                        </td>
                        {showFirstHitCol && (
                          <td className="px-2 py-1.5">{row.firstHit ?? '—'}</td>
                        )}
                        {showSubProbCol && (
                          <td className="px-2 py-1.5">{row.subProb ?? '—'}</td>
                        )}
                        {showPayoutCol && (
                          <td
                            className={`px-2 py-1.5 font-semibold ${
                              isHigh ? 'text-brass' : ''
                            }`}
                          >
                            {row.payout ?? '—'}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {metrics.length > 0 && (
          <div className="px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-pewter">
              {isPachinko ? '主要スペック・演出ポイント' : '主な小役確率・設定差ポイント'}
            </div>
            <ul className="mt-1.5 space-y-1.5">
              {metrics.map((line) => (
                <li
                  key={line}
                  className="flex items-start gap-2 text-[12.5px] leading-relaxed text-chalk"
                >
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brass" />
                  <span className="font-num">{line}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
