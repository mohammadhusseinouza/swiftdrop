// Holiday Theme — Step H1: switch, scoped tokens, assets, font, decoration components
// (docs/holiday-theme/holiday-theme-handoff.md §0–§4, §6–§8).
// Run: npx --prefix ../server tsx --test tests/holidayThemeH1.test.ts
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import React, { type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// The test runner compiles JSX in src with the classic runtime.
(globalThis as unknown as { React: typeof React }).React = React;

const { isHolidayTheme, holidayThemeAttr } = await import('../src/lib/seasonalTheme');
const { HolidaySnow, SNOW_FLAKES } = await import('../src/components/seasonal/HolidaySnow');
const { HolidayLights } = await import('../src/components/seasonal/HolidayLights');
const { HolidayOrnaments } = await import('../src/components/seasonal/HolidayOrnaments');
const { SnowBank } = await import('../src/components/seasonal/SnowBank');
const { SnowflakeWatermark } = await import('../src/components/seasonal/SnowflakeWatermark');
const { readPrefersReducedMotion, REDUCED_MOTION_QUERY } = await import('../src/components/seasonal/useHolidayDecor');

const h = React.createElement;
const html = (el: ReactElement) => renderToStaticMarkup(el);
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const DECOR: Array<[string, (p: any) => ReactElement | null]> = [
  ['HolidaySnow', HolidaySnow],
  ['HolidayLights', HolidayLights],
  ['HolidayOrnaments', HolidayOrnaments],
  ['SnowBank', SnowBank],
  ['SnowflakeWatermark', SnowflakeWatermark],
];
// HolidaySnow is checked with motion allowed (reduced motion is tested separately).
const on = (name: string) => (name === 'HolidaySnow' ? { active: true, reducedMotion: false } : { active: true });

describe('isHolidayTheme (VITE_SEASONAL_THEME, H-D2 A)', () => {
  test('on only for "holiday"', () => {
    assert.equal(isHolidayTheme({ VITE_SEASONAL_THEME: 'holiday' }), true);
    assert.equal(isHolidayTheme({ VITE_SEASONAL_THEME: ' holiday ' }), true);
    assert.equal(holidayThemeAttr({ VITE_SEASONAL_THEME: 'holiday' }), 'holiday');
  });

  test('off by default and for any other value', () => {
    for (const env of [undefined, {}, { VITE_SEASONAL_THEME: '' }, { VITE_SEASONAL_THEME: 'off' }, { VITE_SEASONAL_THEME: 'christmas' }, { VITE_SEASONAL_THEME: 'Holiday' }]) {
      assert.equal(isHolidayTheme(env), false, JSON.stringify(env));
      assert.equal(holidayThemeAttr(env), undefined, JSON.stringify(env));
    }
    // No Vite env in this runner: the default (no argument) is off.
    assert.equal(isHolidayTheme(), false);
    assert.equal(holidayThemeAttr(), undefined);
  });

  test('the variable is read in one place only', () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = `${dir}/${name}`;
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(name) && !name.endsWith('.d.ts') && readFileSync(p, 'utf8').includes('VITE_SEASONAL_THEME')) hits.push(p);
      }
    };
    walk(new URL('../src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
    assert.deepEqual(hits.map((p) => p.replace(/^.*\/src\//, '')), ['lib/seasonalTheme.ts']);
  });

  test('.env.example documents it commented out (off by default)', () => {
    const env = read('../.env.example');
    assert.match(env, /^# VITE_SEASONAL_THEME=holiday$/m);
    assert.doesNotMatch(env, /^VITE_SEASONAL_THEME=/m);
  });
});

describe('data-theme plumbing', () => {
  test('Customer shell root and AuthLayout root carry data-theme from the helper', () => {
    for (const file of ['CustomerLayout', 'AuthLayout']) {
      const src = strip(read(`../src/layouts/${file}.tsx`));
      assert.equal((src.match(/data-theme=\{holidayThemeAttr\(\)\}/g) ?? []).length, 1, file);
      assert.match(src, /import \{ holidayThemeAttr(, isHolidayTheme)? \} from '\.\.\/lib\/seasonalTheme';/, file);
    }
  });

  test('Management, Driver and Public layouts are untouched', () => {
    for (const file of ['ManagementLayout', 'DriverLayout', 'PublicLayout']) {
      const src = read(`../src/layouts/${file}.tsx`);
      assert.ok(!src.includes('data-theme') && !src.includes('seasonalTheme'), file);
    }
  });

  test('React omits the attribute when the theme is off', () => {
    assert.equal(html(h('div', { 'data-theme': holidayThemeAttr() })), '<div></div>');
    assert.equal(html(h('div', { 'data-theme': holidayThemeAttr({ VITE_SEASONAL_THEME: 'holiday' }) })), '<div data-theme="holiday"></div>');
  });
});

describe('decoration components', () => {
  test('every component renders nothing when the theme is off (flag default and explicit)', () => {
    for (const [name, C] of DECOR) {
      assert.equal(html(h(C, {})), '', `${name} default`);
      assert.equal(html(h(C, { active: false })), '', `${name} active=false`);
      assert.equal(html(h(C, { active: false, variant: 'signin' })), '', `${name} signin off`);
    }
  });

  test('when on: aria-hidden root, pointer-events none, no text, nothing focusable', () => {
    for (const [name, C] of DECOR) {
      const m = html(h(C, on(name)));
      assert.ok(m.length > 0, name);
      assert.match(m, /^<(div|svg) aria-hidden="true"/, name);
      assert.ok(/^<[^>]*class="[^"]*pointer-events-none/.test(m), name);
      assert.equal(m.replace(/<[^>]+>/g, ''), '', `${name} has no text`);
      assert.ok(!/tabindex|<a |<button|<input/.test(m), `${name} not focusable`);
      if (m.startsWith('<svg')) assert.ok(m.includes('focusable="false"'), name);
    }
  });

  test('HolidaySnow: 16 flakes within the spec ranges, negative delays', () => {
    const m = html(h(HolidaySnow, { active: true, reducedMotion: false }));
    assert.equal((m.match(/<i /g) ?? []).length, 16);
    assert.ok(m.includes('overflow-hidden') && m.includes('inset-0') && m.includes('holiday-snow '));
    assert.equal(SNOW_FLAKES.length, 16);
    for (const f of SNOW_FLAKES) {
      assert.ok(f.size >= 3 && f.size <= 6);
      assert.ok(f.opacity >= 0.4 && f.opacity <= 0.75);
      assert.ok(f.left >= 3 && f.left <= 95);
      assert.ok(f.duration >= 9 && f.duration <= 20);
      assert.ok(f.delay <= 0 && -f.delay < f.duration);
    }
    assert.equal(SNOW_FLAKES[0].left, 3);
    assert.equal(SNOW_FLAKES[15].left, 95);
  });

  test('HolidaySnow is not rendered under prefers-reduced-motion', () => {
    assert.equal(html(h(HolidaySnow, { active: true, reducedMotion: true })), '');
  });

  test('reduced-motion reader', () => {
    const fake = (matches: boolean) => ({ matchMedia: (q: string) => ({ matches: q === REDUCED_MOTION_QUERY && matches }) }) as unknown as Window;
    assert.equal(readPrefersReducedMotion(fake(true)), true);
    assert.equal(readPrefersReducedMotion(fake(false)), false);
    assert.equal(readPrefersReducedMotion(undefined), false);
    assert.equal(REDUCED_MOTION_QUERY, '(prefers-reduced-motion: reduce)');
  });

  test('HolidayLights: 24 bulbs cycling red / gold / white, delays 0 / .8 / 1.6 s', () => {
    const m = html(h(HolidayLights, { active: true }));
    const bulbs = [...m.matchAll(/background-color:(#[0-9A-F]{6});box-shadow:0 0 10px (#[0-9A-F]{6});animation-delay:([\d.]+)s/g)];
    assert.equal(bulbs.length, 24);
    bulbs.forEach(([, bg, glow, delay], i) => {
      assert.equal(bg, ['#EF313F', '#F5C542', '#FFFFFF'][i % 3]);
      assert.equal(glow, bg);
      assert.equal(Number(delay), [0, 0.8, 1.6][i % 3]);
    });
    assert.ok(m.includes('top-full') && m.includes('border-top:1.5px solid rgba(255,255,255,.18)'));
    assert.ok(html(h(HolidayLights, { active: true, variant: 'signin' })).includes('top-0'));
  });

  test('HolidayOrnaments: 4 baubles at right 28/76/124/176, 22 / 26 px, hidden below lg', () => {
    const m = html(h(HolidayOrnaments, { active: true }));
    assert.deepEqual([...m.matchAll(/right:(\d+)px/g)].map((x) => Number(x[1])), [28, 76, 124, 176]);
    for (const s of [...m.matchAll(/height:(\d+)px/g)].map((x) => Number(x[1])).filter((n) => n !== 22)) assert.ok(s >= 18 && s <= 64);
    assert.equal((m.match(/width:22px;height:22px/g) ?? []).length, 4);
    assert.equal((html(h(HolidayOrnaments, { active: true, variant: 'signin' })).match(/width:26px;height:26px/g) ?? []).length, 4);
    assert.ok(m.includes('hidden lg:block'));
  });

  test('SnowBank: 1440×80 viewBox, stretched, 70 px; page-coloured front (hero) / white 92 % (sign-in)', () => {
    const m = html(h(SnowBank, { active: true }));
    assert.ok(m.includes('viewBox="0 0 1440 80"') && m.includes('preserveAspectRatio="none"') && m.includes('h-[70px]'));
    assert.ok(m.includes('fill-opacity="0.35"') && m.includes('fill:var(--holiday-page, #F5F6F4)'));
    assert.ok(html(h(SnowBank, { active: true, variant: 'signin' })).includes('fill-opacity="0.92"'));
  });

  test('SnowflakeWatermark: 8 arms, white 18 %, behind content', () => {
    const m = html(h(SnowflakeWatermark, { active: true }));
    assert.equal((m.match(/M50 50L/g) ?? []).length, 8);
    assert.ok(m.includes('stroke="#FFFFFF"') && m.includes('stroke-opacity="0.18"') && m.includes('-z-10'));
  });

  test('placed only in the Customer shell and pages (H2) and the sign-in layout (H3); never in Management or Driver', () => {
    const users: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = `${dir}/${name}`;
        if (statSync(p).isDirectory()) { if (name !== 'seasonal') walk(p); }
        else if (/\.(ts|tsx)$/.test(name) && /components\/seasonal|candy-cane/.test(readFileSync(p, 'utf8'))) users.push(p.replace(/^.*\/src\//, ''));
      }
    };
    walk(new URL('../src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
    assert.ok(users.length > 0);
    for (const u of users) assert.match(u, /^(layouts\/CustomerLayout\.tsx|layouts\/AuthLayout\.tsx|components\/customer\/|pages\/customer\/)/, u);
  });
});

describe('holiday tokens + CSS (scoped, additive)', () => {
  const css = read('../src/index.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const scope = css.match(/\[data-theme='holiday'\] \{([^}]*)\}/);

  test('§2 tokens are declared only under [data-theme="holiday"]', () => {
    assert.ok(scope);
    const expected: Record<string, string> = {
      '--holiday-pine': '#0f2a20',
      '--holiday-pine-raised': '#1c3d30',
      '--holiday-on-pine': '#b9c9c0',
      '--holiday-on-pine-strong': '#e6eee9',
      '--holiday-gold': '#f5c542',
      '--holiday-gold-deep': '#d4af37',
      '--holiday-green': '#166534',
      '--holiday-green-50': '#e7f3ec',
      '--holiday-bauble-green': '#1e7a4c',
      '--holiday-page': '#f5f6f4',
    };
    for (const [name, value] of Object.entries(expected)) assert.ok(scope[1].includes(`${name}: ${value};`), name);
    assert.ok(scope[1].includes("--holiday-font-script: 'Mountains of Christmas'"));
    const outside = css.replace(scope[0], '');
    assert.doesNotMatch(outside, /--holiday-[\w-]+\s*:/, 'no holiday token declared outside the scope');
  });

  test('no sd-* / global token mentions holiday', () => {
    const theme = css.match(/@theme \{[\s\S]*?\n\}/);
    assert.ok(theme);
    assert.ok(!/holiday|christmas/i.test(theme[0]));
    assert.ok(!/:root[^{]*\{[^}]*holiday/.test(css));
  });

  test('candy-cane band applies only under the holiday scope, 5 px / 4 px, red-white 135°', () => {
    const selectors = [...css.matchAll(/([^{}]*\.candy-cane[^{}]*)\{/g)].flatMap((m) => m[1].split(','));
    assert.ok(selectors.length >= 4);
    for (const s of selectors) assert.ok(s.trim().startsWith("[data-theme='holiday'] .candy-cane"), s);
    assert.ok(css.includes('repeating-linear-gradient(135deg, #d11f2a 0 10px, #ffffff 10px 20px)'));
    assert.match(css, /\.candy-cane-thin::before \{\s*height: 4px;/);
    assert.match(css, /height: 5px;/);
  });

  test('every holiday animation stops under reduced motion, and the snow is hidden', () => {
    const lastReduce = css.lastIndexOf('@media (prefers-reduced-motion: reduce)');
    const animated = [...css.slice(0, lastReduce).matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, sel, body]) => /\.holiday-/.test(sel) && /\banimation\s*:/.test(body))
      .map(([, sel]) => sel.trim());
    assert.deepEqual(animated.sort(), ['.holiday-bulb', '.holiday-flake', '.holiday-swing']);
    const reduceBlocks = css.split('@media (prefers-reduced-motion: reduce)').slice(1).join('');
    const off = reduceBlocks.match(/\.holiday-flake,\s*\.holiday-bulb,\s*\.holiday-swing\s*\{\s*animation: none !important;/);
    assert.ok(off);
    assert.match(reduceBlocks, /\.holiday-snow \{\s*display: none !important;/);
  });
});

describe('holiday font (H-D3 A) + assets (§6)', () => {
  test('Mountains of Christmas 700 is requested only when the theme is on', () => {
    const src = strip(read('../src/components/customer/brandFonts.ts'));
    assert.ok(!/^import ['"]@fontsource\/mountains-of-christmas/m.test(src), 'no static import');
    assert.match(src, /if \(isHolidayTheme\(\)\) \{\s*void import\('@fontsource\/mountains-of-christmas\/700\.css'\);\s*\}/);
    assert.equal((src.match(/mountains-of-christmas/g) ?? []).length, 1);
    const pkg = JSON.parse(read('../package.json')) as { dependencies: Record<string, string> };
    assert.equal(pkg.dependencies['@fontsource/mountains-of-christmas'], '5.3.0', 'pinned');
  });

  test('holiday logos copied byte-for-byte from the handoff assets', () => {
    for (const f of ['sd-wordmark-white-xmas.png', 'sd-logo-white-xmas.png']) {
      const a = readFileSync(new URL(`../src/assets/brand/${f}`, import.meta.url));
      const b = readFileSync(new URL(`../../docs/holiday-theme/assets/${f}`, import.meta.url));
      assert.ok(a.equals(b), f);
    }
  });
});
