import { Plus, Trash2 } from 'lucide-react';
import { createId } from '../../db/database';
import type { HitLogEntry } from '../../db/types';

interface SessionEditHitLogsSectionProps {
  hitLogs: HitLogEntry[];
  onChange: (updater: (prev: HitLogEntry[]) => HitLogEntry[]) => void;
}

export function SessionEditHitLogsSection({ hitLogs, onChange }: SessionEditHitLogsSectionProps) {
  return (
    <div className="space-y-2 rounded-[10px] border border-hairline bg-panel p-4">
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-semibold text-brass">
          当たり履歴（{hitLogs.length}件）
        </span>
        <button
          type="button"
          onClick={() =>
            onChange((prev) => [
              ...prev,
              {
                id: createId(),
                games: null,
                hitType: 'AT',
                trigger: '',
                medals: null,
                memo: '',
                at: Date.now(),
              },
            ])
          }
          className="flex items-center gap-1 text-[12px] font-medium text-brass"
        >
          <Plus className="h-3.5 w-3.5" />
          追加
        </button>
      </div>

      {hitLogs.length === 0 ? (
        <p className="text-[11px] text-pewter">
          当たり履歴はまだありません。「追加」からG数や当選契機を追記できます。
        </p>
      ) : (
        <div className="space-y-2">
          {hitLogs.map((entry, idx) => (
            <div
              key={entry.id}
              className="space-y-1.5 rounded-[6px] border border-hairline bg-obsidian p-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-num text-[11px] font-semibold text-pewter">
                  #{idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => onChange((prev) => prev.filter((x) => x.id !== entry.id))}
                  aria-label={`当たり履歴 #${idx + 1} を削除`}
                  className="hit-44 flex h-8 w-8 items-center justify-center rounded-[6px] text-pewter active:text-crimson"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="number"
                  inputMode="numeric"
                  value={entry.games === null ? '' : String(entry.games)}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/[^\d]/g, '');
                    const games = raw === '' ? null : Number.parseInt(raw, 10);
                    onChange((prev) => prev.map((x) => (x.id === entry.id ? { ...x, games } : x)));
                  }}
                  placeholder="G数（例: 128）"
                  className="h-8 rounded-[5px] border border-hairline bg-panel px-2 font-num text-[13px] text-chalk placeholder:font-sans placeholder:text-[11px]"
                />
                <input
                  type="text"
                  value={entry.hitType}
                  onChange={(e) =>
                    onChange((prev) =>
                      prev.map((x) => (x.id === entry.id ? { ...x, hitType: e.target.value } : x))
                    )
                  }
                  placeholder="種別（AT/ボーナス等）"
                  className="h-8 rounded-[5px] border border-hairline bg-panel px-2 text-[12px] text-chalk placeholder:text-[11px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={entry.trigger}
                  onChange={(e) =>
                    onChange((prev) =>
                      prev.map((x) => (x.id === entry.id ? { ...x, trigger: e.target.value } : x))
                    )
                  }
                  placeholder="当選契機（規定G数等）"
                  className="h-8 rounded-[5px] border border-hairline bg-panel px-2 text-[12px] text-chalk placeholder:text-[11px]"
                />
                <input
                  type="number"
                  inputMode="numeric"
                  value={entry.medals === null ? '' : String(entry.medals)}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/[^\d]/g, '');
                    const medals = raw === '' ? null : Number.parseInt(raw, 10);
                    onChange((prev) =>
                      prev.map((x) => (x.id === entry.id ? { ...x, medals } : x))
                    )
                  }}
                  placeholder="枚数（任意）"
                  className="h-8 rounded-[5px] border border-hairline bg-panel px-2 font-num text-[13px] text-chalk placeholder:font-sans placeholder:text-[11px]"
                />
              </div>
              <input
                type="text"
                value={entry.memo}
                onChange={(e) =>
                  onChange((prev) =>
                    prev.map((x) => (x.id === entry.id ? { ...x, memo: e.target.value } : x))
                  )
                }
                placeholder="メモ（任意）"
                className="h-8 w-full rounded-[5px] border border-hairline bg-panel px-2 text-[12px] text-chalk placeholder:text-[11px]"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
