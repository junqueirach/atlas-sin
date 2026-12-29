<script lang="ts">
  // Demand less wind and solar: what the other plants have to follow through the day.
  import { rampOf } from '../data/summary.ts';
  import { dateMs, fmtDay, fmtMonthYear, powerText, short } from '../lib/format.ts';
  import { t } from '../lib/i18n.ts';
  import { files } from '../lib/remote.svelte.ts';
  import { app } from '../lib/state.svelte.ts';
  import Lines from './Lines.svelte';
  import Term from './Term.svelte';

  const f = $derived(files.demand.value);
  const day = $derived(f?.day[app.area]);
  const rise = $derived(day && rampOf(day.rest));
  const gw = (s: (number | null)[]) => s.map(v => (v === null ? null : v / 1000));
  const fmt = (v: number) => `${short(v)}\u00a0GW`;
  const src = $derived(`ONS (CC BY 4.0), ${f?.dataTo}`);
  const hour = (h: number) => `${String(h).padStart(2, '0')}:00`;
</script>

{#if f && day && rise}
  <h2><Term label={t('ramp.title')} help={t('ramp.help')} /></h2>
  <p class="lead">{t(rise.rise > 0 ? 'ramp.lead' : 'ramp.none', { date: fmtDay(dateMs(f.dataTo)), low: powerText(day.rest[rise.from]!), from: hour(rise.from), high: powerText(day.rest[rise.to]!), to: hour(rise.to) })}</p>
  <Lines label={t('chart.read', { label: t('ramp.title') })} {fmt} height={130} resting={rise.to}
    lines={[{ label: t('ramp.demand'), values: gw(day.load), dash: '4 3', width: 1.4 }, { label: t('ramp.rest'), values: gw(day.rest), width: 2.6 }]}
    when={hour} ticks={[0, 6, 12, 18].map(i => ({ i, label: hour(i) }))} save={{ title: `${t('ramp.title')}, ${t(`region.${app.area}`)}`, source: src, unit: 'GW', stamp: i => `${f.dataTo}T${hour(i)}:00-03:00` }} />
  {#if day.rest.some(v => v < 0)}<p class="under">{t('ramp.below')}</p>{/if}
  <h3>{t('ramp.monthly')}</h3>
  <Lines label={t('chart.read', { label: t('ramp.monthly') })} {fmt} height={84} fill
    lines={[{ label: t('ramp.monthly'), values: gw(f.ramps[app.area]) }]}
    when={i => fmtMonthYear(dateMs(f.months[i]!))} ticks={f.months.flatMap((m, i) => (/-(01|07)$/.test(m) ? [{ i, label: m.endsWith('01') ? m.slice(0, 4) : t('ramp.july') }] : []))} save={{ title: `${t('ramp.monthly')}, ${t(`region.${app.area}`)}`, source: src, unit: 'GW', stamp: i => f.months[i]! }} />
  <p class="under">{t('ramp.source', { date: fmtDay(dateMs(f.dataTo)) })}</p>
{/if}

<style>
  .lead { margin: 0 0 4px; }
</style>
