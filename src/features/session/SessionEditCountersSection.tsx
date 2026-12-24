import { useState } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { createId } from '../../db/database';
import type { CounterItemKind, SessionCounterItem } from '../../db/types';
import { formatPerGameProb, formatRatePercent } from '../counter/counterHelpers';
import {
  CounterIconBadge,
  inferCounterIcon,
  inferCounterRarity,
} from '../counter/CounterIcons';
import { parseNonNegativeInt } from './formParsers';

interface SessionEditCountersSectionProps {
  items: SessionCounterItem[];
  totalGamesText: string;
  onChangeTotalGamesText: (value: string) => void;
  onChangeItems: (updater: (prev: SessionCounterItem[]) => SessionCounterItem[]) => void;
  pendingMachineDefsCount?: number;
  onMergeMachineDefs?: () => void;
}

export function SessionEditCountersSection({
  items,
  totalGamesText,
  onChangeTotalGamesText,
  onChangeItems,
  pendingMachineDefsCount = 0,
  onMergeMachineDefs,
}: SessionEditCountersSectionProps) {
  const [addingItem, setAddingItem] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newKind, setNewKind] = useState<CounterItemKind>('count');

  const parsedTotalGames =
    totalGamesText.trim() === '' ? null : parseNonNegativeInt(totalGamesText);

  const handleAddItem = () => {
    const trimmed = newLabel.trim();
    if (!trimmed) return;
    const nextItem: SessionCounterItem = {
      defId: createId(),
      label: trimmed,
      kind: newKind,
      icon: inferCounterIcon(trimmed),
      rarity: inferCounterRarity(trimmed),
      denomLabel: newKind === 'rate' ? '試行' : undefined,
      numerLabel: newKind === 'rate' ? '当選' : undefined,
      showPerGame: newKind === 'count' ? true : undefined,
      referenceText: '',
      count: 0,
      hits: 0,
    };
    onChangeItems((prev) => [...prev, nextItem]);
    setNewLabel('');
    setNewKind('count');
    setAddingItem(false);
  };

  return (
    <section className="space-y-3 rounded-[10px] border border-hairline bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-brass">設定判別・小役データ</span>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-[11.5px] text-pewter">
            <span>総G数</span>
            <input
              type="number"
              inputMode="numeric"
              value={totalGamesText}
              onChange={(e) => onChangeTotalGamesText(e.target.value)}
              placeholder="任意"
              className="h-9 w-24 rounded-[7px] border border-hairline bg-obsidian px-2 text-right font-num text-[15px] font-semibold text-chalk focus:border-brass focus:outline-none"
            />
          </label>
        </div>
      </div>

      {pendingMachineDefsCount > 0 && onMergeMachineDefs && (
        <button
          type="button"
          onClick={onMergeMachineDefs}
          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-[8px] border border-brass/50 bg-brass/12 px-3 text-[12px] font-semibold text-brass active:bg-brass/20"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>変更後の機種の判別項目を追加（未登録 {pendingMachineDefsCount}件）</span>
        </button>
      )}

      {items.length > 0 ? (
        <div className="space-y-2">
          {items.map((item) => {
            const prob =
              item.kind === 'count' && item.showPerGame
                ? formatPerGameProb(item.count, parsedTotalGames)
                : null;
            const rateText = item.kind === 'rate' ? formatRatePercent(item.hits, item.count) : null;
            return (
              <div
                key={item.defId}
                className="space-y-2 rounded-[8px] border border-hairline bg-obsidian p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <CounterIconBadge
                      icon={item.icon ?? inferCounterIcon(item.label)}
                      rarity={item.rarity ?? inferCounterRarity(item.label)}
                      size="sm"
                    />
                    <span className="min-w-0 truncate text-[12.5px] font-semibold text-chalk">
                      {item.label}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {rateText && (
                      <span className="font-num text-[12px] font-semibold text-brass">
                        {rateText}
                      </span>
                    )}
                    {prob && (
                      <span className="font-num text-[12px] font-semibold text-brass">{prob}</span>
                    )}
                    <button
                      type="button"
                      aria-label={`${item.label}を削除`}
                      onClick={() =>
                        onChangeItems((prev) => prev.filter((x) => x.defId !== item.defId))
                      }
                      className="hit-44 flex h-8 w-8 items-center justify-center rounded-[6px] text-pewter active:text-crimson"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {item.kind === 'rate' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <span className="block text-[10.5px] text-pewter">
                        {item.numerLabel || '当選'}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`${item.label}の${item.numerLabel || '当選'}を1減らす`}
                          onClick={() =>
                            onChangeItems((prev) =>
                              prev.map((x) =>
                                x.defId === item.defId
                                  ? { ...x, hits: Math.max(0, x.hits - 1) }
                                  : x
                              )
                            )
                          }
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[7px] border border-hairline bg-panel text-pewter active:text-chalk"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          inputMode="numeric"
                          value={String(item.hits)}
                          onChange={(e) => {
                            const hits = parseNonNegativeInt(e.target.value);
                            onChangeItems((prev) =>
                              prev.map((x) =>
                                x.defId === item.defId
                                  ? { ...x, hits, count: Math.max(x.count, hits) }
                                  : x
                              )
                            );
                          }}
                          className="h-9 min-w-0 flex-1 rounded-[7px] border border-hairline bg-panel px-1.5 text-center font-num text-[15px] font-semibold text-chalk"
                        />
                        <button
                          type="button"
                          aria-label={`${item.label}の${item.numerLabel || '当選'}を1増やす`}
                          onClick={() =>
                            onChangeItems((prev) =>
                              prev.map((x) => {
                                if (x.defId !== item.defId) return x;
                                const hits = x.hits + 1;
                                return { ...x, hits, count: Math.max(x.count, hits) };
                              })
                            )
                          }
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[7px] border border-hairline bg-panel text-brass active:bg-panel-raised"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="block text-[10.5px] text-pewter">
                        {item.denomLabel || '試行'}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`${item.label}の${item.denomLabel || '試行'}を1減らす`}
                          onClick={() =>
                            onChangeItems((prev) =>
                              prev.map((x) => {
                                if (x.defId !== item.defId) return x;
                                const count = Math.max(0, x.count - 1);
                                return { ...x, count, hits: Math.min(x.hits, count) };
                              })
                            )
                          }
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[7px] border border-hairline bg-panel text-pewter active:text-chalk"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          inputMode="numeric"
                          value={String(item.count)}
                          onChange={(e) => {
                            const count = parseNonNegativeInt(e.target.value);
                            onChangeItems((prev) =>
                              prev.map((x) =>
                                x.defId === item.defId
                                  ? { ...x, count, hits: Math.min(x.hits, count) }
                                  : x
                              )
                            );
                          }}
                          className="h-9 min-w-0 flex-1 rounded-[7px] border border-hairline bg-panel px-1.5 text-center font-num text-[15px] font-semibold text-chalk"
                        />
                        <button
                          type="button"
                          aria-label={`${item.label}の${item.denomLabel || '試行'}を1増やす`}
                          onClick={() =>
                            onChangeItems((prev) =>
                              prev.map((x) =>
                                x.defId === item.defId ? { ...x, count: x.count + 1 } : x
                              )
                            )
                          }
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[7px] border border-hairline bg-panel text-brass active:bg-panel-raised"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-pewter">回数</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`${item.label}を1減らす`}
                        onClick={() =>
                          onChangeItems((prev) =>
                            prev.map((x) =>
                              x.defId === item.defId
                                ? { ...x, count: Math.max(0, x.count - 1) }
                                : x
                            )
                          )
                        }
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[7px] border border-hairline bg-panel text-pewter active:text-chalk"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={String(item.count)}
                        onChange={(e) => {
                          const count = parseNonNegativeInt(e.target.value);
                          onChangeItems((prev) =>
                            prev.map((x) => (x.defId === item.defId ? { ...x, count } : x))
                          );
                        }}
                        className="h-9 w-20 rounded-[7px] border border-hairline bg-panel px-2 text-center font-num text-[15px] font-semibold text-chalk"
                      />
                      <button
                        type="button"
                        aria-label={`${item.label}を1増やす`}
                        onClick={() =>
                          onChangeItems((prev) =>
                            prev.map((x) =>
                              x.defId === item.defId ? { ...x, count: x.count + 1 } : x
                            )
                          )
                        }
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[7px] border border-hairline bg-panel text-brass active:bg-panel-raised"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-[11.5px] text-pewter">
          判別項目はまだありません。総G数のみの記録や、下のボタンから小役・当選率項目を追加できます。
        </p>
      )}

      {addingItem ? (
        <div className="space-y-2 rounded-[8px] border border-brass/40 bg-obsidian p-3">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setNewKind('count')}
              className={`h-9 rounded-[7px] border text-[12px] font-semibold ${
                newKind === 'count'
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-panel text-pewter'
              }`}
            >
              回数カウント
            </button>
            <button
              type="button"
              onClick={() => setNewKind('rate')}
              className={`h-9 rounded-[7px] border text-[12px] font-semibold ${
                newKind === 'rate'
                  ? 'border-brass bg-brass/15 text-brass'
                  : 'border-hairline bg-panel text-pewter'
              }`}
            >
              当選率（%）
            </button>
          </div>
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder={newKind === 'rate' ? '例：スイカ → CZ当選' : '例：弱チェリー'}
            className="h-10 w-full rounded-[7px] border border-hairline bg-panel px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setAddingItem(false);
                setNewLabel('');
              }}
              className="h-9 flex-1 rounded-[8px] border border-hairline bg-panel text-[12px] font-medium text-pewter active:text-chalk"
            >
              キャンセル
            </button>
            <button
              type="button"
              disabled={!newLabel.trim()}
              onClick={handleAddItem}
              className="h-9 flex-1 rounded-[8px] bg-brass text-[12px] font-bold text-on-brass active:bg-brass-pressed disabled:opacity-45"
            >
              追加する
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAddingItem(true)}
          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-[8px] border border-dashed border-hairline bg-obsidian text-[12.5px] font-semibold text-brass active:bg-panel-raised"
        >
          <Plus className="h-4 w-4" />
          <span>判別・小役項目を追加</span>
        </button>
      )}
    </section>
  );
}
