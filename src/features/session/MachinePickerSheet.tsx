import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { isTopOverlay, pushOverlay, removeOverlay } from '../../components/overlayStack';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';
import { MachinePickerList } from './MachinePickerList';
import { useMachinePicker, type MachineSelectionResult } from './useMachinePicker';
export type { MachineSelectionResult } from './useMachinePicker';

interface MachinePickerSheetProps {
  open: boolean;
  title?: string;
  currentMachineId?: string | null;
  currentMachineName?: string;
  allowCustomName?: boolean;
  catalogOnly?: boolean;
  currentLabelPrefix?: string;
  confirmLabelPrefix?: string;
  onClose: () => void;
  onSelect: (result: MachineSelectionResult) => void;
  onNotify?: (text: string, tone?: 'neutral' | 'error') => void;
}

export function MachinePickerSheet({
  open,
  title = '機種を選択・変更',
  currentMachineId,
  currentMachineName,
  allowCustomName = true,
  catalogOnly = false,
  currentLabelPrefix = '現在',
  confirmLabelPrefix = 'に変更',
  onClose,
  onSelect,
  onNotify,
}: MachinePickerSheetProps) {
  const overlayTokenRef = useRef<symbol>(Symbol('machine-picker-sheet'));
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const picker = useMachinePicker({
    active: open,
    initialMachineId: currentMachineId,
    initialMachineName: currentMachineName,
    catalogOnly,
    onNotify,
  });

  useEffect(() => {
    if (!open) return;
    const token = overlayTokenRef.current;
    pushOverlay(token);
    const handleKey = (e: KeyboardEvent) => {
      if (!isTopOverlay(token)) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      removeOverlay(token);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const listSwipe = useHorizontalSwipe({
    enabled: open && !catalogOnly,
    onSwipeLeft: () => {
      if (picker.machineTab === 'favorites') {
        picker.selectTab('catalog');
      }
    },
    onSwipeRight: () => {
      if (picker.machineTab === 'catalog') {
        picker.selectTab('favorites');
      }
    },
  });

  if (!open) return null;

  const handleConfirm = () => {
    const result = picker.resolveSelection();
    if (!result) {
      picker.setMachineError(
        catalogOnly
          ? '機種一覧から変更先の機種を選択してください'
          : '一覧から機種を選択するか、自由入力で確定してください'
      );
      return;
    }
    onSelect(result);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      className="sheet-backdrop fixed inset-0 z-[55] flex flex-col justify-end bg-black/55 pt-10 backdrop-blur-[2px] lg:items-center lg:justify-center lg:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="sheet-panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-[28px] bg-obsidian shadow-2xl lg:max-h-[86dvh] lg:w-full lg:max-w-[680px] lg:rounded-[22px]"
      >
        <header className="shrink-0 border-b border-hairline bg-panel">
          <div className="flex justify-center pt-2 pb-0.5 lg:hidden">
            <span aria-hidden="true" className="h-[5px] w-9 rounded-full bg-pewter/35" />
          </div>
          <div className="flex items-center justify-between gap-2 px-4 pt-1.5 pb-3 lg:py-3">
            <div className="min-w-0">
              <h2 className="text-[17px] font-bold tracking-tight text-chalk">{title}</h2>
              {currentMachineName && (
                <p className="mt-0.5 truncate text-[11.5px] text-pewter">
                  {currentLabelPrefix}：{currentMachineName}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="閉じる"
              className="hit-44 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-panel-raised text-pewter active:opacity-70"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        <MachinePickerList
          machineTab={picker.machineTab}
          machineGroupFilter={picker.machineGroupFilter}
          searchOpen={picker.searchOpen}
          machineQuery={picker.machineQuery}
          searchInputRef={picker.searchInputRef}
          favoriteCount={picker.favoriteCount}
          catalogCount={picker.catalogCount}
          selectedItem={picker.selectedItem}
          selectedCustomName={picker.selectedCustomName}
          hasExactMatchInAll={picker.hasExactMatchInAll}
          allowCustomName={allowCustomName && !catalogOnly}
          catalogOnly={catalogOnly}
          currentMachineName={currentMachineName}
          togglingFavKey={picker.togglingFavKey}
          machineError={picker.machineError}
          catalogLoading={picker.catalogLoading}
          catalogError={picker.catalogError}
          activeListItems={picker.activeListItems}
          listSwipe={listSwipe}
          onSelectTab={picker.selectTab}
          onChangeGroupFilter={picker.changeGroupFilter}
          onToggleSearchOpen={picker.toggleSearchOpen}
          onChangeQuery={picker.changeQuery}
          onToggleFavoriteItem={(item) => void picker.toggleFavoriteItem(item)}
          onReloadCatalog={picker.reloadCatalog}
          onSelectItemKey={picker.selectItemKey}
          onSelectCustomName={picker.selectCustomName}
        />

        <footer className="safe-bottom shrink-0 border-t border-hairline bg-panel px-4 py-3">
          <button
            type="button"
            onClick={handleConfirm}
            className={`h-12 w-full rounded-[10px] text-[15px] font-bold transition-colors ${
              picker.resolvedMachineName
                ? 'bg-brass text-on-brass active:bg-brass-pressed'
                : 'bg-panel-raised text-pewter active:text-chalk'
            }`}
          >
            {picker.resolvedMachineName
              ? `「${picker.resolvedMachineName}」${confirmLabelPrefix}`
              : '機種を選択してください'}
          </button>
        </footer>
      </div>
    </div>
  );
}
