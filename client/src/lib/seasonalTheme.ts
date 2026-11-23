/**
 * Seasonal theme switch (docs/holiday-theme/holiday-theme-handoff.md §0 H-D2 A, §1).
 *
 * The holiday theme is a purely decorative overlay, switched on at build time
 * with `VITE_SEASONAL_THEME=holiday` (client/.env). Anything else — unset,
 * empty, another value — means OFF, which is the default. When off, nothing
 * holiday-related is rendered and no `data-theme` attribute is set, so the
 * output is the normal brand theme.
 *
 * This is the ONLY place that reads the variable; everything else asks
 * `isHolidayTheme()` / `holidayThemeAttr()`.
 */

export const HOLIDAY_THEME = 'holiday';

type SeasonalEnv = { readonly VITE_SEASONAL_THEME?: string } | undefined;

/**
 * Vite's `import.meta.env` (always defined in the app). Outside Vite — only
 * the node test runner — it is undefined, and the process environment is read
 * instead, so tests can render the theme on and off. Read at call time.
 */
function currentEnv(): SeasonalEnv {
  return import.meta.env ?? (globalThis as { process?: { env?: SeasonalEnv } }).process?.env;
}

/**
 * True only when `VITE_SEASONAL_THEME` is exactly `holiday` (surrounding
 * whitespace ignored). Defaults to the current environment (see currentEnv).
 */
export function isHolidayTheme(env: SeasonalEnv = currentEnv()): boolean {
  return env?.VITE_SEASONAL_THEME?.trim() === HOLIDAY_THEME;
}

/**
 * Value for a theme root's `data-theme` attribute: `"holiday"` when the theme
 * is on, otherwise `undefined` (React then omits the attribute entirely).
 */
export function holidayThemeAttr(env: SeasonalEnv = currentEnv()): typeof HOLIDAY_THEME | undefined {
  return isHolidayTheme(env) ? HOLIDAY_THEME : undefined;
}
