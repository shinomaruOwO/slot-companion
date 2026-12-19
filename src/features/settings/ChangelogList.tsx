import { useState } from 'react';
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
  const [expandedVersions, setExpandedVersions] = useState<Set<string>>(() =>
    defaultExpandLatest && entries[0] ? new Set([entries[0].version]) : new Set()
  );

  const allExpanded =
    entries.length > 0 && entries.every((entry) => expandedVersions.has(entry.version));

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
      setExpandedVersions(new Set());
    } else {
      setExpandedVersions(new Set(entries.map((entry) => entry.version)));
    }
  };

  return (
    <div className="space-y-2">
      {entries.length > 1 && (
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[11px] text-pewter">バージョンをタップすると詳細を開きます</span>
          <button
            type="button"
            onClick={handleToggleAll}
            className="rounded-[5px] border border-hairline bg-obsidian px-2 py-1 text-[11px] font-medium text-pewter transition-colors active:border-brass active:text-chalk"
          >
            {allExpanded ? 'すべて閉じる' : 'すべて開く'}
          </button>
        </div>
      )}

      {entries.map((entry, idx) => {
        const isLatest = highlightLatest && idx === 0;
        const isExpanded = expandedVersions.has(entry.version);
        return (
          <article
            key={entry.version}
            className={`overflow-hidden rounded-[10px] border transition-colors ${
              isLatest
                ? 'border-brass/45 bg-panel-raised/70'
                : 'border-hairline bg-panel'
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
      })}
    </div>
  );
}
