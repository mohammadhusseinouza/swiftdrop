import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { cn } from '../ui/cn';
import { resolveActive, usePrefersReducedMotion, type SeasonalDecorProps } from './useHolidayDecor';

/**
 * Falling snow over the hero (docs/holiday-theme/holiday-theme-handoff.md §3).
 *
 * An absolute, clipped layer (`inset:0; overflow:hidden`) with 16 `<i>` flakes:
 * 3–6 px white circles, opacity .40–.75, spread 3 % → 95 % across. Each falls
 * `translate(0,-10px) → translate(40px, fall)` linearly, 9–20 s, with a
 * negative delay so it is already snowing on load. Values are fixed (no
 * randomness), so server and client markup match.
 *
 * Holiday theme only; never rendered under prefers-reduced-motion (§8).
 * Decorative: aria-hidden, pointer-events none, no text.
 */
export const SNOW_FLAKE_COUNT = 16;

export interface Flake {
  size: number;
  opacity: number;
  left: number;
  duration: number;
  delay: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export const SNOW_FLAKES: readonly Flake[] = Array.from({ length: SNOW_FLAKE_COUNT }, (_, i) => {
  const duration = 9 + ((i * 7) % 12); // 9..20 s
  return {
    size: [3, 5, 4, 6][i % 4], // 3..6 px
    opacity: round2(0.4 + ((i * 5) % 8) * 0.05), // .40...75
    left: round2(3 + (i * 92) / (SNOW_FLAKE_COUNT - 1)), // 3 %..95 %
    duration,
    delay: -round2((i * 1.7) % duration), // negative: already falling on load
  };
});

export interface HolidaySnowProps extends SeasonalDecorProps {
  /**
   * Fall distance in px. Omitted: the layer's own height + 40 (it is
   * `inset:0` over the hero, so that is "hero height + 40"), measured once and
   * on resize — no animation loop. Before measuring, the CSS fallback (360 px).
   */
  fallDistance?: number;
  /** Reduced-motion override (tests); defaults to the live media query. */
  reducedMotion?: boolean;
}

export function HolidaySnow({ active, className, fallDistance, reducedMotion }: HolidaySnowProps) {
  const prefersReduced = usePrefersReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const on = resolveActive(active) && !(reducedMotion ?? prefersReduced);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!on || fallDistance != null || !el) return;
    const apply = () => el.style.setProperty('--holiday-snow-fall', `${Math.round(el.clientHeight) + 40}px`);
    apply();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, [on, fallDistance]);

  if (!on) return null;

  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-decor="holiday-snow"
      className={cn('holiday-snow pointer-events-none absolute inset-0 overflow-hidden', className)}
      style={fallDistance != null ? ({ '--holiday-snow-fall': `${fallDistance}px` } as CSSProperties) : undefined}
    >
      {SNOW_FLAKES.map((f, i) => (
        <i
          key={i}
          className="holiday-flake absolute top-0 block rounded-full bg-white"
          style={{
            left: `${f.left}%`,
            width: f.size,
            height: f.size,
            opacity: f.opacity,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
          }}
        />
      ))}
    </div>
  );
}
