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

function isIosTouchDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return (
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

/**
 * iPhone（iOS 18+ Safari / PWA）では直接タップ型 <label> + <input type="checkbox" switch> で
 * Taptic Engine の触覚フィードバックを発火させ、PC等の非iOS環境では標準 <button> として
 * 描画することでキーボード操作とスクリーンリーダーの読み上げ精度を両立する。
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
  const useIosSwitch = isIosTouchDevice();

  if (!useIosSwitch) {
    return (
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        onClick={() => {
          if (disabled) return;
          pulseHaptic(vibrateMs);
          onTap();
        }}
        className={`select-none ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'} ${className}`}
        style={style}
      >
        {children}
      </button>
    );
  }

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
