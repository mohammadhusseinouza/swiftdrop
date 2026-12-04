import { isHolidayTheme } from '../../lib/seasonalTheme';

/**
 * Holiday presentation copy (docs/holiday-theme/holiday-theme-handoff.md §5).
 *
 * The ONLY holiday wording. Headlines are presentation copy: no status, money,
 * review or payout wording lives here. Pages keep their brand headline and
 * pick through `pickHeading` / `getHolidayOverviewTitleParts`, so with the
 * theme off the brand headline is returned unchanged (same object).
 */
export const holidayCopy = {
  /** Script eyebrow on Overview and Profile. */
  eyebrow: 'Happy holidays',
  /** Overview H1 lead word ("Season's greetings, Nour." / "Season's greetings."). */
  greeting: "Season's greetings",
  /** My Orders H1. */
  orders: { title: 'Every parcel,', highlight: 'wrapped and on its way.' },
  /** Sign-in brand panel H2 (the eyebrow there is `eyebrow` above). */
  signin: { title: 'Every parcel,', highlight: 'home for the holidays.' },
} as const;

export interface HeadingParts {
  title: string;
  highlight: string | null;
}

/** Holiday Overview H1 from the customer name's first token. */
export function getHolidayOverviewTitleParts(customerName: string | null | undefined): HeadingParts {
  const first = (customerName ?? '').trim().split(/\s+/)[0];
  return first
    ? { title: `${holidayCopy.greeting},`, highlight: `${first}.` }
    : { title: `${holidayCopy.greeting}.`, highlight: null };
}

/** The holiday heading when the theme is on, otherwise the brand heading untouched. */
export function pickHeading<T>(brand: T, holiday: T, on: boolean = isHolidayTheme()): T {
  return on ? holiday : brand;
}

/** A class (e.g. `candy-cane`) only when the theme is on; `undefined` (dropped by `cn`) when off. */
export function holidayClass(className: string, on: boolean = isHolidayTheme()): string | undefined {
  return on ? className : undefined;
}

/**
 * A node (e.g. a festive icon for an optional `icon` prop) only when the theme
 * is on. Off: `undefined`, so the host keeps its brand markup exactly — an
 * element that renders nothing would still be a truthy prop.
 */
export function holidayOnly<T>(node: T, on: boolean = isHolidayTheme()): T | undefined {
  return on ? node : undefined;
}
