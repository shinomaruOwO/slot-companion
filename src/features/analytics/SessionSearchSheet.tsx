import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { SessionRecord } from '../../db/types';
import { normalizeSearchKey } from '../../db/normalize';
import { BottomSheet } from '../../components/BottomSheet';
import { matchesSettingSearchQuery } from '../session/settingTags';
import type { ProfitBasis } from './analytics';
import { SessionCompactList } from './AnalyticsBreakdowns';

interface SessionSearchSheetProps {
  open: boolean;
  onClose: () => void;
  allSessions: SessionRecord[];
  profitBasis: ProfitBasis;
  onSelectSession: (session: SessionRecord) => void;
}

export function SessionSearchSheet({
  open,
  onClose,
  allSessions,
  profitBasis,
  onSelectSession,
}: SessionSearchSheetProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const { results: searchResults, totalMatched } = useMemo(() => {
    const q = normalizeSearchKey(searchQuery.trim());
    const completed = allSessions
      .filter((s) => s.status === 'completed')
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey) || b.startedAt - a.startedAt);
    if (!q) return { results: completed.slice(0, 30), totalMatched: completed.length };
    const matched = completed.filter(
      (s) =>
        normalizeSearchKey(s.machineName).includes(q) ||
        normalizeSearchKey(s.hallSnapshot.name).includes(q) ||
        normalizeSearchKey(s.memo).includes(q) ||
        normalizeSearchKey(s.dateKey).includes(q) ||
        matchesSettingSearchQuery(s, q)
    );
    return { results: matched.slice(0, 80), totalMatched: matched.length };
  }, [allSessions, searchQuery]);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="実戦記録を検索"
      subtitle="機種名・店舗名・確定/推定設定（例: 4以上, 推定6）・メモ・日付で検索"
    >
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-pewter" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="キーワードを入力…"
            className="h-11 w-full rounded-[8px] border border-hairline bg-obsidian pr-10 pl-9 text-[16px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none sm:text-[14px]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="検索をクリア"
              className="hit-44 absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-pewter hover:bg-panel-raised hover:text-chalk"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="text-[11px] text-pewter">
          {searchQuery.trim()
            ? totalMatched > searchResults.length
              ? `一致 ${totalMatched}件（最新 ${searchResults.length}件を表示）`
              : `一致 ${totalMatched}件`
            : `最新 ${searchResults.length}件を表示（全 ${totalMatched}件）`}
        </div>
        <SessionCompactList
          sessions={searchResults}
          basis={profitBasis}
          onSelect={onSelectSession}
        />
      </div>
    </BottomSheet>
  );
}
