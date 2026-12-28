import { COUNTRIES, MERGED_SOURCES, REGIONS, SOURCES, type AnySource, type Area, type Leg, type Reading, type Region } from './types.ts';

export type Bar = { source: AnySource; mw: number };
export interface AreaView {
  load: number;
  total: number;
  /** 0..1. Hydro, wind, solar and distributed. Biomass is counted under thermal. */
  renewable: number | null;
  bars: Bar[];
  /** Positive = export. null = exchange values discarded. */
  net: number | null;
}

/** Adds the live categories the way the hourly file does, so that a replay using both does not jump. */
export function mergeSources(gen: Partial<Record<AnySource, number>>): Partial<Record<AnySource, number>> {
  if (gen.solarAll !== undefined) return gen;
  return { hydro: gen.hydro, wind: gen.wind, solarAll: (gen.solar ?? 0) + (gen.dg ?? 0), thermalAll: (gen.thermal ?? 0) + (gen.nuclear ?? 0) };
}

const regionsOf = (a: Area): readonly Region[] => (a === 'BR' ? REGIONS : [a]);

export function viewOf(r: Reading, area: Area, merged = false): AreaView {
  const asMerged = merged || r.kind === 'hourly';
  const keys: readonly AnySource[] = asMerged ? MERGED_SOURCES : SOURCES;
  let load = 0, total = 0;
  const sum = new Map<AnySource, number>(keys.map(k => [k, 0]));
  for (const id of regionsOf(area)) {
    const x = r.regions[id];
    load += x.load;
    total += x.total;
    const gen = asMerged ? mergeSources(x.gen) : x.gen;
    for (const k of keys) sum.set(k, sum.get(k)! + (gen[k] ?? 0));
  }
  // Solar plants use a little power at night: shown as 0, kept as published in the reading.
  const bars = keys.map(source => ({ source, mw: Math.max(0, sum.get(source)!) }));
  const renewables = bars.filter(b => b.source !== 'thermal' && b.source !== 'thermalAll' && b.source !== 'nuclear').reduce((s, b) => s + b.mw, 0);
  const x = r.exchange;
  const net = !x ? null : area === 'BR' ? COUNTRIES.reduce((s, c) => s + (x.countries[c] ?? 0), 0) : x.net[area];
  return { load, total, renewable: total > 0 ? Math.min(1, renewables / total) : null, bars, net };
}

/** The four corridors between regions. ONS names the two that meet at the junction after the North. */
export const CORRIDORS: { id: string; from: Region; to: Region; leg: Leg; sign: 1 | -1 }[] = [
  { id: 'S-SE', from: 'S', to: 'SE', leg: 'S>SE', sign: 1 },
  { id: 'SE-NE', from: 'SE', to: 'NE', leg: 'SE>NE', sign: 1 },
  { id: 'N-SE', from: 'N', to: 'SE', leg: 'SE>J', sign: -1 },
  { id: 'N-NE', from: 'N', to: 'NE', leg: 'J>NE', sign: 1 },
];

/** Corridor flow with its real direction: mw is never negative. */
export function corridorFlows(r: Reading): { id: string; from: Region; to: Region; mw: number }[] | null {
  if (!r.exchange) return null;
  const { legs } = r.exchange;
  return CORRIDORS.map(c => {
    const v = legs[c.leg] * c.sign;
    return v >= 0 ? { id: c.id, from: c.from, to: c.to, mw: v } : { id: c.id, from: c.to, to: c.from, mw: -v };
  });
}
