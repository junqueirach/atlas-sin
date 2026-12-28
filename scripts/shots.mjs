// Screenshots of the running dev server: node scripts/shots.mjs <folder> [path-and-query ...]
import { chromium } from '@playwright/test';
const [out, ...paths] = process.argv.slice(2);
const list = paths.length ? paths : ['pt/', 'en/', 'es/'];
const browser = await chromium.launch();
await Promise.all(list.flatMap(p => [[1440, 900], [390, 844]].map(async ([width, height]) => {
  const page = await browser.newPage({ viewport: { width, height } });
  const bad = [];
  page.on('pageerror', e => bad.push(e.message));
  page.on('console', m => m.type() === 'error' && !/ERR_|Failed to load/.test(m.text()) && bad.push(m.text()));
  if (p.endsWith('#dark')) await page.addInitScript(() => localStorage.setItem('theme', 'dark'));
  await page.goto(`http://localhost:5173/${p}`);
  await page.locator('.panel h2, .gap').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(1600);
  const name = `${p.replace(/\W+/g, '_')}${width}`;
  await page.screenshot({ path: `${out}/${name}.png` });
  if (width === 390) await page.screenshot({ path: `${out}/${name}_full.png`, fullPage: true });
  const seen = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('[data-label]')].map(e => ({ id: e.dataset.label, b: e.getBoundingClientRect() }));
    const hits = [];
    for (const e of document.querySelectorAll('[data-flow]')) {
      const o = e.ownerSVGElement.getBoundingClientRect(), n = e.getTotalLength(), w = +e.getAttribute('stroke-width') / 2;
      for (let i = 0; i <= 40; i++) { const q = e.getPointAtLength((n * i) / 40); for (const { id, b } of boxes) if (q.x + o.x > b.left - w && q.x + o.x < b.right + w && q.y + o.y > b.top - w && q.y + o.y < b.bottom + w) hits.push(`${e.dataset.flow} on ${id}`); }
    }
    const m = document.querySelector('.map').getBoundingClientRect();
    const cut = [...document.querySelectorAll('.labels text, .deal')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.left < m.left - 1 || b.right > m.right + 1 || b.bottom > m.bottom + 1); }).map(e => e.textContent);
    const small = [...document.querySelectorAll('body *')].filter(e => e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length;
    return { inner: innerWidth, scroll: document.documentElement.scrollWidth, hits: [...new Set(hits)], cut, under12px: small, topOverflow: [...document.querySelectorAll('.top, .tabs, .timeline, .panel')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.className) };
  });
  console.log(name, JSON.stringify(seen), bad.length ? `ERRORS ${bad.join(' | ')}` : 'no errors');
  await page.close();
})));
await browser.close();
