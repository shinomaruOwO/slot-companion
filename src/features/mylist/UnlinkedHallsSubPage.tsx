import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { SubPageHeader } from '../../components/SubPageHeader';
import { UnlinkedBadge } from '../../components/UnlinkedBadge';
import {
  formatHallMigrationMessage,
  type CatalogHallEntry,
  type UnlinkedHallGroup,
} from '../../db/hallCatalog';
import { migrateUnlinkedHallToCatalog } from '../../db/repositories';
import { HallCatalogPickerSheet } from './HallCatalogPickerSheet';

interface UnlinkedHallsSubPageProps {
  groups: UnlinkedHallGroup[];
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function UnlinkedHallsSubPage({
  groups,
  onBack,
  onNotify,
}: UnlinkedHallsSubPageProps) {
  const [targetGroup, setTargetGroup] = useState<UnlinkedHallGroup | null>(null);
  const [migrating, setMigrating] = useState(false);

  const handleSelectCatalogHall = async (entry: CatalogHallEntry) => {
    const group = targetGroup;
    if (!group || migrating) return;
    setMigrating(true);
    try {
      const res = await migrateUnlinkedHallToCatalog({
        sourceHallNames: group.hallNames,
        sourcePresetId: group.preset?.id ?? null,
        targetEntry: entry,
      });
      onNotify(formatHallMigrationMessage(group.displayName, entry.name, res));
    } catch {
      onNotify('店舗の変更処理に失敗しました', 'error');
    } finally {
      setMigrating(false);
      setTargetGroup(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[45] flex flex-col bg-obsidian">
      <div aria-hidden="true" className="safe-top shrink-0 bg-obsidian lg:hidden" />
      <SubPageHeader
        title="店舗一覧に未連携の店舗"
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
            自由記載で残っている店舗を、店舗一覧の正式名へまとめて変更できます。
          </p>
          <p className="mt-1 text-pewter">
            貯メダル・メモ・予定・特定日ルールは引き継がれます。「店舗未設定」や空欄は対象外で、過去実戦のみの店舗を変換してもマイリストへ自動追加はされません。
          </p>
        </div>

        {groups.length === 0 ? (
          <div className="mt-8 flex flex-col items-center rounded-[14px] border border-hairline bg-panel px-5 py-12 text-center">
            <CheckCircle2 className="h-10 w-10 text-jade" />
            <p className="mt-3 text-[15px] font-bold text-chalk">
              店舗一覧に未連携の店舗はありません
            </p>
            <p className="mt-1 text-[12.5px] text-pewter">
              すべての登録済み店舗・実戦履歴が店舗一覧と連携されています。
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

              return (
                <li
                  key={group.key}
                  className="rounded-[12px] border border-hairline bg-panel p-3.5 shadow-[var(--ios-card-shadow)]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <UnlinkedBadge />
                      <span className="truncate text-[14.5px] font-bold text-chalk">
                        {group.displayName}
                      </span>
                    </div>
                    <p className="mt-1.5 font-num text-[12px] text-pewter">
                      {metaParts.length > 0 ? metaParts.join(' / ') : '自由記載データ'}
                    </p>
                    {group.hallNames.length > 1 && (
                      <p className="mt-1 truncate text-[11px] text-pewter/80">
                        表記ゆれ：{group.hallNames.join('、')}
                      </p>
                    )}
                  </div>

                  <div className="mt-3">
                    <button
                      type="button"
                      disabled={migrating}
                      onClick={() => setTargetGroup(group)}
                      className="h-10 w-full rounded-[8px] bg-brass px-3.5 text-[13px] font-bold text-on-brass transition-colors active:bg-brass-pressed disabled:opacity-60"
                    >
                      この店舗に変更する
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <HallCatalogPickerSheet
        open={targetGroup !== null}
        title="変更先の店舗を選択"
        currentHallName={targetGroup?.displayName}
        currentLabelPrefix="変更前"
        confirmLabelPrefix="に変更する"
        onClose={() => setTargetGroup(null)}
        onSelect={(entry) => void handleSelectCatalogHall(entry)}
        onNotify={onNotify}
      />
    </div>
  );
}
