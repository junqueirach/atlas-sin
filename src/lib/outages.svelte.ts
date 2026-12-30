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
  /** The event asked for by a link or a click. */
  asked = $derived(files.outages.value?.events.find(e => e.id === app.outage) ?? null);
  /** A link to an event that has left the list, or that spared the region chosen: say so, never show another one in its place. */
  gone = $derived(!!app.outage && !!files.outages.value && !this.asked);
  elsewhere = $derived(!!this.asked && app.area !== 'BR' && !this.asked.rows.some(r => r[1] === app.area));
  shown = $derived(app.outage ? (this.elsewhere ? null : this.asked) : (this.list[0] ?? null));
  loss = $derived(this.shown && lossOf(this.shown, app.area));
}
export const outages = new Outages();
