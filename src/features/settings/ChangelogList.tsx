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
}

export function ChangelogList({
  entries = CHANGELOG,
  highlightLatest = true,
}: ChangelogListProps) {
  return (
    <div className="space-y-3">
      {entries.map((entry, idx) => {
        const isLatest = highlightLatest && idx === 0;
        return (
          <article
            key={entry.version}
            className={`rounded-[10px] border p-3.5 ${
              isLatest
                ? 'border-brass/45 bg-panel-raised/70'
                : 'border-hairline bg-panel'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="font-num text-[14px] font-bold tracking-tight text-chalk">
                  {entry.version}
                </span>
                {isLatest && (
                  <span className="rounded-[4px] bg-brass px-1.5 py-0.5 text-[10px] font-bold text-on-brass">
                    最新
                  </span>
                )}
              </div>
              <span className="shrink-0 font-num text-[11px] text-pewter">{entry.date}</span>
            </div>

            <h3 className="mt-1.5 text-[13px] font-semibold text-chalk">{entry.title}</h3>

            <ul className="mt-2.5 space-y-2">
              {entry.items.map((item, itemIdx) => {
                const meta = CATEGORY_META[item.category];
                return (
                  <li
                    key={`${entry.version}-${itemIdx}`}
                    className="flex items-start gap-2 text-[12px] leading-relaxed text-chalk/90"
                  >
                    <span
                      className={`mt-0.5 shrink-0 rounded-[4px] border px-1.5 py-[1px] text-[10px] font-semibold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    <span className="min-w-0 flex-1">{item.text}</span>
                  </li>
                );
              })}
            </ul>
          </article>
        );
      })}
    </div>
  );
}
