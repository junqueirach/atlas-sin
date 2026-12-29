<script lang="ts">
  import { localIso } from '../data/bulk.ts';
  import { COUNTRIES } from '../data/types.ts';
  import { corridorFlows } from '../data/view.ts';
  import { MIN_FLOW } from '../lib/flows.ts';
  import { dayTicks, fmtDayTime, powerText, short } from '../lib/format.ts';
  import { t } from '../lib/i18n.ts';
  import { files } from '../lib/remote.svelte.ts';
  import { app } from '../lib/state.svelte.ts';
  import Change from './Change.svelte';
  import Lines from './Lines.svelte';
  import NoFile from './NoFile.svelte';

  const IDS = [['S', 'SE'], ['SE', 'NE'], ['N', 'SE'], ['N', 'NE']] as const;
  const f = $derived(files.exchanges.value);
  const start = $derived(f ? Date.parse(f.start) : 0);
  const near = (a: string, b: string) => app.area === 'BR' || a === app.area || b === app.area;
  const flows = $derived(app.shown && corridorFlows(app.shown)?.filter(x => near(x.from, x.to)));
  const gw = (s: (number | null)[]) => s.map(v => (v === null ? null : v / 1000));
  const range = $derived.by((): [number, number] => {
    if (!f) return [0, 1];
    const all = Object.values(f.corridors).flatMap(c => [...c.actual, ...c.scheduled]).filter(v => v !== null).map(v => v! / 1000);
    return [Math.min(0, ...all), Math.max(0, ...all)];
  });
  const save = (title: string) => ({ title, source: `ONS (CC BY 4.0), ${f?.dataTo.slice(0, 10)}`, unit: 'GW', stamp: (i: number) => localIso(start + i * 3600e3) });
  const fmt = (v: number) => `${short(v)}\u00a0GW`;
</script>

<h2>{app.cursor === null ? t('exch.now') : t('exch.selected')}</h2>
{#if app.shown}
  <p class="time">{t(app.shown.kind === 'hourly' ? 'status.hourlyAt' : 'status.updated', { time: fmtDayTime(app.shownTime) })}</p>
  {#if flows}
    <ul class="rows">
      {#each flows as x (x.id)}<li><span>{t('flow.fromTo', { from: t(`region.${x.from}`), to: t(`region.${x.to}`) })}</span><span class="mw">{powerText(x.mw)}</span></li>{/each}
      {#if app.area === 'BR' || app.area === 'S'}
        {#each COUNTRIES as c (c)}
          {const mw = $derived(app.shown.exchange!.countries[c])}
          <li><span>{t(`country.${c}`)}</span><span class="mw">{mw === null ? t('status.noData') : Math.abs(mw) < MIN_FLOW ? t('flow.none') : t(mw > 0 ? 'flow.brExports' : 'flow.brImports', { value: powerText(Math.abs(mw)) })}</span></li>
        {/each}
      {/if}
    </ul>
  {:else}<p class="gap">{t('status.noData')}. {t('status.flowsDropped')}</p>{/if}
{:else}<p class="gap">{t('status.noData')}. {t(app.partialDay ? 'status.dayIncomplete' : app.discarded ? 'status.discarded' : 'status.noReading')}</p>{/if}

{#if f}
  <h2>{t('exch.week')}</h2>
  <p class="time">{t('status.dataTo', { date: fmtDayTime(Date.parse(f.dataTo)) })} · {t('exch.average')}</p>
  <Change />
  {#each IDS as [a, b] (a + b)}
    {#if near(a, b)}
      {const c = $derived(f.corridors[`${a}>${b}`]!)}
      <h3>{t(`region.${a}`)} – {t(`region.${b}`)}</h3>
      <Lines label={t('chart.read', { label: `${t(`region.${a}`)} – ${t(`region.${b}`)}` })} domain={range} {fmt} height={96}
        lines={[{ label: t('flow.actual'), values: gw(c.actual) }, { label: t('flow.scheduled'), values: gw(c.scheduled), dash: '4 3', width: 1.3 }]}
        when={i => fmtDayTime(start + i * 3600e3)} ticks={dayTicks(start, 168, 60)} save={save(`${t(`region.${a}`)} – ${t(`region.${b}`)}`)} />
      <p class="under">{t('exch.signs', { a: t(`region.${a}`), b: t(`region.${b}`) })}</p>
    {/if}
  {/each}
  {#if app.area === 'BR' || app.area === 'S'}
    <h2>{t('flow.international')}</h2>
    {#each COUNTRIES as c (c)}
      {const s = $derived(f.countries[c]!)}
      <h3>{t(`country.${c}`)}</h3>
      {#if s.actual.every(v => v === null)}<p class="time">{t('status.noData')}</p>
      {:else if s.actual.every(v => Math.abs(v ?? 0) < 1)}<p class="time">{t('flow.none')}</p>
      {:else}
        <Lines label={t('chart.read', { label: t(`country.${c}`) })} {fmt} height={80} lines={[{ label: t('flow.actual'), values: gw(s.actual) }, { label: t('flow.scheduled'), values: gw(s.scheduled), dash: '4 3', width: 1.3 }]}
          when={i => fmtDayTime(start + i * 3600e3)} ticks={dayTicks(start, 168, 60)} save={save(t(`country.${c}`))} />
        <p class="under">{t('exch.signsAbroad')}</p>
      {/if}
    {/each}
  {/if}
{:else}<NoFile file={files.exchanges} />{/if}
<div class="notes"><p>{t('flow.countriesNote')} {t('flow.itaipuNote')}</p><p>{t('about.attribution', { source: 'ONS (CC BY 4.0)' })}</p></div>
