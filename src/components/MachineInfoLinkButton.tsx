import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import {
  fetchMachineCatalog,
  getCachedMachineCatalog,
  resolveCatalogInfoUrls,
} from '../db/presetCatalog';
import type { MachineInfoUrls } from '../db/types';
import {
  buildMachineInfoUrl,
  getMachineInfoOpenMode,
  getMachineInfoSite,
  getMachineInfoSiteLabel,
} from '../db/uiPrefs';

interface MachineInfoLinkButtonProps {
  machineName: string;
  catalogId?: string;
  infoUrls?: MachineInfoUrls;
  variant?: 'icon' | 'compact';
  className?: string;
}

/**
 * 設定で選んだ台情報サイト（ちょんぼりすた / DMMぱちタウン / Google検索）へ
 * 機種解析ページ直リンク（未収録機種はサイト内検索）でジャンプする外部リンクボタン
 */
export function MachineInfoLinkButton({
  machineName,
  catalogId,
  infoUrls,
  variant = 'icon',
  className = '',
}: MachineInfoLinkButtonProps) {
  const trimmed = machineName.trim();
  const [resolvedUrls, setResolvedUrls] = useState<MachineInfoUrls | undefined>(
    () => infoUrls ?? (trimmed ? resolveCatalogInfoUrls(trimmed, catalogId) : undefined)
  );

  useEffect(() => {
    if (infoUrls) {
      setResolvedUrls(infoUrls);
      return;
    }
    if (!trimmed) {
      setResolvedUrls(undefined);
      return;
    }
    const cached = getCachedMachineCatalog();
    if (cached) {
      setResolvedUrls(resolveCatalogInfoUrls(trimmed, catalogId));
      return;
    }
    let cancelled = false;
    void fetchMachineCatalog()
      .then(() => {
        if (!cancelled) {
          setResolvedUrls(resolveCatalogInfoUrls(trimmed, catalogId));
        }
      })
      .catch(() => {
        // カタログ読込失敗時は検索URLへフォールバック
      });
    return () => {
      cancelled = true;
    };
  }, [trimmed, catalogId, infoUrls]);

  if (!trimmed) return null;

  const site = getMachineInfoSite();
  const openMode = getMachineInfoOpenMode();
  const siteLabel = getMachineInfoSiteLabel(site);
  const href = buildMachineInfoUrl(trimmed, site, resolvedUrls, openMode);
  const label = `「${trimmed}」の台情報を${siteLabel}で開く`;
  const linkTargetProps =
    openMode === 'chrome' ? {} : { target: '_blank' as const, rel: 'noopener noreferrer' };

  if (variant === 'compact') {
    return (
      <a
        href={href}
        {...linkTargetProps}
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
      {...linkTargetProps}
      aria-label={label}
      title={label}
      className={`flex shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-obsidian text-pewter active:border-brass active:text-brass ${className}`}
    >
      <ExternalLink className="h-4 w-4" />
    </a>
  );
}
