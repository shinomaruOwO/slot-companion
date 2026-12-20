import type { ReactNode } from 'react';
import { ArrowLeft, ChevronLeft } from 'lucide-react';
import { useDesignPref } from '../hooks/useDesignPref';

interface SubPageHeaderProps {
  title: string;
  subtitle?: string;
  onBack: () => void;
  backLabel?: string;
  rightSlot?: ReactNode;
  maxWidthClass?: string;
}

/**
 * サブ画面（詳細・編集・設定詳細など）で共通利用する戻るボタン付きヘッダー
 */
export function SubPageHeader({
  title,
  subtitle,
  onBack,
  backLabel = '戻る',
  rightSlot,
  maxWidthClass = 'max-w-[860px]',
}: SubPageHeaderProps) {
  const isRefined = useDesignPref() === 'refined';

  return (
    <header
      className={
        isRefined
          ? 'shrink-0 bg-obsidian/95 backdrop-blur-md'
          : 'shrink-0 border-b border-hairline bg-panel'
      }
    >
      <div
        className={`mx-auto flex w-full ${maxWidthClass} items-center justify-between gap-2 px-3 py-2.5 lg:px-6`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label={backLabel}
            className={
              isRefined
                ? 'hit-44 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-panel text-brass shadow-xs active:opacity-75'
                : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] text-pewter transition-colors active:bg-obsidian active:text-chalk lg:hover:bg-obsidian lg:hover:text-chalk'
            }
          >
            {isRefined ? (
              <ChevronLeft className="h-5 w-5" />
            ) : (
              <ArrowLeft className="h-5 w-5" />
            )}
          </button>
          <div className="min-w-0">
            <h1
              className={`truncate tracking-tight text-chalk ${
                isRefined ? 'text-[17px] font-bold' : 'text-[16px] font-semibold'
              }`}
            >
              {title}
            </h1>
            {subtitle && (
              <p className="truncate text-[11px] text-pewter">{subtitle}</p>
            )}
          </div>
        </div>
        {rightSlot && <div className="flex shrink-0 items-center gap-2">{rightSlot}</div>}
      </div>
    </header>
  );
}
