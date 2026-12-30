<script lang="ts">
  // One sentence per tab: what is different from before. Each comparison is within one source and says its dates.
  import { cutShare, cutsBy, levelChange, priceChange } from '../data/summary.ts';
  import { dateMs, fmtDay, fmtMonthYear, points, powerText, price, share } from '../lib/format.ts';
  import { t } from '../lib/i18n.ts';
  import { files } from '../lib/remote.svelte.ts';
  import { app, pldStale } from '../lib/state.svelte.ts';

  const upDown = (v: number, key: 'week' | 'year', values: Record<string, string> = {}) =>
    t(Math.abs(v) < 0.05 ? `change.${key}Same` : v > 0 ? `change.${key}Up` : `change.${key}Down`, { value: points(Math.abs(v)), ...values });

  const overview = () => {
    const f = files.demand.value, m = f?.mean[app.area];
    if (!f || !m || !m[1]) return '';
    const r = m[0] / m[1] - 1, date = fmtDay(dateMs(f.dataTo));
    return t(Math.abs(r) < 0.005 ? 'change.demandSame' : r > 0 ? 'change.demandUp' : 'change.demandDown', { date, mean: powerText(m[0]), value: share(Math.abs(r)) });
  };
  const reservoirs = () => {
    const f = files.reservoirs.value;
    const c = f && levelChange(Object.fromEntries(Object.entries(f.years).map(([y, a]) => [y, a[app.area]])));
    return c ? [c.week === null ? '' : upDown(c.week, 'week'), c.year === null ? '' : upDown(c.year, 'year', { year: c.before })].join(' ').trim() : '';
  };
  const exchanges = () => {
    const f = files.exchanges.value;
    if (!f?.before) return '';
    let best: { a: string; b: string; now: number; old: number } | null = null;
    for (const [id, c] of Object.entries(f.corridors)) {
      const [a, b] = id.split('>') as [string, string], old = f.before[id];
      if (old == null || (app.area !== 'BR' && a !== app.area && b !== app.area) || c.actual.some(v => v === null)) continue;
      const now = c.actual.reduce<number>((s, v) => s + v!, 0) / c.actual.length;
      if (!best || Math.abs(now - old) > Math.abs(best.now - best.old)) best = { a, b, now, old };
    }
    if (!best) return '';
    const flip = best.now < 0, [from, to] = flip ? [best.b, best.a] : [best.a, best.b], old = flip ? -best.old : best.old;
    return t(old < 0 ? 'change.flowTurned' : 'change.flow', { from: t(`region.${from as 'N'}`), to: t(`region.${to as 'N'}`), now: powerText(Math.abs(best.now)), old: powerText(Math.abs(old)) });
  };
  const market = () => {
    const pld = files.pld.value, cmo = files.cmo.value, r = app.area === 'BR' ? 'SE' : app.area;
    const p = pld && !pldStale(pld, app.now) ? pld : cmo, c = p && priceChange(p, r);
    return p && c ? t('change.price', { what: p === pld ? 'PLD' : 'CMO', region: t(`region.${r}`), date: fmtDay(Date.parse(p.dataTo)), now: price(c.day), old: price(c.week) }) : '';
  };
  const curtailment = () => {
    const f = files.curtailment.value;
    if (!f?.months) return '';
    const m = f.ranking.month, b = `${Number(m.slice(0, 4)) - 1}${m.slice(4)}`;
    // Both months must hold the same kinds of plant.
    const kinds = (d: string) => new Set(f.months.filter(x => x.d === d && (app.plant === 'all' || x.p === app.plant)).map(x => x.p)).size;
    if (!m || kinds(m) !== kinds(b)) return '';
    const by = cutsBy(f.months, 7, app.area, app.plant), now = by.find(x => x.d === m), old = by.find(x => x.d === b);
    const x = now && cutShare(now.cut), y = old && cutShare(old.cut);
    return x == null || y == null ? '' : t('change.cut', { month: fmtMonthYear(dateMs(m)), now: share(x), old: share(y), before: fmtMonthYear(dateMs(b)) });
  };
  const line = $derived({ overview, reservoirs, exchanges, market, curtailment, plants: () => '', outages: () => '' }[app.tab]());
</script>

{#if line}<p class="change">{line}</p>{/if}

<style>
  .change { margin: 10px 0 4px; padding-left: 10px; border-left: 3px solid var(--ink-3); }
</style>
