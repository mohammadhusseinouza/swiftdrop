import { cn } from '../ui/cn';
import { resolveActive, type SeasonalDecorProps } from './useHolidayDecor';

/**
 * Snow bank at the bottom of the hero (docs/holiday-theme/holiday-theme-handoff.md §3).
 *
 * SVG `viewBox 0 0 1440 80`, `preserveAspectRatio="none"`, 70 px tall. Two wavy
 * paths: the back one white at 35 %, the front one `--holiday-page` (hero
 * variant — the hero melts into the page under the overlapping cards) or
 * white at 92 % (sign-in variant).
 *
 * Holiday theme only. Decorative: aria-hidden, pointer-events none, not
 * focusable. The host must be `position: relative`.
 */
export const SNOW_BANK_BACK = 'M0 40 C180 10 360 12 540 32 S900 60 1080 34 S1320 8 1440 26 V80 H0 Z';
export const SNOW_BANK_FRONT = 'M0 58 C200 34 380 40 560 54 S920 70 1100 50 S1340 36 1440 48 V80 H0 Z';

export interface SnowBankProps extends SeasonalDecorProps {
  variant?: 'hero' | 'signin';
}

export function SnowBank({ active, className, variant = 'hero' }: SnowBankProps) {
  if (!resolveActive(active)) return null;

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      data-decor="holiday-snow-bank"
      viewBox="0 0 1440 80"
      preserveAspectRatio="none"
      className={cn('pointer-events-none absolute inset-x-0 bottom-0 block h-[70px] w-full', className)}
    >
      <path d={SNOW_BANK_BACK} fill="#FFFFFF" fillOpacity={0.35} />
      {variant === 'signin' ? (
        <path d={SNOW_BANK_FRONT} fill="#FFFFFF" fillOpacity={0.92} />
      ) : (
        <path d={SNOW_BANK_FRONT} style={{ fill: 'var(--holiday-page, #F5F6F4)' }} />
      )}
    </svg>
  );
}
