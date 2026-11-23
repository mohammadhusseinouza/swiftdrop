import { useEffect, useState } from 'react';
import { isHolidayTheme } from '../../lib/seasonalTheme';

/**
 * Shared plumbing for the holiday decoration components
 * (docs/holiday-theme/holiday-theme-handoff.md §1, §3, §8).
 */

/** Props every seasonal decoration accepts. */
export interface SeasonalDecorProps {
  /**
   * Whether the holiday theme is on. Defaults to the build flag
   * (`isHolidayTheme()`); pages never pass it — it exists for tests.
   */
  active?: boolean;
  /** Placement / size overrides. */
  className?: string;
}

/** Resolve the `active` prop against the build flag. */
export function resolveActive(active: boolean | undefined): boolean {
  return active ?? isHolidayTheme();
}

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** Current reduced-motion preference; false where `matchMedia` is unavailable. */
export function readPrefersReducedMotion(win: Pick<Window, 'matchMedia'> | undefined = globalThis.window): boolean {
  return Boolean(win?.matchMedia?.(REDUCED_MOTION_QUERY).matches);
}

/**
 * Live `prefers-reduced-motion: reduce`. Read synchronously on first render
 * (so the snow never flashes in for one frame) and kept in step with the OS
 * setting. The CSS also hides `.holiday-snow` under reduced motion.
 */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => readPrefersReducedMotion());

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia(REDUCED_MOTION_QUERY);
    setReduced(mql.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return reduced;
}
