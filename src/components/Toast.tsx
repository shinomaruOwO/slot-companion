import { useEffect, useRef } from 'react';

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'neutral' | 'error';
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
    const durationMs = toast.tone === 'error' ? 4200 : 2600;
    const timer = window.setTimeout(() => onDismissRef.current(), durationMs);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex justify-center px-4 safe-top">
      <div
        role={toast.tone === 'error' ? 'alert' : 'status'}
        className={`max-w-[440px] rounded-[8px] border px-3.5 py-2 text-[13px] font-medium shadow-lg ${
          toast.tone === 'error'
            ? 'border-crimson/70 bg-panel-raised text-crimson'
            : 'border-hairline bg-panel-raised text-chalk'
        }`}
      >
        {toast.text}
      </div>
    </div>
  );
}
