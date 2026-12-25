import { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, MapPin, Search } from 'lucide-react';
import { BottomSheet } from '../../components/BottomSheet';
import {
  fetchHallCatalog,
  getCachedHallCatalog,
  type CatalogHallEntry,
} from '../../db/hallCatalog';
import { normalizeCompareKey, normalizeSearchKey } from '../../db/normalize';
import { formatActivityAreasSummary, getActivityAreas } from '../../db/uiPrefs';

interface HallCatalogPickerSheetProps {
  open: boolean;
  title?: string;
  currentHallName?: string;
  currentLabelPrefix?: string;
  confirmLabelPrefix?: string;
  onClose: () => void;
  onSelect: (entry: CatalogHallEntry) => void;
  onNotify?: (text: string, tone?: 'neutral' | 'error') => void;
}

type PrefFilter = 'activity' | 'all' | '東京都' | '神奈川県' | '埼玉県';

export function HallCatalogPickerSheet({
  open,
  title = '店舗を選択',
  currentHallName,
  currentLabelPrefix = '現在',
  confirmLabelPrefix = 'を選択',
  onClose,
  onSelect,
  onNotify,
}: HallCatalogPickerSheetProps) {
  const activityAreas = useMemo(() => getActivityAreas(), []);
  const hasKantoActivity = useMemo(
    () => activityAreas.some((a) => a === '東京都' || a === '神奈川県' || a === '埼玉県'),
    [activityAreas]
  );

  const [prefFilter, setPrefFilter] = useState<PrefFilter>(() =>
    hasKantoActivity ? 'activity' : 'all'
  );
  const [query, setQuery] = useState('');
  const [entries, setEntries] = useState<CatalogHallEntry[]>(
    () => getCachedHallCatalog()?.halls ?? []
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedId(null);
    setQuery('');
    if (entries.length > 0) return;
    let active = true;
    setLoading(true);
    setError(null);
    void fetchHallCatalog(false)
      .then((payload) => {
        if (active) setEntries(payload.halls);
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : '店舗一覧の読み込みに失敗しました';
        if (active) setError(msg);
        onNotify?.(msg, 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, entries.length, onNotify]);

  const filteredEntries = useMemo(() => {
    const q = normalizeSearchKey(query);
    return entries.filter((h) => {
      if (prefFilter === 'activity') {
        if (activityAreas.length > 0 && !activityAreas.includes(h.prefecture)) {
          return false;
        }
      } else if (prefFilter !== 'all' && h.prefecture !== prefFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        h.name,
        h.prefecture,
        h.area,
        h.station ?? '',
        ...(h.aliases ?? []),
      ]
        .map(normalizeSearchKey)
        .join(' ');
      return haystack.includes(q);
    });
  }, [entries, prefFilter, activityAreas, query]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.catalogId === selectedId) ?? null,
    [entries, selectedId]
  );

  const currentKey = currentHallName ? normalizeCompareKey(currentHallName) : '';

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={title}
    >
      <div className="space-y-3">
        <p className="text-[12px] text-pewter">
          東京・神奈川・埼玉の主要店舗一覧から選択します。
        </p>
        {currentHallName && (
          <div className="rounded-[8px] border border-hairline bg-obsidian px-3 py-2 text-[12px] text-pewter">
            {currentLabelPrefix}：<span className="font-semibold text-chalk">{currentHallName}</span>
          </div>
        )}

        {/* 都県フィルタ */}
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ...(hasKantoActivity
                ? [['activity', `マイエリア(${formatActivityAreasSummary(activityAreas)})`]]
                : []),
              ['all', 'すべて'],
              ['東京都', '東京'],
              ['神奈川県', '神奈川'],
              ['埼玉県', '埼玉'],
            ] as [PrefFilter, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPrefFilter(key)}
              className={`h-9 rounded-[8px] border px-2.5 text-[12px] font-semibold transition-colors ${
                prefFilter === key
                  ? 'border-brass bg-brass text-on-brass'
                  : 'border-hairline bg-obsidian text-pewter active:text-chalk'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 検索 */}
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-pewter" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="店名・エリア・駅名で検索"
            className="h-10 w-full rounded-[8px] border border-control-border bg-obsidian pr-3 pl-9 text-[16px] text-chalk placeholder:text-pewter/55 focus:border-brass focus:outline-none"
          />
        </div>

        {/* リスト */}
        <div className="max-h-72 space-y-1.5 overflow-y-auto overscroll-contain pr-0.5">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-[12.5px] text-pewter">
              <Loader2 className="h-4 w-4 animate-spin text-brass" />
              店舗一覧を読み込み中…
            </div>
          ) : error ? (
            <div className="rounded-[8px] border border-crimson/30 bg-crimson/10 p-3 text-center text-[12px] text-crimson">
              {error}
            </div>
          ) : filteredEntries.length === 0 ? (
            <p className="py-8 text-center text-[12.5px] text-pewter">
              一致する店舗が見つかりませんでした
            </p>
          ) : (
            filteredEntries.map((entry) => {
              const isSelected = selectedId === entry.catalogId;
              const isCurrent = Boolean(currentKey) && normalizeCompareKey(entry.name) === currentKey;
              return (
                <button
                  key={entry.catalogId}
                  type="button"
                  onClick={() => setSelectedId(entry.catalogId)}
                  className={`flex w-full items-center justify-between gap-2 rounded-[8px] border px-3 py-2.5 text-left transition-colors ${
                    isSelected
                      ? 'border-brass bg-brass/15'
                      : 'border-hairline bg-panel active:border-brass/60'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13.5px] font-semibold text-chalk">
                        {entry.name}
                      </span>
                      {isCurrent && (
                        <span className="shrink-0 rounded-[4px] border border-hairline bg-obsidian px-1.5 py-0.5 text-[10px] font-semibold text-pewter">
                          現在
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-pewter">
                      <span className="inline-flex items-center gap-0.5">
                        <MapPin className="h-3 w-3" />
                        {entry.prefecture} {entry.area}
                      </span>
                      {entry.station && <span>{entry.station}</span>}
                    </div>
                  </div>
                  {isSelected ? (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[5px] bg-brass px-2 py-0.5 text-[11px] font-bold text-on-brass">
                      <Check className="h-3 w-3" />
                      選択中
                    </span>
                  ) : (
                    <span className="shrink-0 text-[11px] font-medium text-pewter">選択</span>
                  )}
                </button>
              );
            })
          )}
        </div>

        <button
          type="button"
          disabled={!selectedEntry}
          onClick={() => {
            if (selectedEntry) onSelect(selectedEntry);
          }}
          className={`h-11 w-full rounded-[10px] text-[14px] font-bold transition-colors disabled:opacity-45 ${
            selectedEntry
              ? 'bg-brass text-on-brass active:bg-brass-pressed'
              : 'bg-panel-raised text-pewter'
          }`}
        >
          {selectedEntry ? `「${selectedEntry.name}」${confirmLabelPrefix}` : '変更先の店舗を選択してください'}
        </button>
      </div>
    </BottomSheet>
  );
}
