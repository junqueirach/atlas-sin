import { LIMITS } from './limits.ts';
import { mergeSources } from './view.ts';
import { COUNTRIES, LEGS, MERGED_SOURCES, REGIONS, type Reading } from './types.ts';

/** `day`: a whole day of the hourly file, from the time given. */
export type Drop = { t: string; what: 'exchange' | 'reading' | 'day'; why: string };
export type Cleaned = { reading: Reading | null; drop: Drop | null };

/** Checks one reading. Exchanges stand or fall together, because one false value spoils the others. */
export function clean(r: Reading, previous?: string): Cleaned {
  const gone = (why: string): Cleaned => ({ reading: null, drop: { t: r.t, what: 'reading', why } });
  if (previous && Date.parse(r.t) < Date.parse(previous)) return gone('older than the previous reading');
  for (const id of REGIONS) {
    const { total, load } = r.regions[id];
    for (const [name, v] of [['generation', total], ['load', load]] as const) {
      if (v < 0 || v > LIMITS.region[id]) return gone(`${id} ${name} ${Math.round(v)} MW`);
    }
    const gen = mergeSources(r.regions[id].gen);
    for (const s of MERGED_SOURCES) if (gen[s]! > LIMITS.source[id][s]) return gone(`${id} ${s} ${Math.round(gen[s]!)} MW`);
  }
  const why = r.exchange && exchangeProblem(r);
  if (!why) return { reading: r, drop: null };
  return { reading: { ...r, exchange: null }, drop: { t: r.t, what: 'exchange', why } };
}

function exchangeProblem(r: Reading): string | null {
  const x = r.exchange!;
  for (const l of LEGS) if (Math.abs(x.legs[l]) > LIMITS.corridor) return `${l} ${Math.round(x.legs[l])} MW`;
  for (const c of COUNTRIES) if (Math.abs(x.countries[c] ?? 0) > LIMITS.country) return `${c} ${Math.round(x.countries[c]!)} MW`;
  for (const id of REGIONS) {
    const { total, load } = r.regions[id];
    const out = total - x.net[id] - load;
    if (Math.abs(out) > LIMITS.balance) return `${id} balance out by ${Math.round(out)} MW`;
  }
  return null;
}

/** Cleans a series in time order. */
export function cleanAll(rows: Reading[]): { readings: Reading[]; drops: Drop[] } {
  const readings: Reading[] = [];
  const drops: Drop[] = [];
  for (const row of rows) {
    const { reading, drop } = clean(row, readings.at(-1)?.t);
    if (reading) readings.push(reading);
    if (drop) drops.push(drop);
  }
  return { readings, drops };
}
