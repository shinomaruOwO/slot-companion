import { useEffect, useRef } from 'react';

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
}

export function Toast({ toast, onDismiss }: ToastProps) {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (!toast) return;
    const durationMs = toast.action ? 4500 : toast.tone === 'error' ? 4200 : 2600;
    const timer = window.setTimeout(() => onDismissRef.current(), durationMs);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+84px)] z-[60] flex justify-center px-4 lg:bottom-6">
      <div
        role={toast.tone === 'error' ? 'alert' : 'status'}
        className={`pointer-events-auto flex max-w-[440px] items-center gap-2.5 rounded-[10px] border px-3.5 py-2 text-[13px] font-medium shadow-lg ${
          toast.tone === 'error'
            ? 'border-crimson/70 bg-panel-raised text-crimson'
            : 'border-hairline bg-panel-raised text-chalk'
        }`}
      >
        <span className="min-w-0 flex-1">{toast.text}</span>
        {toast.action && (
          <button
            type="button"
            onClick={() => {
              toast.action?.onClick();
              onDismissRef.current();
            }}
            className="hit-44 h-9 shrink-0 rounded-[7px] bg-brass/18 px-2.5 text-[12px] font-bold text-brass active:opacity-75"
          >
            {toast.action.label}
          </button>
        )}
      </div>
    </div>
  );
}
