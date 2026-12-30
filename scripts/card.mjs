// Draws the pictures shown when a link is shared (public/card-*.png), from the plant map: npm run card.
// Carries no live figure, because the networks keep a copy for weeks.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { geoAzimuthalEqualArea, geoPath } from 'd3-geo';
import { chromium } from '@playwright/test';
import { site } from '../src/site.config.ts';

const at = p => new URL(`../${p}`, import.meta.url);
const json = p => JSON.parse(readFileSync(at(p), 'utf8'));
const land = json('src/geo/subsystems.json'), states = json('src/geo/states.json'), near = json('src/geo/neighbours.json'), { plants, lines, dataTo } = json('public/data/plants.json');
const font = readFileSync(at('node_modules/@fontsource-variable/source-sans-3/files/source-sans-3-latin-wght-normal.woff2')).toString('base64');
const COLOR = { hydro: '#2f6dc0', wind: '#0f8a74', solar: '#b07800', thermal: '#a3322b', nuclear: '#8a5fc7' };
const projection = geoAzimuthalEqualArea().rotate([54, 14]).fitExtent([[590, 28], [1172, 602]], land), path = geoPath(projection);
const xy = p => projection(p).map(v => v.toFixed(1));
const shapes = c => (c.features ?? [c]).map(f => `<path d="${path(f)}"/>`).join('');
const map = `<g fill="#e4e5dd">${shapes(near)}</g><g fill="#f4efe1" stroke="#6b757b" stroke-width="1.2">${shapes(land)}</g><g fill="none" stroke="#b9b7a8" stroke-width=".7">${shapes(states)}</g>
  <g stroke="#6b757b" fill="none">${lines.map(l => { const [a, b] = [xy(l.a), xy(l.b)]; return `<path d="M${a}L${b}" stroke-width="${l.c === 'dc' || l.c === '765' ? 2 : l.c === '500' ? 1.2 : 0.5}" ${l.c === 'dc' ? 'stroke-dasharray="6 4"' : ''} opacity=".7"/>`; }).join('')}</g>
  <g fill-opacity=".78" stroke="#fffdf6" stroke-width=".7">${[...plants].sort((a, b) => b.mw - a.mw).map(p => { const [x, y] = xy(p.at); return `<circle cx="${x}" cy="${y}" r="${(0.19 * Math.sqrt(p.mw)).toFixed(1)}" fill="${COLOR[p.kind]}"/>`; }).join('')}</g>`;

const browser = await chromium.launch();
for (const [lang, locale] of [['pt', 'pt-BR'], ['en', 'en-GB'], ['es', 'es-AR']]) {
  const text = json(`src/i18n/${lang}.json`);
  const date = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(dataTo));
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(`<style>@font-face{font-family:S;src:url(data:font/woff2;base64,${font});font-weight:200 900}
    *{margin:0;box-sizing:border-box}body{width:1200px;height:630px;background:#dde6ec;font-family:S;color:#22303a;position:relative;overflow:hidden}
    svg{position:absolute;inset:0}div{position:absolute;left:64px;top:0;bottom:0;width:480px;display:flex;flex-direction:column;justify-content:center;gap:22px}
    h1{font-size:88px;line-height:1;font-weight:700}p{font-size:36px;line-height:1.25;text-wrap:balance}small{position:absolute;left:0;bottom:40px;font-size:19px;text-wrap:balance;color:#3d4c57}</style>
    <svg width="1200" height="630">${map}<rect width="1200" height="630" fill="url(#g)"/><linearGradient id="g"><stop offset=".38" stop-color="#dde6ec"/><stop offset=".52" stop-color="#dde6ec" stop-opacity="0"/></linearGradient></svg>
    <div><h1>${site.name}</h1><p>${text['site.tagline']}</p><small>${text['card.note'].replace('{date}', date)}</small></div>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: fileURLToPath(at(`public/card-${lang}.png`)) });
  await page.close();
}
await browser.close();
