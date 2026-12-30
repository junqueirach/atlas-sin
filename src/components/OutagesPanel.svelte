<script lang="ts">
  import { lossOf } from '../data/outages.ts';
  import states from '../geo/states.json';
  import { energyText, fmtDay, fmtDayTime, fmtHour, powerText, whole } from '../lib/format.ts';
  import { t } from '../lib/i18n.ts';
  import { outages } from '../lib/outages.svelte.ts';
  import { files } from '../lib/remote.svelte.ts';
  import { app } from '../lib/state.svelte.ts';
  import NoFile from './NoFile.svelte';

  const f = $derived(files.outages.value), e = $derived(outages.shown), x = $derived(outages.loss);
  const own = $derived(e?.rows.filter(r => app.area === 'BR' || r[1] === app.area) ?? []);
  const at = $derived(outages.list.findIndex(o => o.id === e?.id));
  const name = (uf: string) => states.features.find(s => s.properties.uf === uf)?.properties.name ?? uf;
  let many = $state(12);
  const years = $derived(f?.years.map(y => ({ y: y.y, n: y.n[app.area], mwh: y.mwh[app.area] })) ?? []);
  const top = $derived(Math.max(1, ...years.map(y => y.mwh)));
  const list = (what: 'latest' | 'largest' | number) => { many = 12; app.listOutages(what); };
  const year = $derived(typeof app.outages === 'number' ? app.outages : null);
</script>

{#if f}
  {#if e && x}
    <div class="card" aria-live="polite">
      <strong>{t('out.caption', { date: fmtDay(Date.parse(e.t)), time: fmtHour(Date.parse(e.t)) })}</strong>
      <dl class="figures">
        <div><dt>{t('out.lost')}</dt><dd>{powerText(x.mw)}</dd></div>
        <div><dt>{t('out.states')}</dt><dd>{whole(x.states.length)}</dd></div>
        <div><dt>{t('out.unserved')}</dt><dd>{x.mwh === null ? t('status.noData') : energyText(x.mwh)}</dd></div>
      </dl>
      <p class="time">{x.min === null ? t('out.noTime') : x.min[0] === x.min[1] ? t('out.timeOne', { value: whole(x.min[0]) }) : t('out.time', { from: whole(x.min[0]), to: whole(x.min[1]) })} {t(`out.net.${e.net}`)}</p>
      <div class="step">
        <button disabled={at < 1} onclick={() => app.chooseOutage(outages.list[at - 1]!.id)}>{t('out.previous')}</button>
        <button disabled={at < 0 || at >= outages.list.length - 1} onclick={() => app.chooseOutage(outages.list[at + 1]!.id)}>{t('out.next')}</button>
      </div>
    </div>
    <h2>{t('out.where')}</h2>
    <ul class="bars">{#each x.states as s (s.uf)}<li><span>{name(s.uf)}</span><span class="mw">{powerText(s.mw)}</span><span class="track"><span class="bar" style:width={`${(100 * s.mw) / x.states[0]!.mw}%`}></span></span></li>{/each}</ul>
    <details><summary>{t('out.who', { value: whole(own.length) })}</summary>
      <table><thead><tr><th scope="col">{t('out.company')}</th><th scope="col">{t('out.lost')}</th><th scope="col">{t('out.mean')}</th></tr></thead>
        <tbody>{#each own as r, i (i)}<tr><td>{r[2]}, {r[0]}</td><td>{powerText(r[3])}</td><td>{r[4] === null ? t('status.noData') : t('out.minutes', { value: whole(r[4]) })}</td></tr>{/each}</tbody></table>
    </details>
  {:else}<p class="gap">{t(outages.gone ? 'out.gone' : outages.elsewhere ? 'out.elsewhere' : 'out.none')}</p>{/if}

  <h2>{t('out.list')}</h2>
  <div class="choice" role="group" aria-label={t('out.list')}>
    {#each ['largest', 'latest'] as const as m (m)}<button aria-pressed={app.outages === m} onclick={() => list(m)}>{t(`out.${m}`)}</button>{/each}
    {#if year}<button aria-pressed="true" onclick={() => list('largest')}>{year}</button>{/if}
  </div>
  <ol>
    {#each outages.list.slice(0, many) as o (o.id)}{const l = $derived(lossOf(o, app.area))}
      <li><button aria-pressed={o.id === e?.id} onclick={() => app.chooseOutage(o.id)}><span>{fmtDay(Date.parse(o.t))} <em>{l.states.length > 4 ? t('out.nStates', { value: whole(l.states.length) }) : l.states.map(s => s.uf).join(', ')}</em></span><span class="mw">{powerText(l.mw)}</span></button></li>
    {/each}
  </ol>
  {#if outages.list.length > many}<button class="more" onclick={() => (many += 24)}>{t('out.more')}</button>{/if}

  <h2>{t('out.years')}</h2>
  <p class="time">{t('out.yearsHelp')}</p>
  <div class="years" role="group" aria-label={t('out.years')}>
    {#each years as y (y.y)}<button aria-pressed={year === y.y} aria-label={`${y.y}: ${energyText(y.mwh)}, ${t('out.count', { value: whole(y.n) })}`} title={`${y.y}: ${energyText(y.mwh)}, ${t('out.count', { value: whole(y.n) })}`} onclick={() => list(year === y.y ? 'largest' : y.y)}><span style:height={`${(88 * y.mwh) / top}px`}></span><em>{String(y.y).slice(2)}</em></button>{/each}
  </div>
  <p class="time">{t('out.peak', { value: energyText(top) })}. {t('out.partial', { date: fmtDay(Date.parse(f.dataTo)) })}</p>

  <div class="notes">
    <p>{t('out.noEquipment')}</p>
    <p>{t('out.scope')}</p>
    <p>{t('out.sums')}</p>
    {#if f.unknown}<p>{t('out.unknown', { value: whole(f.unknown) })}</p>{/if}
    <p>{t('out.listed', { value: whole(f.least) })}</p>
    <p>{t('status.dataTo', { date: fmtDayTime(Date.parse(f.dataTo)) })}. {t('about.attribution', { source: 'ONS (CC BY 4.0)' })}</p>
  </div>
{:else}<NoFile file={files.outages} />{/if}

<style>
  .card { border-left: 3px solid var(--out); padding: 2px 0 2px 10px; margin-top: 12px; }
  .card .figures { margin: 8px 0; }
  .bar { background: var(--out); }
  .step, .choice { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0; }
  .step button, .choice button, .more { border: 1px solid var(--ink-3); background: none; border-radius: 18px; padding: 0 12px; min-height: 36px; }
  .step button:disabled { opacity: 0.45; }
  .choice [aria-pressed='true'] { background: var(--ink); color: var(--paper); border-color: var(--ink); }
  details { margin-top: 8px; } summary { cursor: pointer; min-height: 32px; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; } th { text-align: left; font-weight: 500; color: var(--ink-2); } td, th { padding: 3px 0; vertical-align: top; } td + td, th + th { text-align: right; padding-left: 10px; white-space: nowrap; }
  ol { list-style: none; margin: 0; padding: 0; }
  li button { width: 100%; display: flex; justify-content: space-between; gap: 10px; text-align: left; background: none; border: 0; padding: 5px 4px; border-radius: 4px; }
  li button:hover { background: var(--land-hover); } li [aria-pressed='true'] { background: var(--land-on); }
  .years { display: flex; align-items: flex-end; gap: 2px; height: 116px; margin: 8px 0 4px; }
  .years button { flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: stretch; padding: 0; border: 0; background: none; text-align: center; }
  .years span { background: var(--out); border-radius: 3px 3px 0 0; opacity: 0.75; min-height: 1px; } .years button:hover span, .years [aria-pressed='true'] span { opacity: 1; } .years [aria-pressed='true'] em { color: var(--ink); font-weight: 700; }
</style>
