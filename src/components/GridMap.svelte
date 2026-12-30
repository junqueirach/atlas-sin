<script lang="ts">
  import { untrack } from 'svelte';
  import { geoAzimuthalEqualArea, geoPath } from 'd3-geo';
  import type { FeatureCollection } from 'geojson';
  import neighbours from '../geo/neighbours.json';
  import states from '../geo/states.json';
  import subsystems from '../geo/subsystems.json';
  import { REGIONS } from '../data/types.ts';
  import type { AnySource, Country, Region } from '../data/types.ts';
  import { viewOf } from '../data/view.ts';
  import { at, curve, flowWidth, JUNCTION, MIN_FLOW, pathOf, reversed, ROUTES, valueOf, type Curve } from '../lib/flows.ts';
  import { sumCuts, cutShare, lastOf } from '../data/summary.ts';
  import { energyText, fmtDayShort, fmtDayTime, percent, power, powerText, price, share } from '../lib/format.ts';
  import { lang, t } from '../lib/i18n.ts';
  import { files } from '../lib/remote.svelte.ts';
  import { app, pldStale } from '../lib/state.svelte.ts';
  import PlantLayer from './PlantLayer.svelte';
  import OutageLayer from './OutageLayer.svelte';
  import Hatch from './Hatch.svelte';

  const LABELS: { id: Region; at: [number, number] }[] = [
    { id: 'N', at: [-61.2, -4.6] }, { id: 'NE', at: [-40.2, -10.2] }, { id: 'SE', at: [-56.0, -15.4] }, { id: 'S', at: [-44.2, -28.6] },
  ];
  const COUNTRY_AT = { ARG: [-63.6, -29.2], PRY: [-60.2, -22.6], URY: [-56.2, -33.2], BOL: [-64.8, -17.2], PER: [-75, -10.5], COL: [-72.8, 3.6], VEN: [-65.5, 7], CHL: [-70.4, -27], GUY: [-59, 5], SUR: [-56, 4.1], GUF: [-52.4, 6.4], ECU: [-78.4, -1.5] } as Record<string, [number, number]>;
  const land = subsystems as unknown as FeatureCollection;

  let width = $state(0), height = $state(0);
  // Zoom, on the plants tab only: the other maps have nothing smaller to show.
  let view = $state.raw({ k: 1, x: 0, y: 0 });
  const zoomable = $derived(app.tab === 'plants');
  /** Where the plant or substation chosen is. */
  const target = $derived(!zoomable ? null : app.pick ? (files.plants.value?.plants.find(p => p.id === app.pick)?.at ?? null) : app.station ? (files.stations.value?.stations.find(s => s.id === app.station)?.at ?? null) : null);
  const lens = $derived(zoomable ? view : { k: 1, x: 0, y: 0 });
  const MAX = 14;
  function look(k: number, x: number, y: number) {
    k = Math.min(MAX, Math.max(1, k));
    view = { k, x: Math.min(0, Math.max(width * (1 - k), x)), y: Math.min(0, Math.max(height * (1 - k), y)) };
  }
  /** The point under (px, py) stays where it is. */
  function zoomAt(px: number, py: number, by: number) {
    const k = Math.min(MAX, Math.max(1, view.k * by)), f = k / view.k;
    look(k, px - (px - view.x) * f, py - (py - view.y) * f);
  }
  const step = (by: number) => {
    const p = target && lensed(target);
    if (p && p.x > 0 && p.x < width && p.y > 0 && p.y < height) zoomAt(p.x, p.y, by); else zoomAt(width / 2, height / 2, by);
  };
  const lensed = (ll: [number, number]) => { const p = xy(ll); return { x: p.x * lens.k + lens.x, y: p.y * lens.k + lens.y }; };
  const fingers = new Map<number, { x: number; y: number }>();
  let dragged = false;
  function down(e: PointerEvent) {
    if (!zoomable || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const [x, y] = spot(e);
    if (!fingers.size) dragged = false;
    fingers.set(e.pointerId, { x, y });
  }
  function move(e: PointerEvent) {
    // The button was let go outside the map.
    if (e.pointerType === 'mouse' && !e.buttons) fingers.delete(e.pointerId);
    const [x, y] = spot(e), was = fingers.get(e.pointerId);
    if (!was) { near = layer?.hover(x, y) ?? false; return; }
    const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
    if (!other && !dragged && Math.hypot(x - was.x, y - was.y) < 5) return;
    if (!other && view.k === 1) return;
    if (!dragged) { dragged = true; layer?.leave(); }
    // Only once it is a drag: a captured click would no longer reach the region under it.
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    if (other) {
      const before = Math.hypot(was.x - other.x, was.y - other.y), after = Math.hypot(x - other.x, y - other.y);
      if (before > 0) zoomAt((x + other.x) / 2, (y + other.y) / 2, after / before);
      look(view.k, view.x + (x - was.x) / 2, view.y + (y - was.y) / 2);
    } else look(view.k, view.x + x - was.x, view.y + y - was.y);
    fingers.set(e.pointerId, { x, y });
  }
  const up = (e: PointerEvent) => { fingers.delete(e.pointerId); };
  function wheel(e: WheelEvent) {
    if (!zoomable) return;
    e.preventDefault();
    zoomAt(...spot(e), Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0018)));
  }
  // A plant chosen in the list comes into sight.
  $effect(() => {
    const p = target;
    if (p && projection) untrack(() => {
      const at = lensed(p);
      if (view.k > 1 && (at.x < 20 || at.x > width - 20 || at.y < 20 || at.y > height - 20)) { const q = xy(p); look(view.k, width / 2 - q.x * view.k, height / 2 - q.y * view.k); }
    });
  });
  $effect(() => { void width; void height; untrack(() => look(view.k, view.x, view.y)); });
  let layer = $state<PlantLayer>();
  let near = $state(false);
  const spot = (e: MouseEvent): [number, number] => { const b = (e.currentTarget as Element).getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  /** A click on a plant is not a click on the region behind it. */
  function choose(e: MouseEvent) { if (dragged) { dragged = false; e.stopPropagation(); return; } if (!e.detail) return; const s = layer?.findStation(...spot(e)), id = s ?? layer?.find(...spot(e)); if (id) { e.stopPropagation(); if (s) app.chooseStation(s); else app.choose(id); } }
  let canvas = $state<HTMLCanvasElement>();
  const small = $derived(width < 560);

  const projection = $derived.by(() => {
    if (!width || !height) return null;
    const p = geoAzimuthalEqualArea().rotate([54, 14]);
    const side = small ? 6 : 28;
    p.fitExtent([[side, side], [width - side, height - (small ? 6 : 16)]], land);
    // The neighbours are cut at 40 S: never show that edge.
    const edge = p([-60, -39.6])![1];
    if (edge < height) { const [x, y] = p.translate(); p.translate([x, y + Math.min(height - edge, (p([-60, 6])![1])*-1 + height)]); }
    return p;
  });
  const path = $derived(projection && geoPath(projection).digits(1));
  const xy = (ll: [number, number]) => { const [x, y] = projection!(ll)!; return { x, y }; };
  /** 1 on a desktop window, smaller on a phone. */
  const scale = $derived(projection ? Math.min(1.15, Math.max(0.55, (xy([-50, -20]).y - xy([-50, -10]).y) / 180)) : 1);

  /** The neighbours ONS reports on. They keep their place on the map when nothing flows. */
  const TRADE: Record<string, Country> = { ARG: 'AR', PRY: 'PY', URY: 'UY' };
  const trade = (iso: string) => {
    const c = TRADE[iso];
    if (!c || !reading) return null;
    const mw = reading.exchange?.countries[c] ?? null;
    return mw === null ? t('status.noData') : Math.abs(mw) < MIN_FLOW ? t('flow.none') : t(mw > 0 ? 'flow.brExports' : 'flow.brImports', { value: powerText(Math.abs(mw)) });
  };

  const reading = $derived(app.replay ? app.shown : null);
  const routes = $derived(projection ? ROUTES.map(r => ({ r, c: curve(xy(r.a), xy(r.c), xy(r.b), r.a === JUNCTION ? 9 : 0, r.b === JUNCTION ? 9 : 0) })) : []);
  const flows = $derived.by(() => {
    const x = reading?.exchange;
    if (!x) return [];
    return routes.flatMap(({ r, c }) => {
      const mw = valueOf(x, r.id);
      if (Math.abs(mw) < MIN_FLOW) return [];
      const way: Curve = mw >= 0 ? c : reversed(c);
      const w = flowWidth(mw, scale);
      const head = Math.min(way.length * 0.4, w * 0.9 + 6 * scale);
      const mid = at(way, way.length / 2);
      return [{ id: r.id, mw: Math.abs(mw), way, w, head, tip: at(way, way.length), neck: at(way, way.length - head), text: { x: mid.x + r.text[0] * scale, y: mid.y + r.text[1] * scale, anchor: r.anchor } }];
    });
  });

  const barWidth = $derived(small ? 78 : 118);
  const labels = $derived(projection ? LABELS.map(l => {
    const v = reading && viewOf(reading, l.id, app.merged);
    let x = 0;
    const span = v ? v.bars.reduce((s, b) => s + b.mw, 0) : 0;
    const parts = v ? v.bars.map(b => { const w = span ? (b.mw / span) * barWidth : 0; const p = { source: b.source, x, w }; x += w; return p; }) : [];
    const p = xy(l.at);
    // Phones: the names are wide for the map, so two labels move clear of the flows.
    return { ...l, x: p.x + (small ? { N: 0, NE: -8, SE: -29, S: 0 }[l.id] : 0), y: p.y, v, parts };
  }) : []);
  const fill = (s: AnySource) => (s === 'dg' ? 'url(#hatch-map)' : `var(--${s})`);
  const balance = (net: number | null) => net === null ? `${t('metric.balance')}: ${t('status.noData').toLowerCase()}`
    : Math.abs(net) < MIN_FLOW ? t('flow.balanced') : `${t(net > 0 ? 'flow.exporting' : 'flow.importing')} ${powerText(Math.abs(net))}`;
  // The other tabs: one figure per region, from their own files.
  const tanks = $derived.by(() => {
    const f = files.reservoirs.value;
    if (app.tab !== 'reservoirs' || !f || !projection) return [];
    // Area follows capacity: the side grows with the square root.
    const unit = (150 * scale) / Math.sqrt(f.regions.SE.max);
    const where: Record<Region, [number, number]> = { N: [-59, -4.6], NE: small ? [-45, -9.4] : [-41.6, -8.8], SE: small ? [-54.6, -17.6] : [-51.4, -17.4], S: [-52.6, -28] };
    return REGIONS.map(id => ({ id, ...xy(where[id]), side: Math.sqrt(f.regions[id].max) * unit, pct: f.regions[id].pct, inflow: lastOf(f.inflow[id]) }));
  });
  const marketFile = $derived(files.pld.value && !pldStale(files.pld.value, app.now) ? { p: files.pld.value, name: 'PLD' } : files.cmo.value ? { p: files.cmo.value, name: 'CMO' } : null);
  const facts = $derived.by((): { id: Region; big: string; small: string }[] => {
    if (app.tab === 'market') {
      if (!marketFile) return [];
      const { p, name } = marketFile;
      // The hour now running, when the file reaches it; otherwise its last value.
      const i = Math.min(p.regions.SE.length - 1, Math.floor((app.now - Date.parse(p.start)) / (p.stepMin * 60e3)));
      const ms = Date.parse(p.start) + i * p.stepMin * 60e3;
      const when = small ? fmtDayShort(ms) : fmtDayTime(ms);
      return REGIONS.map(id => { const v = p.regions[id][i]; return { id, big: v == null ? t('status.noData') : price(v), small: `${name}, ${when}` }; });
    }
    const f = files.curtailment.value;
    if (app.tab !== 'curtailment' || !f) return [];
    const days = f.days.filter(d => d.d.startsWith(f.ranking.month));
    return REGIONS.map(id => { const c = sumCuts(days, id, app.plant), s = cutShare(c); return { id, big: s === null ? t('status.noData') : energyText(c.lost), small: s === null ? '' : small ? share(s) : `${t('curt.share')}: ${share(s)}` }; });
  });
  const discs = $derived.by(() => {
    const f = files.curtailment.value;
    if (app.tab !== 'curtailment' || !f) return {} as Record<Region, number>;
    const days = f.days.filter(d => d.d.startsWith(f.ranking.month));
    const lost = REGIONS.map(id => sumCuts(days, id, app.plant).lost), top = Math.max(1, ...lost);
    return Object.fromEntries(REGIONS.map((id, i) => [id, Math.sqrt(lost[i]! / top) * 62 * scale])) as Record<Region, number>;
  });
  const describe = (id: Region) => {
    const tank = tanks.find(x => x.id === id), fact = facts.find(x => x.id === id);
    if (!app.replay) return `${t('a11y.selectRegion', { region: t(`region.${id}`) })}. ${app.tab === 'plants' || app.tab === 'outages' ? '' : tank ? `${t('res.stored')} ${percent(tank.pct)}` : fact ? `${fact.big}. ${fact.small}` : t('status.noData')}`;
    const v = labels.find(l => l.id === id)?.v;
    return `${t('a11y.selectRegion', { region: t(`region.${id}`) })}. ${v ? `${t('metric.generation')} ${powerText(v.total)}. ${balance(v.net)}` : t('status.noData')}`;
  };
  function key(e: KeyboardEvent, id: Region) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); app.select(id); }
  }

  // Chevrons travel along each flow at one speed, whatever the MW.
  const SPEED = 26, GAP = 22;
  let still = $state(matchMedia('(prefers-reduced-motion: reduce)').matches);
  $effect(() => {
    const m = matchMedia('(prefers-reduced-motion: reduce)');
    const f = () => { still = m.matches; };
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  });
  // Read by the drawing loop without restarting it, so that the chevrons do not jump at each replay step.
  let current: typeof flows = [];
  $effect(() => { current = flows; if (still) draw(0); });
  let phase = 0;
  let paper = '', ink = '', frames = 0;
  function draw(ms: number) {
    const g = canvas?.getContext('2d');
    if (!g || !canvas) return;
    phase = (phase + (ms / 1000) * SPEED) % GAP;
    const ratio = devicePixelRatio;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, width, height);
    // Reading styles is slow: twice a second is enough to follow a change of theme.
    if (still || frames++ % 30 === 0) {
      const css = getComputedStyle(canvas);
      paper = css.getPropertyValue('--on-flow');
      ink = css.getPropertyValue('--flow');
    }
    g.lineCap = g.lineJoin = 'round';
    for (const f of current) {
      const inside = f.w >= 4;
      const half = inside ? Math.max(1.5, f.w * 0.27) : 3.4;
      g.strokeStyle = inside ? paper : ink;
      g.lineWidth = inside ? Math.min(1.8, 0.9 + f.w * 0.08) : 1.5;
      g.beginPath();
      for (let d = phase + 4; d < f.way.length - f.head - 2; d += GAP) {
        const p = at(f.way, d), c = Math.cos(p.angle), s = Math.sin(p.angle);
        g.moveTo(p.x - half * c - half * -s, p.y - half * s - half * c);
        g.lineTo(p.x + half * 0.4 * c, p.y + half * 0.4 * s);
        g.lineTo(p.x - half * c + half * -s, p.y - half * s + half * c);
      }
      g.stroke();
    }
  }
  $effect(() => {
    if (!canvas || !width || !height) return;
    canvas.width = Math.round(width * devicePixelRatio);
    canvas.height = Math.round(height * devicePixelRatio);
    if (still) { draw(0); return; }
    let last = performance.now(), id = 0;
    const loop = (now: number) => { draw(Math.min(100, now - last)); last = now; id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  });
</script>

<div class="map" bind:clientWidth={width} bind:clientHeight={height}>
  {#if projection && path}
    <svg {width} {height} role="group" aria-label={t('a11y.map')} style:cursor={near ? 'pointer' : undefined} onclickcapture={choose} style:touch-action={!zoomable ? undefined : lens.k > 1 ? 'none' : 'pan-x pan-y'}
      onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onwheel={wheel} onpointerleave={() => { near = false; layer?.leave(); }}>
      <g class={['ground', zoomable && 'lens']} transform={`matrix(${lens.k} 0 0 ${lens.k} ${lens.x} ${lens.y})`}>
      <defs><Hatch id="hatch-map" /></defs>
      <g class="neighbours" aria-hidden="true">
        {#each neighbours.features as f (f.properties.iso3)}<path d={path(f as never)} />{/each}
      </g>
      {#each subsystems.features as f (f.properties.id)}
        {const id = $derived(f.properties.id as Region)}
        <path class={['region', app.area === id && 'on']} d={path(f as never)}
          role="button" tabindex="0" aria-pressed={app.area === id} aria-label={describe(id)}
          onclick={() => app.select(id)} onkeydown={e => key(e, id)} />
      {/each}
      <g class="states" aria-hidden="true">{#each states.features as f (f.properties.uf)}<path d={path(f as never)} />{/each}</g>
      <g class="borders" aria-hidden="true">{#each subsystems.features as f (f.properties.id)}<path class={app.area === f.properties.id ? 'on' : ''} d={path(f as never)} />{/each}</g>
      </g>
      <g class="abroad" aria-hidden="true">
        {#each neighbours.features as f (f.properties.iso3)}
          {const p = $derived(COUNTRY_AT[f.properties.iso3])}
          {#if p && !(small && ['GUY', 'SUR', 'GUF', 'BOL'].includes(f.properties.iso3))}
            {const q = $derived({ x: lensed(p).x, y: lensed(p).y - (small && f.properties.iso3 in TRADE ? 8 : 0) })}{const deal = $derived(trade(f.properties.iso3))}{#if q.y > 18 && q.x > 34}<text x={q.x} y={q.y}>{f.properties[`name_${lang}`]}</text>{#if deal}<text class="deal" x={q.x} y={q.y + 15} data-country={f.properties.iso3}>{deal}</text>{/if}{/if}
          {/if}
        {/each}
      </g>
      {#if app.tab === 'outages'}<OutageLayer {path} {xy} {small} />{/if}
      {#if app.tab === 'plants'}<PlantLayer bind:this={layer} xy={lensed} {scale} {small} {width} {height} zoom={lens.k} />{/if}
      {#if reading}
        <g class="guides" aria-hidden="true">
          {#each routes as { r, c } (r.id)}<path d={pathOf(c)} />{/each}
        </g>
      {/if}
      <g class="flows" aria-hidden="true">
        {#each flows as f (f.id)}
          {const n = $derived(f.w / 2 + 4 * scale)}
          {const sin = $derived(Math.sin(f.tip.angle))}
          {const cos = $derived(Math.cos(f.tip.angle))}
          <path data-flow={f.id} d={pathOf({ ...f.way, points: f.way.points.filter(p => Math.hypot(p.x - f.tip.x, p.y - f.tip.y) >= f.head - 1) })} stroke-width={f.w} />
          <polygon points={`${f.tip.x},${f.tip.y} ${f.tip.x - f.head * cos - n * sin},${f.tip.y - f.head * sin + n * cos} ${f.tip.x - f.head * cos + n * sin},${f.tip.y - f.head * sin - n * cos}`} />
        {/each}
        {#if reading}{const j = $derived(xy(JUNCTION))}<circle cx={j.x} cy={j.y} r={5 * Math.max(0.8, scale)}><title>{t('flow.junction')}</title></circle>{/if}
      </g>
      {#if !small}
        <g class="values" aria-hidden="true">
          {#each flows.filter(f => f.id.includes('>')) as f (f.id)}<text x={f.text.x} y={f.text.y} text-anchor={f.text.anchor}>{powerText(f.mw)}</text>{/each}
        </g>
      {/if}
      <g class={['labels', small && 'small']} aria-hidden="true">
        {#if app.replay}{#each labels as l (l.id)}
          <g transform={`translate(${l.x - barWidth / 2} ${l.y})`} data-label={l.id}>
            <text class="name" y={small ? -23 : -31}>{t(`region.${l.id}`)}</text>
            {#if l.v}
              {const ex = $derived(app.tab === 'exchanges' && l.v.net !== null)}
              {const p = $derived(power(ex ? Math.abs(l.v.net!) : l.v.total))}
              <text class="big" y={small ? -5 : -7}>{p.value}<tspan class="unit" dx="3">{p.unit}</tspan></text>
              {#if !ex}{#each l.parts as b (b.source)}{#if b.w > 0.3}<rect x={b.x} y="0" width={Math.max(0.5, b.w - 1)} height={small ? 5 : 7} fill={fill(b.source)} />{/if}{/each}{/if}
              <text class="net" y={ex ? (small ? 9 : 11) : small ? 18 : 23}>{ex ? t(Math.abs(l.v.net!) < MIN_FLOW ? 'flow.balanced' : l.v.net! > 0 ? 'flow.exporting' : 'flow.importing') : balance(l.v.net)}</text>
            {:else}<text class="net" y="-7">{t('status.noData')}</text>{/if}
          </g>
        {/each}{/if}
        {#each labels as l (l.id)}
          {const fact = $derived(facts.find(x => x.id === l.id))}
          {#if fact}
            <g transform={`translate(${l.x - barWidth / 2} ${l.y})`} data-label={l.id}>
              {#if discs[l.id]}<circle class="disc" cx={barWidth / 2} cy="-10" r={discs[l.id]} />{/if}
              <text class="name" y={small ? -23 : -31}>{t(`region.${l.id}`)}</text>
              <text class="big" y={small ? -5 : -7}>{fact.big}</text>
              <text class="net" y={small ? 10 : 11}>{fact.small}</text>
            </g>
          {/if}
        {/each}
        {#each tanks as k (k.id)}
          {const inside = $derived(k.side > 90)}
          {const tx = $derived(inside ? 8 : k.side + 8)}
          <g transform={`translate(${k.x - k.side / 2} ${k.y - k.side / 2})`} data-tank={k.id}>
            <rect class="tank" width={k.side} height={k.side} />
            <rect class="water" x="1.5" y={1.5 + (k.side - 3) * (1 - Math.min(100, k.pct) / 100)} width={k.side - 3} height={(k.side - 3) * Math.min(1, k.pct / 100)} />
            <path class="wall" d={`M0 0V${k.side}H${k.side}V0`} />
            <text class="name" x={inside ? 0 : tx} y={inside ? -8 : small ? 8 : 12}>{t(`region.${k.id}`)}</text>
            <text class="big" x={tx} y={inside ? (small ? 20 : 30) : small ? 26 : 36}>{percent(k.pct)}</text>
            {#if k.inflow !== null}<text class="net" x={tx} y={inside ? (small ? 35 : 48) : small ? 40 : 53}>ENA {percent(k.inflow, 0)}</text>{/if}
          </g>
        {/each}
      </g>
    </svg>
    <canvas bind:this={canvas} aria-hidden="true"></canvas>
    {#if zoomable}
      <div class="zoom" role="group" aria-label={t('zoom.label')}>
        <button aria-label={t('zoom.in')} disabled={lens.k >= MAX} onclick={() => step(1.8)}>+</button>
        <button aria-label={t('zoom.out')} disabled={lens.k <= 1} onclick={() => step(1 / 1.8)}>−</button>
        {#if lens.k > 1}<button class="all" onclick={() => look(1, 0, 0)}>{t('zoom.all')}</button>{/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .map { position: relative; width: 100%; height: 100%; background: var(--sea); overflow: hidden; }
  svg, canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  canvas { pointer-events: none; }
  .lens path { vector-effect: non-scaling-stroke; }
  .zoom { position: absolute; right: 12px; bottom: 12px; display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
  .zoom button { min-width: 40px; min-height: 40px; border: 1px solid var(--ink-3); border-radius: 6px; background: var(--paper); font-size: 20px; line-height: 1; }
  .zoom button:disabled { opacity: 0.45; }
  .zoom .all { font-size: 14px; padding: 0 10px; }
  .neighbours path { fill: var(--abroad); stroke: var(--sea); stroke-width: 1; }
  .abroad text { paint-order: stroke; stroke: var(--abroad); stroke-width: 2.5px; fill: var(--ink-3); font-size: 12px; text-anchor: middle; letter-spacing: 0.04em; }
  .region { fill: var(--land); cursor: pointer; outline: none; transition: fill 0.15s; }
  .region:hover, .region:focus-visible { fill: var(--land-hover); }
  .region.on { fill: var(--land-on); }
  .region:focus-visible { stroke: var(--focus); stroke-width: 4; }
  .states path { fill: none; stroke: var(--line); stroke-width: 0.6; }
  .borders path { fill: none; stroke: var(--ink-3); stroke-width: 1.1; }
  .borders path.on { stroke: var(--ink); stroke-width: 2; }
  .abroad, .states, .borders, .flows, .guides, .values, .labels { pointer-events: none; }
  .guides path { fill: none; stroke: var(--ink-3); stroke-width: 1; stroke-dasharray: 2 4; }
  .flows path { fill: none; stroke: var(--flow); }
  .flows polygon { fill: var(--flow); }
  .flows circle { fill: var(--land); stroke: var(--flow); stroke-width: 2; pointer-events: auto; }
  .values text, .labels text { paint-order: stroke; stroke: var(--halo); stroke-width: 3.5px; stroke-linejoin: round; fill: var(--ink); }
  .abroad .deal { fill: var(--ink); font-weight: 600; letter-spacing: 0; paint-order: stroke; stroke: var(--abroad); stroke-width: 3px; }
  .disc { fill: var(--cut); opacity: 0.22; }
  .tank { fill: var(--paper); }
  .water { fill: var(--water); transform-box: fill-box; transform-origin: bottom; animation: fill 1.1s ease-out; }
  .wall { fill: none; stroke: var(--ink); stroke-width: 2.5; }
  @keyframes fill { from { transform: scaleY(0); } }
  @media (prefers-reduced-motion: reduce) { .water { animation: none; } }
  .values text { font-size: 13px; font-weight: 600; }
  .labels .name { font-size: 14px; font-weight: 600; }
  .labels .big { font-size: 25px; font-weight: 650; }
  .labels .unit { font-size: 14px; font-weight: 500; }
  .labels .net { font-size: 13px; fill: var(--ink-2); }
  .labels.small .name, .labels.small .net, .labels.small .unit { font-size: 12px; }
  .labels.small .big { font-size: 18px; }
</style>
