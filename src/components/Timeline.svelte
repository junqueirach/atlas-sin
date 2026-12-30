<script lang="ts">
  import { SLOTS, slotOf, slotTime } from '../data/slots.ts';
  import { MERGED_SOURCES, SOURCES, type AnySource } from '../data/types.ts';
  import { viewOf } from '../data/view.ts';
  import { fmtDayTime, fmtHour, fmtWeekday, powerText } from '../lib/format.ts';
  import { t } from '../lib/i18n.ts';
  import { app } from '../lib/state.svelte.ts';
  import Hatch from './Hatch.svelte';

  const H = 64;
  let width = $state(0);
  const position = $derived(Math.max(0, (app.cursor ?? app.grid.end) - app.grid.start));
  const hourly = $derived(app.grid.rows.some(r => r?.kind === 'hourly'));
  const views = $derived(app.grid.rows.map(r => r && viewOf(r, app.area, hourly)));
  const peak = $derived(Math.max(1, ...views.map(v => v?.total ?? 0)));

  /** One column per half hour: a missing reading leaves a hole, nothing is drawn across it. */
  const areas = $derived.by(() => {
    const keys: readonly AnySource[] = hourly ? MERGED_SOURCES : SOURCES;
    const w = width / SLOTS;
    const floor = new Float64Array(SLOTS);
    return keys.map((source, k) => {
      let d = '';
      views.forEach((v, i) => {
        if (!v) return;
        const h = (v.bars[k]!.mw / peak) * (H - 2);
        if (h > 0) d += `M${(i * w).toFixed(2)} ${(H - floor[i]! - h).toFixed(1)}h${(w + 0.15).toFixed(2)}v${h.toFixed(1)}h-${(w + 0.15).toFixed(2)}z`;
        floor[i]! += h;
      });
      return { source, d };
    });
  });
  /** One mark for each half hour, however many readings were discarded in it. */
  const holes = $derived([...new Map(app.drops.filter(d => d.what !== 'day').map(d => [slotOf(d.t) - app.grid.start, d.what]))].map(([i, what]) => ({ i, what })).filter(h => h.i >= 0 && h.i < SLOTS));
  const days = $derived.by(() => {
    const out: { i: number; ms: number }[] = [];
    for (let i = 0; i < SLOTS; i++) { const ms = slotTime(app.grid.start + i); if (fmtHour(ms) === '00:00') out.push({ i, ms }); }
    return out;
  });
  const spoken = $derived.by(() => {
    const v = app.shown && viewOf(app.shown, app.area, hourly);
    return `${fmtDayTime(app.shownTime)}. ${v ? `${t('metric.generation')} ${powerText(v.total)}` : t('status.noData')}`;
  });
</script>

<section class="timeline" aria-label={t('a11y.timeline')}>
  <div class="buttons">
    <button class="icon step" onclick={() => app.step(-1)} aria-label={t('time.back')} title={t('time.back')}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13 4 6.500 10 13 16z" /></svg>
    </button>
    <button class="icon play" onclick={() => (app.playing ? app.pause() : app.play())} aria-label={t(app.playing ? 'time.pause' : 'time.play')} title={t(app.playing ? 'time.pause' : 'time.play')}>
      <svg viewBox="0 0 20 20" aria-hidden="true">{#if app.playing}<path d="M5 4h3.500v12H5zM11.500 4H15v12h-3.500z" />{:else}<path d="M6 3.500 16 10 6 16.500z" />{/if}</svg>
    </button>
    <button class="icon step" onclick={() => app.step(1)} aria-label={t('time.forward')} title={t('time.forward')}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 4l6.500 6L7 16z" /></svg>
    </button>
  </div>
  <div class="when">
    <strong>{fmtDayTime(app.shownTime)}</strong>
    <span>{t('time.zone')}</span>
  </div>
  <div class="track" bind:clientWidth={width}>
    <svg {width} height={H} aria-hidden="true">
      <defs><Hatch id="hatch-time" /></defs>
      {#each areas as a (a.source)}<path d={a.d} fill={a.source === 'dg' ? 'url(#hatch-time)' : `var(--${a.source})`} />{/each}
      {#each days as d (d.i)}<line x1={(d.i / SLOTS) * width} x2={(d.i / SLOTS) * width} y1="0" y2={H} />{/each}
      {#each holes as { i, what } (i)}<rect class="hole" x={(i / SLOTS) * width - 1} y={H - 5} width="4" height="5"><title>{t(what === 'reading' ? 'status.discarded' : 'status.flowsDropped')}</title></rect>{/each}
    </svg>
    <i class="head" style:left={`${((position + 0.5) / SLOTS) * 100}%`} aria-hidden="true"></i>
    <input type="range" min="0" max={SLOTS - 1} step="1" value={position} aria-label={t('time.last7')} aria-valuetext={spoken}
      oninput={e => { app.pause(); app.goTo(app.grid.start + Number(e.currentTarget.value)); }} onchange={() => app.writeUrl()} />
    <div class="days" aria-hidden="true">
      {#each days as d (d.i)}{#if d.i < SLOTS - 20}<span style:left={`${(d.i / SLOTS) * 100}%`}>{fmtWeekday(d.ms)}</span>{/if}{/each}
    </div>
  </div>
  <button class={['now', app.cursor === null && 'on']} aria-pressed={app.cursor === null} onclick={() => app.live()}>{t('time.live')}</button>
</section>

<style>
  .timeline { display: flex; align-items: center; gap: 16px; padding: 10px 20px 8px; background: var(--paper); border-top: 1px solid var(--line); }
  .buttons { display: flex; gap: 4px; }
  .icon { width: 40px; height: 40px; padding: 0; border: 1px solid var(--line); border-radius: 50%; background: none; display: grid; place-items: center; }
  .icon svg { width: 18px; height: 18px; fill: var(--ink); }
  .play { background: var(--ink); border-color: var(--ink); }
  .play svg { fill: var(--paper); }
  .when { width: 158px; line-height: 1.25; }
  .when strong { display: block; font-weight: 650; }
  .when span { font-size: 13px; color: var(--ink-2); }
  .track { position: relative; flex: 1; min-width: 0; height: 84px; }
  .track svg { position: absolute; top: 0; left: 0; width: 100%; background: var(--track); }
  line { stroke: var(--paper); stroke-width: 1; }
  .hole { fill: var(--ink); }
  .head { position: absolute; top: -4px; width: 2px; height: 72px; margin-left: -1px; background: var(--ink); box-shadow: 0 0 0 1.500px var(--paper); pointer-events: none; }
  .head::after { content: ''; position: absolute; top: -3px; left: -5px; width: 12px; height: 12px; border-radius: 50%; background: var(--ink); border: 2px solid var(--paper); box-sizing: border-box; }
  input { position: absolute; inset: -4px 0 auto; width: 100%; height: 72px; margin: 0; opacity: 0; cursor: ew-resize; }
  .track:has(input:focus-visible) svg { outline: 3px solid var(--focus); outline-offset: 2px; }
  .days { position: absolute; top: 66px; left: 0; right: 0; font-size: 12px; color: var(--ink-2); }
  .days span { position: absolute; padding-left: 3px; white-space: nowrap; }
  .now { min-height: 40px; padding: 0 16px; border: 1px solid var(--ink-3); border-radius: 20px; background: none; white-space: nowrap; }
  .now.on { background: var(--ink); color: var(--paper); border-color: var(--ink); }
  @media (max-width: 760px) {
    .timeline { display: grid; grid-template-columns: auto 1fr auto; gap: 6px 12px; padding: 8px 14px 6px; }
    .step, .days { display: none; }
    .when { width: auto; }
    .track { grid-column: 1 / -1; grid-row: 2; height: 66px; }
  }
</style>
