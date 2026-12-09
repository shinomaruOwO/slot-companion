import { useEffect } from 'react';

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
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, 2600);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex justify-center px-4 safe-top">
      <div
        role="status"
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
