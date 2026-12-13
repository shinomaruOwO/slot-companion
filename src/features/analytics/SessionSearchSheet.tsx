import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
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

  const searchResults = useMemo(() => {
    const q = normalizeSearchKey(searchQuery.trim());
    const completed = allSessions
      .filter((s) => s.status === 'completed')
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey) || b.startedAt - a.startedAt);
    if (!q) return completed.slice(0, 30);
    return completed
      .filter(
        (s) =>
          normalizeSearchKey(s.machineName).includes(q) ||
          normalizeSearchKey(s.hallSnapshot.name).includes(q) ||
          normalizeSearchKey(s.memo).includes(q) ||
          normalizeSearchKey(s.dateKey).includes(q) ||
          matchesSettingSearchQuery(s, q)
      )
      .slice(0, 80);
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
            className="h-11 w-full rounded-[8px] border border-hairline bg-obsidian pr-3 pl-9 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
          />
        </div>
        <div className="text-[11px] text-pewter">
          {searchQuery.trim()
            ? `一致 ${searchResults.length}件`
            : `最新 ${searchResults.length}件を表示`}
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
