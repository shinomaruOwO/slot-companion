import { useEffect, useState } from 'react';
import type { ConfirmedSettingTag, EstimatedSetting } from '../db/types';
import { useDesignPref } from '../hooks/useDesignPref';
import {
  CONFIRMED_SETTING_OPTIONS,
  ESTIMATED_SETTING_OPTIONS,
  getConfirmedSettingOption,
} from '../features/session/settingTags';

export interface SettingSelection {
  confirmedSetting: ConfirmedSettingTag | null;
  estimatedSetting: EstimatedSetting | null;
}

interface SettingTagSelectorProps {
  confirmedSetting: ConfirmedSettingTag | null | undefined;
  estimatedSetting: EstimatedSetting | null | undefined;
  onChange: (next: SettingSelection) => void;
  compact?: boolean;
}

/**
 * 「確定」か「推定」の二択タブを切り替えてどちらか1つをワンタップ選択・再タップ解除できるUI
 * - 確定: 6確 / 5以上 / 4以上 / 3以上 / 2以上
 * - 推定: 推定6 / 推定5 / 推定4 / 推定3 / 推定2 / 推定1
 */
export function SettingTagSelector({
  confirmedSetting,
  estimatedSetting,
  onChange,
  compact = false,
}: SettingTagSelectorProps) {
  const [mode, setMode] = useState<'confirmed' | 'estimated'>(() =>
    estimatedSetting && !confirmedSetting ? 'estimated' : 'confirmed'
  );

  // 外部状態（別実戦を開いた時など）に応じて選択中の種別タブに自動同期
  useEffect(() => {
    if (confirmedSetting) {
      setMode('confirmed');
    } else if (estimatedSetting) {
      setMode('estimated');
    }
  }, [confirmedSetting, estimatedSetting]);

  const btnHeight = compact ? 'h-9 text-[12px]' : 'h-10 text-[13px]';
  const hasSelection = Boolean(confirmedSetting || estimatedSetting);

  return (
    <div className="space-y-2">
      {/* 確定 / 推定 の二択切替バー */}
      <div className="flex items-center justify-between gap-2">
        <div className="ui-segment-track inline-flex rounded-[7px] border border-hairline bg-obsidian p-0.5">
          <button
            type="button"
            onClick={() => setMode('confirmed')}
            className={`h-7 rounded-[5px] px-3 text-[11px] font-bold transition-colors ${
              mode === 'confirmed'
                ? 'bg-brass text-on-brass'
                : 'text-pewter active:text-chalk'
            }`}
          >
            確定
          </button>
          <button
            type="button"
            onClick={() => setMode('estimated')}
            className={`h-7 rounded-[5px] px-3 text-[11px] font-bold transition-colors ${
              mode === 'estimated'
                ? 'bg-brass text-on-brass'
                : 'text-pewter active:text-chalk'
            }`}
          >
            推定
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <span className="text-pewter">
            {mode === 'confirmed' ? '確定系（2以上〜6確）' : '推定設定（1〜6）'}
          </span>
          {hasSelection && (
            <button
              type="button"
              onClick={() => onChange({ confirmedSetting: null, estimatedSetting: null })}
              className="text-[11px] text-pewter underline decoration-hairline underline-offset-2 active:text-chalk"
            >
              解除
            </button>
          )}
        </div>
      </div>

      {/* 選んだモード側のボタンのみ表示 */}
      {mode === 'confirmed' ? (
        <div className="grid grid-cols-5 gap-1.5">
          {CONFIRMED_SETTING_OPTIONS.map((opt) => {
            const active = confirmedSetting === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() =>
                  onChange({
                    confirmedSetting: active ? null : opt.value,
                    estimatedSetting: null,
                  })
                }
                className={`${btnHeight} rounded-[6px] border font-num font-bold transition-colors ${
                  active
                    ? opt.activeButtonClass
                    : 'border-hairline bg-obsidian text-pewter active:border-brass/50 active:text-chalk'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-6 gap-1">
          {ESTIMATED_SETTING_OPTIONS.map((opt) => {
            const active = estimatedSetting === opt.value;
            const activeClass =
              opt.value >= 5
                ? 'border-brass bg-brass/20 text-brass'
                : opt.value === 4
                  ? 'border-jade bg-jade/20 text-jade'
                  : 'border-pewter bg-pewter/25 text-chalk';
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() =>
                  onChange({
                    confirmedSetting: null,
                    estimatedSetting: active ? null : opt.value,
                  })
                }
                className={`${btnHeight} rounded-[6px] border font-num font-semibold transition-colors ${
                  active
                    ? activeClass
                    : 'border-hairline bg-obsidian text-pewter active:border-brass/50 active:text-chalk'
                }`}
              >
                推{opt.shortLabel}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface SettingBadgesProps {
  confirmedSetting?: ConfirmedSettingTag | null;
  estimatedSetting?: EstimatedSetting | null;
  size?: 'xs' | 'sm';
}

export function SettingBadges({
  confirmedSetting,
  estimatedSetting,
  size = 'xs',
}: SettingBadgesProps) {
  const isRefined = useDesignPref() === 'refined';
  const confirmed = getConfirmedSettingOption(confirmedSetting);
  if (!confirmed && !estimatedSetting) return null;

  const sizeClass =
    size === 'sm'
      ? 'px-1.5 py-0.5 text-[11px]'
      : 'px-1.5 py-0.2 text-[10px]';

  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      {confirmed && (
        <span
          className={`setting-plate-badge inline-flex items-center gap-0.5 rounded-[4px] border font-num font-bold leading-tight ${sizeClass} ${confirmed.badgeClass}`}
        >
          {isRefined && <span aria-hidden="true" className="text-[8px]">◆</span>}
          {confirmed.label}
        </span>
      )}
      {estimatedSetting && (
        <span
          className={`inline-flex items-center rounded-[4px] border font-num font-semibold leading-tight ${sizeClass} ${
            estimatedSetting >= 4
              ? 'border-jade/40 bg-jade/12 text-jade'
              : 'border-hairline bg-panel text-pewter'
          }`}
        >
          推定{estimatedSetting}
        </span>
      )}
    </span>
  );
}
