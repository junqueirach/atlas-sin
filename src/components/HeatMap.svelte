<script lang="ts">
  // Hour of the day against month. Left and right move the month, up and down the hour.
  import { dateMs, fmtMonthYear, inside, powerText } from '../lib/format.ts';

  import { t } from '../lib/i18n.ts';
  import Save from './Save.svelte';

  let { label, rows, save }: { label: string; rows: { d: string; mw: number[] }[]; save?: { title: string; source: string } } = $props();
  let svg = $state<SVGSVGElement>();
  const LEFT = 40, ROW = 7, HEIGHT = 24 * ROW;
  let width = $state(0);
  let at = $state<{ m: number; h: number } | null>(null);
  const top = $derived(Math.max(1, ...rows.flatMap(r => r.mw)));
  const step = $derived((width - LEFT) / Math.max(1, rows.length));
  const last = $derived.by(() => { const m = rows.length - 1, mw = rows[m]?.mw ?? [0]; return { m, h: mw.indexOf(Math.max(...mw)) }; });
  const sel = $derived(at && at.m < rows.length ? at : last);
  const hour = (h: number) => `${String(h).padStart(2, '0')}:00`;
  const read = $derived(rows[sel.m] ? { when: `${fmtMonthYear(dateMs(rows[sel.m]!.d))}, ${hour(sel.h)}–${hour((sel.h + 1) % 24)}`, value: powerText(rows[sel.m]!.mw[sel.h]!) } : null);
  const shade = (v: number) => `color-mix(in oklab, var(--cut) ${Math.round((v / top) * 100)}%, var(--track))`;
  const clamp = (v: number, hi: number) => Math.max(0, Math.min(hi, v));
  const point = (e: PointerEvent) => { const b = (e.currentTarget as HTMLElement).getBoundingClientRect(); at = { m: clamp(Math.floor((e.clientX - b.left - LEFT) / step), rows.length - 1), h: clamp(Math.floor((e.clientY - b.top) / ROW), 23) }; };
  const key = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (!d) return;
    e.preventDefault();
    at = { m: sel.m, h: clamp(sel.h + d, 23) };
  };
</script>

<div class="read" aria-hidden="true">{#if read}<span>{read.when}</span> <b>{read.value}</b>{/if}</div>
<div class="plot" bind:clientWidth={width} style:height={`${HEIGHT + 18}px`}>
  {#if width > 0}
    <svg bind:this={svg} {width} height={HEIGHT + 18} aria-hidden="true">
      {#each rows as r, m (r.d)}{#each r.mw as v, h (h)}<rect x={LEFT + m * step} y={h * ROW} width={step + 0.3} height={ROW + 0.3} fill={shade(v)} />{/each}{/each}
      {#each [0, 6, 12, 18] as h (h)}<text x={LEFT - 6} y={h * ROW + 10} text-anchor="end">{hour(h)}</text>{/each}
      {#each rows as r, m (r.d)}{#if r.d.endsWith('-01')}<text x={inside(LEFT + m * step, r.d.slice(0, 4), width)} y={HEIGHT + 14}>{r.d.slice(0, 4)}</text>{/if}{/each}
      <rect class="sel" x={LEFT + sel.m * step - 0.5} y={sel.h * ROW - 0.5} width={step + 1} height={ROW + 1} />
    </svg>
  {/if}
  <input type="range" min="0" max={Math.max(0, rows.length - 1)} value={sel.m} aria-label={label} aria-valuetext={read ? `${read.when}: ${read.value}` : ''}
    oninput={e => (at = { m: Number(e.currentTarget.value), h: sel.h })} onkeydown={key} onpointermove={point} onpointerdown={point} onpointerleave={() => (at = null)} onblur={() => (at = null)} />
</div>
<div class="scale" aria-hidden="true"><span>0</span><i></i><span>{powerText(top)}</span></div>
{#if save}{const s = $derived(save)}<div class="tool"><Save {svg} table={() => ({ title: s.title, source: s.source, note: `${t("chart.peak", { value: powerText(top) })}. ${t("curt.hoursNote")}`, head: [t('save.time'), ...Array.from({ length: 24 }, (_, h) => `${hour(h)} (MW)`)], rows: rows.map(r => [r.d, ...r.mw.map(Math.round)]) })} /></div>{/if}

<style>
  .read { font-size: 13px; color: var(--ink-2); display: flex; gap: 8px; margin-bottom: 4px; }
  .read b { color: var(--ink); font-weight: 600; }
  .tool { display: flex; }
  .plot { position: relative; }
  svg { position: absolute; inset: 0; width: 100%; }
  text { font-size: 12px; fill: var(--ink-2); }
  .sel { fill: none; stroke: var(--ink); stroke-width: 1.6; }
  input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: crosshair; touch-action: pan-y; }
  .plot:has(input:focus-visible) { outline: 3px solid var(--focus); outline-offset: 2px; }
  .scale { display: flex; align-items: center; justify-content: flex-end; gap: 6px; font-size: 12px; color: var(--ink-2); margin: 4px 0 10px; }
  .scale i { width: 90px; height: 8px; background: linear-gradient(90deg in oklab, var(--track), var(--cut)); }
</style>
