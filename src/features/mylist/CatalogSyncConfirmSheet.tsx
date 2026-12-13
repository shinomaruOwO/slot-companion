import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Loader2, RefreshCw } from 'lucide-react';
import type { CatalogSyncCandidate, CatalogSyncPlan } from '../../db/presetCatalog';
import { BottomSheet } from '../../components/BottomSheet';

interface CatalogSyncConfirmSheetProps {
  open: boolean;
  plan: CatalogSyncPlan | null;
  applying: boolean;
  onClose: () => void;
  onApply: (selected: CatalogSyncCandidate[]) => Promise<void> | void;
}

export function CatalogSyncConfirmSheet({
  open,
  plan,
  applying,
  onClose,
  onApply,
}: CatalogSyncConfirmSheetProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open || !plan) return;
    // 未編集（autoUpdate）はデフォルトON、編集済み・要確認（needsConfirm）は安全のためデフォルトOFF
    setSelectedIds(new Set(plan.autoUpdate.map((c) => c.machine.id)));
  }, [open, plan]);

  if (!plan) return null;

  const allCandidates = [...plan.needsConfirm, ...plan.autoUpdate];
  const selectedCandidates = allCandidates.filter((c) => selectedIds.has(c.machine.id));
  const selectedConfirmCount = plan.needsConfirm.filter((c) =>
    selectedIds.has(c.machine.id)
  ).length;
  const allConfirmSelected =
    plan.needsConfirm.length > 0 && selectedConfirmCount === plan.needsConfirm.length;

  const toggleId = (machineId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(machineId)) next.delete(machineId);
      else next.add(machineId);
      return next;
    });
  };

  const toggleAllConfirm = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allConfirmSelected) {
        for (const c of plan.needsConfirm) next.delete(c.machine.id);
      } else {
        for (const c of plan.needsConfirm) next.add(c.machine.id);
      }
      return next;
    });
  };

  const renderCandidateRow = (candidate: CatalogSyncCandidate, isWarning: boolean) => {
    const checked = selectedIds.has(candidate.machine.id);
    return (
      <button
        key={candidate.machine.id}
        type="button"
        disabled={applying}
        onClick={() => toggleId(candidate.machine.id)}
        className={`flex w-full items-start gap-3 rounded-[8px] border p-3 text-left transition-colors ${
          checked
            ? isWarning
              ? 'border-crimson/55 bg-crimson/10'
              : 'border-brass/55 bg-brass/10'
            : 'border-hairline bg-obsidian active:bg-panel-raised'
        }`}
      >
        <span
          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
            checked
              ? isWarning
                ? 'border-crimson bg-crimson text-chalk'
                : 'border-brass bg-brass text-on-brass'
              : 'border-hairline bg-panel text-transparent'
          }`}
        >
          <Check className="h-3.5 w-3.5 stroke-[2.5]" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[13.5px] font-semibold leading-snug text-chalk">
              {candidate.machine.name}
            </span>
            {candidate.confirmationReason === 'customized' && (
              <span className="shrink-0 rounded-[4px] border border-crimson/45 bg-crimson/15 px-1.5 py-0.5 text-[10px] font-semibold text-crimson">
                編集済み
              </span>
            )}
            {candidate.confirmationReason === 'legacy' && (
              <span className="shrink-0 rounded-[4px] border border-brass/45 bg-brass/15 px-1.5 py-0.5 text-[10px] font-semibold text-brass">
                初回同期
              </span>
            )}
          </div>

          {candidate.changes.includes('name') && (
            <p className="mt-1 text-[11px] text-pewter">
              カタログ名: <span className="text-chalk">{candidate.catalogEntry.name}</span>
            </p>
          )}

          <div className="mt-1.5 flex flex-wrap gap-1">
            {candidate.summaryLabels.map((label) => (
              <span
                key={label}
                className="rounded-[4px] border border-hairline bg-panel px-1.5 py-0.5 text-[10.5px] text-pewter"
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      </button>
    );
  };

  return (
    <BottomSheet
      open={open}
      onClose={applying ? () => {} : onClose}
      title="共有カタログの反映確認"
      subtitle="上書きする機種を選んで反映できます"
      footer={
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={applying}
            onClick={onClose}
            className="h-11 flex-1 rounded-[8px] border border-hairline bg-panel text-[13.5px] font-medium text-chalk active:bg-panel-raised disabled:opacity-50"
          >
            キャンセル
          </button>
          <button
            type="button"
            disabled={applying || selectedCandidates.length === 0}
            onClick={() => void onApply(selectedCandidates)}
            className="flex h-11 flex-[1.5] items-center justify-center gap-1.5 rounded-[8px] bg-brass px-4 text-[13.5px] font-semibold text-on-brass active:bg-brass-pressed disabled:opacity-40"
          >
            {applying ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            <span>
              {selectedCandidates.length > 0
                ? `選択した ${selectedCandidates.length}件を反映`
                : '反映する機種を選択'}
            </span>
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* 注意バナー */}
        <div className="flex items-start gap-2.5 rounded-[8px] border border-crimson/40 bg-crimson/10 p-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-crimson" />
          <div className="text-[12px] leading-relaxed text-chalk/90">
            自分で変更した機種（または初回同期の機種）があります。チェックを入れて反映すると、
            <span className="font-semibold text-crimson">
              独自のメモや判別項目は最新カタログの内容で上書き
            </span>
            されます。維持したい機種はチェックを外したままにしてください。
          </div>
        </div>

        {/* 要確認（自分で変更済み / 初回同期） */}
        {plan.needsConfirm.length > 0 && (
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[12.5px] font-semibold text-crimson">
                要確認：変更あり（{plan.needsConfirm.length}件）
              </h3>
              <button
                type="button"
                disabled={applying}
                onClick={toggleAllConfirm}
                className="rounded-[5px] border border-hairline bg-obsidian px-2 py-1 text-[11px] font-medium text-pewter active:border-brass active:text-chalk"
              >
                {allConfirmSelected ? 'すべて外す' : 'すべて上書き選択'}
              </button>
            </div>
            <div className="space-y-2">
              {plan.needsConfirm.map((c) => renderCandidateRow(c, true))}
            </div>
          </section>
        )}

        {/* そのまま自動反映できる未編集機種 */}
        {plan.autoUpdate.length > 0 && (
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[12.5px] font-semibold text-jade">
                そのまま更新可能：未編集（{plan.autoUpdate.length}件）
              </h3>
              <span className="text-[11px] text-pewter">デフォルトで反映対象</span>
            </div>
            <div className="space-y-2">
              {plan.autoUpdate.map((c) => renderCandidateRow(c, false))}
            </div>
          </section>
        )}
      </div>
    </BottomSheet>
  );
}
