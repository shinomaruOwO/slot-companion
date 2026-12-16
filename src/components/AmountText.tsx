import { formatYen } from '../features/session/calculations';

interface AmountTextProps {
  amount: number;
  showSign?: boolean;
  colored?: boolean;
  className?: string;
}

export function AmountText({
  amount,
  showSign = true,
  colored = true,
  className = '',
}: AmountTextProps) {
  const colorClass = !colored
    ? 'text-chalk'
    : amount > 0
      ? 'text-jade'
      : amount < 0
        ? 'text-crimson'
        : 'text-pewter';

  return (
    <span className={`font-num whitespace-nowrap tabular-nums ${colorClass} ${className}`}>
      {formatYen(amount, { showSign })}
    </span>
  );
}
