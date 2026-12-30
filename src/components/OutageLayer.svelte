<script lang="ts">
  // States that lost supply in the event chosen. A record of the past: the caption carries its date.
  import type { GeoPath } from 'd3-geo';
  import { geoCentroid } from 'd3-geo';
  import states from '../geo/states.json';
  import { fmtDay, fmtHour, powerText } from '../lib/format.ts';
  import { t } from '../lib/i18n.ts';
  import { outages } from '../lib/outages.svelte.ts';

  let { path, xy, small }: { path: GeoPath; xy: (ll: [number, number]) => { x: number; y: number }; small: boolean } = $props();
  const e = $derived(outages.shown), x = $derived(outages.loss);
  const top = $derived(Math.max(1, x?.states[0]?.mw ?? 1));
  const red = $derived(new Map(x?.states.map(s => [s.uf, s.mw])));
  const AT: Record<string, [number, number]> = { GO: [-50, -16.4], PA: [-53, -4.4], AM: [-64.5, -4.6], MA: [-45.2, -5.2], RJ: [-42.3, -21.9], ES: [-40.2, -19.6] };
  const names = $derived.by(() => {
    const out: { uf: string; mw: number; x: number; y: number }[] = [];
    for (const s of x?.states ?? []) {
      const f = states.features.find(f => f.properties.uf === s.uf);
      if (!f) continue;
      const p = xy(AT[s.uf] ?? geoCentroid(f as never));
      if (!out.some(o => Math.abs(o.x - p.x) < (small ? 46 : 58) && Math.abs(o.y - p.y) < (small ? 26 : 32))) out.push({ ...s, ...p });
    }
    return out;
  });
</script>

{#if e && x}
  <g class="layer" aria-hidden="true">
    {#each states.features.filter(f => red.has(f.properties.uf)) as f (f.properties.uf)}<path data-out={f.properties.uf} d={path(f as never)} fill-opacity={0.22 + 0.6 * Math.sqrt(red.get(f.properties.uf)! / top)} />{/each}
    {#each names as n (n.uf)}<text class={[small && 'small']} x={n.x} y={n.y}>{n.uf}<tspan x={n.x} dy={small ? 13 : 15}>{powerText(n.mw)}</tspan></text>{/each}
    <text class="when" x={small ? 10 : 24} y={small ? 22 : 36}>{t('out.caption', { date: fmtDay(Date.parse(e.t)), time: fmtHour(Date.parse(e.t)) })}<tspan x={small ? 10 : 24} dy={small ? 17 : 21} class="past">{t('out.past')}</tspan></text>
  </g>
{/if}

<style>
  .layer { pointer-events: none; }
  path { fill: var(--out); stroke: var(--paper); stroke-width: 1; }
  text { text-anchor: middle; font-size: 13px; font-weight: 650; fill: var(--ink); paint-order: stroke; stroke: var(--halo); stroke-width: 3.5px; stroke-linejoin: round; }
  .small { font-size: 11px; }
  .when { text-anchor: start; font-size: 18px; stroke: var(--sea); }
  .past { font-size: 14px; font-weight: 500; }
  @media (max-width: 760px) { .when { font-size: 15px; } .past { font-size: 13px; } }
</style>
