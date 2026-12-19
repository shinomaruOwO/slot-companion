import { ChevronDown } from 'lucide-react';
import type { RefObject } from 'react';

export interface CompactSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface CompactSelectGroup {
  key?: string;
  label: string;
  options: CompactSelectOption[];
}

interface CompactSelectProps {
  id?: string;
  ariaLabel?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  value: string;
  onChange: (value: string) => void;
  options?: CompactSelectOption[];
  groups?: CompactSelectGroup[];
  /** 選択中の表示文字列を上書きしたい場合に指定 */
  displayLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  selectRef?: RefObject<HTMLSelectElement | null>;
  /** 外側コンテナの追加クラス（高さ・幅・枠線・背景など） */
  className?: string;
  /** 表示テキストの追加クラス（フォントサイズなど） */
  textClassName?: string;
}

/**
 * iOS Safari の自動ズーム（16px未満のselectタップ時）を防止しつつ、
 * 閉じた状態の表示文字サイズと省略（truncate）を厳密に制御できるネイティブselectラッパー。
 */
export function CompactSelect({
  id,
  ariaLabel,
  ariaInvalid,
  ariaDescribedBy,
  value,
  onChange,
  options,
  groups,
  displayLabel,
  placeholder,
  disabled = false,
  selectRef,
  className = 'h-9 rounded-[6px] border border-hairline bg-obsidian px-2.5 text-chalk',
  textClassName = 'text-[12.5px]',
}: CompactSelectProps) {
  let resolvedLabel = displayLabel;
  if (resolvedLabel === undefined) {
    if (options) {
      const hit = options.find((o) => o.value === value);
      if (hit) resolvedLabel = hit.label;
    }
    if (resolvedLabel === undefined && groups) {
      for (const g of groups) {
        const hit = g.options.find((o) => o.value === value);
        if (hit) {
          resolvedLabel = hit.label;
          break;
        }
      }
    }
  }
  const showingPlaceholder = !resolvedLabel && Boolean(placeholder);
  const visibleText = resolvedLabel ?? placeholder ?? '';

  return (
    <div
      data-control="select"
      className={`relative flex items-center justify-between gap-1.5 overflow-hidden transition-colors focus-within:border-brass ${
        disabled ? 'opacity-50' : ''
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`min-w-0 flex-1 truncate text-left leading-tight ${textClassName} ${
          showingPlaceholder ? 'text-pewter/75' : ''
        }`}
      >
        {visibleText}
      </span>
      <ChevronDown
        aria-hidden="true"
        className="h-3.5 w-3.5 shrink-0 text-pewter"
      />
      <select
        ref={selectRef}
        id={id}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0 text-[16px]"
      >
        {placeholder !== undefined && (
          <option value="">{placeholder}</option>
        )}
        {options?.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
        {groups?.map((group) => (
          <optgroup key={group.key ?? group.label} label={group.label}>
            {group.options.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
