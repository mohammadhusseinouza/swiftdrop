import { Gift, Star, TreePine } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../ui/cn';
import { resolveActive, type SeasonalDecorProps } from './useHolidayDecor';

/**
 * Small festive icons placed NEXT TO existing titles (docs/holiday-theme/
 * holiday-theme-handoff.md §3 "Small festive icons"). They never replace or
 * change a title. Holiday theme only; aria-hidden, not focusable.
 */
export type FestiveIconKind = 'gift' | 'tree' | 'bauble' | 'star';

const KIND_CLASS: Record<FestiveIconKind, string> = {
  gift: 'text-sd-red',
  tree: 'text-(--holiday-bauble-green)',
  bauble: 'text-sd-red',
  star: 'fill-current text-(--holiday-gold)',
};

/** A small bauble (no lucide equivalent): cap + ball + shine. */
function Bauble({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" focusable="false">
      <rect x="9.5" y="2.5" width="5" height="3.5" rx="1" fill="var(--holiday-gold-deep, #D4AF37)" />
      <circle cx="12" cy="14" r="8" fill="currentColor" />
      <circle cx="9" cy="11" r="1.6" fill="#FFFFFF" fillOpacity={0.85} />
    </svg>
  );
}

export interface FestiveIconProps extends SeasonalDecorProps {
  kind: FestiveIconKind;
}

export function FestiveIcon({ kind, active, className }: FestiveIconProps): ReactNode {
  if (!resolveActive(active)) return null;
  const cls = cn('pointer-events-none inline-block size-[18px] shrink-0', KIND_CLASS[kind], className);
  const common = { className: cls, 'aria-hidden': true, focusable: 'false', 'data-decor': `holiday-${kind}` } as const;
  if (kind === 'gift') return <Gift {...common} strokeWidth={2} />;
  if (kind === 'tree') return <TreePine {...common} strokeWidth={2} />;
  if (kind === 'star') return <Star {...common} strokeWidth={1.5} />;
  return (
    <span aria-hidden="true" data-decor="holiday-bauble" className={cn('pointer-events-none inline-flex shrink-0', KIND_CLASS.bauble)}>
      <Bauble className={cn('size-[18px]', className)} />
    </span>
  );
}

/**
 * Gold star badge for the Profile initials tile (§3): a small pine disc with a
 * gold star at the tile's top-right corner. The host must be `relative`.
 */
export function HolidayStarBadge({ active, className }: SeasonalDecorProps) {
  if (!resolveActive(active)) return null;
  return (
    <span
      aria-hidden="true"
      data-decor="holiday-star-badge"
      className={cn(
        'pointer-events-none absolute -top-2 -right-2 flex size-7 items-center justify-center rounded-full bg-(--holiday-pine) ring-2 ring-(--holiday-gold)',
        className,
      )}
    >
      <Star className="size-3.5 fill-current text-(--holiday-gold)" strokeWidth={1.5} aria-hidden="true" focusable="false" />
    </span>
  );
}
