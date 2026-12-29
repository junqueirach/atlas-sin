import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const fixture = (f: string) => JSON.parse(readFileSync(`tests/support/sample/${f}`, 'utf8'));
const iso = (ms: number) => new Date(ms - 3 * 3600e3).toISOString().slice(0, 19) + '-03:00';
const LIVE = '**/GetBalancoEnergetico/**';
const serve = (page: Page, file: string, ageMin: number) =>
  page.route(LIVE, r => r.fulfill({ json: { ...fixture(file), Data: iso(Date.now() - ageMin * 60e3) }, headers: { 'access-control-allow-origin': '*' } }));

// The tests bring their own data: what the jobs last wrote must not matter.
test.beforeEach(({ page }) => page.route('**/data/*.json', r => r.fulfill({ status: 404 })));

const LANGS = [
  { path: 'pt', demand: 'Carga', value: '107,4', from: 'Nordeste para Norte', export: /Brasil exporta\s2,2/, delayed: 'Dados atrasados' },
  { path: 'en', demand: 'Demand', value: '107.4', from: 'Northeast to North', export: /Brazil exports\s2\.2/, delayed: 'Data delayed' },
  { path: 'es', demand: 'Demanda', value: '107,4', from: 'Nordeste a Norte', export: /Brasil exporta\s2,2/, delayed: 'Datos con retraso' },
];

for (const l of LANGS) {
  test(`${l.path}: midday reading, at both widths`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await serve(page, 'live_midday_raw.json', 2);
    await page.goto(`/${l.path}/`);
    const panel = page.locator('#panel');
    await expect(panel).toContainText(l.demand);
    await expect(panel.locator('.figures')).toContainText(l.value);
    await expect(panel).toContainText(l.from);
    await expect(panel).toContainText(l.export);
    await expect(page.locator('[data-country=ARG]')).toHaveText(l.export);
    await expect(page.locator('[data-country=PRY]')).toBeVisible();
    await expect(page.locator('.notice p')).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth])).toEqual([390, 390]);
    expect(errors).toEqual([]);
  });
}

test('an old reading is called delayed', async ({ page }) => {
  await serve(page, 'live_midday_raw.json', 40);
  await page.goto('/en/');
  await expect(page.locator('.notice')).toContainText('Data delayed');
});

test('glitch: exchanges are withheld, generation stays', async ({ page }) => {
  await serve(page, 'live_glitch_raw.json', 1);
  await page.goto('/en/');
  await expect(page.locator('.figures')).toContainText('109.4');
  await expect(page.locator('#panel')).toContainText('Exchanges discarded');
  await expect(page.locator('[data-flow]')).toHaveCount(0);
  // Every false exchange value of that reading, as it would be displayed.
  await expect(page.locator('body')).not.toContainText(/113\.9|111\.7|109\.5|109\.0|106\.[78]/);
});

test('source down: says so, shows no sample data; then keeps the last reading', async ({ page }) => {
  await page.route(LIVE, r => r.abort());
  await page.goto('/en/');
  await expect(page.locator('#panel')).toContainText('No data');
  await expect(page.locator('.figures')).toHaveCount(0);
  await page.unroute(LIVE);
  await serve(page, 'live_midday_raw.json', 1);
  await page.reload();
  await expect(page.locator('.figures')).toContainText('107.4');
  await page.unroute(LIVE);
  await page.route(LIVE, r => r.abort());
  await page.reload();
  await expect(page.locator('.figures')).toContainText('107.4');
  await expect(page.locator('.notice')).toContainText('did not respond');
});

test('keyboard, shared view and language switch', async ({ page }) => {
  await serve(page, 'live_midday_raw.json', 1);
  await page.goto('/en/');
  await page.locator('.region').nth(1).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('h1')).toHaveText('Northeast');
  await expect(page).toHaveURL(/region=NE/);
  await page.getByRole('link', { name: 'Español' }).click();
  await expect(page).toHaveURL(/\/es\/\?region=NE/);
  await expect(page.locator('h1')).toHaveText('Nordeste');
  await page.getByRole('slider').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page).toHaveURL(/t=/);
});

test('reduced motion: arrows stand still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await serve(page, 'live_midday_raw.json', 1);
  await page.goto('/en/');
  await expect(page.locator('[data-flow]').first()).toBeAttached();
  const shot = () => page.locator('canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL());
  await page.waitForTimeout(300);
  const a = await shot();
  await page.waitForTimeout(500);
  expect(await shot()).toBe(a);
});
