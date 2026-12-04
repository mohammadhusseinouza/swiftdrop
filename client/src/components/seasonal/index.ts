/**
 * Holiday theme decoration (docs/holiday-theme/holiday-theme-handoff.md §3).
 * Every component renders nothing unless the holiday theme is on
 * (src/lib/seasonalTheme.ts). The `.candy-cane` / `.candy-cane-thin` band is a
 * CSS utility in src/index.css, active only under [data-theme="holiday"].
 * Placed in the Customer shell and pages (H2) and the sign-in panel (H3).
 */
export { HolidaySnow } from './HolidaySnow';
export { HolidayLights } from './HolidayLights';
export { HolidayOrnaments } from './HolidayOrnaments';
export { SnowBank } from './SnowBank';
export { SnowflakeWatermark } from './SnowflakeWatermark';
export { FestiveIcon, HolidayStarBadge } from './FestiveIcons';
export { holidayCopy, getHolidayOverviewTitleParts, pickHeading, holidayClass, holidayOnly } from './holidayCopy';
