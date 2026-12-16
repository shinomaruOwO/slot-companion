import { AlertCircle } from 'lucide-react';

export function RequiredBadge() {
  return (
    <span className="ml-1.5 inline-flex items-center rounded-[4px] bg-crimson/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-crimson">
      必須
    </span>
  );
}

export function OptionalBadge() {
  return (
    <span className="ml-1.5 inline-flex items-center rounded-[4px] border border-hairline bg-obsidian px-1.5 py-0.5 text-[10px] font-medium leading-none text-pewter">
      任意
    </span>
  );
}

interface FieldErrorProps {
  id?: string;
  message?: string | null;
}

export function FieldError({ id, message }: FieldErrorProps) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className="mt-1.5 flex items-center gap-1 text-[12px] font-medium text-crimson"
    >
      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}
