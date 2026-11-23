import { cn } from '../ui/cn';
import { resolveActive, type SeasonalDecorProps } from './useHolidayDecor';

/**
 * Light string (docs/holiday-theme/holiday-theme-handoff.md §3).
 *
 * Header variant: hangs just under the header (`top:100%`), full width, on a
 * `1.5px rgba(255,255,255,.18)` wire. Sign-in variant: along the top edge of
 * the pine panel. 24 bulbs (8 × 11 px ovals) cycle red / gold / white, each
 * with a matching 10 px glow, twinkling 1 → .3 → 1 over 2.4 s, offset
 * 0 / .8 / 1.6 s by colour. Twinkle stops under reduced motion (CSS).
 *
 * Holiday theme only. Decorative: aria-hidden, pointer-events none, no text.
 * The host must be `position: relative`.
 */
export const LIGHT_BULB_COUNT = 24;

export const LIGHT_COLOURS = [
  { colour: '#EF313F', delay: 0 }, // brand logo red — decoration only
  { colour: '#F5C542', delay: 0.8 }, // holiday gold
  { colour: '#FFFFFF', delay: 1.6 },
] as const;

export interface HolidayLightsProps extends SeasonalDecorProps {
  /** `header` = under the header (top:100%); `signin` = top edge of the panel. */
  variant?: 'header' | 'signin';
}

export function HolidayLights({ active, className, variant = 'header' }: HolidayLightsProps) {
  if (!resolveActive(active)) return null;

  return (
    <div
      aria-hidden="true"
      data-decor="holiday-lights"
      className={cn(
        'pointer-events-none absolute inset-x-0 flex h-4 justify-around',
        variant === 'signin' ? 'top-0' : 'top-full',
        className,
      )}
      style={{ borderTop: '1.5px solid rgba(255,255,255,.18)' }}
    >
      {Array.from({ length: LIGHT_BULB_COUNT }, (_, i) => {
        const { colour, delay } = LIGHT_COLOURS[i % LIGHT_COLOURS.length];
        return (
          <span
            key={i}
            className="holiday-bulb mt-0.5 block h-[11px] w-2 rounded-[50%]"
            style={{ backgroundColor: colour, boxShadow: `0 0 10px ${colour}`, animationDelay: `${delay}s` }}
          />
        );
      })}
    </div>
  );
}
