import type { SessionCounterItem } from '../../db/types';
import {
  CounterIconBadge,
  inferCounterIcon,
  inferCounterRarity,
} from '../counter/CounterIcons';

function parseNonNegativeInt(text: string): number {
  const n = Number.parseInt(text.replace(/[^\d]/g, ''), 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

interface SessionEditCountersSectionProps {
  items: SessionCounterItem[];
  totalGamesText: string;
  onChangeTotalGamesText: (value: string) => void;
  onChangeItems: (updater: (prev: SessionCounterItem[]) => SessionCounterItem[]) => void;
}

export function SessionEditCountersSection({
  items,
  totalGamesText,
  onChangeTotalGamesText,
  onChangeItems,
}: SessionEditCountersSectionProps) {
  if (items.length === 0) return null;

  return (
    <div className="space-y-2.5 rounded-[10px] border border-hairline bg-panel p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-semibold text-brass">設定判別・小役データ</span>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-pewter">総G数</span>
          <input
            type="number"
            inputMode="numeric"
            value={totalGamesText}
            onChange={(e) => onChangeTotalGamesText(e.target.value)}
            placeholder="任意"
            className="h-8 w-22 rounded-[6px] border border-hairline bg-obsidian px-2 text-right font-num text-[14px] text-chalk"
          />
        </div>
      </div>

      <div className="space-y-2">
        {items.map((item) => (
          <div
            key={item.defId}
            className="rounded-[6px] border border-hairline bg-obsidian px-2.5 py-2"
          >
            <div className="flex items-center gap-2">
              <CounterIconBadge
                icon={item.icon ?? inferCounterIcon(item.label)}
                rarity={item.rarity ?? inferCounterRarity(item.label)}
                size="sm"
              />
              <span className="min-w-0 truncate text-[12px] font-medium text-chalk">
                {item.label}
              </span>
            </div>
            {item.kind === 'rate' ? (
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <label className="flex items-center justify-between gap-1 text-[11px] text-pewter">
                  <span>{item.numerLabel || '当選'}</span>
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
                    className="h-8 w-16 rounded-[5px] border border-hairline bg-panel px-2 text-right font-num text-[14px] text-chalk"
                  />
                </label>
                <label className="flex items-center justify-between gap-1 text-[11px] text-pewter">
                  <span>{item.denomLabel || '試行'}</span>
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
                    className="h-8 w-16 rounded-[5px] border border-hairline bg-panel px-2 text-right font-num text-[14px] text-chalk"
                  />
                </label>
              </div>
            ) : (
              <div className="mt-1.5 flex items-center justify-between">
                <span className="text-[11px] text-pewter">回数</span>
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
                  className="h-8 w-20 rounded-[5px] border border-hairline bg-panel px-2 text-right font-num text-[14px] text-chalk"
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
