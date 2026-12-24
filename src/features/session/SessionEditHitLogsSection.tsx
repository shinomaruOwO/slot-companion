import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { createId } from '../../db/database';
import type { HitLogEntry, MachineCategory } from '../../db/types';
import { calcAverageHitGames, getHitSuggestionsForMachine } from '../counter/counterHelpers';

interface SessionEditHitLogsSectionProps {
  hitLogs: HitLogEntry[];
  machineName: string;
  machineCategory?: MachineCategory;
  onChange: (updater: (prev: HitLogEntry[]) => HitLogEntry[]) => void;
}

export function SessionEditHitLogsSection({
  hitLogs,
  machineName,
  machineCategory,
  onChange,
}: SessionEditHitLogsSectionProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const suggestions = useMemo(
    () => getHitSuggestionsForMachine(machineName, machineCategory),
    [machineName, machineCategory]
  );
  const avgGames = useMemo(() => calcAverageHitGames(hitLogs), [hitLogs]);

  const handleAdd = () => {
    const newEntry: HitLogEntry = {
      id: createId(),
      games: null,
      hitType: suggestions.hitTypes[0] ?? 'AT',
      trigger: '',
      medals: null,
      memo: '',
      at: Date.now(),
    };
    onChange((prev) => [...prev, newEntry]);
    setExpandedId(newEntry.id);
  };

  return (
    <section className="space-y-2.5 rounded-[10px] border border-hairline bg-panel p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-2">
          <span className="text-[13px] font-semibold text-brass">
            当たり履歴（{hitLogs.length}件）
          </span>
          {avgGames !== null && (
            <span className="font-num text-[11.5px] text-pewter">
              平均 {avgGames.toLocaleString('ja-JP')}G
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] border border-brass/50 bg-brass/12 px-3 text-[12px] font-semibold text-brass active:bg-brass/20"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>追加</span>
        </button>
      </div>

      {hitLogs.length === 0 ? (
        <p className="text-[11.5px] text-pewter">
          当たり履歴はまだありません。「追加」からG数や当選契機を追記できます。
        </p>
      ) : (
        <div className="space-y-2">
          {hitLogs.map((entry, idx) => {
            const isOpen = expandedId === entry.id;
            return (
              <div
                key={entry.id}
                className="overflow-hidden rounded-[8px] border border-hairline bg-obsidian"
              >
                <div className="flex items-center gap-1 pr-1.5">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setExpandedId(isOpen ? null : entry.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 py-2.5 pl-3 text-left"
                  >
                    <span className="w-6 shrink-0 font-num text-[11px] font-semibold text-pewter">
                      #{idx + 1}
                    </span>
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-num text-[14px] font-bold text-chalk">
                        {entry.games !== null ? `${entry.games.toLocaleString('ja-JP')}G` : '—G'}
                      </span>
                      {entry.hitType && (
                        <span className="rounded-[4px] border border-brass/40 bg-brass/10 px-1.5 py-0.5 text-[10.5px] font-semibold text-brass">
                          {entry.hitType}
                        </span>
                      )}
                      {entry.trigger && (
                        <span className="truncate text-[12px] text-chalk/90">{entry.trigger}</span>
                      )}
                      {entry.medals !== null && (
                        <span className="font-num text-[12px] font-semibold text-jade">
                          {entry.medals.toLocaleString('ja-JP')}枚
                        </span>
                      )}
                    </div>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-pewter" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-pewter" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onChange((prev) => prev.filter((x) => x.id !== entry.id));
                      if (expandedId === entry.id) setExpandedId(null);
                    }}
                    aria-label={`当たり履歴 #${idx + 1} を削除`}
                    className="hit-44 flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] text-pewter active:text-crimson"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {isOpen && (
                  <div className="space-y-3 border-t border-hairline p-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-pewter">当選ゲーム数（G）</label>
                        <input
                          type="number"
                          inputMode="numeric"
                          value={entry.games === null ? '' : String(entry.games)}
                          onChange={(e) => {
                            const raw = e.target.value.replace(/[^\d]/g, '');
                            const games = raw === '' ? null : Number.parseInt(raw, 10);
                            onChange((prev) =>
                              prev.map((x) => (x.id === entry.id ? { ...x, games } : x))
                            );
                          }}
                          placeholder="例: 128"
                          className="mt-1 h-10 w-full rounded-[7px] border border-hairline bg-panel px-2.5 font-num text-[16px] font-semibold text-chalk placeholder:font-sans placeholder:text-[12px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-pewter">獲得枚数（任意）</label>
                        <input
                          type="number"
                          inputMode="numeric"
                          value={entry.medals === null ? '' : String(entry.medals)}
                          onChange={(e) => {
                            const raw = e.target.value.replace(/[^\d]/g, '');
                            const medals = raw === '' ? null : Number.parseInt(raw, 10);
                            onChange((prev) =>
                              prev.map((x) => (x.id === entry.id ? { ...x, medals } : x))
                            );
                          }}
                          placeholder="例: 450"
                          className="mt-1 h-10 w-full rounded-[7px] border border-hairline bg-panel px-2.5 font-num text-[16px] font-semibold text-chalk placeholder:font-sans placeholder:text-[12px] placeholder:font-normal placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <span className="block text-[11px] text-pewter">種別</span>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {suggestions.hitTypes.map((label) => {
                          const active = entry.hitType.trim() === label;
                          return (
                            <button
                              key={label}
                              type="button"
                              onClick={() =>
                                onChange((prev) =>
                                  prev.map((x) =>
                                    x.id === entry.id ? { ...x, hitType: label } : x
                                  )
                                )
                              }
                              className={`h-9 rounded-[8px] border px-3 text-[12px] font-medium ${
                                active
                                  ? 'border-brass bg-brass/15 text-brass'
                                  : 'border-hairline bg-panel text-chalk active:border-brass'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="text"
                        value={entry.hitType}
                        onChange={(e) =>
                          onChange((prev) =>
                            prev.map((x) =>
                              x.id === entry.id ? { ...x, hitType: e.target.value } : x
                            )
                          )
                        }
                        placeholder="種別（自由入力可）"
                        className="mt-2 h-10 w-full rounded-[7px] border border-hairline bg-panel px-2.5 text-[14px] text-chalk placeholder:text-[12px] placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                      />
                    </div>

                    <div>
                      <span className="block text-[11px] text-pewter">当選契機</span>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {suggestions.triggers.map((label) => {
                          const active = entry.trigger.trim() === label;
                          return (
                            <button
                              key={label}
                              type="button"
                              onClick={() =>
                                onChange((prev) =>
                                  prev.map((x) =>
                                    x.id === entry.id ? { ...x, trigger: label } : x
                                  )
                                )
                              }
                              className={`h-9 rounded-[8px] border px-3 text-[12px] font-medium ${
                                active
                                  ? 'border-brass bg-brass/15 text-brass'
                                  : 'border-hairline bg-panel text-chalk active:border-brass'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="text"
                        value={entry.trigger}
                        onChange={(e) =>
                          onChange((prev) =>
                            prev.map((x) =>
                              x.id === entry.id ? { ...x, trigger: e.target.value } : x
                            )
                          )
                        }
                        placeholder="当選契機（自由入力可）"
                        className="mt-2 h-10 w-full rounded-[7px] border border-hairline bg-panel px-2.5 text-[14px] text-chalk placeholder:text-[12px] placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-pewter">メモ（任意）</label>
                      <input
                        type="text"
                        value={entry.memo}
                        onChange={(e) =>
                          onChange((prev) =>
                            prev.map((x) =>
                              x.id === entry.id ? { ...x, memo: e.target.value } : x
                            )
                          )
                        }
                        placeholder="例：天国、終了画面デフォルト"
                        className="mt-1 h-10 w-full rounded-[7px] border border-hairline bg-panel px-2.5 text-[14px] text-chalk placeholder:text-[12px] placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
