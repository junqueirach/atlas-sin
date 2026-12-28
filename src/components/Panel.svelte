<script lang="ts">
  import { COUNTRIES, type AnySource } from '../data/types.ts';
  import { corridorFlows, viewOf } from '../data/view.ts';
  import { MIN_FLOW } from '../lib/flows.ts';
  import { fmtDayTime, power, powerText, share } from '../lib/format.ts';
  import { t } from '../lib/i18n.ts';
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

<section class="panel" id="panel" tabindex="-1" aria-labelledby="panel-title">
  <header>
    <p class="question">{t(app.cursor === null && !app.delayed ? 'title.overview' : 'time.last7')}</p>
    <h1 id="panel-title">{t(`region.${app.area}`)}</h1>
    {#if app.area !== 'BR'}<button class="link" onclick={() => app.select('BR')}>{t('region.BR')}</button>{/if}
    <p class="time">
      {#if r}{t('status.updated', { time: fmtDayTime(app.shownTime) })}
      {:else if app.source === 'loading' && !app.latest}{t('status.loading')}
      {:else}{fmtDayTime(app.shownTime)}{/if}
      · {t('time.zone')}
    </p>
    {#if app.merged}<p class="time">{t('status.hourly')}</p>{/if}
  </header>

  {#if v && r}
    <dl class="figures">
      <div><dt>{t('metric.demand')}</dt><dd>{power(v.load).value}<small>{power(v.load).unit}</small></dd></div>
      <div><dt>{t('metric.generation')}</dt><dd>{power(v.total).value}<small>{power(v.total).unit}</small></dd></div>
      <div><dt>{t('metric.renewable')}</dt><dd>{v.renewable === null ? t('status.noData') : share(v.renewable)}</dd></div>
    </dl>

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
          <li><span>{t(`country.${c}`)}</span><span class="mw">{#if Math.abs(mw) < MIN_FLOW}{t('flow.none')}{:else}{t(mw > 0 ? 'flow.export' : 'flow.import')} {powerText(Math.abs(mw))}{/if}</span></li>
        {/each}
      </ul>
    {/if}

    <div class="notes">
      <p>{t('metric.renewableNote')}</p>
      {#if hasDg}<p>{t('source.dgNote')}</p>{/if}
      {#if app.area === 'BR' || app.area === 'SE'}<p>{t('source.hydro')}: {t('source.itaipuNote')}</p>{/if}
      <p>{t('site.independent')}</p>
      <p>{t('about.attribution', { source: 'ONS' })}</p>
    </div>
  {:else if app.source === 'loading' && !app.latest}
    <div class="wait" aria-hidden="true"><i></i><i></i><i></i></div>
  {:else}
    <p class="gap"><strong>{t('status.noData')}.</strong> {app.discarded ? t('status.discarded') : app.latest ? t('status.noReading') : t('status.sourceDown')}</p>
  {/if}
</section>

<style>
  .panel { padding: 18px 20px 24px; outline: none; }
  header { position: relative; }
  .question { color: var(--ink-2); margin: 0; }
  h1 { font-size: 26px; line-height: 1.15; margin: 2px 0 4px; font-weight: 650; }
  .link { position: absolute; right: 0; top: 0; min-height: 32px; border: 1px solid var(--line); border-radius: 4px; padding: 2px 10px; background: none; }
  .time { margin: 0; font-size: 14px; color: var(--ink-2); }
  h2 { font-size: 15px; font-weight: 650; margin: 20px 0 6px; padding-top: 12px; border-top: 1px solid var(--line); }
  .figures { display: flex; flex-wrap: wrap; gap: 10px 22px; margin: 16px 0 0; }
  .figures dt { font-size: 14px; color: var(--ink-2); }
  .figures dd { margin: 0; font-size: 30px; line-height: 1.1; font-weight: 650; white-space: nowrap; }
  .figures small { font-size: 15px; font-weight: 500; margin-left: 3px; }
  .figures div:last-child dd { font-size: 20px; }
  .figures div:last-child { flex-basis: 100%; display: flex; gap: 10px; align-items: baseline; justify-content: space-between; }
  .figures div:last-child dt { font-size: 15px; color: var(--ink); }
  ul { list-style: none; margin: 0; padding: 0; }
  .bars li { display: grid; grid-template-columns: 1fr auto; gap: 2px 10px; padding: 5px 0; }
  .bars em { font-style: normal; font-size: 13px; color: var(--ink-2); white-space: nowrap; }
  .mw { font-weight: 600; white-space: nowrap; text-align: right; }
  .track { grid-column: 1 / -1; height: 9px; background: var(--track); border-radius: 2px; overflow: hidden; }
  .bar { display: block; height: 100%; border-radius: 0 3px 3px 0; }
  .rows li { display: flex; justify-content: space-between; gap: 12px; padding: 4px 0; }
  .gap { margin: 8px 0; padding: 10px 12px; border-left: 3px solid var(--warn); background: var(--track); }
  .notes { margin-top: 20px; padding-top: 12px; border-top: 1px solid var(--line); font-size: 13px; color: var(--ink-2); }
  .notes p { margin: 0 0 6px; }
  .wait i { display: block; height: 30px; margin-top: 16px; background: var(--track); border-radius: 3px; }
</style>
