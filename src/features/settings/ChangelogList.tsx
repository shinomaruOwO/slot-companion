import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { CHANGELOG, type ChangeCategory, type ChangelogEntry } from '../../data/changelog';

const CATEGORY_META: Record<ChangeCategory, { label: string; badgeClass: string }> = {
  new: {
    label: '新機能',
    badgeClass: 'bg-jade/15 text-jade border-jade/30',
  },
  improve: {
    label: '改善',
    badgeClass: 'bg-brass/15 text-brass border-brass/30',
  },
  fix: {
    label: '修正',
    badgeClass: 'bg-obsidian text-pewter border-hairline',
  },
};

function getMajorGroupKey(version: string): string {
  const match = version.match(/^v(\d+)\./);
  return match ? `v${match[1]}.x` : 'その他';
}

interface ChangelogListProps {
  entries?: ChangelogEntry[];
  highlightLatest?: boolean;
  defaultExpandLatest?: boolean;
}

export function ChangelogList({
  entries = CHANGELOG,
  highlightLatest = true,
  defaultExpandLatest = false,
}: ChangelogListProps) {
  const latestEntry = entries[0] ?? null;
  const pastEntries = useMemo(() => entries.slice(1), [entries]);

  const pastGroups = useMemo(() => {
    const list: { key: string; entries: ChangelogEntry[] }[] = [];
    const byKey = new Map<string, { key: string; entries: ChangelogEntry[] }>();
    for (const entry of pastEntries) {
      const key = getMajorGroupKey(entry.version);
      let group = byKey.get(key);
      if (!group) {
        group = { key, entries: [] };
        byKey.set(key, group);
        list.push(group);
      }
      group.entries.push(entry);
    }
    return list;
  }, [pastEntries]);

  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => {
    if (!latestEntry || !pastGroups[0]) return new Set();
    const latestGroupKey = getMajorGroupKey(latestEntry.version);
    return pastGroups[0].key === latestGroupKey ? new Set([latestGroupKey]) : new Set();
  });

  const [expandedVersions, setExpandedVersions] = useState<Set<string>>(() =>
    defaultExpandLatest && latestEntry ? new Set([latestEntry.version]) : new Set()
  );

  const allExpanded =
    entries.length > 0 &&
    pastGroups.every((g) => expandedGroups.has(g.key)) &&
    entries.every((entry) => expandedVersions.has(entry.version));

  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleVersion = (version: string) => {
    setExpandedVersions((prev) => {
      const next = new Set(prev);
      if (next.has(version)) next.delete(version);
      else next.add(version);
      return next;
    });
  };

  const handleToggleAll = () => {
    if (allExpanded) {
      setExpandedGroups(new Set());
      setExpandedVersions(new Set());
    } else {
      setExpandedGroups(new Set(pastGroups.map((g) => g.key)));
      setExpandedVersions(new Set(entries.map((entry) => entry.version)));
    }
  };

  const renderEntryCard = (entry: ChangelogEntry, isLatest: boolean) => {
    const isExpanded = expandedVersions.has(entry.version);
    return (
      <article
        key={entry.version}
        className={`overflow-hidden rounded-[10px] border transition-colors ${
          isLatest ? 'border-brass/45 bg-panel-raised/70' : 'border-hairline bg-panel'
        }`}
      >
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => toggleVersion(entry.version)}
          className="flex w-full items-center justify-between gap-2.5 px-3.5 py-3 text-left transition-colors active:bg-panel-raised"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="font-num text-[14px] font-bold tracking-tight text-chalk">
                {entry.version}
              </span>
              {isLatest && (
                <span className="rounded-[4px] bg-brass px-1.5 py-0.5 text-[10px] font-bold text-on-brass">
                  最新
                </span>
              )}
              <span className="font-num text-[11px] text-pewter">{entry.date}</span>
              <span className="font-num text-[10.5px] text-pewter/70">
                ({entry.items.length}件)
              </span>
            </div>
            {!isExpanded && (
              <p className="mt-1 truncate text-[12px] text-pewter">{entry.title}</p>
            )}
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-pewter transition-transform duration-200 ${
              isExpanded ? 'rotate-180 text-brass' : ''
            }`}
          />
        </button>

        {isExpanded && (
          <div className="border-t border-hairline/70 px-3.5 pt-2.5 pb-3.5">
            <p className="text-[12.5px] font-semibold text-chalk">{entry.title}</p>
            <ul className="mt-2.5 space-y-2.5">
              {entry.items.map((item, itemIdx) => {
                const meta = CATEGORY_META[item.category];
                return (
                  <li
                    key={`${entry.version}-${itemIdx}`}
                    className="rounded-[8px] border border-hairline/60 bg-obsidian/55 px-3 py-2.5"
                  >
                    {item.heading ? (
                      <>
                        <div className="flex items-center gap-2">
                          <span
                            className={`shrink-0 rounded-[4px] border px-1.5 py-[1px] text-[10px] font-semibold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          <span className="min-w-0 flex-1 text-[12.5px] font-semibold text-chalk">
                            {item.heading}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11.5px] leading-relaxed text-pewter">
                          {item.text}
                        </p>
                      </>
                    ) : (
                      <div className="flex items-start gap-2 text-[12px] leading-relaxed text-chalk/90">
                        <span
                          className={`mt-0.5 shrink-0 rounded-[4px] border px-1.5 py-[1px] text-[10px] font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        <span className="min-w-0 flex-1">{item.text}</span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-3">
      {entries.length > 1 && (
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[11px] text-pewter">バージョンをタップすると詳細を開きます</span>
          <button
            type="button"
            onClick={handleToggleAll}
            className="h-9 rounded-[8px] border border-hairline bg-obsidian px-3 text-[12px] font-medium text-pewter transition-colors active:border-brass active:text-chalk"
          >
            {allExpanded ? 'すべて閉じる' : 'すべて開く'}
          </button>
        </div>
      )}

      {/* 最新リリースは最上部に単独で表示 */}
      {latestEntry && renderEntryCard(latestEntry, highlightLatest)}

      {/* それ以前はメジャーバージョンごとのフラット見出しトグル */}
      {pastGroups.map((group) => {
        const isGroupOpen = expandedGroups.has(group.key);
        const newest = group.entries[0];
        const oldest = group.entries[group.entries.length - 1];
        const versionRange =
          group.entries.length > 1 && newest && oldest
            ? `${oldest.version} 〜 ${newest.version}`
            : newest?.version ?? '';

        return (
          <section key={group.key} className="space-y-2 pt-1">
            <button
              type="button"
              aria-expanded={isGroupOpen}
              onClick={() => toggleGroup(group.key)}
              className="flex w-full items-center justify-between gap-2 border-b border-hairline px-0.5 pb-1.5 text-left transition-colors active:opacity-80"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="font-num text-[13.5px] font-bold text-chalk">{group.key}</span>
                <span className="font-num text-[11px] text-pewter">
                  {group.entries.length}件
                </span>
                {versionRange && (
                  <span className="truncate font-num text-[11px] text-pewter/80">
                    · {versionRange}
                  </span>
                )}
              </div>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-pewter transition-transform duration-200 ${
                  isGroupOpen ? 'rotate-180 text-brass' : ''
                }`}
              />
            </button>

            {isGroupOpen && (
              <div className="space-y-2">
                {group.entries.map((entry) => renderEntryCard(entry, false))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
