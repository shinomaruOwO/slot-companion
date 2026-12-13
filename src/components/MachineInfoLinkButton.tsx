import { ExternalLink } from 'lucide-react';
import {
  buildMachineInfoUrl,
  getMachineInfoSite,
  getMachineInfoSiteLabel,
} from '../db/uiPrefs';

interface MachineInfoLinkButtonProps {
  machineName: string;
  variant?: 'icon' | 'compact';
  className?: string;
}

/**
 * 設定で選んだ台情報サイト（ちょんぼりすた / Google検索）へ
 * 機種名検索で直接ジャンプする外部リンクボタン
 */
export function MachineInfoLinkButton({
  machineName,
  variant = 'icon',
  className = '',
}: MachineInfoLinkButtonProps) {
  const trimmed = machineName.trim();
  if (!trimmed) return null;

  const site = getMachineInfoSite();
  const siteLabel = getMachineInfoSiteLabel(site);
  const href = buildMachineInfoUrl(trimmed, site);
  const label = `「${trimmed}」の台情報を${siteLabel}で開く`;

  if (variant === 'compact') {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={label}
        title={label}
        className={`inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-[7px] border border-hairline bg-obsidian px-2.5 text-[12px] font-medium text-pewter active:border-brass active:text-brass ${className}`}
      >
        <ExternalLink className="h-3.5 w-3.5" />
        <span>台情報</span>
      </a>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      className={`flex shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-obsidian text-pewter active:border-brass active:text-brass ${className}`}
    >
      <ExternalLink className="h-4 w-4" />
    </a>
  );
}
