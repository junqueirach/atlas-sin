<script lang="ts">
  import { REASONS } from '../data/files.ts';
  import { cutShare, type Cut } from '../data/summary.ts';
  import { energyText, inside, share } from '../lib/format.ts';
  import Save from './Save.svelte';
  import { t } from '../lib/i18n.ts';

  let { label, rows, when, ticks, mark = null, height = 110, save }: { label: string; rows: { d: string; cut: Cut }[]; when: (d: string) => string; ticks: { i: number; label: string }[]; mark?: { i: number; label: string } | null; height?: number; save?: { title: string; source: string } } = $props();
  const rate = (c: Cut) => { const s = cutShare(c); return s === null ? t('status.noData') : share(s); };
  let svg = $state<SVGSVGElement>();
  let width = $state(0);
  const used = $derived(REASONS.filter(r => rows.some(x => x.cut.by[r] > 0)));
  let at = $state<number | null>(null);
  const peak = $derived(Math.max(1, ...rows.map(r => r.cut.lost)));
  const step = $derived(width / Math.max(1, rows.length));
  const gap = $derived(step > 6 ? 2 : step > 3 ? 1 : 0);
  const index = $derived(Math.min(rows.length - 1, at ?? rows.length - 1));
  const row = $derived(rows[index]);
  const parts = (c: Cut) => { let y = height; return REASONS.flatMap(r => { const h = (c.by[r] / peak) * (height - 6); if (h <= 0) return []; y -= h; return [{ r, y, h }]; }); };
  const spoken = $derived(row ? `${when(row.d)}: ${energyText(row.cut.lost)}, ${rate(row.cut)}` : '');
  const move = (e: PointerEvent) => { const b = (e.currentTarget as HTMLElement).getBoundingClientRect(); at = Math.max(0, Math.min(rows.length - 1, Math.floor((e.clientX - b.left) / step))); };
</script>

<div class="read" aria-hidden="true">{#if row}<span>{when(row.d)}</span> <b>{energyText(row.cut.lost)}</b> <span>{rate(row.cut)}</span>{/if}<span class="peak">{t('chart.peak', { value: energyText(peak) })}</span></div>
<div class="plot" bind:clientWidth={width} style:height={`${height + 18}px`}>
  <svg bind:this={svg} {width} height={height + 18} aria-hidden="true">
    <line x1="0" x2={width} y1={height} y2={height} />
    {#each rows as r, i (r.d)}{#each parts(r.cut) as p (p.r)}<rect x={i * step} y={p.y} width={Math.max(0.8, step - gap)} height={Math.max(0.3, p.h - (p.h > 3 ? 1 : 0))} fill={`var(--r-${p.r})`} opacity={at === null || at === i ? 1 : 0.45} />{/each}{/each}
    {#if mark}<line class="mark" x1={mark.i * step} x2={mark.i * step} y1="0" y2={height} /><text x={mark.i * step - 5} y="11" text-anchor="end">{mark.label}</text>{/if}
    {#each ticks as k (k.i)}<text x={inside(k.i * step, k.label, width)} y={height + 14}>{k.label}</text>{/each}
  </svg>
  <input type="range" min="0" max={Math.max(0, rows.length - 1)} value={index} aria-label={label} aria-valuetext={spoken}
    oninput={e => (at = Number(e.currentTarget.value))} onpointermove={move} onpointerleave={() => (at = null)} onblur={() => (at = null)} />
</div>
{#if save}{const s = $derived(save)}<div class="tool"><Save {svg} legend={used.map(r => ({ label: t(`curt.${r}`), color: `var(--r-${r})` }))}
  table={() => ({ title: s.title, source: s.source, note: `${t('curt.notGenerated')}: ${t('chart.peak', { value: energyText(peak) })}`, head: [t('save.time'), ...used.map(r => `${t(`curt.${r}`)} (MWh)`), `${t('metric.generation')} (MWh)`], rows: rows.map(x => [x.d, ...used.map(r => x.cut.by[r]), x.cut.gen]) })} /></div>{/if}

<style>
  .read { font-size: 13px; color: var(--ink-2); display: flex; gap: 8px; }
  .read b { color: var(--ink); font-weight: 600; }
  .peak { margin-left: auto; white-space: nowrap; }
  .tool { display: flex; }
  .plot { position: relative; margin-bottom: 8px; }
  svg { position: absolute; inset: 0; width: 100%; }
  line { stroke: var(--ink-3); }
  .mark { stroke: var(--ink-2); stroke-dasharray: 3 3; }
  text { font-size: 12px; fill: var(--ink-2); }
  input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: crosshair; touch-action: pan-y; }
  .plot:has(input:focus-visible) { outline: 3px solid var(--focus); outline-offset: 2px; }
</style>
