<script lang="ts">
  import { coversMonth } from '../data/bulk.ts';
  import { REASONS, type Plant } from '../data/files.ts';
  import { cutHours, cutsBy, cutShare, daytimeShare, sumCuts } from '../data/summary.ts';
  import { REGIONS } from '../data/types.ts';
  import { dateMs, energyText, fmtDay, fmtDayShort, fmtMonth, fmtMonthYear, share, whole } from '../lib/format.ts';
  import { t } from '../lib/i18n.ts';
  import { files } from '../lib/remote.svelte.ts';
  import { app } from '../lib/state.svelte.ts';
  import Change from './Change.svelte';
  import HeatMap from './HeatMap.svelte';
  import NoFile from './NoFile.svelte';
  import ReasonBars from './ReasonBars.svelte';
  import Term from './Term.svelte';

  const f = $derived(files.curtailment.value);
  const plant = $derived(app.plant);
  const month = $derived(f?.ranking.month ?? '');
  const closed = $derived(f ? f.days.filter(d => d.d.startsWith(month)) : []);
  const head = $derived(sumCuts(closed, app.area, plant));
  const days = $derived(f ? cutsBy(f.days, 10, app.area, plant).slice(-60) : []);
  const months = $derived(f ? cutsBy(f.months, 7, app.area, plant) : []);
  const from = (p: Plant) => f?.months.reduce((a, m) => (m.p === p && m.d < a ? m.d : a), '9999') ?? '';
  /** Where solar joins the chart: the totals before it are wind only. */
  const joined = $derived(plant === 'all' ? months.findIndex(m => m.d === from('solar')) : -1);
  const years = $derived((f ? cutsBy(f.months, 4, app.area, plant) : []).map(y => {
    const own = months.filter(m => m.d.startsWith(y.d)), a = own[0]!.d, b = own.at(-1)!.d;
    const span = own.length === 12 && !unfinished(b) ? '' : a === b ? fmtMonth(dateMs(a)) : `${fmtMonth(dateMs(a))}–${fmtMonth(dateMs(b))}`;
    return { ...y, span, windOnly: plant === 'all' && b < from('solar'), mixed: plant === 'all' && a < from('solar') && b >= from('solar') };
  }));
  const topYear = $derived(Math.max(1, ...years.map(y => y.cut.lost)));
  const reasons = $derived(REASONS.filter(r => months.some(m => m.cut.by[r] > 0)));
  const missing = $derived(months.reduce((s, m) => s + m.cut.missing, 0));
  const byRegion = $derived(REGIONS.map(r => ({ r, cut: sumCuts(closed, r, plant) })).filter(x => x.cut.gen > 0));
  const top = $derived(Math.max(1, ...byRegion.map(x => x.cut.lost)));
  const ranking = $derived((f?.ranking.groups ?? []).filter(g => (app.area === 'BR' || g.region === app.area) && (plant === 'all' || g.p === plant)));
  const heat = $derived(files.hours.value ? cutHours(files.hours.value.rows, app.area, plant) : []);
  const daytime = $derived(daytimeShare(heat.find(h => h.d === month)?.mw ?? []));
  const rate = (c: { lost: number; gen: number }) => { const s = cutShare(c); return s === null ? t('status.noData') : share(s); };
  const options: (Plant | 'all')[] = ['all', 'wind', 'solar'];
  const save = (what: string) => ({ title: `${t('curt.notGenerated')}, ${what}, ${t(`region.${app.area}`)}, ${t(plant === 'all' ? 'curt.all' : `source.${plant}`)}`, source: `ONS, GNRa (CC BY 4.0), ${f?.dataTo.slice(0, 10)}` });
  const unfinished = (d: string) => d === f!.dataTo.slice(0, 7) && !coversMonth(f!.dataTo, d);
</script>

{#if f}
  <div class="choice" role="group" aria-label={t('metric.bySource')}>
    {#each options as o (o)}<button aria-pressed={plant === o} onclick={() => app.showCut(o)}>{t(o === 'all' ? 'curt.all' : `source.${o}`)}</button>{/each}
  </div>
  <p class="time">{t('curt.month', { month: fmtMonthYear(dateMs(month)) })}</p>
  {#if head.gen + head.lost > 0}
    <dl class="figures">
      <div><dt>{t('curt.notGenerated')}</dt><dd>{energyText(head.lost)}</dd></div>
      <div><dt><Term label={t('curt.share')} help={t('curt.shareHelp')} /></dt><dd>{share(cutShare(head)!)}</dd></div>
    </dl>
    <Change />
    <h2>{t('curt.byReason')}</h2>
    <ul class="rows">
      {#each reasons as r (r)}<li><span><i style:background={`var(--r-${r})`}></i>{t(`curt.${r}`)}{#if r !== 'unknown'}&nbsp;<em>{r}</em>{/if}</span><span class="mw">{energyText(head.by[r])}</span></li>{/each}
    </ul>
  {:else}<p class="gap">{t('status.noData')}</p>{/if}

  {#if heat.length}
    <h2>{t('curt.hours')}</h2>
    {#if daytime !== null}<p class="lead">{t('curt.daytime', { month: fmtMonthYear(dateMs(month)), value: share(daytime) })}</p>{/if}
    <p class="time">{t('curt.hoursNote')}</p>
    <HeatMap label={t('chart.read', { label: t('curt.hours') })} rows={heat} save={save(t('curt.hours'))} />
  {/if}

  {#if days.length}
  <h2>{t('curt.daily')}</h2>
  <p class="time">{t('status.dataTo', { date: fmtDay(Date.parse(f.dataTo)) })}</p>
  <ReasonBars label={t('chart.read', { label: t('curt.daily') })} rows={days} when={d => fmtDay(dateMs(d))} ticks={days.flatMap((d, i) => (i % 15 === 0 && i < 55 ? [{ i, label: fmtDayShort(dateMs(d.d)) }] : []))} save={save(t('curt.daily'))} />

  {/if}
  {#if months.length}
  <h2>{t('curt.monthly')}</h2>
  <ReasonBars label={t('chart.read', { label: t('curt.monthly') })} rows={months} when={d => fmtMonthYear(dateMs(d)) + (unfinished(d) ? ` (${t('curt.partial')})` : '')} mark={joined > 0 ? { i: joined, label: t('curt.solarFrom') } : null} ticks={months.flatMap((m, i) => (m.d.endsWith('-01') ? [{ i, label: m.d.slice(0, 4) }] : []))} save={save(t('curt.monthly'))} />

  <h2>{t('curt.yearly')}</h2>
  <ul class="meters">
    {#each years as y (y.d)}<li><span>{y.d} <em>{rate(y.cut)}{#if y.span}, {y.span}{/if}{#if y.windOnly}, {t('curt.windOnly')}{:else if y.mixed}, {t('curt.solarPart')}{/if}</em></span><span class="mw">{energyText(y.cut.lost)}</span><span class="track"><span class="bar" style:background="var(--ink-2)" style:width={`${(y.cut.lost / topYear) * 100}%`}></span></span></li>{/each}
  </ul>
  {/if}

  {#if app.area === 'BR'}
    <h2>{t('curt.byRegion')}</h2>
    <p class="time">{fmtMonthYear(dateMs(month))}</p>
    <ul class="meters">
      {#each byRegion as x (x.r)}<li><span>{t(`region.${x.r}`)} <em>{rate(x.cut)}</em></span><span class="mw">{energyText(x.cut.lost)}</span><span class="track"><span class="bar" style:background="var(--ink-2)" style:width={`${(x.cut.lost / top) * 100}%`}></span></span></li>{/each}
    </ul>
  {/if}

  <h2>{t('curt.ranking')}</h2>
  <p class="time">{fmtMonthYear(dateMs(month))}</p>
  {#if ranking.length}
    <ol>
      {#each ranking as g (g.name + g.p)}<li><span>{g.name} <em>{g.state}, {t(`source.${g.p}`)}</em></span><span class="mw">{energyText(g.lost)}<small>{rate(g)}</small></span></li>{/each}
    </ol>
  {:else}<p class="time">{t('status.noData')}</p>{/if}
  <div class="notes">
    <p><strong>{t('curt.note')}</strong></p>
    {#if missing}<p>{t('curt.missing', { value: whole(missing) })}</p>{/if}
    <p>{t('curt.since')}</p><p>{t('about.attribution', { source: 'ONS (CC BY 4.0)' })}</p>
  </div>
{:else}<NoFile file={files.curtailment} />{/if}

<style>
  .lead { margin: 0; }
  .choice { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0 12px; }
  .choice button { border: 1px solid var(--ink-3); background: none; border-radius: 18px; padding: 0 12px; min-height: 36px; }
  .choice [aria-pressed='true'] { background: var(--ink); color: var(--paper); border-color: var(--ink); }
  i { display: inline-block; width: 11px; height: 11px; border-radius: 2px; margin-right: 7px; }
  ol { list-style: none; margin: 0; padding: 0; counter-reset: rank; }
  ol li { display: grid; grid-template-columns: 24px 1fr auto; gap: 0 4px; padding: 4px 0; counter-increment: rank; }
  ol li::before { content: counter(rank); color: var(--ink-2); font-size: 13px; line-height: 21px; }
  small { display: inline-block; min-width: 38px; font-weight: 400; color: var(--ink-2); }
</style>
