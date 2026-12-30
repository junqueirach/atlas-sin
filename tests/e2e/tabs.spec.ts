import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { localIso } from '../../src/data/bulk.ts';

const REGIONS = ['N', 'NE', 'SE', 'S'] as const;
const each = <T>(f: (r: (typeof REGIONS)[number], i: number) => T) => Object.fromEntries(REGIONS.map((r, i) => [r, f(r, i)]));
const midnight = Date.parse(localIso(Date.now()).slice(0, 10) + 'T00:00:00-03:00');
const day = (ago: number) => localIso(midnight - ago * 86400e3).slice(0, 10);
const wave = (n: number, k: number) => Array.from({ length: n }, (_, i) => Math.round(k * Math.sin(i / 9)));
const month = (() => { const d = new Date(midnight); d.setUTCDate(0); return d.toISOString().slice(0, 7); })();

const prior = `${Number(month.slice(0, 4)) - 1}${month.slice(4)}`;
const every = <T>(f: () => T) => ({ BR: f(), ...each(f) });
const DATA: Record<string, unknown> = {
  reservoirs: {
    dataTo: day(1), brazil: 61.4, regions: { N: { max: 15597, stored: 6472, pct: 41.5 }, NE: { max: 51616, stored: 29918, pct: 58 }, SE: { max: 200339, stored: 122850, pct: 61.3 }, S: { max: 19908, stored: 17277, pct: 86.8 } },
    years: { 2025: { BR: Array(365).fill(50), ...each(() => Array(365).fill(50)) }, 2026: { BR: Array(200).fill(61.4), ...each(() => Array(200).fill(60)) } },
    inflowTo: day(1), inflow: { BR: Array(200).fill(103), ...each((_, i) => Array(200).fill(80 + i * 20)) },
    listTo: day(1), list: [{ name: 'FURNAS', basin: 'GRANDE', region: 'SE', volume: 86.41, max: 32424 }, { name: 'SOBRADINHO', basin: 'SAO FRANCISCO', region: 'NE', volume: 53.03, max: 30410 }, { name: 'ARARAS', basin: 'X', region: 'S', volume: null, max: 1000 }],
  },
  exchanges: {
    start: localIso(midnight - 168 * 3600e3), dataTo: localIso(midnight - 3600e3),
    corridors: Object.fromEntries(['S>SE', 'SE>NE', 'N>SE', 'N>NE'].map((c, i) => [c, { actual: wave(168, 4000 + i * 900), scheduled: wave(168, 3800) }])),
    before: { 'S>SE': 100, 'SE>NE': 5000, 'N>SE': 0, 'N>NE': 0 },
    countries: { AR: { actual: wave(168, 1200), scheduled: wave(168, 1200) }, PY: { actual: Array(168).fill(null), scheduled: Array(168).fill(null) }, UY: { actual: Array(168).fill(0), scheduled: Array(168).fill(0) } },
  },
  pld: { start: localIso(midnight - 29 * 86400e3), dataTo: localIso(midnight + 23 * 3600e3), stepMin: 60, regions: each((_, i) => Array(720).fill(1257.31 + i)) },
  cmo: { start: localIso(midnight - 32 * 86400e3), dataTo: localIso(midnight - 2 * 86400e3 - 1800e3), stepMin: 30, regions: each(() => Array(1440).fill(90.5)) },
  curtailment: {
    dataTo: localIso(midnight - 1800e3),
    days: ['wind', 'solar'].flatMap(p => [`${month}-03`, `${month}-04`].map(d => ({ d, p, r: 'NE', gen: 300000, lost: { ENE: 90000, REL: 10000 } }))),
    months: ['wind', 'solar'].flatMap(p => [{ d: prior, p, r: 'NE', gen: 900000, lost: { ENE: 100000 } }, { d: month, p, r: 'NE', gen: 600000, lost: { ENE: 180000, REL: 20000 } }]),
    ranking: { month, groups: [{ name: 'Conj. Teste', state: 'BA', region: 'NE', p: 'wind', lost: 45000, gen: 90000 }] },
  },
  curtailment_hours: { rows: ['wind', 'solar'].flatMap(p => [prior, month].map(d => ({ d, p, r: 'NE', n: 2, lost: Array.from({ length: 24 }, (_, h) => (h >= 8 && h < 17 ? 9000 : 1200)) }))) },
  demand: {
    dataTo: day(1), months: [prior, month], mean: every(() => [80000, 100000]), ramps: every(() => [40000, 47500]),
    day: every(() => ({ load: Array(24).fill(90000), rest: Array.from({ length: 24 }, (_, h) => (h === 10 ? 41000 : h === 19 ? 88500 : 60000)) })),
  },
  hours: { start: localIso(midnight - 480 * 3600e3), dataTo: localIso(midnight - 3600e3 - 48 * 3600e3), regions: each(() => ({ sun: Array.from({ length: 432 }, (_, i) => (i % 24 === 12 ? 9000 : 0)), cut: Array.from({ length: 432 }, (_, i) => (i % 24 === 12 ? 500 : 0)) })) },
  range: { from: day(365), dataTo: day(1), areas: every(() => Object.fromEntries(['load', 'hydro', 'wind', 'solarAll', 'thermalAll'].map(k => [k, Array(24).fill([0, 10, 20, 30, 40, 50, 1000])]))), corridors: Object.fromEntries(['S-SE', 'SE-NE', 'N-SE', 'N-NE'].map(c => [c, Array(24).fill([-9000, -8000, -4000, 0, 4000, 8000, 9000])])) },
  plan: { days: { [day(0)]: every(() => ({ load: Array.from({ length: 48 }, (_, i) => (i === 38 ? 110200 : 95000)), hydro: Array(48).fill(50000), renewable: Array(48).fill(40000), thermal: Array(48).fill(8000) })) } },
  plants: { month: day(31).slice(0, 7), dataTo: day(0), linesLeftOut: 3, linesTotal: 90, itaipuPinned: 0.99, unplaced: { n: 24, mw: 6206 }, inService: { hydro: 109678, wind: 34717, solar: 22552, thermal: 33189, nuclear: 1990 },
    lines: [{ c: '500', a: [-54.6, -25.4], b: [-46, -23], n: 2 }, { c: 'dc', a: [-51.8, -3.1], b: [-46, -22], n: 1 }],
    plants: [{ id: 'h1', name: 'Itaipu', kind: 'hydro', region: 'SE', mw: 14000, at: [-54.6, -25.4], lost: 2044000, hours: 72 }, { id: 'w1', name: 'Araçás', kind: 'wind', region: 'NE', mw: 168, at: [-42.6, -14.1], lost: 9000 }, { id: 's1', name: 'Janaúba', kind: 'solar', region: 'SE', mw: 1000, at: [-43.3, -15.8], lost: null }, { id: 't1', name: 'Porto de Sergipe', kind: 'thermal', fuel: 'gas', region: 'NE', mw: 1593, at: [-37, -10.9], lost: null }] },
  stations: { dataTo: day(0), left: { transformers: 0, reactive: 0, lineEnds: 0 }, stations: [
    { id: 'PRIT', name: 'Foz do Iguacu', uf: 'PR', region: 'S', owner: 'DONA', at: [-54.6, -25.4], kv: [765, 500], tr: [[765, 500, 4, 6600]], rc: [['static', 1, 250, -250]], li: [['Ivaipora', 765, 330, 2500], [null, 500, 10, null]] },
    { id: 'BASO', name: 'Só 230', uf: 'BA', region: 'NE', owner: 'DONA', at: [-42, -10], kv: [230], li: [] }] },
  outages: { dataTo: localIso(midnight - 26 * 3600e3), from: '2007-01-01T13:25:00-02:00', least: 100, left: 0, years: [2009, 2023].map(y => ({ y, n: { BR: 400, N: 1, NE: 1, SE: 1, S: 1 }, mwh: { BR: 60000, N: 1, NE: 2000, SE: 1, S: 1 } })),
    events: [{ id: '5/2023', t: '2023-08-15T08:30:00-03:00', net: 'main', rows: [['BA', 'NE', 'COELBA', 2356, 197, 7725], ['MA', 'N', 'EQUATORIAL', 900, null, null]] }, { id: '9/2009', t: '2009-11-10T22:13:00-02:00', net: 'main', rows: [['SP', 'SE', 'ENEL', 14500, 220, 60000]] }] },
  status: { reservoirs: { dataTo: day(1), tried: new Date().toISOString(), ok: true } },
};

async function serve(page: Page, data = DATA) {
  await page.route('**/GetBalancoEnergetico/**', r => r.abort());
  await page.route('**/data/*.json', r => { const v = data[/(\w+)\.json/.exec(r.request().url())![1]!]; return v ? r.fulfill({ json: v }) : r.fulfill({ status: 404 }); });
}

const EXPECT = {
  pt: { reservoirs: '61,4%', exchanges: 'Programado', market: '1.257,31', curtailment: '400 GWh' },
  en: { reservoirs: '61.4%', exchanges: 'Scheduled', market: '1,257.31', curtailment: '400 GWh' },
  es: { reservoirs: '61,4%', exchanges: 'Programado', market: '1.257,31', curtailment: '400 GWh' },
} as const;

for (const lang of ['pt', 'en', 'es'] as const) {
  test(`${lang}: every tab, desktop and phone`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await serve(page);
    await page.goto(`/${lang}/`);
    // The header holds seven tabs: no width may push the page sideways.
    for (const width of [1440, 1280, 1100, 800]) { await page.setViewportSize({ width, height: 900 }); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${width}` }).toBe(width); }
    for (const [i, tab] of (['reservoirs', 'exchanges', 'market', 'curtailment'] as const).entries()) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.locator('.tabs button').nth(i + 1).click();
      await expect(page).toHaveURL(new RegExp(`tab=${tab}`));
      // Prices are read on the map, the rest in the panel.
      const text = await (tab === 'market' ? page.locator('.map') : page.locator('#panel')).innerText().catch(() => '');
      if (tab === 'market') await expect(page.locator('.labels')).toContainText(EXPECT[lang][tab]);
      else await expect(page.locator('#panel')).toContainText(EXPECT[lang][tab]);
      expect(text).not.toMatch(/undefined|NaN|\{\w+\}/);
      await page.setViewportSize({ width: 390, height: 844 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: tab }).toBe(390);
    }
    // Opened at phone width, the tab in use is in full view.
    for (const tab of ['curtailment', 'market']) {
      await page.goto(`/${lang}/?tab=${tab}`);
      await expect.poll(async () => { const b = await page.locator('.tabs [aria-current]').boundingBox(); return !!b && b.x >= -1 && b.x + b.width <= 391; }).toBe(true);
    }
    expect(errors).toEqual([]);
  });
}

test('curtailed share is over the same plants, and filters by source', async ({ page }) => {
  await serve(page);
  await page.goto('/en/?tab=curtailment');
  // Two days, two sources, 100 GWh each: 400 lost, 1,200 generated.
  await expect(page.locator('.figures')).toContainText('400 GWh');
  await expect(page.locator('.figures')).toContainText('25%');
  await page.getByRole('button', { name: 'Wind', exact: true }).click();
  await expect(page.locator('.figures')).toContainText('200 GWh');
  await expect(page.locator('#panel')).toContainText('not compensation owed');
});

test('evening ramp and what changed', async ({ page }) => {
  await serve(page);
  await page.route('**/GetBalancoEnergetico/**', async r => {
    await r.fulfill({ json: { ...JSON.parse(readFileSync('tests/support/sample/live_midday_raw.json', 'utf8')), Data: localIso(Date.now() - 60e3) }, headers: { 'access-control-allow-origin': '*' } });
  });
  const panel = page.locator('#panel');
  await page.goto('/en/');
  await expect(panel).toContainText(/rose from 41\.0\sGW at 10:00 to 88\.5\sGW at 19:00/);
  await expect(panel).toContainText('20% below a week earlier');
  await expect(panel).toContainText(/peak planned for today is 110\.2\sGW, at 19:00/);
  await expect(panel).toContainText(/demand was 12\.4\sGW above plan/);
  await expect(panel).toContainText('Outside the usual range for this hour: 5 of 9 figures');
  await page.goto('/en/?tab=market');
  await expect(panel).toContainText('Price and its cause');
  await page.goto('/en/?tab=reservoirs');
  await expect(panel).toContainText('It is 11.4 points above the same day in 2025');
  await page.goto('/en/?tab=curtailment');
  await expect(panel).toContainText(/Curtailed share in .*: 25%, against 10% in/);
  await expect(panel).toContainText('82% of the energy not generated');
  const map = page.getByRole('slider', { name: /At what hours/ });
  await map.focus();
  const before = await map.getAttribute('aria-valuetext');
  await page.keyboard.press('ArrowDown');
  await expect(map).not.toHaveAttribute('aria-valuetext', before!);
});

test('plants: a circle or a name opens the plant', async ({ page }) => {
  await serve(page);
  await page.goto('/en/?tab=plants');
  const panel = page.locator('#panel');
  await expect(panel).toContainText(/24 thermal plants, 6\.2\sGW/);
  await expect(panel).toContainText('3 of 90 circuits');
  const box = (await page.locator('.layer circle').first().boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(panel.locator('.card')).toContainText('Itaipu');
  await expect(panel.locator('.card')).toContainText('Data for 72 of the');
  await expect(panel.locator('h1')).toHaveText('Brazil');
  await panel.getByRole('button', { name: /Janaúba/ }).click();
  await expect(panel.locator('.card')).toContainText('no data', { ignoreCase: true });
  await panel.getByRole('button', { name: 'Unused energy' }).click();
  await expect(panel).toContainText(/2\.0\sTWh.*Itaipu: 100%/);
  await expect(panel).toContainText('not added together');
  await expect(page).toHaveURL(/show=lost&plant=s1/);
  await page.getByRole('link', { name: 'Español' }).click();
  await expect(panel.locator('.card')).toContainText('Janaúba');
  await expect(panel).toContainText('no se suman');
});

test('plants: lines are switched by voltage, and the address keeps the choice', async ({ page }) => {
  await serve(page);
  await page.goto('/en/?tab=plants');
  const wires = page.locator('.layer .wire:not(.gap)'), box = (name: string | RegExp) => page.getByRole('checkbox', { name });
  await expect(wires).toHaveCount(3);
  await expect(box('230 kV')).not.toBeChecked();
  await box('230 kV').check(); await expect(wires).toHaveCount(4);
  await box('Direct current').uncheck(); await box('All power plants').uncheck();
  await expect(page.locator('.layer [data-kv="dc"]')).toHaveCount(0); await expect(page.locator('.layer circle')).toHaveCount(0);
  await page.reload();
  await expect(wires).toHaveCount(3); await expect(page.locator('.layer [data-kv="500"]')).toHaveAttribute('d', /^M/); await expect(page.locator('.layer circle')).toHaveCount(0);
  // The list follows the switches: it comes back with a type.
  await expect(page.getByRole('button', { name: /Janaúba/ })).toHaveCount(0); await box(/^Solar/).check();
  await page.getByRole('button', { name: /Janaúba/ }).click(); await expect(page.locator('.layer circle.ring')).toHaveCount(1);
});

test('plants: each type has a switch, thermal ones by fuel', async ({ page }) => {
  await serve(page);
  await page.goto('/en/?tab=plants');
  const dots = page.locator('.layer circle'), box = (name: string | RegExp) => page.getByRole('checkbox', { name });
  await expect(dots).toHaveCount(4);
  await box(/^Natural gas/).uncheck(); await expect(dots).toHaveCount(3);
  await expect(page).toHaveURL(/types=hydro\.wind\.solar\./);
  await page.reload(); await expect(box(/^Natural gas/)).not.toBeChecked(); await expect(dots).toHaveCount(3);
  await box('All power plants').check(); await expect(dots).toHaveCount(4);
  // Links from 0.1.1 still work.
  await page.goto('/en/?tab=plants&circles=off'); await expect(box(/^Hydro/)).not.toBeChecked(); await expect(dots).toHaveCount(0);
});

test('plants: substations are off at first, open with a click or by name, and claim no live data', async ({ page }) => {
  await serve(page);
  await page.goto('/en/?tab=plants');
  const squares = page.locator('.layer .station'), card = page.locator('#panel .card');
  await expect(page.getByRole('checkbox', { name: '500' })).toBeVisible(); await expect(squares).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Show substations' }).check(); await expect(squares).toHaveCount(1);
  const b = (await squares.first().boundingBox())!; await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expect(card).toContainText('765 / 500 kV'); await expect(card).toContainText('6,600 MVA'); await expect(card).toContainText('-250 to 250 Mvar'); await expect(card).toContainText('ONS publishes no measurements per substation');
  await expect(page.locator('.layer .linked')).toHaveCount(1);
  await expect(page).toHaveURL(/station=PRIT/);
  // A plant at the same place opens from the card.
  await card.getByRole('button', { name: /Itaipu/ }).click(); await expect(card).toContainText('Hydro');
  // One whose voltage is switched off is still found, and then shown.
  await page.getByLabel('Find a substation').fill('so 230'); await page.getByRole('button', { name: /Só 230/ }).click();
  await expect(card).toContainText('None in the ONS lists'); await expect(squares).toHaveCount(2);
});

test('blackouts: states turn red for the event chosen, with its own date', async ({ page }) => {
  await serve(page);
  await page.goto('/en/?tab=outages');
  const map = page.locator('.map'), panel = page.locator('#panel'), red = page.locator('[data-out]');
  await expect(map).toContainText('10 Nov 2009, 22:13'); await expect(map).toContainText('Record of a past event');
  await expect(red).toHaveCount(1); await expect(panel).toContainText(/14\.5\sGW/);
  await panel.getByRole('button', { name: 'Next in list' }).click();
  await expect(map).toContainText('15 Aug 2023, 08:30'); await expect(red).toHaveCount(2); await expect(panel).toContainText('No data');
  await expect(page).toHaveURL(/event=5%2F2023/); await page.reload(); await expect(red).toHaveCount(2);
  await panel.getByRole('button', { name: /^2009:/ }).click(); await expect(map).toContainText('10 Nov 2009');
  await expect(panel).toContainText('not the substation or line that failed');
});

test('blackouts: a link never shows another event, and says when a region was spared', async ({ page }) => {
  await serve(page);
  const panel = page.locator('#panel'), red = page.locator('[data-out]');
  await page.goto('/en/?tab=outages&event=GONE-1'); await expect(panel).toContainText('no longer in the list'); await expect(red).toHaveCount(0);
  await page.goto('/en/?tab=outages&event=5/2023&region=S'); await expect(panel).toContainText('did not reach the region chosen'); await expect(red).toHaveCount(0);
  await page.goto('/en/?tab=outages&event=5/2023&region=NE'); await expect(red).toHaveCount(1); await expect(panel).toContainText(/2\.4\sGW/);
});

test('curtailment: no data is not zero, and the link keeps the source', async ({ page }) => {
  await serve(page);
  await page.goto('/en/?tab=curtailment&region=N&source=solar');
  const panel = page.locator('#panel');
  await expect(panel.getByRole('button', { name: /^Solar/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel).toContainText('No data'); await expect(panel).not.toContainText(/\b0%|\b0\sMWh/);
  await panel.getByRole('button', { name: 'Wind', exact: true }).click(); await expect(page).toHaveURL(/source=wind/);
});

test('two discarded readings in one half hour leave the page whole', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  const at = (min: number) => localIso(midnight - 26 * 3600e3 + min * 60e3);
  const region = { gen: { hydro: 1000, wind: 100, solarAll: 100, thermalAll: 100 }, total: 1300, load: 1300 };
  const readings = Array.from({ length: 24 }, (_, h) => ({ t: localIso(midnight - (30 - h) * 3600e3), kind: 'hourly', regions: { N: region, NE: region, SE: region, S: region }, exchange: null }));
  await serve(page, { ...DATA, archive: { readings, drops: [{ t: at(1), what: 'reading', why: 'x' }, { t: at(5), what: 'exchange', why: 'x' }] } } as never);
  await page.goto('/en/'); await expect(page.locator('.timeline .hole')).toHaveCount(1); await expect(page.locator('#panel')).toContainText('ONS has not yet given the exchanges');
  expect(errors).toEqual([]);
  await page.goto(`/en/?t=${new Date(midnight - 9.5 * 86400e3).toISOString()}`); await expect(page.locator('#panel')).toContainText('outside the last seven days');
});

test('plants: any plant is found by name', async ({ page }) => {
  await serve(page);
  await page.goto('/en/?tab=plants&types=none');
  await page.getByLabel('Find a power plant').fill('aracas'); await page.getByRole('button', { name: /Araçás/ }).first().click();
  await expect(page.locator('#panel .card')).toContainText('168'); await expect(page.locator('.layer circle.ring')).toHaveCount(1);
});

test('plants: the map zooms, moves, and does not take a drag for a click', async ({ page }) => {
  await serve(page);
  await page.goto('/en/?tab=plants');
  const itaipu = page.locator('.layer circle').first(), at = async () => (await itaipu.boundingBox())!;
  const before = await at();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(async () => (await at()).width).toBeGreaterThan(before.width * 1.2);
  const a = await at(), map = (await page.locator('.map').boundingBox())!, x = map.x + map.width / 2, y = map.y + map.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 60, y - 40, { steps: 4 }); await page.mouse.up();
  const b = await at();
  expect(Math.round(b.x - a.x)).toBe(60);
  await expect(page.locator('#panel h1')).toHaveText('Brazil');
  await page.mouse.wheel(0, -200);
  await page.getByRole('button', { name: 'Show all' }).click();
  await expect.poll(async () => Math.round((await at()).x)).toBe(Math.round(before.x));
  // A plain click still chooses the region.
  await page.mouse.click(x, y);
  await expect(page.locator('#panel h1')).not.toHaveText('Brazil');
});

test('a chart can be saved as a table and as a picture', async ({ page }) => {
  await serve(page);
  await page.goto('/pt/?tab=curtailment');
  const menu = page.locator('details', { hasText: 'Baixar' }).last();
  const pick = async (name: string) => { await menu.locator('summary').click(); const d = page.waitForEvent('download'); await menu.getByRole('button', { name }).click(); return d; };
  const csv = await pick('Tabela');
  expect(csv.suggestedFilename()).toMatch(/^atlas-sin-energia-nao-gerada-.*\.csv$/);
  const text = readFileSync(await csv.path(), 'utf8');
  expect(text).toContain('Período;');
  expect(text).toContain('ONS, GNRa (CC BY 4.0)');
  const png = readFileSync(await (await pick('Imagem')).path());
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect(png.length).toBeGreaterThan(5000);
});

test('reservoir list sorts, and terms explain themselves', async ({ page }) => {
  await serve(page);
  await page.goto('/en/?tab=reservoirs');
  const first = page.locator('tbody tr').first();
  await expect(first).toContainText('FURNAS');
  await page.getByRole('button', { name: 'Reservoir', exact: true }).click();
  await expect(first).toContainText('ARARAS');
  await expect(first).toContainText('No data');
  await page.locator('.term').first().click();
  await expect(page.locator('.help').first()).toBeVisible();
});

test('a stale spot price says so and gives way to the marginal cost', async ({ page }) => {
  const old = { ...(DATA.pld as object), start: localIso(midnight - 49 * 86400e3), dataTo: localIso(midnight - 19 * 86400e3 - 3600e3) };
  await serve(page, { ...DATA, pld: old });
  await page.goto('/en/?tab=market');
  await expect(page.locator('.gap').first()).toContainText('PLD available only to');
  await expect(page.locator('#panel h2').first()).toContainText('CMO');
  await expect(page.locator('.labels')).toContainText('CMO');
});

test('about dialog and dark theme', async ({ page }) => {
  await serve(page);
  await page.goto('/en/');
  await page.getByRole('button', { name: 'About', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('not affiliated with ONS, CCEE, ANEEL or EPE');
  await expect(page.getByRole('dialog').locator('dd').first()).toHaveText(JSON.parse(readFileSync('package.json', 'utf8')).version);
  const d = new Date(midnight - 86400e3 / 2);
  await expect(page.getByRole('row', { name: /^Reservoirs/ })).toContainText(d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'America/Sao_Paulo' }));
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Dark theme' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Light theme' })).toBeVisible();
});

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });
  test('a reload without network shows the page, the last reading and a notice', async ({ page, context }) => {
    const raw = JSON.parse(readFileSync('tests/support/sample/live_midday_raw.json', 'utf8'));
    await context.route('**/GetBalancoEnergetico/**', r => r.fulfill({ json: { ...raw, Data: localIso(Date.now() - 60e3) }, headers: { 'access-control-allow-origin': '*' } }));
    await page.goto('/en/');
    await expect(page.locator('.figures')).toContainText('107.4');
    await expect.poll(() => page.evaluate(async () => {
      const held = (await (await caches.open('site-1')).keys()).map(k => new URL(k.url).pathname);
      return ['/en/', '.js', '.css'].filter(x => !held.some(p => p.endsWith(x)));
    })).toEqual([]);
    await context.unrouteAll();
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('.figures')).toContainText('107.4');
    await expect(page.locator('.notice')).toContainText('No connection');
  });
});
