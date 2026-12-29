<script lang="ts">
  // The reading on show against the same hour of the day over the past year.
  import type { RangeOf } from '../data/files.ts';
  import { placeIn } from '../data/summary.ts';
  import { CORRIDORS, viewOf } from '../data/view.ts';
  import { dateMs, fmtDay, powerText } from '../lib/format.ts';
  import { t } from '../lib/i18n.ts';
  import { files } from '../lib/remote.svelte.ts';
  import { app } from '../lib/state.svelte.ts';

  const KEYS: RangeOf[] = ['load', 'hydro', 'wind', 'solarAll', 'thermalAll'];
  const f = $derived(files.range.value);
  const r = $derived(app.shown);
  const hour = $derived(r ? Number(r.t.slice(11, 13)) : 0);
  const rows = $derived.by(() => {
    if (!f || !r) return [];
    const v = viewOf(r, app.area, true);
    const out = KEYS.map(k => ({ id: k as string, name: t(k === 'load' ? 'metric.demand' : `source.${k}`), mw: k === 'load' ? v.load : v.bars.find(b => b.source === k)!.mw, q: f.areas[app.area][k][hour]! }));
    if (r.exchange) for (const c of CORRIDORS) {
      if (app.area !== 'BR' && c.from !== app.area && c.to !== app.area) continue;
      // Turned so that today's direction is the positive one.
      const mw = r.exchange.legs[c.leg] * c.sign, q = f.corridors[c.id]![hour]!, back = mw < 0;
      out.push({ id: c.id, name: t('flow.fromTo', { from: t(`region.${back ? c.to : c.from}`), to: t(`region.${back ? c.from : c.to}`) }), mw: Math.abs(mw), q: back ? q.map(x => -x).reverse() : q });
    }
    // Next to nothing all year: no range to speak of.
    return out.filter(x => x.q.at(-1)! - x.q[0]! > 100).map(x => ({ ...x, place: placeIn(x.q, x.mw), lo: placeIn(x.q, x.q[1]!).at, hi: placeIn(x.q, x.q[5]!).at }));
  });
  const odd = $derived(rows.filter(x => x.place.word !== 'usual'));
</script>

{#if f && rows.length}
  <h2>{t('range.title')}</h2>
  <p class="lead">{odd.length ? t('range.some', { value: String(odd.length), total: String(rows.length) }) : t('range.none')}</p>
  <ul>
    {#each rows as x (x.id)}
      <li>
        <span>{x.name}{#if x.place.word !== 'usual'}<em class="odd">{t(`range.${x.place.word}`)}</em>{/if}</span><span class="mw">{powerText(x.mw)}</span>
        <span class="strip" aria-hidden="true"><i style:left={`${x.lo * 100}%`} style:width={`${(x.hi - x.lo) * 100}%`}></i><b class={x.place.word} style:left={`${x.place.at * 100}%`}></b></span>
      </li>
    {/each}
  </ul>
  <p class="under">{t('range.note', { hour: `${String(hour).padStart(2, '0')}:00`, from: fmtDay(dateMs(f.from)), to: fmtDay(dateMs(f.dataTo)) })}</p>
{/if}

<style>
  .lead { margin: 0 0 6px; }
  ul { list-style: none; margin: 0 0 14px; padding: 0; }
  li { display: grid; grid-template-columns: 1fr auto; padding: 4px 0; }
  .mw { font-weight: 600; }
  .odd { margin-left: 8px; padding: 1px 7px; border: 1px solid var(--ink-3); border-radius: 9px; white-space: nowrap; color: var(--ink) !important; }
  .strip { grid-column: 1 / -1; position: relative; height: 12px; margin: 2px 5px 0; }
  .strip::before { content: ''; position: absolute; inset: 5px 0; background: var(--line); }
  i { position: absolute; top: 2px; height: 8px; background: var(--ink-3); opacity: 0.4; border-radius: 2px; }
  b { position: absolute; top: 0; width: 12px; height: 12px; margin-left: -6px; border-radius: 50%; background: var(--ink); border: 2px solid var(--paper); }
  b.high, b.low { background: var(--warn); }
</style>
