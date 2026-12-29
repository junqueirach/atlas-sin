<script lang="ts">
  import { localIso, MAIN_RESERVOIR_MWMONTH } from '../data/bulk.ts';
  import { lastOf } from '../data/summary.ts';
  import { REGIONS } from '../data/types.ts';
  import { dateMs, fmtDay, fmtDayShort, fmtMonth, percent, share, whole } from '../lib/format.ts';
  import { locale, t } from '../lib/i18n.ts';
  import { files } from '../lib/remote.svelte.ts';
  import { app } from '../lib/state.svelte.ts';
  import Change from './Change.svelte';
  import Lines from './Lines.svelte';
  import NoFile from './NoFile.svelte';
  import Term from './Term.svelte';

  const f = $derived(files.reservoirs.value);
  const total = $derived(f ? REGIONS.reduce((s, r) => s + f.regions[r].max, 0) : 1);
  const pct = $derived(f && (app.area === 'BR' ? f.brazil : f.regions[app.area].pct));
  const areas = $derived(app.area === 'BR' ? (['BR', ...REGIONS] as const) : [app.area]);
  const inflowTop = $derived(f ? Math.max(130, ...areas.map(a => lastOf(f.inflow[a]) ?? 0)) : 130);
  const dayMs = (year: string, i: number) => dateMs(`${year}-01-01`) + i * 86400e3;
  const months = Array.from({ length: 12 }, (_, m) => m).filter(m => m % 2 === 0).map(m => ({ i: Math.round(m * 30.44), label: fmtMonth(Date.UTC(2025, m, 10)) }));
  const years = $derived(f ? Object.keys(f.years).sort().reverse() : []);
  const lines = $derived(f ? years.map((y, k) => ({
    label: y, values: f.years[y]![app.area], color: k === 0 ? 'var(--hydro)' : 'var(--ink-2)', width: k === 0 ? 3 : 1.3, faint: k === 0 ? 1 : Math.max(0.35, 1 - k * 0.14), dash: k === 0 ? undefined : ['', '6 2', '3 2', '1.500 2', '8 2 2 2'][k - 1],
  })).reverse() : []);

  const src = $derived(`ONS (CC BY 4.0), ${f?.dataTo}`);
  const isoDay = (i: number) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(5, 10);
  let key = $state<'name' | 'basin' | 'volume' | 'max'>('max');
  let up = $state(false);
  const sort = (k: typeof key) => { if (key === k) up = !up; else { key = k; up = k === 'name' || k === 'basin'; } };
  const rows = $derived.by(() => {
    const list = (f?.list ?? []).filter(r => app.area === 'BR' || r.region === app.area);
    const cmp = (a: (typeof list)[number], b: (typeof list)[number]) => { const x = a[key], y = b[key]; return typeof x === 'string' ? x.localeCompare(y as string, locale) : (x ?? -1) - ((y as number | null) ?? -1); };
    return list.sort((a, b) => (up ? cmp(a, b) : cmp(b, a)) || b.max - a.max);
  });
  const columns = [['name', 'res.name'], ['basin', 'res.basin'], ['volume', 'res.volume'], ['max', 'res.max']] as const;
</script>

{#if f}
  <p class="time">{t('status.dataTo', { date: fmtDay(dateMs(f.dataTo)) })}</p>
  <p class="hero">{percent(pct!)}</p>
  <p class="herolabel"><Term label={t('res.stored')} help={t('res.storedHelp')} /></p>
  <p class="time">{app.area === 'BR' ? t('res.weighted') : t('res.capacityShare', { value: share(f.regions[app.area].max / total) })}</p>
  <Change />

  {#if app.area === 'BR'}
    <h2>{t('res.byRegion')}</h2>
    <ul class="meters">
      {#each REGIONS as r (r)}
        <li><span>{t(`region.${r}`)} <em>{t('res.capacityShare', { value: share(f.regions[r].max / total) })}</em></span><span class="mw">{percent(f.regions[r].pct)}</span>
          <span class="track"><span class="bar hydro" style:width={`${Math.min(100, f.regions[r].pct)}%`}></span></span></li>
      {/each}
    </ul>
  {/if}

  <h2>{t('res.yearChart')}</h2>
  <Lines label={t('chart.read', { label: t('res.yearChart') })} {lines} when={i => fmtDayShort(dayMs(years[0]!, i))} ticks={months} fmt={v => percent(v, 0)} resting={f.years[years[0]!]![app.area].length - 1} domain={[0, 100]} height={150} save={{ title: `${t('res.stored')}, ${t(`region.${app.area}`)}`, source: src, unit: '%', stamp: isoDay }} />

  <h2><Term label={t('res.inflow')} help={t('res.inflowHelp')} /></h2>
  <p class="time">{t('res.inflowDay', { date: fmtDay(dateMs(f.inflowTo)) })}</p>
  <ul class="meters">
    {#each areas as a (a)}
      {const v = $derived(lastOf(f.inflow[a]))}
      <li><span>{t(`region.${a}`)}</span><span class="mw">{v === null ? t('status.noData') : percent(v, 0)}</span>
        <span class="track mlt" style:--mark={`${(100 / inflowTop) * 100}%`}><span class="bar hydro" style:width={`${((v ?? 0) / inflowTop) * 100}%`}></span></span></li>
    {/each}
  </ul>
  <Lines label={t('chart.read', { label: t('res.inflow') })} lines={[{ label: t('res.inflow'), values: f.inflow[app.area], color: 'var(--hydro)', width: 1.6 }]} when={i => fmtDayShort(dayMs(f.inflowTo.slice(0, 4), i))} ticks={months} fmt={v => percent(v, 0)} reference={{ v: 100, label: t('res.average') }} save={{ title: `${t('res.inflow')}, ${t(`region.${app.area}`)}`, source: src, unit: '%', stamp: i => localIso(dayMs(f.inflowTo.slice(0, 4), i)).slice(0, 10) }} />

  <h2>{t('res.list')}</h2>
  <table>
    <thead><tr>{#each columns as [k, name] (k)}<th class={k === 'volume' || k === 'max' ? 'num' : ''} aria-sort={key === k ? (up ? 'ascending' : 'descending') : 'none'}><button onclick={() => sort(k)}>{t(name)}{#if key === k}<span aria-hidden="true">{up ? ' ▲' : ' ▼'}</span>{/if}</button></th>{/each}</tr></thead>
    <tbody>{#each rows as r (r.name)}<tr><td>{r.name}</td><td>{r.basin}</td><td class="num">{r.volume === null ? t('status.noData') : percent(r.volume, 0)}</td><td class="num">{whole(r.max)}</td></tr>{/each}</tbody>
  </table>
  <p class="time">{t('res.listNote', { value: whole(MAIN_RESERVOIR_MWMONTH), date: fmtDay(dateMs(f.listTo)) })} {t('res.max')}: {t('res.unitMax')}.</p>
  <div class="notes"><p>{t('res.capacityNote')}</p><p>{t('about.attribution', { source: 'ONS (CC BY 4.0)' })}</p></div>
{:else}<NoFile file={files.reservoirs} />{/if}

<style>
  .mlt { position: relative; overflow: visible; }
  .mlt::after { content: ''; position: absolute; left: var(--mark); top: -3px; bottom: -3px; width: 2px; background: var(--ink); }
  table { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 14px; }
  th:nth-child(1) { width: 31%; } th:nth-child(2) { width: 27%; } th:nth-child(3) { width: 18%; }
  th { text-align: left; padding: 0; border-bottom: 1px solid var(--ink-3); vertical-align: bottom; }
  th button { border: 0; background: none; padding: 6px 4px 6px 0; font-weight: 600; font-size: 13px; text-align: inherit; width: 100%; overflow-wrap: anywhere; }
  .num, .num button { text-align: right; }
  td { padding: 4px 6px 4px 0; border-bottom: 1px solid var(--track); overflow-wrap: anywhere; }
  td.num { padding-right: 0; }
</style>
