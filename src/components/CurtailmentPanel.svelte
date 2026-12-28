<script lang="ts">
  import { REASONS, type Plant } from '../data/files.ts';
  import { cutsBy, cutShare, sumCuts } from '../data/summary.ts';
  import { REGIONS } from '../data/types.ts';
  import { dateMs, energyText, fmtDay, fmtDayShort, fmtMonth, fmtMonthYear, share, whole } from '../lib/format.ts';
  import { t } from '../lib/i18n.ts';
  import { files } from '../lib/remote.svelte.ts';
  import { app } from '../lib/state.svelte.ts';
  import NoFile from './NoFile.svelte';
  import ReasonBars from './ReasonBars.svelte';
  import Term from './Term.svelte';

  const f = $derived(files.curtailment.value);
  const plant = $derived(app.plant);
  const month = $derived(f?.ranking.month ?? '');
  const closed = $derived(f ? f.days.filter(d => d.d.startsWith(month)) : []);
  const head = $derived(sumCuts(closed, app.area, plant));
  const days = $derived(f ? cutsBy(f.days, 10, app.area, plant).slice(-60) : []);
  const months = $derived(f ? cutsBy(f.days, 7, app.area, plant) : []);
  const reasons = $derived(REASONS.filter(r => months.some(m => m.cut.by[r] > 0)));
  const missing = $derived(months.reduce((s, m) => s + m.cut.missing, 0));
  const byRegion = $derived(REGIONS.map(r => ({ r, cut: sumCuts(closed, r, plant) })).filter(x => x.cut.gen > 0));
  const top = $derived(Math.max(1, ...byRegion.map(x => x.cut.lost)));
  const ranking = $derived((f?.ranking.groups ?? []).filter(g => (app.area === 'BR' || g.region === app.area) && (plant === 'all' || g.p === plant)));
  const options: (Plant | 'all')[] = ['all', 'wind', 'solar'];
  const unfinished = (d: string) => d === f!.dataTo.slice(0, 7);
</script>

{#if f}
  <div class="choice" role="group" aria-label={t('metric.bySource')}>
    {#each options as o (o)}<button aria-pressed={plant === o} onclick={() => (app.plant = o)}>{t(o === 'all' ? 'curt.all' : `source.${o}`)}</button>{/each}
  </div>
  <p class="time">{t('curt.month', { month: fmtMonthYear(dateMs(month)) })}</p>
  {#if head.gen + head.lost > 0}
    <dl class="figures">
      <div><dt>{t('curt.notGenerated')}</dt><dd>{energyText(head.lost)}</dd></div>
      <div><dt><Term label={t('curt.share')} help={t('curt.shareHelp')} /></dt><dd>{share(cutShare(head)!)}</dd></div>
    </dl>
    <h2>{t('curt.byReason')}</h2>
    <ul class="rows">
      {#each reasons as r (r)}<li><span><i style:background={`var(--r-${r})`}></i>{t(`curt.${r}`)}{#if r !== 'unknown'}&nbsp;<em>{r}</em>{/if}</span><span class="mw">{energyText(head.by[r])}</span></li>{/each}
    </ul>
  {:else}<p class="gap">{t('status.noData')}</p>{/if}

  <h2>{t('curt.daily')}</h2>
  <p class="time">{t('status.dataTo', { date: fmtDay(Date.parse(f.dataTo)) })}</p>
  <ReasonBars label={t('chart.read', { label: t('curt.daily') })} rows={days} when={d => fmtDay(dateMs(d))} ticks={days.flatMap((d, i) => (i % 15 === 0 && i < 55 ? [{ i, label: fmtDayShort(dateMs(d.d)) }] : []))} />

  <h2>{t('curt.monthly')}</h2>
  <ReasonBars label={t('chart.read', { label: t('curt.monthly') })} rows={months} when={d => fmtMonthYear(dateMs(d)) + (unfinished(d) ? ` (${t('curt.partial')})` : '')} ticks={months.map((m, i) => ({ i, label: fmtMonth(dateMs(m.d)).slice(0, 3) }))} />

  {#if app.area === 'BR'}
    <h2>{t('curt.byRegion')}</h2>
    <p class="time">{fmtMonthYear(dateMs(month))}</p>
    <ul class="meters">
      {#each byRegion as x (x.r)}<li><span>{t(`region.${x.r}`)} <em>{share(cutShare(x.cut) ?? 0)}</em></span><span class="mw">{energyText(x.cut.lost)}</span><span class="track"><span class="bar" style:background="var(--ink-2)" style:width={`${(x.cut.lost / top) * 100}%`}></span></span></li>{/each}
    </ul>
  {/if}

  <h2>{t('curt.ranking')}</h2>
  <p class="time">{fmtMonthYear(dateMs(month))}</p>
  {#if ranking.length}
    <ol>
      {#each ranking as g (g.name + g.p)}<li><span>{g.name} <em>{g.state}, {t(`source.${g.p}`)}</em></span><span class="mw">{energyText(g.lost)}<small>{share(cutShare(g) ?? 0)}</small></span></li>{/each}
    </ol>
  {:else}<p class="time">{t('status.noData')}</p>{/if}
  <div class="notes">
    <p><strong>{t('curt.note')}</strong></p>
    {#if missing}<p>{t('curt.missing', { value: whole(missing) })}</p>{/if}
    <p>{t('curt.since')}</p><p>{t('about.attribution', { source: 'ONS (CC BY 4.0)' })}</p>
  </div>
{:else}<NoFile file={files.curtailment} />{/if}

<style>
  .choice { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0 12px; }
  .choice button { border: 1px solid var(--ink-3); background: none; border-radius: 18px; padding: 0 12px; min-height: 36px; }
  .choice [aria-pressed='true'] { background: var(--ink); color: var(--paper); border-color: var(--ink); }
  i { display: inline-block; width: 11px; height: 11px; border-radius: 2px; margin-right: 7px; }
  ol { list-style: none; margin: 0; padding: 0; counter-reset: rank; }
  ol li { display: grid; grid-template-columns: 24px 1fr auto; gap: 0 4px; padding: 4px 0; counter-increment: rank; }
  ol li::before { content: counter(rank); color: var(--ink-2); font-size: 13px; line-height: 21px; }
  small { display: inline-block; min-width: 38px; font-weight: 400; color: var(--ink-2); }
</style>
