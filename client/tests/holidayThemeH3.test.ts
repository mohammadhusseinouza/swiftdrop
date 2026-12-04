// Holiday Theme — Step H3: sign-in brand panel
// (docs/holiday-theme/holiday-theme-handoff.md §3 sign-in rows, §4 logo, §5 Sign-in, §7–§8).
// Run: npx --prefix ../server tsx --test tests/holidayThemeH3.test.ts
//
// AuthLayout imports PNGs + font CSS (Vite assets), so its wiring is checked by
// source (as in brandThemeB4); the decoration it places is rendered with the
// exact sign-in props, explicitly with the theme OFF and ON.
import { describe, test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React, { type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

(globalThis as unknown as { React: typeof React }).React = React;

const { HolidaySnow } = await import('../src/components/seasonal/HolidaySnow');
const { HolidayLights } = await import('../src/components/seasonal/HolidayLights');
const { HolidayOrnaments } = await import('../src/components/seasonal/HolidayOrnaments');
const { SnowBank } = await import('../src/components/seasonal/SnowBank');
const { FestiveIcon } = await import('../src/components/seasonal/FestiveIcons');
const { OrbitRing } = await import('../src/components/customer/HeroDecor');
const { holidayCopy, pickHeading, holidayClass } = await import('../src/components/seasonal/holidayCopy');

const h = React.createElement;
const html = (el: ReactElement) => renderToStaticMarkup(el);
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const strip = (s: string) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const text = (m: string) => m.replace(/<[^>]+>/g, '').trim();

const setTheme = (on: boolean) => {
  if (on) process.env.VITE_SEASONAL_THEME = 'holiday';
  else delete process.env.VITE_SEASONAL_THEME;
};
const render = (on: boolean, el: () => ReactElement) => {
  setTheme(on);
  try {
    return html(el());
  } finally {
    setTheme(false);
  }
};
afterEach(() => setTheme(false));

const layout = strip(read('../src/layouts/AuthLayout.tsx'));
const panel = layout.slice(layout.indexOf('<section'), layout.indexOf('</section>'));

/* The decoration exactly as AuthLayout places it (no `active` prop: the build flag decides). */
const SIGNIN_DECOR: Array<[string, string, (reducedMotion?: boolean) => ReactElement]> = [
  ['HolidaySnow', '<HolidaySnow className="-z-10" />', (rm = false) => h(HolidaySnow, { className: '-z-10', reducedMotion: rm })],
  ['SnowBank', '<SnowBank variant="signin" className="-z-10 hidden md:block" />', () => h(SnowBank, { variant: 'signin', className: '-z-10 hidden md:block' })],
  ['HolidayLights', '<HolidayLights variant="signin" />', () => h(HolidayLights, { variant: 'signin' })],
  ['HolidayOrnaments', '<HolidayOrnaments variant="signin" className="top-0 right-0 md:block" />', () => h(HolidayOrnaments, { variant: 'signin', className: 'top-0 right-0 md:block' })],
  ['FestiveIcon star', '<FestiveIcon kind="star" className="size-5" />', () => h(FestiveIcon, { kind: 'star', className: 'size-5' })],
];

describe('sign-in holiday elements are absent when the theme is off', () => {
  test('each placed decoration renders nothing with the flag off', () => {
    for (const [name, source, el] of SIGNIN_DECOR) {
      assert.ok(panel.includes(source), `${name} placed as ${source}`);
      assert.equal(render(false, () => el()), '', name);
    }
  });

  test('the holiday-only class, ring, eyebrow, logo and headline are behind the flag', () => {
    assert.ok(layout.includes('const holiday = isHolidayTheme();'));
    assert.ok(panel.includes("holidayClass('holiday-signin md:pb-[88px]', holiday)"));
    assert.equal(holidayClass('holiday-signin md:pb-[88px]', false), undefined);
    // Brand branches are still the B4 markup, word for word.
    assert.ok(panel.includes('<OrbitRing className="-right-[300px] -bottom-[360px] size-[760px]" />'));
    assert.ok(panel.includes('{!holiday && <SpeedLines variant="signin" className="bottom-[150px] left-0" />}'));
    assert.match(panel, /\) : \(\s*<p className="[^"]*md:block">\s*Delivery management\s*<\/p>/);
  });

  test('sign-in root has no data-theme and the panel stays charcoal when off', () => {
    assert.ok(layout.includes('data-theme={holidayThemeAttr()}'));
    const css = read('../src/index.css').replace(/\/\*[\s\S]*?\*\//g, '');
    // The pine remap only matches the holiday-only class, inside the holiday scope.
    assert.match(css, /\[data-theme='holiday'\] \.holiday-signin \{[^}]*--color-sd-charcoal: var\(--holiday-pine\);/);
    assert.equal((css.match(/\.holiday-signin/g) ?? []).length, 1);
  });

  test('when on: gold ring and no speed lines', () => {
    assert.ok(panel.includes('<OrbitRing tone="holiday" className="-right-[300px] -bottom-[360px] size-[760px]" />'));
    assert.ok(html(h(OrbitRing, { tone: 'holiday', className: 'x' })).includes('border-t-[rgba(245,197,66,0.55)]'));
  });
});

describe('logo swap only when on (§4)', () => {
  test('hat logo in the holiday branch, brand logo in the other; same size and alt', () => {
    assert.ok(layout.includes("import sdLogoWhiteXmas from '../assets/brand/sd-logo-white-xmas.png';"));
    assert.match(panel, /\{holiday \? \(\s*<img\s+src=\{sdLogoWhiteXmas\}\s+alt="Spring Delivery"[\s\S]*?md:w-\[200px\]"\s*\/>\s*\) : \(\s*<img\s+src=\{sdLogoWhite\}\s+alt="Spring Delivery"/);
    assert.equal((panel.match(/src=\{sdLogoWhiteXmas\}/g) ?? []).length, 1);
    assert.equal((panel.match(/src=\{sdLogoWhite\}/g) ?? []).length, 1);
  });
});

describe('holidayCopy (§5 Sign-in)', () => {
  test('sign-in headline and eyebrow strings', () => {
    assert.deepEqual(holidayCopy.signin, { title: 'Every parcel,', highlight: 'home for the holidays.' });
    assert.equal(holidayCopy.eyebrow, 'Happy holidays');
    assert.ok(panel.includes('{holidayCopy.signin.title}'));
    assert.match(panel, /<em className="italic text-sd-red-logo">\{holidayCopy\.signin\.highlight\}<\/em>/);
    assert.match(panel, /text-\[1\.75rem\][^"]*text-\(--holiday-gold\)[^"]*md:flex">\s*<FestiveIcon kind="star" className="size-5" \/>\s*\{holidayCopy\.eyebrow\}/);
  });

  test('the headline is chosen by pickHeading: the brand h2 when off, holiday when on', () => {
    const brand = h('h2', null, 'Every parcel,', h('br'), h('em', null, 'accounted for.'));
    const holiday = h('h2', null, holidayCopy.signin.title, h('br'), h('em', null, holidayCopy.signin.highlight));
    assert.equal(render(false, () => pickHeading(brand, holiday)), html(brand));
    assert.equal(render(true, () => pickHeading(brand, holiday)), html(holiday));
    assert.ok(panel.includes('{pickHeading('));
    assert.match(panel, /pickHeading\(\s*<h2[^>]*>\s*Every parcel,\s*<br \/>\s*<em className="italic text-sd-red-logo">accounted for\.<\/em>/);
  });
});

describe('decoration is aria-hidden and inert (§1, §8)', () => {
  test('each sign-in decoration, when on: aria-hidden, pointer-events none, no text, nothing focusable', () => {
    for (const [name, , el] of SIGNIN_DECOR) {
      const m = render(true, () => el());
      assert.ok(m.length > 0, name);
      const root = m.match(/^<[^>]+>/)![0];
      assert.match(root, /^<(div|svg|span) /, name);
      assert.ok(root.includes('aria-hidden="true"'), name);
      assert.match(root, /class="[^"]*pointer-events-none/, name);
      assert.equal(text(m), '', name);
      assert.ok(!/tabindex|<a |<button/.test(m), name);
    }
  });

  test('ornaments are 26 px and shown from md; snow bank hidden on the compact strip', () => {
    const orn = render(true, () => h(HolidayOrnaments, { variant: 'signin', className: 'top-0 right-0 md:block' }));
    assert.equal((orn.match(/width:26px;height:26px/g) ?? []).length, 4);
    assert.match(orn, /class="[^"]*\bhidden\b[^"]*\bmd:block\b/);
    const bank = render(true, () => h(SnowBank, { variant: 'signin', className: '-z-10 hidden md:block' }));
    assert.ok(bank.includes('fill-opacity="0.92"') && /class="[^"]*\bhidden\b[^"]*\bmd:block/.test(bank));
  });

  test('the panel keeps one accessible name, chips stay labels, the form keeps the h1', () => {
    assert.ok(layout.includes('aria-label="Spring Delivery"'));
    assert.ok(!layout.includes('<h1') && !/<a |<Link|<button|onClick|href=|tabIndex/.test(layout));
  });
});

describe('reduced motion (§8)', () => {
  test('no snow under reduced motion, even with the flag on', () => {
    assert.equal(render(true, () => SIGNIN_DECOR[0][2](true)), '');
    assert.ok(render(true, () => SIGNIN_DECOR[0][2](false)).includes('holiday-flake'));
  });

  test('every animation used on sign-in stops under prefers-reduced-motion', () => {
    const css = read('../src/index.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const blocks = [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/g)].map((m) => m[1]).join('\n');
    for (const cls of ['.sd-rise', '.sd-orbit', '.holiday-flake', '.holiday-bulb', '.holiday-swing']) {
      assert.ok(blocks.includes(cls), cls);
    }
    assert.match(blocks, /\.holiday-snow \{\s*display: none !important;/);
  });
});

describe('form side and behaviour unchanged', () => {
  test('LoginPage has no theme dependency; the form wrapper is untouched', () => {
    const page = read('../src/pages/auth/LoginPage.tsx');
    assert.ok(!/seasonal|holiday/i.test(page));
    assert.ok(layout.includes('<main className="sd-focus-red flex flex-[1_1_100%] items-start justify-center px-6 py-10 md:flex-[1_1_480px] md:items-center md:py-12">'));
  });
});
