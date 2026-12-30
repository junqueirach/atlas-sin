<script lang="ts">
  import type { Plant } from '../data/plants.ts';
  import { dateMs, energyText, fmtDay, fmtMonthYear, percent, powerText, share, whole } from '../lib/format.ts';
  import { t } from '../lib/i18n.ts';
  import { files } from '../lib/remote.svelte.ts';
  import { app } from '../lib/state.svelte.ts';
  import { LINE, VOLTAGES } from '../lib/voltages.ts';
  import NoFile from './NoFile.svelte';
  import Term from './Term.svelte';

  const f = $derived(files.plants.value);
  const own = $derived(f?.plants.filter(p => app.area === 'BR' || p.region === app.area) ?? []);
  const month = $derived(f ? fmtMonthYear(dateMs(f.month)) : '');
  const KINDS = ['hydro', 'wind', 'solar', 'thermal', 'nuclear'] as const;
  const kinds = $derived(KINDS.map(k => { const x = own.filter(p => p.kind === k); return { k, n: x.length, mw: x.reduce((s, p) => s + p.mw, 0) }; }).filter(x => x.n));
  const biggest = $derived([...own].sort((a, b) => b.mw - a.mw).slice(0, 12));
  const wasted = (hydro: boolean) => own.filter(p => (p.kind === 'hydro') === hydro && p.lost).sort((a, b) => b.lost! - a.lost!);
  const spilled = $derived(wasted(true)), cut = $derived(wasted(false));
  const total = (x: Plant[]) => x.reduce((s, p) => s + p.lost!, 0);
  const picked = $derived(f?.plants.find(p => p.id === app.pick) ?? null);
  const monthHours = $derived(f ? new Date(Date.UTC(+f.month.slice(0, 4), +f.month.slice(5), 0)).getUTCDate() * 24 : 0);
</script>

{#snippet list(rows: Plant[], lost: boolean)}
  <ol>
    {#each rows as p (p.id)}<li><button aria-pressed={app.pick === p.id} onclick={() => { app.circles = true; app.choose(p.id); }}><span><i style:background={`var(--${p.kind})`}></i>{p.name}</span><span class="mw">{lost ? energyText(p.lost!) : powerText(p.mw)}</span></button></li>{/each}
  </ol>
{/snippet}

{#if f}
  <div class="choice" role="group" aria-label={t('plants.show')}>
    {#each ['size', 'lost'] as const as m (m)}<button aria-pressed={app.plants === m} onclick={() => app.showPlants(m)}>{t(`plants.${m}`)}</button>{/each}
  </div>
  <div aria-live="polite">
    {#if picked}
      <div class="card">
        <strong>{picked.name}</strong>
        <span>{t(`source.${picked.kind}`)}, {t(`region.${picked.region}`)}</span>
        <span>{t('plants.capacity')}: <b>{powerText(picked.mw)}</b></span>
        {#if picked.kind !== 'thermal' && picked.kind !== 'nuclear'}<span>{t(picked.kind === 'hydro' ? 'plants.spill' : 'curt.notGenerated')}, {month}: <b>{picked.lost === null ? t('status.noData') : energyText(picked.lost)}</b></span>{/if}
        {#if picked.hours !== undefined && picked.hours < monthHours}<span>{t('plants.short', { value: whole(picked.hours), total: whole(monthHours) })}</span>{/if}
        {#if picked.link}<span>{t('plants.link')}</span>{/if}
      </div>
    {:else}<p class="time">{t('plants.hint')}</p>{/if}
  </div>

  <h2>{t('plants.lines')}</h2>
  <ul class="switches">
    {#each VOLTAGES as v (v)}{const l = $derived(LINE[v])}<li><label><input type="checkbox" checked={app.lines.includes(v)} onchange={() => app.showLine(v)} /><svg width="44" height="10" aria-hidden="true"><line class="wire" x2="44" y1="5" y2="5" stroke-width={l.w} stroke-dasharray={l.dash} />{#if l.gap}<line class="wire gap" x2="44" y1="5" y2="5" stroke-width={l.gap} />{/if}</svg>{t(`line.${v}`)}</label></li>{/each}
    <li class="apart"><label><input type="checkbox" checked={app.circles} onchange={e => app.showCircles(e.currentTarget.checked)} /><svg width="44" height="14" aria-hidden="true"><circle cx="22" cy="7" r="6" /></svg>{t('line.circles')}</label></li>
  </ul>

  {#if app.plants === 'size'}
    <h2>{t('plants.onMap')}</h2>
    <ul class="rows">{#each kinds as x (x.k)}<li><span><i style:background={`var(--${x.k})`}></i>{t(`source.${x.k}`)} <em>{whole(x.n)}</em></span><span class="mw">{powerText(x.mw)}</span></li>{/each}</ul>
    <p class="under">{t('plants.absent', { value: whole(f.unplaced.n), mw: powerText(f.unplaced.mw) })}</p>
    <h2>{t('plants.biggest')}</h2>
    {@render list(biggest, false)}
    {#if biggest[0]?.name === 'Itaipu'}<p class="under">{t('plants.whole')}</p>{/if}
  {:else}
    <h2><Term label={t('plants.spill')} help={t('plants.spillHelp')} /></h2>
    <p class="lead">{spilled.length ? t('plants.spillLead', { month, value: energyText(total(spilled)), name: spilled[0]!.name, share: share(spilled[0]!.lost! / total(spilled)) }) : t('status.noData')}</p>
    {@render list(spilled.slice(0, 8), true)}
    {#if f.itaipuPinned !== null && spilled[0]?.name === 'Itaipu'}<p class="under">{t('plants.itaipu', { value: percent(f.itaipuPinned * 100, 0) })}</p>{/if}
    <h2>{t('plants.cut')}</h2>
    <p class="lead">{cut.length ? t('plants.cutLead', { month, value: energyText(total(cut)) }) : t('status.noData')}</p>
    {@render list(cut.slice(0, 8), true)}
    <p class="under">{t('plants.apart')}</p>
  {/if}

  <div class="notes">
    <p>{t('plants.straight')}</p>
    <p>{t('plants.leftOut', { value: whole(f.linesLeftOut), total: whole(f.linesTotal) })}</p>
    <p>{t('plants.groups')}</p>
    <p>{t('plants.epe')}</p>
    <p>{t('status.dataTo', { date: fmtDay(dateMs(f.dataTo)) })}. {t('about.attribution', { source: 'ONS (CC BY 4.0), EPE' })}</p>
  </div>
{:else}<NoFile file={files.plants} />{/if}

<style>
  .under { margin-top: 8px; }
  .lead { margin: 0 0 6px; }
  i { display: inline-block; width: 11px; height: 11px; border-radius: 50%; margin-right: 7px; }
  .choice { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0 12px; }
  .choice button { border: 1px solid var(--ink-3); background: none; border-radius: 18px; padding: 0 12px; min-height: 36px; }
  .choice [aria-pressed='true'] { background: var(--ink); color: var(--paper); border-color: var(--ink); }
  .card { display: grid; gap: 2px; border-left: 3px solid var(--ink-3); padding: 2px 0 2px 10px; }
  ol { list-style: none; margin: 0; padding: 0; }
  li button { width: 100%; display: flex; justify-content: space-between; gap: 10px; text-align: left; background: none; border: 0; padding: 5px 4px; border-radius: 4px; }
  li button:hover { background: var(--land-hover); }
  li [aria-pressed='true'] { background: var(--land-on); }
  .mw { font-weight: 600; white-space: nowrap; }
  .switches { list-style: none; margin: 0 0 10px; padding: 0; }
  .switches label { display: flex; align-items: center; gap: 10px; min-height: 36px; cursor: pointer; }
  .switches input { width: 18px; height: 18px; margin: 0; accent-color: var(--ink); }
  .switches circle { fill: var(--hydro); fill-opacity: 0.72; }
  .apart { border-top: 1px solid var(--line); }
</style>
