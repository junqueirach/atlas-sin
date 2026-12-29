<script lang="ts">
  // The average day, in charts that share the same hours: sun, energy lost, prices.
  import { causes, LOW_COST } from '../data/summary.ts';
  import { fmtDay, price, share, short } from '../lib/format.ts';
  import { t } from '../lib/i18n.ts';
  import { files } from '../lib/remote.svelte.ts';
  import { app } from '../lib/state.svelte.ts';
  import Lines from './Lines.svelte';

  const f = $derived(files.cause.value);
  const c = $derived(f && files.cmo.value && causes(f, files.cmo.value, files.pld.value, app.area));
  const hour = (h: number) => `${String(h).padStart(2, '0')}:00`;
  const ticks = [0, 6, 12, 18].map(i => ({ i, label: hour(i) }));
  const gw = (v: number[]) => v.map(x => x / 1000);
  const fmt = (v: number) => `${short(v)}\u00a0GW`;
  const ref = $derived(t(`region.${app.area === 'BR' ? 'SE' : app.area}`));
  const save = $derived(f ? { source: `ONS${c?.pld ? ', CCEE' : ''} (CC BY 4.0), ${f.start.slice(0, 10)} – ${f.dataTo.slice(0, 10)}`, stamp: hour } : null);
</script>

{#if f && c && save}
  <h2>{t('cause.title')}</h2>
  {#if c.lowCut !== null}<p class="lead">{t(app.area === 'BR' ? 'cause.leadAll' : 'cause.lead', { cut: share(c.lowCut), hours: share(c.lowHours), limit: price(LOW_COST) })}</p>{/if}
  <p class="time">{t('cause.window', { days: String(c.days), from: fmtDay(Date.parse(f.start)), to: fmtDay(Date.parse(f.dataTo)) })}</p>
  <h3>{t('cause.sun')}</h3>
  <Lines label={t('chart.read', { label: t('cause.sun') })} {fmt} {ticks} height={70} fill resting={12} when={hour} lines={[{ label: t('cause.sun'), values: gw(c.sun), color: 'var(--solar)' }]} save={{ ...save, unit: 'GW', title: `${t('cause.sun')}, ${t(`region.${app.area}`)}` }} />
  <h3>{t('curt.notGenerated')}</h3>
  <Lines label={t('chart.read', { label: t('curt.notGenerated') })} {fmt} {ticks} height={70} fill resting={12} when={hour} lines={[{ label: t('curt.notGenerated'), values: gw(c.cut), color: 'var(--cut)' }]} save={{ ...save, unit: 'GW', title: `${t('curt.notGenerated')}, ${t(`region.${app.area}`)}` }} />
  <h3>{t('cause.prices', { region: ref })}</h3>
  <Lines label={t('chart.read', { label: t('cause.prices', { region: ref }) })} fmt={short} exact={price} {ticks} height={90} resting={12} when={hour}
    lines={[...(c.pld ? [{ label: 'PLD', values: c.pld, width: 2.6 }] : []), { label: 'CMO', values: c.cmo, dash: '4 3', width: 1.5 }]} save={{ ...save, unit: 'R$/MWh', title: t('cause.prices', { region: ref }) }} />
  <p class="under">{t('cause.note')} {t('about.attribution', { source: `ONS${c.pld ? ', CCEE' : ''} (CC BY 4.0)` })}</p>
{/if}

<style>
  .lead { margin: 0; }
</style>
