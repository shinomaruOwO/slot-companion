import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, MapPin, Search, X } from 'lucide-react';
import { CompactSelect } from '../../components/CompactSelect';
import { isTopOverlay, pushOverlay, removeOverlay } from '../../components/overlayStack';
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
  const overlayTokenRef = useRef<symbol>(Symbol('hall-catalog-picker-sheet'));
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const activityAreas = useMemo(() => getActivityAreas(), []);
  const hasKantoActivity = useMemo(
    () => activityAreas.some((a) => a === '東京都' || a === '神奈川県' || a === '埼玉県'),
    [activityAreas]
  );

  const [prefFilter, setPrefFilter] = useState<PrefFilter>(() =>
    hasKantoActivity ? 'activity' : 'all'
  );
  const [areaFilter, setAreaFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [entries, setEntries] = useState<CatalogHallEntry[]>(
    () => getCachedHallCatalog()?.halls ?? []
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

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

  useEffect(() => {
    if (!open) return;
    setSelectedId(null);
    setQuery('');
    setAreaFilter('all');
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

  const prefScopedEntries = useMemo(() => {
    return entries.filter((h) => {
      if (prefFilter === 'activity') {
        if (activityAreas.length > 0 && !activityAreas.includes(h.prefecture)) {
          return false;
        }
      } else if (prefFilter !== 'all' && h.prefecture !== prefFilter) {
        return false;
      }
      return true;
    });
  }, [entries, prefFilter, activityAreas]);

  const areaOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const h of prefScopedEntries) {
      if (!h.area) continue;
      counts.set(h.area, (counts.get(h.area) ?? 0) + 1);
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0], 'ja'));
    return [
      { value: 'all', label: `市区町村：すべて (${prefScopedEntries.length})` },
      ...sorted.map(([area, count]) => ({ value: area, label: `${area} (${count})` })),
    ];
  }, [prefScopedEntries]);

  const filteredEntries = useMemo(() => {
    const q = normalizeSearchKey(query);
    return prefScopedEntries.filter((h) => {
      if (areaFilter !== 'all' && h.area !== areaFilter) return false;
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
  }, [prefScopedEntries, areaFilter, query]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.catalogId === selectedId) ?? null,
    [entries, selectedId]
  );

  if (!open) return null;

  const currentKey = currentHallName ? normalizeCompareKey(currentHallName) : '';
  const prefTabs: [PrefFilter, string][] = [
    ...(hasKantoActivity
      ? [['activity', `マイエリア(${formatActivityAreasSummary(activityAreas)})`] as [PrefFilter, string]]
      : []),
    ['all', 'すべて'],
    ['東京都', '東京'],
    ['神奈川県', '神奈川'],
    ['埼玉県', '埼玉'],
  ];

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
              {currentHallName && (
                <p className="mt-0.5 truncate text-[11.5px] text-pewter">
                  {currentLabelPrefix}：{currentHallName}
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

        <div className="shrink-0 space-y-2 border-b border-hairline bg-panel px-4 py-3">
          {/* 都県切替 */}
          <div className="flex flex-wrap gap-1.5">
            {prefTabs.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setPrefFilter(key);
                  setAreaFilter('all');
                }}
                className={`h-9 rounded-[8px] border px-3 text-[12px] font-semibold transition-colors ${
                  prefFilter === key
                    ? 'border-brass bg-brass text-on-brass'
                    : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {/* 検索 */}
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-pewter" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="店名・エリア・駅名で検索"
                className="h-10 w-full rounded-[8px] border border-control-border bg-obsidian pr-9 pl-9 text-[16px] text-chalk placeholder:text-pewter/55 focus:border-brass focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="検索をクリア"
                  className="hit-44 absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-pewter active:bg-panel-raised"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* 市区町村プルダウン */}
            <CompactSelect
              value={areaFilter}
              onChange={setAreaFilter}
              options={areaOptions}
              ariaLabel="市区町村で絞り込み"
            />
          </div>
        </div>

        {/* リスト */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-pewter">
              <Loader2 className="h-4 w-4 animate-spin text-brass" />
              店舗一覧を読み込み中…
            </div>
          ) : error ? (
            <div className="rounded-[10px] border border-crimson/30 bg-crimson/10 p-4 text-center text-[12.5px] text-crimson">
              {error}
            </div>
          ) : filteredEntries.length === 0 ? (
            <p className="py-12 text-center text-[13px] text-pewter">
              一致する店舗が見つかりませんでした
            </p>
          ) : (
            <div className="space-y-1.5">
              {filteredEntries.map((entry) => {
                const isSelected = selectedId === entry.catalogId;
                const isCurrent =
                  Boolean(currentKey) && normalizeCompareKey(entry.name) === currentKey;
                return (
                  <button
                    key={entry.catalogId}
                    type="button"
                    onClick={() => setSelectedId(entry.catalogId)}
                    className={`flex w-full items-center justify-between gap-2 rounded-[10px] border px-3.5 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-brass bg-brass/15'
                        : 'border-hairline bg-panel active:border-brass/60'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[14px] font-semibold text-chalk">
                          {entry.name}
                        </span>
                        {isCurrent && (
                          <span className="shrink-0 rounded-[4px] border border-hairline bg-obsidian px-1.5 py-0.5 text-[10px] font-semibold text-pewter">
                            現在
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11.5px] text-pewter">
                        <span className="inline-flex items-center gap-0.5">
                          <MapPin className="h-3 w-3" />
                          {entry.prefecture} {entry.area}
                        </span>
                        {entry.station && <span>{entry.station}</span>}
                      </div>
                    </div>
                    {isSelected ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[6px] bg-brass px-2.5 py-1 text-[11.5px] font-bold text-on-brass">
                        <Check className="h-3.5 w-3.5" />
                        選択中
                      </span>
                    ) : (
                      <span className="shrink-0 text-[11.5px] font-medium text-pewter">選択</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <footer className="safe-bottom shrink-0 border-t border-hairline bg-panel px-4 py-3">
          <button
            type="button"
            disabled={!selectedEntry}
            onClick={() => {
              if (selectedEntry) onSelect(selectedEntry);
            }}
            className={`h-12 w-full rounded-[10px] text-[15px] font-bold transition-colors disabled:opacity-45 ${
              selectedEntry
                ? 'bg-brass text-on-brass active:bg-brass-pressed'
                : 'bg-panel-raised text-pewter'
            }`}
          >
            {selectedEntry
              ? `「${selectedEntry.name}」${confirmLabelPrefix}`
              : '変更先の店舗を選択してください'}
          </button>
        </footer>
      </div>
    </div>
  );
}
