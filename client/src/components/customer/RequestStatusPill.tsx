import { cn } from '../ui/cn';
import type { OrderRequestStatus } from '../../services/domain.types';
import { CUSTOMER_REQUEST_STATUS, type RequestPillTone } from './customerRequestPresentation';

// Same shape as StatusPill (which maps ORDER statuses); requests have their own
// statuses and wording.
const LIGHT: Record<RequestPillTone, string> = {
  warning: 'bg-warning-50 text-warning-700',
  success: 'bg-success-50 text-success-700',
  danger: 'bg-danger-50 text-danger-700',
  neutral: 'bg-sd-line-subtle text-sd-text-2',
};
const DARK: Record<RequestPillTone, string> = {
  warning: 'bg-warning-50 text-warning-700',
  success: 'bg-success-50 text-success-700',
  danger: 'bg-danger-50 text-danger-700',
  neutral: 'bg-white/10 text-sd-on-dark-strong',
};

export function RequestStatusPill({
  status,
  tone = 'light',
  className,
}: {
  status: OrderRequestStatus;
  tone?: 'light' | 'dark';
  className?: string;
}) {
  const p = CUSTOMER_REQUEST_STATUS[status];
  return (
    <span
      className={cn(
        'inline-flex h-[26px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-bold',
        (tone === 'dark' ? DARK : LIGHT)[p.tone],
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {p.label}
    </span>
  );
}
