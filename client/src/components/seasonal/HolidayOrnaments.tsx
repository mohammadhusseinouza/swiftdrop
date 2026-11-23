import { cn } from '../ui/cn';
import { resolveActive, type SeasonalDecorProps } from './useHolidayDecor';

/**
 * Hanging baubles (docs/holiday-theme/holiday-theme-handoff.md §3).
 *
 * 4 baubles hanging from the light string at the right edge of the hero
 * (right 28 / 76 / 124 / 176 px; strings 18–64 px). Each is a 22 px circle
 * (26 px on sign-in) with a gold cap, an inset shade and a white shine dot,
 * coloured red / gold / off-white / green, swinging ±7° over 3.6 s, staggered.
 * Hidden below `lg`: §3 says "keep them clear of hero content; hide below md",
 * but between md and lg the hero headline spans the full width and a bauble
 * landed on it (H2 visual check, My Orders at 768 px). From lg the hero text
 * is capped at max-w-3xl, so the right edge is free. The swing stops under
 * reduced motion (CSS).
 *
 * Holiday theme only. Decorative: aria-hidden, pointer-events none, no text.
 * The host must be `position: relative`; the container's top is the string.
 * `className` replaces the default placement (`top-0 right-0`).
 */
export const ORNAMENTS = [
  { right: 28, string: 34, colour: '#EF313F', delay: 0 },
  { right: 76, string: 18, colour: 'var(--holiday-gold, #F5C542)', delay: -0.9 },
  { right: 124, string: 64, colour: '#F4F4F0', delay: -1.8 },
  { right: 176, string: 44, colour: 'var(--holiday-bauble-green, #1E7A4C)', delay: -2.7 },
] as const;

export interface HolidayOrnamentsProps extends SeasonalDecorProps {
  /** `hero` = 22 px baubles; `signin` = 26 px. */
  variant?: 'hero' | 'signin';
}

export function HolidayOrnaments({ active, className, variant = 'hero' }: HolidayOrnamentsProps) {
  if (!resolveActive(active)) return null;
  const size = variant === 'signin' ? 26 : 22;

  return (
    <div
      aria-hidden="true"
      data-decor="holiday-ornaments"
      className={cn('pointer-events-none absolute hidden lg:block', className ?? 'top-0 right-0')}
    >
      {ORNAMENTS.map((o) => (
        <span
          key={o.right}
          className="holiday-swing absolute top-0 flex flex-col items-center"
          style={{ right: o.right, animationDelay: `${o.delay}s` }}
        >
          <span className="block w-px bg-white/35" style={{ height: o.string }} />
          <span
            className="relative block rounded-full"
            style={{
              width: size,
              height: size,
              marginTop: 4,
              backgroundColor: o.colour,
              boxShadow: 'inset -3px -4px 0 rgba(0,0,0,0.18)',
            }}
          >
            <span
              className="absolute block h-[5px] w-2 rounded-[2px]"
              style={{ top: -4, left: 'calc(50% - 4px)', backgroundColor: 'var(--holiday-gold-deep, #D4AF37)' }}
            />
            <span className="absolute top-1 left-[5px] block size-[5px] rounded-full bg-white/85" />
          </span>
        </span>
      ))}
    </div>
  );
}
