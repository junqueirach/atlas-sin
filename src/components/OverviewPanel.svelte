<script lang="ts">
  import { COUNTRIES, type AnySource } from '../data/types.ts';
  import { corridorFlows, viewOf } from '../data/view.ts';
  import { MIN_FLOW } from '../lib/flows.ts';
  import { fmtDayTime, power, powerText, share } from '../lib/format.ts';
  import { t } from '../lib/i18n.ts';
  import Change from './Change.svelte';
  import Plan from './Plan.svelte';
  import Unusual from './Unusual.svelte';
  import Ramp from './Ramp.svelte';
  import { app } from '../lib/state.svelte.ts';

  const r = $derived(app.shown);
  const v = $derived(r && viewOf(r, app.area, app.merged));
  const top = $derived(v ? Math.max(1, ...v.bars.map(b => b.mw)) : 1);
  const flows = $derived.by(() => {
    if (!r) return null;
    const all = corridorFlows(r);
    return all && all.filter(f => app.area === 'BR' || f.from === app.area || f.to === app.area);
  });
  const abroad = $derived(r?.exchange && (app.area === 'BR' || app.area === 'S') ? COUNTRIES.map(c => ({ c, mw: r.exchange!.countries[c] })) : null);
  const hasDg = $derived(v?.bars.some(b => b.source === 'dg' || b.source === 'solarAll'));
  const label = (s: AnySource) => t(`source.${s}`);
</script>

<p class="time">
  {#if r}{t(r.kind === 'hourly' ? 'status.hourlyAt' : 'status.updated', { time: fmtDayTime(app.shownTime) })}
  {:else if app.source === 'loading' && !app.latest}{t('status.loading')}
  {:else}{fmtDayTime(app.shownTime)}{/if}
  · {t('time.zone')}
</p>
{#if app.merged}<p class="time">{t('status.hourly')}</p>{/if}
{#if v && r}
    <dl class="figures">
      <div><dt>{t('metric.demand')}</dt><dd>{power(v.load).value}<small>{power(v.load).unit}</small></dd></div>
      <div><dt>{t('metric.generation')}</dt><dd>{power(v.total).value}<small>{power(v.total).unit}</small></dd></div>
      <div><dt>{t('metric.renewable')}</dt><dd>{v.renewable === null ? t('status.noData') : share(v.renewable)}</dd></div>
    </dl>
    <Change />

    <h2>{t('metric.bySource')}</h2>
    <ul class="bars">
      {#each v.bars as b (b.source)}
        <li>
          <span class="name">{label(b.source)}{#if b.source === 'dg' || b.source === 'solarAll'}&nbsp;<em>({t('metric.estimate')})</em>{/if}</span>
          <span class="mw">{powerText(b.mw)}</span>
          <span class="track"><span class="bar {b.source}" style:width={`${(b.mw / top) * 100}%`}></span></span>
        </li>
      {/each}
    </ul>

    <Plan />
    <Ramp />

    <h2>{t('flow.title')}</h2>
    {#if flows}
      <ul class="rows">
        {#each flows as f (f.id)}
          <li><span>{t('flow.fromTo', { from: t(`region.${f.from}`), to: t(`region.${f.to}`) })}</span><span class="mw">{powerText(f.mw)}</span></li>
        {/each}
      </ul>
    {:else}
      <p class="gap">{t('status.noData')}. {t('status.flowsDropped')}</p>
    {/if}
    {#if abroad}
      <h2>{t('flow.international')}</h2>
      <ul class="rows">
        {#each abroad as { c, mw } (c)}
          <li><span>{t(`country.${c}`)}</span><span class="mw">{mw === null ? t('status.noData') : Math.abs(mw) < MIN_FLOW ? t('flow.none') : t(mw > 0 ? 'flow.brExports' : 'flow.brImports', { value: powerText(Math.abs(mw)) })}</span></li>
        {/each}
      </ul>
    {/if}

    <Unusual />

    <div class="notes">
      <p>{t('metric.renewableNote')}</p>
      {#if hasDg}<p>{t('source.dgNote')}</p>{/if}
      {#if app.area === 'BR' || app.area === 'SE'}<p>{t('source.hydro')}: {t('source.itaipuNote')}</p>{/if}
      <p>{t('flow.countriesNote')}</p>
      <p>{t('site.independent')}</p>
      <p>{t('about.attribution', { source: 'ONS' })}</p>
    </div>
  {:else if app.source === 'loading' && !app.latest}
    <div class="wait" aria-hidden="true"><i></i><i></i><i></i></div>
  {:else}
    <p class="gap"><strong>{t('status.noData')}.</strong> {app.partialDay ? t('status.dayIncomplete') : app.discarded ? t('status.discarded') : app.latest ? t('status.noReading') : t('status.sourceDown')}</p>
  {/if}
