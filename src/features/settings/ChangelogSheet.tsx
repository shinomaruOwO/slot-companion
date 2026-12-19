import { useEffect } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { LATEST_CHANGELOG, markChangelogSeen } from '../../data/changelog';
import { ChangelogList } from './ChangelogList';

interface ChangelogSheetProps {
  open: boolean;
  onClose: () => void;
}

export function ChangelogSheet({ open, onClose }: ChangelogSheetProps) {
  useEffect(() => {
    if (open) {
      markChangelogSeen(LATEST_CHANGELOG.version);
    }
  }, [open]);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="アップデート内容"
      subtitle={`最新 ${LATEST_CHANGELOG.version}（${LATEST_CHANGELOG.date}）`}
      footer={
        <button
          type="button"
          onClick={onClose}
          className="flex h-11 w-full items-center justify-center rounded-[8px] bg-brass text-[13px] font-bold text-on-brass transition-colors active:bg-brass-pressed"
        >
          閉じる
        </button>
      }
    >
      <ChangelogList highlightLatest defaultExpandLatest />
    </BottomSheet>
  );
}
