import { cn } from '../ui/cn';
import { resolveActive, type SeasonalDecorProps } from './useHolidayDecor';

/**
 * Snowflake watermark for the red balance cards (docs/holiday-theme/
 * holiday-theme-handoff.md §3): an 8-arm stroke snowflake, white at 18 %,
 * partly off the bottom-right corner. It sits at `-z-10`, so the host card
 * must be `relative isolate overflow-hidden`; it is then painted above the
 * card's background and behind all of its text.
 *
 * Holiday theme only. Decorative: aria-hidden, pointer-events none, not
 * focusable.
 */
const C = 50;
const ARM = 44;
const BRANCH = 12;
const pt = (len: number, deg: number, from: readonly [number, number] = [C, C]): [number, number] => {
  const r = (deg * Math.PI) / 180;
  return [+(from[0] + len * Math.sin(r)).toFixed(2), +(from[1] - len * Math.cos(r)).toFixed(2)];
};

/** One path: 8 arms 45° apart, each with a V-branch at 60 % of its length. */
export const SNOWFLAKE_PATH = Array.from({ length: 8 }, (_, i) => {
  const a = i * 45;
  const tip = pt(ARM, a);
  const fork = pt(ARM * 0.6, a);
  const l = pt(BRANCH, a - 40, fork);
  const r = pt(BRANCH, a + 40, fork);
  return `M${C} ${C}L${tip[0]} ${tip[1]}M${l[0]} ${l[1]}L${fork[0]} ${fork[1]}L${r[0]} ${r[1]}`;
}).join('');

export function SnowflakeWatermark({ active, className }: SeasonalDecorProps) {
  if (!resolveActive(active)) return null;

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      data-decor="holiday-snowflake"
      viewBox="0 0 100 100"
      className={cn('pointer-events-none absolute -right-6 -bottom-8 -z-10 size-[132px]', className)}
    >
      <path
        d={SNOWFLAKE_PATH}
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity={0.18}
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
