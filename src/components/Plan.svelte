<script lang="ts">
  // The ONS plan for today, with the demand read so far drawn over it.
  import { localIso } from '../data/bulk.ts';
  import { viewOf } from '../data/view.ts';
  import { dateMs, fmtDay, powerText, short } from '../lib/format.ts';
  import { t } from '../lib/i18n.ts';
  import { files } from '../lib/remote.svelte.ts';
  import { app } from '../lib/state.svelte.ts';
  import Lines from './Lines.svelte';
  import Term from './Term.svelte';

  const today = $derived(localIso(app.now).slice(0, 10));
  const plan = $derived(files.plan.value?.days[today]?.[app.area]);
  const clock = (i: number) => `${String(i >> 1).padStart(2, '0')}:${i % 2 ? '30' : '00'}`;
  const actual = $derived.by(() => {
    const out: (number | null)[] = Array(48).fill(null);
    for (const r of app.readings) if (r.kind === 'live' && r.t.startsWith(today)) out[Number(r.t.slice(11, 13)) * 2 + (Number(r.t.slice(14, 16)) >= 30 ? 1 : 0)] = viewOf(r, app.area).load;
    return out;
  });
  const at = $derived(actual.findLastIndex(v => v !== null));
  const peak = $derived(plan ? plan.load.indexOf(Math.max(...plan.load)) : 0);
  const gap = $derived(plan && at >= 0 ? actual[at]! - plan.load[at]! : null);
  const gw = (s: (number | null)[]) => s.map(v => (v === null ? null : v / 1000));
  const fmt = (v: number) => `${short(v)}\u00a0GW`;
  const ticks = [0, 12, 24, 36].map(i => ({ i, label: clock(i) }));
  const floor = $derived.by((): [number, number] => { const all = plan ? [...plan.load, ...actual.filter(v => v !== null)].map(v => v / 1000) : [0, 1]; const lo = Math.min(...all), hi = Math.max(...all), pad = Math.max(0.5, (hi - lo) * 0.12); return [Math.max(0, lo - pad), hi + pad]; });
  const save = $derived({ source: `ONS, DESSEM (CC BY 4.0), ${today}`, unit: 'GW', stamp: (i: number) => `${today}T${clock(i)}:00-03:00` });
</script>

{#if plan}
  <h2><Term label={t('plan.title')} help={t('plan.help')} /></h2>
  <p class="lead">{t('plan.peak', { value: powerText(plan.load[peak]!), time: clock(peak) })}
    {#if gap !== null}{t(Math.abs(gap) < 0.01 * plan.load[at]! ? 'plan.same' : gap > 0 ? 'plan.above' : 'plan.below', { time: clock(at), value: powerText(Math.abs(gap)) })}{/if}</p>
  <Lines label={t('chart.read', { label: t('plan.title') })} {fmt} {ticks} height={110} domain={floor} resting={at >= 0 ? at : peak} when={i => clock(i)}
    lines={[{ label: t('plan.planned'), values: gw(plan.load), dash: '4 3', width: 1.5 }, { label: t('plan.actual'), values: gw(actual), width: 3 }]} save={{ ...save, title: `${t('plan.title')}, ${t(`region.${app.area}`)}` }} />
  <p class="under">{t('plan.axis')}</p>
  <h3>{t('plan.mix')}</h3>
  <Lines label={t('chart.read', { label: t('plan.mix') })} {fmt} {ticks} height={110} resting={at >= 0 ? at : peak} when={i => clock(i)}
    lines={[{ label: t('source.hydro'), values: gw(plan.hydro), color: 'var(--hydro)' }, { label: t('plan.renewable'), values: gw(plan.renewable), color: 'var(--wind)' }, { label: t('source.thermal'), values: gw(plan.thermal), color: 'var(--thermal)' }]} save={{ ...save, title: `${t('plan.mix')}, ${t(`region.${app.area}`)}` }} />
  <p class="under">{t('plan.note', { date: fmtDay(dateMs(today)) })}</p>
{/if}

<style>
  .lead { margin: 0 0 4px; }
</style>
