import { ExternalLink, Search } from 'lucide-react';
import type { MachineInfoUrls } from '../db/types';
import { buildMachineInfoUrl, getMachineInfoOpenMode } from '../db/uiPrefs';

interface MachineExternalLinksProps {
  machineName: string;
  infoUrls?: MachineInfoUrls;
  showGoogleSearch?: boolean;
  buttonHeightClass?: string;
}

/**
 * ちょんぼりすた / DMMぱちタウン（＋任意でGoogle検索）の外部解析サイトリンク群
 */
export function MachineExternalLinks({
  machineName,
  infoUrls,
  showGoogleSearch = false,
  buttonHeightClass = 'h-11',
}: MachineExternalLinksProps) {
  const openMode = getMachineInfoOpenMode();
  const linkTargetProps =
    openMode === 'chrome'
      ? {}
      : { target: '_blank' as const, rel: 'noopener noreferrer' };

  const chonboHref = buildMachineInfoUrl(machineName, 'chonborista', infoUrls, openMode);
  const dmmHref = buildMachineInfoUrl(machineName, 'dmm', infoUrls, openMode);
  const googleHref = buildMachineInfoUrl(machineName, 'google', infoUrls, openMode);

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <a
          href={chonboHref}
          {...linkTargetProps}
          className={`flex ${buttonHeightClass} items-center justify-center gap-1.5 rounded-[8px] border border-brass/50 bg-brass/12 px-3 text-[13px] font-bold text-brass transition-colors active:bg-brass/20`}
        >
          <span>ちょんぼりすた</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
        </a>
        <a
          href={dmmHref}
          {...linkTargetProps}
          className={`flex ${buttonHeightClass} items-center justify-center gap-1.5 rounded-[8px] border border-control-border bg-obsidian px-3 text-[13px] font-bold text-chalk transition-colors active:border-brass active:text-brass`}
        >
          <span>DMMぱちタウン</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
        </a>
      </div>

      {showGoogleSearch && (
        <a
          href={googleHref}
          {...linkTargetProps}
          className="flex h-9 w-full items-center justify-center gap-1.5 rounded-[8px] border border-hairline bg-obsidian px-3 text-[12px] font-medium text-pewter active:text-chalk"
        >
          <Search className="h-3.5 w-3.5" />
          <span>Googleで検索</span>
          <ExternalLink className="h-3 w-3 opacity-70" />
        </a>
      )}
    </div>
  );
}
