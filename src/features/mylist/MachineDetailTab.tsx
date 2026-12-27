import { BarChart3, BookOpen, ChevronRight, Pencil, Play } from 'lucide-react';
import { MachineExternalLinks } from '../../components/MachineExternalLinks';
import { MachineQuickSpecCard } from '../../components/MachineQuickSpecCard';
import type { CatalogMachineEntry } from '../../db/presetCatalog';
import { getMachineInfoOpenMode } from '../../db/uiPrefs';

interface MachineDetailTabProps {
  machineName: string;
  machineMemo: string;
  catalogEntry?: CatalogMachineEntry;
  isPachinko: boolean;
  sessionCount?: number;
  onOpenMachineHistory?: () => void;
  onStartSessionWithMachine?: () => void;
  onSwitchToEdit: () => void;
}

/**
 * マイリスト機種画面の「台詳細・解析」タブ
 */
export function MachineDetailTab({
  machineName,
  machineMemo,
  catalogEntry,
  isPachinko,
  sessionCount = 0,
  onOpenMachineHistory,
  onStartSessionWithMachine,
  onSwitchToEdit,
}: MachineDetailTabProps) {
  const openMode = getMachineInfoOpenMode();

  return (
    <div className="mx-auto w-full max-w-[860px] space-y-4">
      {onStartSessionWithMachine && (
        <button
          type="button"
          onClick={onStartSessionWithMachine}
          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-[10px] bg-brass text-[13.5px] font-bold text-on-brass active:bg-brass-pressed"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>この機種で実戦を開始</span>
        </button>
      )}

      {/* 外部解析サイトボタン（押しやすい大型2ボタン＋Google検索） */}
      <section className="space-y-2.5 rounded-[10px] border border-hairline bg-panel p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-chalk">
            <BookOpen className="h-4 w-4 text-brass" />
            <span>解析サイトを開く</span>
          </div>
          <span className="text-[11px] text-pewter">
            {openMode === 'chrome' ? 'Chromeで直接起動' : '別タブで開く'}
          </span>
        </div>

        <MachineExternalLinks
          machineName={machineName}
          infoUrls={catalogEntry?.infoUrls}
          showGoogleSearch
          buttonHeightClass="h-12"
        />
      </section>

      {/* この機種の実戦履歴・収支へジャンプ */}
      {onOpenMachineHistory && (
        <button
          type="button"
          onClick={onOpenMachineHistory}
          className="flex h-12 w-full items-center justify-between gap-3 rounded-[10px] border border-hairline bg-panel px-3.5 text-left transition-colors hover:border-brass/50 active:bg-panel-raised"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <BarChart3 className="h-4 w-4 shrink-0 text-brass" />
            <span className="truncate text-[13px] font-semibold text-chalk">
              この機種の実戦履歴を見る
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="rounded-full bg-obsidian px-2 py-0.5 font-num text-[11px] font-semibold text-brass">
              {sessionCount}戦
            </span>
            <ChevronRight className="h-4 w-4 text-pewter" />
          </div>
        </button>
      )}

      {/* 簡易スペック（コイン単価・初当り・機械割/ボーダー・天井・主な小役確率） */}
      {catalogEntry?.quickSpec && (
        <MachineQuickSpecCard quickSpec={catalogEntry.quickSpec} isPachinko={isPachinko} />
      )}

      {/* 自分の解析・カスタムメモ */}
      <section className="space-y-2 rounded-[10px] border border-hairline bg-panel p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12.5px] font-semibold text-chalk">
            カスタムメモ・解析メモ
          </span>
          <button
            type="button"
            onClick={onSwitchToEdit}
            className="inline-flex h-9 items-center gap-1 rounded-[8px] border border-brass/45 bg-brass/10 px-3 text-[12px] font-semibold text-brass active:bg-brass/20"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>{machineMemo.trim() ? 'メモを編集' : 'メモを追記'}</span>
          </button>
        </div>
        {machineMemo.trim() ? (
          <p className="whitespace-pre-wrap rounded-[8px] border border-hairline bg-obsidian p-3 text-[12.5px] leading-relaxed text-chalk/90">
            {machineMemo.trim()}
          </p>
        ) : (
          <p className="rounded-[8px] border border-dashed border-hairline bg-obsidian/60 px-3 py-3 text-[12px] text-pewter">
            まだメモはありません。スワイプまたは「メモを追記」から自分用の狙い目・判別メモを追加できます。
          </p>
        )}
      </section>
    </div>
  );
}
