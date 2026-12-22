import { useState } from 'react';
import { ChevronDown, Layers, Sparkles, Table2, Target } from 'lucide-react';
import type { MachineQuickSpec, MachineQuickSpecHintTier } from '../db/types';

interface MachineQuickSpecCardProps {
  quickSpec: MachineQuickSpec;
  isPachinko?: boolean;
}

const HINT_TIER_STYLE: Record<
  MachineQuickSpecHintTier,
  { border: string; badge: string; badgeText: string; label?: string }
> = {
  confirm: {
    border: 'border-l-2 border-l-brass bg-brass/8',
    badge: 'border-brass/45 bg-brass/18 text-brass',
    badgeText: '確定',
    label: '確定',
  },
  high: {
    border: 'border-l-2 border-l-jade bg-jade/6',
    badge: 'border-jade/40 bg-jade/14 text-jade',
    badgeText: '高設定示唆',
    label: '高設定',
  },
  mode: {
    border: 'border-l-2 border-l-saturday bg-saturday/6',
    badge: 'border-saturday/40 bg-saturday/14 text-saturday',
    badgeText: 'モード・周期',
    label: '示唆',
  },
  default: {
    border: 'border-l-2 border-l-hairline bg-obsidian/70',
    badge: 'border-hairline bg-panel text-pewter',
    badgeText: '示唆',
  },
};

/**
 * 共通カタログの簡易スペック・詳細解析・設定示唆を見やすく表示するカード
 */
export function MachineQuickSpecCard({
  quickSpec,
  isPachinko = false,
}: MachineQuickSpecCardProps) {
  const tags = quickSpec.tags ?? [];
  const aimPoints = quickSpec.aimPoints ?? [];
  const settingHints = quickSpec.settingHints ?? [];
  const detailSections = quickSpec.detailSections ?? [];
  const metrics = quickSpec.keyMetrics ?? [];
  const settingTable = quickSpec.settingTable ?? [];

  const [openSectionIdx, setOpenSectionIdx] = useState<number | null>(null);
  const [openHintIdx, setOpenHintIdx] = useState<number | null>(null);
  const [aimPointsOpen, setAimPointsOpen] = useState(false);
  const [settingTableOpen, setSettingTableOpen] = useState(false);

  const hasRichDetails =
    tags.length > 0 ||
    aimPoints.length > 0 ||
    settingHints.length > 0 ||
    detailSections.length > 0;

  const hasTopRow = Boolean(quickSpec.specType || quickSpec.coinPrice || quickSpec.updatedAt);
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
  if (aimPoints.length === 0 && quickSpec.ceilingAndQuit) {
    rows.push({
      label: isPachinko ? '遊タイム・やめどき' : '天井・リセット・やめどき',
      value: quickSpec.ceilingAndQuit,
    });
  }

  const hasSettingTable = settingTable.length > 0;
  const showFirstHitCol = settingTable.some((r) => Boolean(r.firstHit));
  const showSubProbCol = settingTable.some((r) => Boolean(r.subProb));
  const showPayoutCol = settingTable.some((r) => Boolean(r.payout));

  if (
    !hasTopRow &&
    rows.length === 0 &&
    metrics.length === 0 &&
    !hasSettingTable &&
    !hasRichDetails
  ) {
    return null;
  }

  return (
    <section className="overflow-hidden rounded-[10px] border border-hairline bg-panel">
      {/* ヘッダー */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-[12px] font-semibold text-brass">
            {hasRichDetails ? '詳細解析・スペック' : '簡易スペック・台詳細'}
          </span>
          {quickSpec.updatedAt && (
            <span className="rounded-[4px] border border-hairline bg-obsidian px-1.5 py-0.5 font-num text-[10px] text-pewter">
              更新 {quickSpec.updatedAt}
            </span>
          )}
        </div>
        {quickSpec.coinPrice && (
          <span className="rounded-[5px] border border-brass/35 bg-brass/12 px-2 py-0.5 font-num text-[11px] font-semibold text-brass">
            コイン単価 {quickSpec.coinPrice}
          </span>
        )}
      </div>

      {/* 特徴タグ */}
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-b border-hairline bg-obsidian/45 px-3.5 py-2">
          {tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full border border-hairline bg-panel-raised px-2 py-0.5 text-[10.5px] font-medium text-chalk/90"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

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

        {/* 天井・リセット・狙い目・やめどきハイライト（折りたたみ） */}
        {aimPoints.length > 0 && (
          <div className="px-3.5 py-3">
            <div className="overflow-hidden rounded-[8px] border border-hairline bg-obsidian/70">
              <button
                type="button"
                aria-expanded={aimPointsOpen}
                onClick={() => setAimPointsOpen((prev) => !prev)}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors active:bg-panel-raised"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <Target className="h-3.5 w-3.5 shrink-0 text-brass" />
                  <span className="text-[12.5px] font-semibold text-brass">
                    天井・リセット・狙い目・やめどき
                  </span>
                  <span className="font-num text-[11px] text-pewter">
                    ({aimPoints.length}項目)
                  </span>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-pewter transition-transform ${
                    aimPointsOpen ? 'rotate-180 text-brass' : ''
                  }`}
                />
              </button>
              {aimPointsOpen && (
                <div className="grid grid-cols-1 gap-2 border-t border-hairline p-2.5 sm:grid-cols-2">
                  {aimPoints.map((pt) => (
                    <div
                      key={pt.label}
                      className="rounded-[8px] border border-hairline bg-panel/80 px-3 py-2"
                    >
                      <div className="text-[10.5px] font-semibold text-pewter">{pt.label}</div>
                      <div className="mt-0.5 font-num text-[13px] font-bold leading-snug text-chalk">
                        {pt.value}
                      </div>
                      {pt.note && (
                        <div className="mt-1 text-[11px] leading-relaxed text-pewter">
                          {pt.note}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 設定別スペック表（折りたたみ） */}
        {hasSettingTable && (
          <div className="px-3.5 py-3">
            <div className="overflow-hidden rounded-[8px] border border-hairline bg-obsidian/70">
              <button
                type="button"
                aria-expanded={settingTableOpen}
                onClick={() => setSettingTableOpen((prev) => !prev)}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors active:bg-panel-raised"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <Table2 className="h-3.5 w-3.5 shrink-0 text-brass" />
                  <span className="text-[12.5px] font-semibold text-chalk">
                    設定別スペック表（設定1〜6）
                  </span>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-pewter transition-transform ${
                    settingTableOpen ? 'rotate-180 text-brass' : ''
                  }`}
                />
              </button>
              {settingTableOpen && (
                <div className="overflow-x-auto border-t border-hairline bg-obsidian">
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
              )}
            </div>
          </div>
        )}

        {/* 確定系・設定示唆一覧（折りたたみ・コンパクト表示） */}
        {settingHints.length > 0 && (
          <div className="px-3.5 py-3">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-brass">
              <Sparkles className="h-3.5 w-3.5" />
              <span>確定系・設定示唆・演出まとめ</span>
            </div>
            <div className="space-y-2">
              {settingHints.map((group, idx) => {
                const isOpen = openHintIdx === idx;
                const hasConfirm = group.items.some((item) => item.tier === 'confirm');
                return (
                  <div
                    key={group.category}
                    className="overflow-hidden rounded-[8px] border border-hairline bg-obsidian/70"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenHintIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors active:bg-panel-raised"
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="text-[12.5px] font-semibold text-chalk">
                          {group.category}
                        </span>
                        <span className="font-num text-[11px] text-pewter">
                          ({group.items.length}件)
                        </span>
                        {hasConfirm && (
                          <span className="rounded-[4px] border border-brass/45 bg-brass/18 px-1.5 py-0.5 text-[9.5px] font-bold text-brass">
                            確定あり
                          </span>
                        )}
                      </div>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-pewter transition-transform ${
                          isOpen ? 'rotate-180 text-brass' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="divide-y divide-hairline/70 border-t border-hairline">
                        {group.items.map((item) => {
                          const style = HINT_TIER_STYLE[item.tier ?? 'default'];
                          return (
                            <div
                              key={`${group.category}-${item.trigger}`}
                              className={`flex items-start justify-between gap-2 px-3 py-1.5 ${style.border}`}
                            >
                              <div className="min-w-0 flex-1 text-[12px] leading-snug">
                                <span className="font-semibold text-chalk">{item.trigger}</span>
                                <span className="mx-1.5 text-pewter">/</span>
                                <span className="text-chalk/85">{item.meaning}</span>
                              </div>
                              {style.label && (
                                <span
                                  className={`shrink-0 rounded-[4px] border px-1.5 py-0.5 text-[9.5px] font-bold ${style.badge}`}
                                >
                                  {style.label}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 主な小役確率・設定差ポイント */}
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

        {/* 深掘り解析アコーディオン */}
        {detailSections.length > 0 && (
          <div className="px-3.5 py-3">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-pewter">
              <Layers className="h-3.5 w-3.5" />
              <span>深掘り解析・立ち回りメモ</span>
            </div>
            <div className="space-y-2">
              {detailSections.map((sec, idx) => {
                const isOpen = openSectionIdx === idx;
                return (
                  <div
                    key={sec.title}
                    className="overflow-hidden rounded-[8px] border border-hairline bg-obsidian/70"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenSectionIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[12.5px] font-semibold text-chalk transition-colors active:bg-panel-raised"
                    >
                      <span>{sec.title}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-pewter transition-transform ${
                          isOpen ? 'rotate-180 text-brass' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="space-y-2 border-t border-hairline px-3 py-2.5">
                        {sec.items.map((item) => (
                          <div
                            key={`${sec.title}-${item.label ?? ''}-${item.text.slice(0, 20)}`}
                            className="text-[12px] leading-relaxed text-chalk/90"
                          >
                            {item.label && (
                              <span className="mr-1.5 font-semibold text-brass">
                                【{item.label}】
                              </span>
                            )}
                            <span className="font-num">{item.text}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
