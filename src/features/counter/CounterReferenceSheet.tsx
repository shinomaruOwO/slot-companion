import type { SessionCounterItem } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';

interface CounterReferenceSheetProps {
  open: boolean;
  onClose: () => void;
  machineName: string;
  machineMemo?: string;
  itemsWithRef: SessionCounterItem[];
}

export function CounterReferenceSheet({
  open,
  onClose,
  machineName,
  machineMemo,
  itemsWithRef,
}: CounterReferenceSheetProps) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="設定解析・機種メモ"
      subtitle={machineName}
      footer={
        <button
          type="button"
          onClick={onClose}
          className="h-11 w-full rounded-[8px] bg-brass text-[14px] font-bold text-on-brass active:bg-brass-pressed"
        >
          閉じる
        </button>
      }
    >
      <div className="space-y-3">
        {machineMemo && (
          <div className="rounded-[8px] border border-brass/30 bg-obsidian px-3.5 py-3">
            <div className="text-[11px] font-semibold text-brass">機種メモ</div>
            <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-chalk">
              {machineMemo}
            </p>
          </div>
        )}

        {itemsWithRef.length > 0 && (
          <div className="divide-y divide-hairline overflow-hidden rounded-[8px] border border-hairline bg-obsidian">
            {itemsWithRef.map((item) => (
              <div key={item.defId} className="px-3.5 py-3">
                <div className="text-[13px] font-semibold text-chalk">{item.label}</div>
                <p className="mt-1 text-[12px] leading-relaxed text-pewter">
                  {item.referenceText}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
