import { useEffect } from 'react';
import { SubPageHeader } from '../../components/SubPageHeader';
import { LATEST_CHANGELOG, markChangelogSeen } from '../../data/changelog';
import { ChangelogList } from './ChangelogList';

interface ChangelogSubPageProps {
  onBack: () => void;
  onSeen?: () => void;
}

export function ChangelogSubPage({ onBack, onSeen }: ChangelogSubPageProps) {
  useEffect(() => {
    markChangelogSeen(LATEST_CHANGELOG.version);
    onSeen?.();
  }, [onSeen]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubPageHeader
        title="更新履歴"
        subtitle={`現在 ${__APP_VERSION__}（更新 ${__APP_BUILD_TIME__}）`}
        onBack={onBack}
      />

      <div className="flex-1 overflow-y-auto px-4 py-4 pb-28 lg:px-6 lg:py-5 lg:pb-8">
        <div className="mx-auto w-full max-w-[860px] space-y-4">
          <p className="px-0.5 text-[11.5px] leading-relaxed text-pewter">
            スロログの主な機能追加・改善・修正の履歴です。
          </p>
          <ChangelogList highlightLatest defaultExpandLatest />
        </div>
      </div>
    </div>
  );
}
