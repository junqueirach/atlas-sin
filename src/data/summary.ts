// Figures derived from the daily files. Pure, so that the tests cover them.
import { REASONS, type CurtailmentFile, type Plant, type PriceFile, type Reason, type Series } from './files.ts';
import { REGIONS, type Area, type Region } from './types.ts';

export interface Cut { lost: number; gen: number; missing: number; by: Record<Reason, number> }
export const cutShare = (c: { lost: number; gen: number }): number | null => (c.lost + c.gen > 0 ? c.lost / (c.lost + c.gen) : null);

export function sumCuts(days: CurtailmentFile['days'], area: Area, plant: Plant | 'all'): Cut {
  const out: Cut = { lost: 0, gen: 0, missing: 0, by: { ENE: 0, CNF: 0, REL: 0, PAR: 0, unknown: 0 } };
  for (const d of days) {
    if ((area !== 'BR' && d.r !== area) || (plant !== 'all' && d.p !== plant)) continue;
    out.gen += d.gen;
    out.missing += d.missing ?? 0;
    for (const r of REASONS) { const v = d.lost[r] ?? 0; out.by[r] += v; out.lost += v; }
  }
  return out;
}

/** Groups by the first `length` characters of the date: 10 for days, 7 for months. */
export function cutsBy(days: CurtailmentFile['days'], length: 7 | 10, area: Area, plant: Plant | 'all'): { d: string; cut: Cut }[] {
  const groups = new Map<string, CurtailmentFile['days']>();
  for (const d of days) { const k = d.d.slice(0, length); const g = groups.get(k); if (g) g.push(d); else groups.set(k, [d]); }
  return [...groups].sort(([a], [b]) => (a < b ? -1 : 1)).map(([d, g]) => ({ d, cut: sumCuts(g, area, plant) }));
}

export const lastOf = (s: Series): number | null => { for (let i = s.length - 1; i >= 0; i--) if (s[i] != null) return s[i]!; return null; };

/** The part of a price file between two moments, one entry per hour. Half-hours are averaged; an hour with a gap is null. */
export function hourly(p: PriceFile, start: number, hours: number): Record<Region, Series> {
  const per = 60 / p.stepMin, first = Date.parse(p.start), step = p.stepMin * 60e3;
  return Object.fromEntries(REGIONS.map(r => [r, Array.from({ length: hours }, (_, h) => {
    let sum = 0;
    for (let k = 0; k < per; k++) {
      const v = p.regions[r][(start + h * 3600e3 - first) / step + k];
      if (v == null) return null;
      sum += v;
    }
    return sum / per;
  })])) as Record<Region, Series>;
}
