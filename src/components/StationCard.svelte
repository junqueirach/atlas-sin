<script lang="ts">
  import { km } from '../data/plants.ts';
  import { dateMs, fmtDay, powerText, whole } from '../lib/format.ts';
  import { t } from '../lib/i18n.ts';
  import { files } from '../lib/remote.svelte.ts';
  import { app } from '../lib/state.svelte.ts';
  import { colourOf, typeOf } from '../lib/types.ts';
  import NoFile from './NoFile.svelte';

  const s = $derived(files.stations.value?.stations.find(x => x.id === app.station) ?? null);
  const none = $derived(t('st.notListed'));
  /** Plants whose place on the map is within 3 km. */
  const near = $derived(s ? (files.plants.value?.plants ?? []).filter(p => km(p.at, s.at) <= 3).sort((a, b) => b.mw - a.mw) : []);
</script>

{#if s}
  <div class="card">
    <strong>{s.name}</strong>
    <span>{t('st.of')}, {s.uf}, {t(`region.${s.region}`)}</span>
    <span>{t('st.owner')}: {s.owner}</span>
    <span>{t('st.voltages')}: <b>{s.kv.join(' / ')} kV</b></span>
    <h3>{t('st.transformers')}</h3>
    {#if s.tr}<ul>{#each s.tr as [a, b, n, mva] (`${a}/${b}`)}<li><span>{a} / {b} kV <em>{t('st.units', { value: whole(n) })}</em></span><b>{whole(mva)} MVA</b></li>{/each}</ul>{:else}<span>{none}</span>{/if}
    <h3>{t('st.reactive')}</h3>
    {#if s.rc}<ul>{#each s.rc as [k, n, mvar, low] (k)}<li><span>{t(`st.${k}`)} <em>{t('st.units', { value: whole(n) })}</em></span><b>{low === undefined ? whole(mvar) : t('st.range', { from: whole(low), to: whole(mvar) })} Mvar</b></li>{/each}</ul>{:else}<span>{none}</span>{/if}
    <h3>{t('st.lines')} <em>{whole(s.li.length)}</em></h3>
    {#if s.li.length}
      <ul>{#each s.li as [to, kv, length, amp], i (i)}<li><span>{to ?? t('st.branch')} <em>{kv} kV{length === null ? '' : `, ${whole(length)} km`}</em></span><b>{amp === null ? t('status.noData') : `${whole(amp)} A`}</b></li>{/each}</ul>
      <span class="time">{t('st.limit')}</span>
    {:else}<span>{none}</span>{/if}
    {#if near.length}
      <h3>{t('st.near')}</h3>
      <ul>{#each near as p (p.id)}<li><button onclick={() => app.choose(p.id)}><span><i style:background={colourOf(typeOf(p))}></i>{p.name} <em>{t(`source.${typeOf(p)}`)}</em></span><b>{powerText(p.mw)}</b></button></li>{/each}</ul>
    {/if}
    <p class="gap">{t('st.live')}</p>
    <span class="time">{t('status.dataTo', { date: fmtDay(dateMs(files.stations.value!.dataTo)) })}. {t('about.attribution', { source: 'ONS (CC BY 4.0)' })}</span>
  </div>
{:else if files.stations.state === 'ok'}<p class="time">{t('st.none')}</p>{:else}<NoFile file={files.stations} />{/if}

<style>
  .card { display: grid; gap: 2px; border-left: 3px solid var(--ink-3); padding: 2px 0 2px 10px; }
  strong { font-size: 17px; }
  li, li button { display: flex; justify-content: space-between; gap: 10px; }
  li { padding: 2px 0; }
  li button { width: 100%; padding: 2px 0; border: 0; background: none; text-align: left; text-decoration: underline; text-underline-offset: 3px; }
  b { font-weight: 600; white-space: nowrap; }
  i { display: inline-block; width: 11px; height: 11px; border-radius: 50%; margin-right: 7px; }
</style>
