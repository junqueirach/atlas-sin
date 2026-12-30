import { lossOf, type Outage } from '../data/outages.ts';
import { files } from './remote.svelte.ts';
import { app } from './state.svelte.ts';

/** The list as chosen in the panel, for the region chosen, and the event shown. The map and the panel read the same. */
class Outages {
  list = $derived.by((): Outage[] => {
    const own = (files.outages.value?.events ?? []).filter(e => app.area === 'BR' || e.rows.some(r => r[1] === app.area)), o = app.outages;
    if (o === 'latest') return own;
    const rows = o === 'largest' ? own : own.filter(e => e.t.startsWith(String(o)));
    return rows.map(e => ({ e, mw: lossOf(e, app.area).mw })).sort((a, b) => b.mw - a.mw).map(x => x.e);
  });
  shown = $derived(files.outages.value?.events.find(e => e.id === app.outage) ?? this.list[0] ?? null);
  loss = $derived(this.shown && lossOf(this.shown, app.area));
}
export const outages = new Outages();
