// Holiday Theme — Step H2: Customer shell + six pages
// (docs/holiday-theme/holiday-theme-handoff.md §3 mapping/placement, §4, §5, §7–§8).
// Run: npx --prefix ../server tsx --test tests/holidayThemeH2.test.ts
//
// The theme is a build flag. Outside Vite, isHolidayTheme() reads
// process.env.VITE_SEASONAL_THEME at call time, so each render below is done
// explicitly OFF and ON. Layouts / pages import PNG + font CSS (Vite assets),
// so they are checked by source, as in the brand-theme tests.
import { describe, test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React, { type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

(globalThis as unknown as { React: typeof React }).React = React;

const { MemoryRouter } = await import('react-router-dom');
const { isHolidayTheme } = await import('../src/lib/seasonalTheme');
const { OrbitRing, SpeedLines } = await import('../src/components/customer/HeroDecor');
const { BalanceHeroCard } = await import('../src/components/customer/BalanceHeroCard');
const { CustomerPageHeader } = await import('../src/components/customer/CustomerPageHeader');
const { DetailPanel } = await import('../src/components/customer/DetailPanel');
const { StageProgress } = await import('../src/components/customer/StageProgress');
const { CustomerJourney } = await import('../src/components/customer/CustomerJourney');
const { StatusPill } = await import('../src/components/customer/StatusPill');
const { CustomerOrderCard } = await import('../src/components/customer/CustomerOrderCard');
const { getOverviewTitleParts } = await import('../src/components/customer/customerOverviewPresentation');
const seasonal = await import('../src/components/seasonal');
const { HolidaySnow } = await import('../src/components/seasonal/HolidaySnow');

const h = React.createElement;
const html = (el: ReactElement) => renderToStaticMarkup(el);
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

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

const STATUSES = [
  'RECEIVED', 'READY_FOR_PICKUP', 'ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED',
  'FAILED_DELIVERY', 'RESCHEDULED', 'RETURNED_TO_COMPANY', 'RETURNED_TO_CUSTOMER', 'CANCELLED',
] as const;

const tracking = {
  stages: [
    { code: 'RECEIVED', label: 'Order Received', state: 'done' as const, occurredAt: null },
    { code: 'READY', label: 'Ready for Delivery', state: 'done' as const, occurredAt: null },
    { code: 'OUT', label: 'Out for Delivery', state: 'current' as const, occurredAt: null },
    { code: 'DELIVERED', label: 'Delivered', state: 'upcoming' as const, occurredAt: null },
  ],
  exception: null,
  isDelivered: false,
};

const order = {
  id: 'o1', orderNumber: 'ORD-1001', trackingCode: 'TRK1001', orderType: 'DELIVERY_ONLY',
  status: 'DELIVERED', createdAt: '2026-11-02T10:00:00.000Z', deliveredAt: '2026-11-03T10:00:00.000Z',
  receiverName: 'Rami Khoury', receiverArea: 'Hamra', orderAmount: '120', deliveryFee: '5.5',
  amountToCollect: '125.5', parcelIntakeMethod: 'ALREADY_AT_COMPANY', collectionStage: null,
} as const;

/* Every component the shell / pages render, with the theme OFF must equal the brand markup. */
const SAMPLES: Array<[string, () => ReactElement]> = [
  ['BalanceHeroCard red', () => h(BalanceHeroCard, { tone: 'red' }, h('p', null, '$10.00'))],
  ['CustomerPageHeader dark', () => h(CustomerPageHeader, { tone: 'dark', eyebrow: 'Wallet', title: 'Your money,', highlight: 'clearly accounted.' })],
  ['CustomerPageHeader dark script', () => h(CustomerPageHeader, { tone: 'dark', eyebrow: 'Friday', eyebrowStyle: 'script', title: 'Hi' })],
  ['StageProgress brand', () => h(StageProgress, { status: 'OUT_FOR_DELIVERY', tone: 'brand', variant: 'labelled' })],
  ['CustomerJourney', () => h(CustomerJourney, { tracking, status: 'OUT_FOR_DELIVERY' })],
  ['CustomerOrderCard', () => h(MemoryRouter, null, h(CustomerOrderCard, { order }))],
  ['OrbitRing', () => h(OrbitRing, {})],
];

describe('theme switch', () => {
  test('process env fallback only outside Vite; off by default', () => {
    assert.equal(isHolidayTheme(), false);
    setTheme(true);
    assert.equal(isHolidayTheme(), true);
    setTheme(false);
    assert.equal(isHolidayTheme(), false);
  });
});

describe('theme OFF: brand output unchanged', () => {
  test('no holiday markup in any shared customer component', () => {
    for (const [name, el] of SAMPLES) {
      const m = render(false, el);
      assert.ok(!/holiday|candy-cane|245,197,66/.test(m), `${name}: ${m.slice(0, 200)}`);
    }
  });

  test('DetailPanel with no icon keeps its brand header markup', () => {
    const plain = render(false, () => h(DetailPanel, { title: 'Journey', titleStyle: 'title', tone: 'brand' }, 'x'));
    const withUndefinedIcon = render(false, () => h(DetailPanel, { title: 'Journey', titleStyle: 'title', tone: 'brand', icon: seasonal.holidayOnly(h('i')) }, 'x'));
    assert.equal(withUndefinedIcon, plain);
    assert.ok(!plain.includes('flex min-w-0 items-center gap-2'));
  });

  test('holidayCopy restores the brand headlines exactly', () => {
    const now = new Date('2026-12-20T18:00:00Z');
    assert.equal(seasonal.pickHeading('Friday, 20 December', seasonal.holidayCopy.eyebrow, false), 'Friday, 20 December');
    const brand = getOverviewTitleParts('Nour Haddad', now);
    assert.equal(seasonal.pickHeading(brand, seasonal.getHolidayOverviewTitleParts('Nour Haddad'), false), brand);
    assert.equal(seasonal.holidayClass('candy-cane', false), undefined);
    assert.equal(seasonal.holidayOnly('x', false), undefined);
    // Default argument follows the flag.
    assert.equal(seasonal.holidayClass('candy-cane'), undefined);
    setTheme(true);
    assert.equal(seasonal.holidayClass('candy-cane'), 'candy-cane');
  });

  test('every decoration component renders nothing', () => {
    for (const C of [seasonal.HolidaySnow, seasonal.HolidayLights, seasonal.HolidayOrnaments, seasonal.SnowBank, seasonal.SnowflakeWatermark, seasonal.HolidayStarBadge]) {
      assert.equal(render(false, () => h(C as (p: object) => ReactElement, {})), '');
    }
    assert.equal(render(false, () => h(seasonal.FestiveIcon, { kind: 'gift' })), '');
  });
});

describe('theme ON: §3 mapping + §5', () => {
  test('OrbitRing gold highlight only with tone="holiday"; brand ring otherwise', () => {
    const gold = render(true, () => h(OrbitRing, { tone: 'holiday' }));
    assert.ok(gold.includes('border-t-[rgba(245,197,66,0.55)]') && !gold.includes('border-t-[rgba(207,216,220,0.35)]'));
    const brand = render(true, () => h(OrbitRing, {}));
    assert.ok(brand.includes('border-t-[rgba(207,216,220,0.35)]'));
    // Red arc + SpeedLines component itself unchanged (the shell decides not to render SpeedLines).
    assert.ok(render(true, () => h(SpeedLines, {})).includes('sd-speed-line'));
  });

  test('red balance card gets the snowflake watermark; chrome card does not', () => {
    const red = render(true, () => h(BalanceHeroCard, { tone: 'red' }, h('p', null, '$10.00')));
    assert.match(red, /^<section class="relative isolate[^"]*"><svg aria-hidden="true" focusable="false" data-decor="holiday-snowflake"/);
    assert.ok(red.includes('<p>$10.00</p>'));
    assert.ok(!render(true, () => h(BalanceHeroCard, {}, 'x')).includes('holiday-snowflake'));
  });

  test('hero eyebrow: gold star; script style in the holiday font, gold, 26 px', () => {
    const plain = render(true, () => h(CustomerPageHeader, { tone: 'dark', eyebrow: 'Wallet', title: 'T' }));
    assert.match(plain, /<p class="mb-3 flex items-center gap-2 font-sd-display[^"]*"><svg[^>]*data-decor="holiday-star"[^>]*>.*<\/svg>Wallet<\/p>/);
    const script = render(true, () => h(CustomerPageHeader, { tone: 'dark', eyebrow: 'Happy holidays', eyebrowStyle: 'script', title: 'T' }));
    assert.ok(script.includes('font-(family-name:--holiday-font-script) text-[1.625rem]') && script.includes('text-(--holiday-gold)'));
    // Light (non-hero) headers never get the star.
    assert.ok(!render(true, () => h(CustomerPageHeader, { eyebrow: 'X', title: 'T' })).includes('holiday-star'));
  });

  test('done progress segments are pine; delivered stays a positive (success) segment', () => {
    const m = render(true, () => h(StageProgress, { status: 'OUT_FOR_DELIVERY', tone: 'brand' }));
    assert.equal((m.match(/bg-\(--holiday-pine\)/g) ?? []).length, 2);
    assert.ok(!m.includes('bg-sd-ink'));
    assert.ok(render(true, () => h(StageProgress, { status: 'DELIVERED', tone: 'brand' })).includes('bg-success-700'));
    // Dark (hero) bar unchanged.
    assert.ok(!render(true, () => h(StageProgress, { status: 'OUT_FOR_DELIVERY', tone: 'dark' })).includes('holiday'));
  });

  test('journey: pine done nodes, holiday-green "Done" chips, same words, same pulse rule', () => {
    const m = render(true, () => h(CustomerJourney, { tracking, status: 'OUT_FOR_DELIVERY' }));
    assert.ok(m.includes('bg-(--holiday-green-50) text-(--holiday-green)'));
    assert.ok(m.includes('bg-(--holiday-pine)') && !m.includes('bg-sd-ink'));
    const words = (s: string) => s.replace(/<[^>]+>/g, '');
    assert.equal(words(m), words(render(false, () => h(CustomerJourney, { tracking, status: 'OUT_FOR_DELIVERY' }))));
    for (const status of STATUSES) {
      const j = render(true, () => h(CustomerJourney, { tracking, status }));
      assert.equal(j.includes('sd-pulse'), status === 'OUT_FOR_DELIVERY', status);
      assert.equal(render(true, () => h(StatusPill, { status, tone: 'dark' })).includes('sd-pulse'), status === 'OUT_FOR_DELIVERY', status);
    }
  });

  test('order card: 4 px candy-cane band only; content unchanged', () => {
    const on = render(true, () => h(MemoryRouter, null, h(CustomerOrderCard, { order })));
    const off = render(false, () => h(MemoryRouter, null, h(CustomerOrderCard, { order })));
    assert.ok(on.includes('candy-cane-thin') && !off.includes('candy-cane'));
    assert.equal(on.replace(' candy-cane-thin', ''), off);
  });

  test('festive icons + star badge are aria-hidden and textless', () => {
    for (const kind of ['gift', 'tree', 'bauble', 'star'] as const) {
      const m = render(true, () => h(seasonal.FestiveIcon, { kind }));
      assert.match(m, /^<(svg|span) [^>]*aria-hidden="true"/, kind);
      assert.equal(m.replace(/<[^>]+>/g, ''), '', kind);
    }
    const badge = render(true, () => h(seasonal.HolidayStarBadge, {}));
    assert.ok(badge.startsWith('<span aria-hidden="true"') && badge.includes('pointer-events-none absolute'));
  });

  test('holiday headlines', () => {
    assert.deepEqual(seasonal.getHolidayOverviewTitleParts('Nour Haddad'), { title: "Season's greetings,", highlight: 'Nour.' });
    assert.deepEqual(seasonal.getHolidayOverviewTitleParts('  '), { title: "Season's greetings.", highlight: null });
    assert.deepEqual(seasonal.getHolidayOverviewTitleParts(null), { title: "Season's greetings.", highlight: null });
    assert.deepEqual(seasonal.holidayCopy.orders, { title: 'Every parcel,', highlight: 'wrapped and on its way.' });
    assert.equal(seasonal.holidayCopy.eyebrow, 'Happy holidays');
  });
});

describe('reduced motion', () => {
  test('no snow under reduced motion even with the theme on', () => {
    assert.equal(render(true, () => h(HolidaySnow, { reducedMotion: true })), '');
    assert.ok(render(true, () => h(HolidaySnow, { reducedMotion: false })).includes('holiday-flake'));
  });

  test('every holiday animation + the brand motion classes are off under reduced motion', () => {
    const css = read('../src/index.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const reduce = css.split('@media (prefers-reduced-motion: reduce)').slice(1).join('');
    for (const cls of ['.holiday-flake', '.holiday-bulb', '.holiday-swing', '.sd-orbit']) assert.ok(reduce.includes(cls), cls);
    assert.match(reduce, /\.holiday-snow \{\s*display: none !important;/);
  });
});

describe('Customer shell wiring (source)', () => {
  const shell = strip(read('../src/layouts/CustomerLayout.tsx'));

  test('band reads pine through the holiday-shell scope, only when on', () => {
    assert.ok(shell.includes("cn('flex min-h-screen flex-col bg-sd-page font-sd-body text-ink', holiday && 'holiday-shell')"));
    assert.ok(shell.includes('const holiday = isHolidayTheme();'));
    const css = read('../src/index.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const block = css.match(/\[data-theme='holiday'\]\.holiday-shell \{([^}]*)\}/);
    assert.ok(block);
    for (const line of [
      '--color-sd-charcoal: var(--holiday-pine);',
      '--color-sd-charcoal-raised: var(--holiday-pine-raised);',
      '--color-sd-on-dark: var(--holiday-on-pine);',
      '--color-sd-on-dark-strong: var(--holiday-on-pine-strong);',
      '--color-sd-page: var(--holiday-page);',
      '--color-success-50: var(--holiday-green-50);',
      '--color-success-700: var(--holiday-green);',
    ]) assert.ok(block[1].includes(line), line);
    // The sign-in root never gets the shell scope (H3).
    assert.ok(!read('../src/layouts/AuthLayout.tsx').includes('holiday-shell'));
  });

  test('gold ring when on; SpeedLines not rendered when on', () => {
    assert.ok(shell.includes('{holiday ? <OrbitRing tone="holiday" /> : <OrbitRing />}'));
    assert.ok(shell.includes('{hero?.speedLines && !holiday && <SpeedLines />}'));
  });

  test('lights replace the header line; snow, bank and ornaments in the band', () => {
    assert.ok(shell.includes("className={cn('relative z-20', !holiday && 'border-b border-white/8')}"));
    const header = shell.slice(shell.indexOf('<header'), shell.indexOf('</header>'));
    assert.ok(header.includes('<HolidayLights />') && header.includes('<HolidayOrnaments className="top-full right-0" />'));
    const decor = shell.slice(shell.indexOf('aria-hidden="true">'), shell.indexOf('<header'));
    assert.ok(decor.includes('<HolidaySnow />') && decor.includes('<SnowBank />'));
  });

  test('logo swap only when on: hat wordmark 44 px, -14 px, same alt; symbol unchanged', () => {
    assert.match(shell, /\{holiday \? \(\s*<img\s+src=\{sdWordmarkWhiteXmas\}\s+alt="Spring Delivery"\s+width=\{82\}\s+height=\{44\}\s+className="-mt-\[14px\] h-\[44px\] w-auto"/);
    assert.match(shell, /\) : \(\s*<img\s+src=\{sdWordmarkWhite\}\s+alt="Spring Delivery"\s+width=\{83\}\s+height=\{30\}\s+className="h-\[30px\] w-auto"/);
    assert.ok(shell.includes('<img src={sdMark} alt="" width={40} height={39} className="h-auto w-10" />'));
    assert.ok(shell.includes("import sdWordmarkWhiteXmas from '../assets/brand/sd-wordmark-white-xmas.png';"));
  });
});

describe('pages wiring (source)', () => {
  const page = (n: string) => strip(read(`../src/pages/customer/${n}.tsx`));
  const candy = (src: string) => (src.match(/holidayClass\('candy-cane'\)/g) ?? []).length;

  test('Overview: script "Happy holidays" eyebrow, holiday greeting, gift / tree / bauble, 2 bands', () => {
    const src = page('CustomerDashboardPage');
    assert.ok(src.includes('eyebrow={pickHeading(formatOverviewDate(now), holidayCopy.eyebrow, holiday)}'));
    assert.ok(src.includes('eyebrowStyle="script"'));
    assert.ok(src.includes('? getHolidayOverviewTitleParts(data?.customer.name)') && src.includes(': getOverviewTitleParts(data?.customer.name, now)'));
    assert.ok(src.includes('decor={<FestiveIcon kind="gift" className="size-4" />}'));
    assert.ok(src.includes('icon={holidayOnly(<FestiveIcon kind="tree" />)}') && src.includes('icon={holidayOnly(<FestiveIcon kind="bauble" />)}'));
    assert.equal(candy(src), 2);
    assert.ok(src.includes('title="Orders in motion"') && src.includes('title="Wallet activity"') && src.includes('label="Active orders"'));
  });

  test('My Orders: holidayCopy headline spread over the brand one', () => {
    const src = page('CustomerOrdersPage');
    assert.ok(src.includes('const holidayHeading = isHolidayTheme() ? holidayCopy.orders : undefined;'));
    assert.match(src, /title="Every parcel,"\s+highlight="at a glance\."\s+\{\.\.\.holidayHeading\}/);
  });

  test('Order Detail: tree on Journey, bands on Journey + Payment', () => {
    const src = page('CustomerOrderDetailPage');
    assert.ok(src.includes('icon={holidayOnly(<FestiveIcon kind="tree" />)}'));
    assert.equal(candy(src), 2);
    assert.ok(src.includes(`<DetailPanel title="Payment" tone="brand" className={holidayClass('candy-cane')}>`));
  });

  test('Wallet: band on the history panel (watermark comes from the red BalanceHeroCard)', () => {
    const src = page('CustomerWalletLayout');
    assert.equal(candy(src), 1);
    assert.ok(src.includes('<BalanceHeroCard tone="red"'));
  });

  test('Profile: script eyebrow, star badge on the initials tile, bands on both panels', () => {
    const src = page('CustomerProfilePage');
    assert.equal(candy(src), 2);
    assert.ok(src.includes('<HolidayStarBadge />') && src.includes("holidayClass('relative', holiday)"));
    assert.ok(src.includes('{holidayCopy.eyebrow}') && src.includes('<p className={EYEBROW}>Profile</p>'));
  });

  test('no business wording / money / query change: holiday code never touches formatMoney or queries', () => {
    for (const n of ['CustomerDashboardPage', 'CustomerOrdersPage', 'CustomerOrderDetailPage', 'CustomerWalletLayout', 'CustomerProfilePage']) {
      const src = page(n);
      for (const line of src.split('\n').filter((l) => /holiday|Festive|candy/i.test(l))) {
        assert.ok(!/formatMoney|use[A-Z]\w+Query|status|amount/i.test(line.replace(/holiday\w*/gi, '')), `${n}: ${line.trim()}`);
      }
    }
  });
});
