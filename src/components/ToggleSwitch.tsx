interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel?: string;
  disabled?: boolean;
}

/**
 * 設定画面などで統一して使用する iOS 風トグルスイッチ（最小44pxタップ領域確保）
 */
export function ToggleSwitch({
  checked,
  onChange,
  ariaLabel,
  disabled = false,
}: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`hit-44 relative inline-flex h-[31px] w-[51px] shrink-0 items-center rounded-full p-0.5 transition-colors disabled:opacity-50 ${
        checked ? 'bg-jade' : 'bg-panel-raised border border-hairline'
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-[27px] w-[27px] rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}
