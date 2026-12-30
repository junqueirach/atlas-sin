<script lang="ts">
  // Plants and lines, inside the map's SVG. The lists in the panel are the way in for the keyboard and screen readers.
  import type { Plant } from '../data/plants.ts';
  import { energyText, powerText } from '../lib/format.ts';
  import { files } from '../lib/remote.svelte.ts';
  import { app } from '../lib/state.svelte.ts';
  import { classesOf, type Station } from '../data/stations.ts';
  import { typeOf } from '../lib/types.ts';
  import { LINE, VOLTAGES } from '../lib/voltages.ts';

  let { xy, scale, small, width, height, zoom }: { width: number; height: number; zoom: number; xy: (ll: [number, number]) => { x: number; y: number }; scale: number; small: boolean } = $props();
  const f = $derived(files.plants.value);
  const thin = $derived(small ? 0.65 : 1);
  const wires = $derived(VOLTAGES.filter(c => f && app.lines.includes(c)).reverse().map(c => ({ c, d: f!.lines.filter(l => l.c === c).map(l => { const a = xy(l.a), b = xy(l.b); return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`; }).join('') })));
  const lost = $derived(app.plants === 'lost');
  const value = (p: Plant) => (lost ? (p.lost ?? 0) : p.mw);
  const text = (p: Plant) => (lost ? energyText(p.lost ?? 0) : powerText(p.mw));
  // Area follows the value. One scale for the whole country, so that a region looks the same when chosen.
  const top = $derived(Math.max(1, ...(f?.plants ?? []).map(value)));
  const dots = $derived((f?.plants ?? []).filter(p => (p.id === app.pick || app.types.includes(typeOf(p))) && value(p) > 0).map(p => ({ p, ...xy(p.at), r: Math.max((small ? 1.2 : 1.6) * Math.sqrt(zoom), Math.sqrt(value(p) / top) * (lost ? 40 : 30) * scale * Math.sqrt(zoom)), dim: app.area !== 'BR' && p.region !== app.area })).filter(d => zoom === 1 || (d.x > -60 && d.x < width + 60 && d.y > -60 && d.y < height + 60)).sort((a, b) => b.r - a.r));
  /** Names for the largest, where they fit. */
  const names = $derived.by(() => {
    const out: { p: Plant; x: number; y: number; w: number }[] = [];
    const top3 = dots.filter(d => !d.dim)[2]?.r ?? 0;
    for (const d of dots) {
      if (d.dim || out.length >= (small ? 3 : 6) * Math.min(3, zoom)) continue;
      const w = d.p.name.length * 7 + 10, x = d.x, y = d.y - d.r - 20;
      if (x - w / 2 < 4 || x + w / 2 > width - 4 || y < 14 || out.some(o => Math.abs(o.x - x) < (o.w + w) / 2 && Math.abs(o.y - y) < 36)) continue;
      // Not across another large circle, unless this is one of the very largest.
      if (d.r < top3 && dots.some(o => o !== d && o.r > 8 && Math.abs(o.x - x) < o.r + w / 2 - 6 && Math.abs(o.y - y - 2) < o.r + 14)) continue;
      out.push({ p: d.p, x, y, w });
    }
    return out;
  });
  const picked = $derived(dots.find(d => d.p.id === app.pick) ?? null);

  const line = (l: { a: [number, number]; b: [number, number] }) => { const a = xy(l.a), b = xy(l.b); return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`; };
  /** Substations that share a voltage with the lines switched on, and the one chosen. */
  const known = $derived(app.stations ? files.stations.value?.stations ?? [] : []);
  const chosen = $derived(known.find(s => s.id === app.station) ?? null);
  const squares = $derived(known.filter(s => s === chosen || [...classesOf(s)].some(c => app.lines.includes(c))).map(s => ({ s, ...xy(s.at), half: Math.min(7, (s.kv[0]! >= 500 ? 2.6 : 1.9) * (small ? 0.6 : 1) * zoom ** 0.45), dim: app.area !== 'BR' && s.region !== app.area }))
    .filter(d => d.x > -20 && d.x < width + 20 && d.y > -20 && d.y < height + 20).reverse());
  const linked = $derived(chosen && f ? f.lines.filter(l => [l.a, l.b].some(p => p[0] === chosen.at[0] && p[1] === chosen.at[1])).map(line).join('') : '');
  const mark = $derived(squares.find(d => d.s === chosen) ?? null);
  const kvs = (s: Station) => `${s.kv.join(' / ')} kV`;
  let overStation = $state<string | null>(null);
  const tipStation = $derived(squares.find(d => d.s.id === overStation && d.s !== chosen) ?? null);
  /** The substation under a point. It lies over the circles, so it is asked first. */
  export function findStation(x: number, y: number): string | null {
    let best: string | null = null, reach = small ? 13 : 7;
    for (const d of squares) { const gap = Math.max(Math.abs(d.x - x), Math.abs(d.y - y)) - d.half / 2; if (!d.dim && gap < reach) { reach = gap; best = d.s.id; } }
    return best;
  }

  let over = $state<string | null>(null);
  const tip = $derived(dots.find(d => d.p.id === over) ?? null);
  /** The dot under a point: the smallest that holds it, or else the nearest edge within reach of a finger. */
  export function find(x: number, y: number): string | null {
    let best: string | null = null, score = small ? 14 : 8;
    for (const d of dots) {
      if (d.dim) continue;
      const gap = Math.hypot(d.x - x, d.y - y) - d.r, s = gap <= 0 ? d.r / 1000 - 1 : gap;
      if (s < score) { score = s; best = d.p.id; }
    }
    return best;
  }
  export function hover(x: number, y: number): boolean { overStation = findStation(x, y); over = overStation ? null : find(x, y); return (overStation ?? over) !== null; }
  export function leave(): void { over = overStation = null; }
</script>

<g aria-hidden="true" class="layer">
  {#each wires as w (w.c)}<path class="wire" data-kv={w.c} d={w.d} stroke-width={LINE[w.c].w * thin} stroke-dasharray={LINE[w.c].dash} />{#if LINE[w.c].gap}<path class="wire gap" d={w.d} stroke-width={LINE[w.c].gap! * thin} />{/if}{/each}
  {#each dots as d (d.p.id)}<circle class={d.dim ? 'dim' : ''} cx={d.x} cy={d.y} r={d.r} fill={`var(--${d.p.kind})`} />{/each}
  {#if linked}<path class="linked" d={linked} />{/if}
  {#each squares as d (d.s.id)}<rect class={['station', d.dim && 'far']} x={d.x - d.half} y={d.y - d.half} width={2 * d.half} height={2 * d.half} />{/each}
  {#if mark}<rect class="mark" x={mark.x - mark.half - 4} y={mark.y - mark.half - 4} width={2 * mark.half + 8} height={2 * mark.half + 8} /><text class="tip" x={mark.x} y={mark.y - mark.half - 24}>{mark.s.name}<tspan x={mark.x} dy="15" class="v">{kvs(mark.s)}</tspan></text>{/if}
  {#if picked}<circle class="ring" cx={picked.x} cy={picked.y} r={picked.r + 4} />{/if}
  {#each (mark || tipStation ? [] : names).filter(n => !tip || n.p.id !== tip.p.id && Math.hypot(n.x - tip.x, n.y - tip.y + tip.r) > 90) as n (n.p.id)}<text x={n.x} y={n.y}>{n.p.name}<tspan x={n.x} dy="15" class="v">{text(n.p)}</tspan></text>{/each}
  {#if tip}<circle class="ring" cx={tip.x} cy={tip.y} r={tip.r + 3} /><text class="tip" x={tip.x} y={tip.y - tip.r - 22}>{tip.p.name}<tspan x={tip.x} dy="15" class="v">{text(tip.p)}</tspan></text>{/if}
  {#if tipStation}<rect class="mark" x={tipStation.x - tipStation.half - 3} y={tipStation.y - tipStation.half - 3} width={2 * tipStation.half + 6} height={2 * tipStation.half + 6} /><text class="tip" x={tipStation.x} y={tipStation.y - tipStation.half - 22}>{tipStation.s.name}<tspan x={tipStation.x} dy="15" class="v">{kvs(tipStation.s)}</tspan></text>{/if}
</g>

<style>
  .layer { pointer-events: none; }
  circle { fill-opacity: 0.72; stroke: var(--land); stroke-width: 0.8; }
  .dim { fill-opacity: 0.12; stroke: none; }
  .station { fill: var(--paper); stroke: var(--ink); stroke-width: 1.1; }
  .far { opacity: 0.25; }
  .mark { fill: none; stroke: var(--ink); stroke-width: 2; }
  .linked { fill: none; stroke: var(--ink); stroke-width: 3; stroke-opacity: 0.85; }
  .ring { fill: none; stroke: var(--ink); stroke-width: 2; }
  text { text-anchor: middle; font-size: 13px; font-weight: 600; fill: var(--ink); paint-order: stroke; stroke: var(--halo); stroke-width: 3.5px; stroke-linejoin: round; }
  .v { font-weight: 400; }
  .tip { stroke-width: 8px; stroke: var(--paper); }
</style>
