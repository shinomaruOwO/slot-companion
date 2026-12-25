import { useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { SubPageHeader } from '../../components/SubPageHeader';
import type { UnlinkedMachineGroup } from '../../db/presetCatalog';
import { migrateUnlinkedMachineToCatalog } from '../../db/repositories';
import { MachinePickerSheet, type MachineSelectionResult } from '../session/MachinePickerSheet';

interface UnlinkedMachinesSubPageProps {
  groups: UnlinkedMachineGroup[];
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function UnlinkedMachinesSubPage({
  groups,
  onBack,
  onNotify,
}: UnlinkedMachinesSubPageProps) {
  const [targetGroup, setTargetGroup] = useState<UnlinkedMachineGroup | null>(null);
  const [migrating, setMigrating] = useState(false);

  const handleSelectCatalogMachine = async (result: MachineSelectionResult) => {
    const group = targetGroup;
    const entry = result.catalogEntry;
    if (!group || !entry || migrating) return;

    setMigrating(true);
    try {
      const res = await migrateUnlinkedMachineToCatalog({
        sourceMachineNames: group.machineNames,
        sourcePresetId: group.preset?.id ?? null,
        targetEntry: entry,
      });
      const details: string[] = [];
      if (res.updatedSessions > 0) details.push(`実戦${res.updatedSessions}件`);
      if (res.updatedRankings > 0) details.push(`ランキング${res.updatedRankings}件`);
      if (res.mergedPreset) details.push('マイリスト統合');
      else if (res.updatedPreset) details.push('マイリスト更新');
      const suffix = details.length > 0 ? `（${details.join('・')}）` : '';
      onNotify(`「${group.displayName}」を「${entry.name}」に変更しました${suffix}`);
    } catch {
      onNotify('機種の変更処理に失敗しました', 'error');
    } finally {
      setMigrating(false);
      setTargetGroup(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[45] flex flex-col bg-obsidian">
      <div aria-hidden="true" className="safe-top shrink-0 bg-obsidian lg:hidden" />
      <SubPageHeader
        title="機種一覧に未連携の機種"
        subtitle={groups.length > 0 ? `${groups.length}件の自由記載データ` : 'すべて連携済み'}
        onBack={onBack}
      />

      <div className="flex-1 overflow-y-auto px-3 pt-3 pb-24 lg:mx-auto lg:w-full lg:max-w-[920px] lg:px-6 lg:py-5">
        <div
          className="rounded-[12px] border px-3.5 py-3 text-[12px] leading-relaxed text-chalk"
          style={{
            borderColor: 'var(--warn-border)',
            backgroundColor: 'var(--warn-bg)',
          }}
        >
          <p className="font-semibold" style={{ color: 'var(--warn-text)' }}>
            自由記載で残っている機種を、機種一覧の正式名へまとめて変更できます。
          </p>
          <p className="mt-1 text-pewter">
            「機種名未登録」や空欄は対象外です。変更先の機種がマイリストに未登録でも、自動的にマイリストへ追加はされません。
          </p>
        </div>

        {groups.length === 0 ? (
          <div className="mt-8 flex flex-col items-center rounded-[14px] border border-hairline bg-panel px-5 py-12 text-center">
            <CheckCircle2 className="h-10 w-10 text-jade" />
            <p className="mt-3 text-[15px] font-bold text-chalk">
              機種一覧に未連携の機種はありません
            </p>
            <p className="mt-1 text-[12.5px] text-pewter">
              すべての登録済み機種・実戦履歴が機種一覧と連携されています。
            </p>
            <button
              type="button"
              onClick={onBack}
              className="mt-5 h-10 rounded-[9px] bg-brass px-5 text-[13px] font-bold text-on-brass active:bg-brass-pressed"
            >
              マイリストへ戻る
            </button>
          </div>
        ) : (
          <ul className="mt-3 space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
            {groups.map((group) => {
              const metaParts: string[] = [];
              if (group.preset) metaParts.push('マイリスト登録あり');
              if (group.sessionCount > 0) metaParts.push(`実戦 ${group.sessionCount}件`);
              if (group.latestDateKey) metaParts.push(`最終 ${group.latestDateKey}`);
              if (group.rankingItemCount > 0) {
                metaParts.push(`ランキング ${group.rankingItemCount}件`);
              }

              return (
                <li
                  key={group.key}
                  className="rounded-[12px] border border-hairline bg-panel p-3.5 shadow-[var(--ios-card-shadow)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="inline-flex shrink-0 items-center gap-1 rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold"
                          style={{
                            color: 'var(--warn-text)',
                            borderColor: 'var(--warn-border)',
                            backgroundColor: 'var(--warn-bg)',
                          }}
                        >
                          <AlertTriangle className="h-3 w-3" />
                          未連携
                        </span>
                        <span className="truncate text-[14.5px] font-bold text-chalk">
                          {group.displayName}
                        </span>
                      </div>
                      <p className="mt-1.5 font-num text-[12px] text-pewter">
                        {metaParts.length > 0 ? metaParts.join(' / ') : '自由記載データ'}
                      </p>
                      {group.machineNames.length > 1 && (
                        <p className="mt-1 truncate text-[11px] text-pewter/80">
                          表記ゆれ：{group.machineNames.join('、')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-3">
                    <button
                      type="button"
                      disabled={migrating}
                      onClick={() => setTargetGroup(group)}
                      className="h-10 w-full rounded-[8px] bg-brass px-3.5 text-[13px] font-bold text-on-brass transition-colors active:bg-brass-pressed disabled:opacity-60"
                    >
                      この台に変更する
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <MachinePickerSheet
        open={targetGroup !== null}
        title="変更先の機種を選択"
        currentMachineName={targetGroup?.displayName}
        currentLabelPrefix="変更前"
        catalogOnly
        allowCustomName={false}
        confirmLabelPrefix="に変更する"
        onClose={() => setTargetGroup(null)}
        onSelect={(res) => void handleSelectCatalogMachine(res)}
        onNotify={onNotify}
      />
    </div>
  );
}
