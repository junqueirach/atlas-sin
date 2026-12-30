<script lang="ts">
  // The way to a substation for the keyboard and for screen readers.
  import { tick } from 'svelte';
  import { t } from '../lib/i18n.ts';
  import { files } from '../lib/remote.svelte.ts';
  import { app } from '../lib/state.svelte.ts';
  import NoFile from './NoFile.svelte';

  const f = $derived(files.stations.value);
  let asked = $state('');
  const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const own = $derived((f?.stations ?? []).filter(s => app.area === 'BR' || s.region === app.area));
  async function choose(id: string) { app.chooseStation(id); await tick(); document.querySelector('.panel .card')?.scrollIntoView({ block: 'nearest' }); }
  const found = $derived.by(() => { const q = plain(asked); return q.length < 2 ? [] : own.map(s => ({ s, at: `${plain(s.name)} ${s.uf.toLowerCase()}`.indexOf(q) })).filter(x => x.at >= 0).sort((a, b) => a.at - b.at).map(x => x.s); });
</script>

{#if f}
  <label class="ask"><span>{t('st.search')}</span><input type="search" bind:value={asked} autocomplete="off" /></label>
  {#if plain(asked).length > 1}
    <ul class="found" aria-live="polite">
      {#each found.slice(0, 8) as s (s.id)}<li><button aria-pressed={app.station === s.id} onclick={() => choose(s.id)}><span>{s.name}, {s.uf}</span><em>{s.kv.join(' / ')} kV</em></button></li>{:else}<li>{t('st.none')}</li>{/each}
    </ul>
  {/if}
  <p class="time">{t('st.which')}</p>
{:else}<NoFile file={files.stations} />{/if}

<style>
  .ask { display: grid; gap: 4px; margin-bottom: 8px; }
  .ask input { font: inherit; color: inherit; min-height: 40px; padding: 0 10px; border: 1px solid var(--ink-3); border-radius: 4px; background: var(--paper); }
  .found button { width: 100%; display: flex; justify-content: space-between; gap: 10px; min-height: 36px; align-items: center; text-align: left; background: none; border: 0; padding: 4px; border-radius: 4px; }
  .found button:hover { background: var(--land-hover); }
  .found [aria-pressed='true'] { background: var(--land-on); }
</style>
