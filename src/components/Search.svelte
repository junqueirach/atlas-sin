<script lang="ts" module>
  export interface Item { id: string; name: string; note: string }
</script>
<script lang="ts">
  // The way to a plant or substation for the keyboard and for screen readers, and to those too small to click.
  import { tick } from 'svelte';
  import { t } from '../lib/i18n.ts';

  let { label, none, items, chosen, pick }: { label: string; none: string; items: Item[]; chosen: string | null; pick: (id: string) => void } = $props();
  let asked = $state('');
  const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const q = $derived(plain(asked));
  const found = $derived(q.length < 2 ? [] : items.map(s => ({ s, at: plain(s.name).indexOf(q) })).filter(x => x.at >= 0).sort((a, b) => a.at - b.at).map(x => x.s));
  let many = $state(8);
  async function choose(id: string) { pick(id); await tick(); document.querySelector('.panel .card')?.scrollIntoView({ block: 'nearest' }); }
</script>

<label class="ask"><span>{label}</span><input type="search" bind:value={asked} oninput={() => (many = 8)} autocomplete="off" /></label>
{#if q.length > 1}
  <ul class="found" aria-live="polite">
    {#each found.slice(0, many) as s (s.id)}<li><button aria-pressed={chosen === s.id} onclick={() => choose(s.id)}><span>{s.name}</span><em>{s.note}</em></button></li>{:else}<li>{none}</li>{/each}
  </ul>
  {#if found.length > many}<button class="more" onclick={() => (many += 24)}>{t('out.more')}</button>{/if}
{/if}

<style>
  .ask { display: grid; gap: 4px; margin-bottom: 8px; }
  .ask input { font: inherit; color: inherit; min-height: 40px; padding: 0 10px; border: 1px solid var(--ink-3); border-radius: 4px; background: var(--paper); }
  .found button { width: 100%; display: flex; justify-content: space-between; gap: 10px; min-height: 36px; align-items: center; text-align: left; background: none; border: 0; padding: 4px; border-radius: 4px; }
  .found button:hover { background: var(--land-hover); }
  .found [aria-pressed='true'] { background: var(--land-on); }
  .more { border: 1px solid var(--ink-3); background: none; border-radius: 18px; padding: 0 12px; min-height: 36px; margin: 4px 0 8px; }
</style>
