import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ExternalLink, Loader2, MapPin, Plus, Search, X } from 'lucide-react';
import { CompactSelect } from '../../components/CompactSelect';
import { SubPageHeader } from '../../components/SubPageHeader';
import {
  buildHallExternalLinks,
  fetchHallCatalog,
  getCachedHallCatalog,
  type CatalogHallEntry,
} from '../../db/hallCatalog';
import {
  normalizeCompareKey,
  normalizeExchangeRateFields,
  normalizeSearchKey,
} from '../../db/normalize';
import { createHallPreset } from '../../db/repositories';
import type { HallPreset } from '../../db/types';
import { formatActivityAreasSummary } from '../../db/uiPrefs';
import { useActivityAreas } from '../../hooks/useUserProfile';

interface HallCatalogSubPageProps {
  registeredHalls: HallPreset[];
  onBack: () => void;
  onOpenCreateManual?: () => void;
  onCatalogLoaded?: (entries: CatalogHallEntry[]) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

type PrefFilter = 'activity' | 'all' | '東京都' | '神奈川県' | '埼玉県';

export function HallCatalogSubPage({
  registeredHalls,
  onBack,
  onOpenCreateManual,
  onCatalogLoaded,
  onNotify,
}: HallCatalogSubPageProps) {
  const activityAreas = useActivityAreas();
  const hasKantoActivity = useMemo(
    () => activityAreas.some((a) => a === '東京都' || a === '神奈川県' || a === '埼玉県'),
    [activityAreas]
  );

  const [prefFilter, setPrefFilter] = useState<PrefFilter>(() =>
    hasKantoActivity ? 'activity' : 'all'
  );
  const [areaFilter, setAreaFilter] = useState<string>('all');
  const [showRegistered, setShowRegistered] = useState(false);
  const [query, setQuery] = useState('');
  const [entries, setEntries] = useState<CatalogHallEntry[]>(
    () => getCachedHallCatalog()?.halls ?? []
  );
  const [loading, setLoading] = useState(() => getCachedHallCatalog() === null);
  const [error, setError] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (entries.length === 0) setLoading(true);
    setError(null);
    void fetchHallCatalog(false)
      .then((payload) => {
        if (!active) return;
        setEntries(payload.halls);
        onCatalogLoaded?.(payload.halls);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : '店舗一覧の読み込みに失敗しました');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [entries.length, onCatalogLoaded]);

  const registeredByCatalogId = useMemo(() => {
    const set = new Set<string>();
    for (const h of registeredHalls) {
      if (h.catalogId) set.add(h.catalogId);
    }
    return set;
  }, [registeredHalls]);

  const registeredByNameKey = useMemo(() => {
    const set = new Set<string>();
    for (const h of registeredHalls) {
      const k = normalizeCompareKey(h.name);
      if (k) set.add(k);
    }
    return set;
  }, [registeredHalls]);

  const isRegistered = useCallback(
    (entry: CatalogHallEntry): boolean => {
      if (registeredByCatalogId.has(entry.catalogId)) return true;
      if (registeredByNameKey.has(normalizeCompareKey(entry.name))) return true;
      return Boolean(entry.aliases?.some((a) => registeredByNameKey.has(normalizeCompareKey(a))));
    },
    [registeredByCatalogId, registeredByNameKey]
  );

  const registeredCount = useMemo(
    () => entries.filter((entry) => isRegistered(entry)).length,
    [entries, isRegistered]
  );

  const prefScopedEntries = useMemo(() => {
    return entries.filter((h) => {
      if (prefFilter === 'activity') {
        if (activityAreas.length > 0 && !activityAreas.includes(h.prefecture)) return false;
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

  const filtered = useMemo(() => {
    const q = normalizeSearchKey(query);
    return prefScopedEntries.filter((h) => {
      if (!showRegistered && !q && isRegistered(h)) return false;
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
  }, [prefScopedEntries, areaFilter, showRegistered, query, isRegistered]);

  const handleAddHall = async (entry: CatalogHallEntry) => {
    if (addingId) return;
    setAddingId(entry.catalogId);
    try {
      const rate = normalizeExchangeRateFields({
        exchangeRateLabel: entry.exchangeRateLabel,
      });
      await createHallPreset({
        catalogId: entry.catalogId,
        prefecture: entry.prefecture,
        area: entry.area,
        name: entry.name,
        exchangeRateType: rate.exchangeRateType,
        loanMedals: rate.loanMedals,
        exchangeMedals: rate.exchangeMedals,
        replayMemo: '',
      });
      onNotify(`「${entry.name}」をマイページに追加しました`);
    } catch {
      onNotify('店舗の追加に失敗しました', 'error');
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[45] flex flex-col bg-obsidian">
      <div aria-hidden="true" className="safe-top shrink-0 bg-obsidian lg:hidden" />
      <SubPageHeader
        title="店舗一覧（関東3都県）"
        subtitle={`${filtered.length}店舗表示`}
        onBack={onBack}
        rightSlot={
          onOpenCreateManual ? (
            <button
              type="button"
              onClick={onOpenCreateManual}
              className="hit-44 inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] border border-hairline bg-panel px-3 text-[12px] font-semibold text-chalk active:bg-panel-raised"
            >
              <Plus className="h-3.5 w-3.5 text-brass" />
              <span>自由入力</span>
            </button>
          ) : undefined
        }
      />

      <div className="flex-1 overflow-y-auto px-3 pt-3 pb-24 lg:mx-auto lg:w-full lg:max-w-[960px] lg:px-6 lg:py-5">
        <div className="space-y-2.5 rounded-[14px] bg-panel p-3 shadow-[var(--ios-card-shadow)]">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ...(hasKantoActivity
                  ? [['activity', `マイエリア(${formatActivityAreasSummary(activityAreas)})`]]
                  : []),
                ['all', 'すべて'],
                ['東京都', '東京都'],
                ['神奈川県', '神奈川県'],
                ['埼玉県', '埼玉県'],
              ] as [PrefFilter, string][]
            ).map(([key, label]) => (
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
            {registeredCount > 0 && (
              <button
                type="button"
                onClick={() => setShowRegistered((v) => !v)}
                className={`h-9 rounded-[8px] border px-3 text-[12px] font-semibold transition-colors ${
                  showRegistered
                    ? 'border-jade/55 bg-jade/15 text-jade'
                    : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                }`}
              >
                登録済み ({registeredCount})
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-pewter" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="店名・エリアで検索"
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

            <CompactSelect
              value={areaFilter}
              onChange={setAreaFilter}
              options={areaOptions}
              ariaLabel="市区町村で絞り込み"
            />
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-pewter">
            <Loader2 className="h-4 w-4 animate-spin text-brass" />
            店舗一覧を読み込み中…
          </div>
        ) : error ? (
          <div className="mt-4 rounded-[12px] border border-crimson/30 bg-crimson/10 p-4 text-center text-[12.5px] text-crimson">
            {error}
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-4 rounded-[12px] border border-hairline bg-panel px-4 py-10 text-center text-[13px] text-pewter">
            条件に一致する店舗が見つかりませんでした
          </div>
        ) : (
          <ul className="mt-3 space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
            {filtered.map((entry) => {
              const registered = isRegistered(entry);
              const links = buildHallExternalLinks(entry);

              return (
                <li
                  key={entry.catalogId}
                  className="flex flex-col justify-between rounded-[14px] border border-hairline bg-panel p-3.5 shadow-[var(--ios-card-shadow)]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-[14.5px] font-bold text-chalk">{entry.name}</h3>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11.5px] text-pewter">
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="h-3 w-3 text-brass" />
                            {entry.prefecture} {entry.area}
                          </span>
                        </p>
                      </div>
                      {entry.anniversaryDate && (
                        <span className="shrink-0 rounded-[4px] border border-brass/35 bg-brass/10 px-1.5 py-0.5 font-num text-[10px] font-semibold text-brass">
                          周年 {entry.anniversaryDate.replace('-', '/')}
                        </span>
                      )}
                    </div>

                    {entry.exchangeRateLabel && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="rounded-[4px] border border-hairline bg-obsidian px-1.5 py-0.5 text-[10.5px] font-medium text-pewter">
                          {entry.exchangeRateLabel}
                        </span>
                      </div>
                    )}

                    {links.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {links.map((lk) => (
                          <a
                            key={lk.label}
                            href={lk.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 items-center gap-1 rounded-[6px] border border-hairline bg-obsidian px-2 text-[11px] font-medium text-pewter hover:text-chalk"
                          >
                            <span>{lk.label}</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-3">
                    {registered ? (
                      <div className="flex h-10 w-full items-center justify-center gap-1.5 rounded-[8px] border border-jade/40 bg-jade/12 text-[12.5px] font-semibold text-jade">
                        <Check className="h-4 w-4" />
                        マイページ登録済み
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={addingId === entry.catalogId}
                        onClick={() => void handleAddHall(entry)}
                        className="flex h-10 w-full items-center justify-center gap-1.5 rounded-[8px] bg-brass px-3 text-[13px] font-bold text-on-brass active:bg-brass-pressed disabled:opacity-60"
                      >
                        <Plus className="h-4 w-4" />
                        <span>{addingId === entry.catalogId ? '追加中…' : 'マイページに追加'}</span>
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
