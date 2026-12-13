import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';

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
  return (
    <header className="shrink-0 border-b border-hairline bg-panel">
      <div
        className={`mx-auto flex w-full ${maxWidthClass} items-center justify-between gap-2 px-3 py-2.5 lg:px-6`}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onBack}
            aria-label={backLabel}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] text-pewter transition-colors active:bg-obsidian active:text-chalk lg:hover:bg-obsidian lg:hover:text-chalk"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-[16px] font-semibold tracking-tight text-chalk">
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
