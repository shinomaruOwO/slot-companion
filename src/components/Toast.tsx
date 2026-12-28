import { useEffect, useRef, useSyncExternalStore } from 'react';
import { hasActiveOverlay, subscribeOverlayStack } from './overlayStack';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'neutral' | 'error';
  action?: ToastAction;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
  elevated?: boolean;
}

const getServerSnapshot = () => false;

export function Toast({ toast, onDismiss, elevated = false }: ToastProps) {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const hasOverlay = useSyncExternalStore(
    subscribeOverlayStack,
    hasActiveOverlay,
    getServerSnapshot
  );

  useEffect(() => {
    if (!toast) return;
    const durationMs = toast.action ? 4500 : toast.tone === 'error' ? 4200 : 2600;
    const timer = window.setTimeout(() => onDismissRef.current(), durationMs);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;

  const bottomClass = elevated
    ? 'bottom-[calc(env(safe-area-inset-bottom,0px)+124px)]'
    : 'bottom-[calc(env(safe-area-inset-bottom,0px)+76px)]';
  const zIndexClass = toast.tone !== 'error' && hasOverlay ? 'z-[45]' : 'z-[60]';

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 flex justify-center px-3 lg:bottom-6 lg:px-4 ${bottomClass} ${zIndexClass}`}
    >
      <div
        role={toast.tone === 'error' ? 'alert' : 'status'}
        className={`pointer-events-auto flex max-w-[360px] items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold shadow-lg backdrop-blur-md lg:max-w-[440px] lg:rounded-[10px] lg:py-2 lg:text-[13px] ${
          toast.tone === 'error'
            ? 'border-crimson/70 bg-panel-raised/95 text-crimson'
            : 'border-hairline bg-panel-raised/95 text-chalk'
        }`}
      >
        <span className="min-w-0 flex-1 truncate">{toast.text}</span>
        {toast.action && (
          <button
            type="button"
            onClick={() => {
              toast.action?.onClick();
              onDismissRef.current();
            }}
            className="hit-44 h-8 shrink-0 rounded-full bg-brass/18 px-2.5 text-[11.5px] font-bold text-brass active:opacity-75 lg:h-9 lg:rounded-[7px] lg:text-[12px]"
          >
            {toast.action.label}
          </button>
        )}
      </div>
    </div>
  );
}
