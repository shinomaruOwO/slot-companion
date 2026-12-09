import { useId, type CSSProperties, type ReactNode } from 'react';

export function pulseHaptic(durationMs = 10): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(durationMs);
  }
}

interface HapticTapControlProps {
  onTap: () => void;
  disabled?: boolean;
  vibrateMs?: number;
  className?: string;
  style?: CSSProperties;
  ariaLabel?: string;
  children: ReactNode;
}

const IOS_SWITCH_ATTR: Record<string, string> = { switch: '' };

/**
 * Androidでは navigator.vibrate()、iPhone（iOS 18+ Safari / PWA）では
 * 直接タップ型 <label> + 視覚的非表示 <input type="checkbox" switch> を経由して
 * Taptic Engine の触覚フィードバックを発火させる操作コントロール。
 * （display: none を使うとiOSでハプティクスが発火しないため fixed 1px + opacity-0 で保持）
 */
export function HapticTapControl({
  onTap,
  disabled = false,
  vibrateMs = 10,
  className = '',
  style,
  ariaLabel,
  children,
}: HapticTapControlProps) {
  const inputId = useId();

  return (
    <label
      htmlFor={disabled ? undefined : inputId}
      className={`select-none ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'} ${className}`}
      style={style}
    >
      <input
        id={inputId}
        type="checkbox"
        {...IOS_SWITCH_ATTR}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={() => {
          if (disabled) return;
          pulseHaptic(vibrateMs);
          onTap();
        }}
        className="pointer-events-none fixed top-0 left-0 m-0 h-px w-px border-0 p-0 opacity-0"
      />
      {children}
    </label>
  );
}
