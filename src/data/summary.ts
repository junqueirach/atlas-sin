// Figures derived from the daily files. Pure, so that the tests cover them.
import { REASONS, type CutHours, type CutRow, type HoursFile, type Plant, type PriceFile, type Reason, type Series } from './files.ts';
import { REGIONS, type Area, type Region } from './types.ts';

export interface Cut { lost: number; gen: number; missing: number; by: Record<Reason, number> }
export const cutShare = (c: { lost: number; gen: number }): number | null => (c.lost + c.gen > 0 ? c.lost / (c.lost + c.gen) : null);

export function sumCuts(days: CutRow[], area: Area, plant: Plant | 'all'): Cut {
  const out: Cut = { lost: 0, gen: 0, missing: 0, by: { ENE: 0, CNF: 0, REL: 0, PAR: 0, unknown: 0 } };
  for (const d of days) {
    if ((area !== 'BR' && d.r !== area) || (plant !== 'all' && d.p !== plant)) continue;
    out.gen += d.gen;
    out.missing += d.missing ?? 0;
    for (const r of REASONS) { const v = d.lost[r] ?? 0; out.by[r] += v; out.lost += v; }
  }
  return out;
}

/** Adds daily rows up by month, plant type and region. */
export function monthly(days: CutRow[]): CutRow[] {
  const out = new Map<string, CutRow>();
  for (const x of days) {
    const d = x.d.slice(0, 7), key = d + x.p + x.r;
    let m = out.get(key);
    if (!m) out.set(key, (m = { d, p: x.p, r: x.r, gen: 0, lost: {} }));
    m.gen += x.gen;
    if (x.missing) m.missing = (m.missing ?? 0) + x.missing;
    for (const r of REASONS) if (x.lost[r]) m.lost[r] = (m.lost[r] ?? 0) + x.lost[r]!;
  }
  return [...out.values()];
}

/** Groups by the first `length` characters of the date: 10 for days, 7 for months, 4 for years. A period without a row for this choice is left out: no data is not zero. */
export function cutsBy(days: CutRow[], length: 4 | 7 | 10, area: Area, plant: Plant | 'all'): { d: string; cut: Cut }[] {
  const groups = new Map<string, CutRow[]>();
  for (const d of days) { if ((area !== 'BR' && d.r !== area) || (plant !== 'all' && d.p !== plant)) continue; const k = d.d.slice(0, length); const g = groups.get(k); if (g) g.push(d); else groups.set(k, [d]); }
  return [...groups].sort(([a], [b]) => (a < b ? -1 : 1)).map(([d, g]) => ({ d, cut: sumCuts(g, area, plant) }));
}

/** The rise from the lowest hour of daylight (06:00 to 16:00) to the highest hour after it. */
export function rampOf(rest: number[]): { from: number; to: number; rise: number } {
  let from = 6;
  for (let h = 7; h <= 16; h++) if (rest[h]! < rest[from]!) from = h;
  let to = from + 1;
  for (let h = to + 1; h < 24; h++) if (rest[h]! > rest[to]!) to = h;
  return { from, to, rise: rest[to]! - rest[from]! };
}

/** Hours by month, in average MW lost at that hour of the day. */
export function cutHours(rows: CutHours[], area: Area, plant: Plant | 'all'): { d: string; mw: number[] }[] {
  const out = new Map<string, number[]>();
  for (const x of rows) {
    if ((area !== 'BR' && x.r !== area) || (plant !== 'all' && x.p !== plant)) continue;
    let m = out.get(x.d);
    if (!m) out.set(x.d, (m = Array<number>(24).fill(0)));
    x.lost.forEach((v, h) => { m[h]! += v / x.n; });
  }
  return [...out].sort(([a], [b]) => (a < b ? -1 : 1)).map(([d, mw]) => ({ d, mw }));
}
/** Part of the energy lost from 08:00 to 17:00. */
export const daytimeShare = (mw: number[]): number | null => { const all = mw.reduce((a, b) => a + b, 0); return all > 0 ? mw.slice(8, 17).reduce((a, b) => a + b, 0) / all : null; };

/** Latest level of a run of years with one value a day, a week before, and on the same day last year. */
export function levelChange(years: Record<string, Series>): { now: number; week: number | null; year: number | null; before: string } | null {
  const [y, b] = Object.keys(years).sort().reverse();
  if (!y) return null;
  const cur = years[y]!, old = (b && years[b]) || [];
  const i = cur.findLastIndex(v => v !== null);
  if (i < 0) return null;
  const at = i >= 7 ? cur[i - 7] : old[old.length + i - 7];
  const now = cur[i]!;
  return { now, week: at == null ? null : now - at, year: old[i] == null ? null : now - old[i]!, before: b ?? '' };
}
/** Mean of the last 24 hours of a price file and of the seven days before them. */
export function priceChange(p: PriceFile, r: Region): { day: number; week: number } | null {
  const n = 1440 / p.stepMin, s = p.regions[r], mean = (v: Series) => { const x = v.filter(q => q !== null); return x.length === v.length && x.length ? x.reduce((a, c) => a + c, 0) / x.length : null; };
  const day = mean(s.slice(-n)), week = s.length >= 8 * n ? mean(s.slice(-8 * n, -n)) : null;
  return day === null || week === null ? null : { day, week };
}

/** Where a value stands among the values of the same hour over the past year. */
export function placeIn(q: number[], v: number): { at: number; word: 'high' | 'low' | 'usual' } {
  const lo = q[0]!, hi = q.at(-1)!;
  return { at: hi > lo ? Math.max(0, Math.min(1, (v - lo) / (hi - lo))) : 0.5, word: v >= q[5]! ? 'high' : v <= q[1]! ? 'low' : 'usual' };
}

/** Below this, R$/MWh, the marginal cost is as good as nothing: more energy on offer than demand can take. */
export const LOW_COST = 1;
export interface Cause { days: number; sun: number[]; cut: number[]; cmo: number[]; pld: number[] | null; lowHours: number; lowCut: number | null }
/** The average day: solar output, energy lost and prices, over exactly the same hours. */
export function causes(f: HoursFile, cmo: PriceFile, pld: PriceFile | null, area: Area): Cause | null {
  const n = f.regions.SE.sun.length, start = Date.parse(f.start), rs: readonly Region[] = area === 'BR' ? REGIONS : [area], ref: Region = area === 'BR' ? 'SE' : area;
  const c = hourly(cmo, start, n), p = pld && hourly(pld, start, n);
  const held = (i: number, withPld: boolean) => rs.every(r => f.regions[r].sun[i] != null && f.regions[r].cut[i] != null && c[r][i] != null) && c[ref][i] != null && (!withPld || p![ref][i] != null);
  const all = Array.from({ length: n }, (_, i) => i);
  // The spot price is fetched by hand: with less than a week in common it is left out.
  const usePld = !!p && all.filter(i => held(i, true)).length >= 168;
  const hours = all.filter(i => held(i, usePld));
  if (hours.length < 168) return null;
  const mean = (v: (i: number) => number) => Array.from({ length: 24 }, (_, h) => { const x = hours.filter(i => i % 24 === (h - Number(f.start.slice(11, 13)) + 24) % 24); return x.length ? x.reduce((s, i) => s + v(i), 0) / x.length : 0; });
  const sum = (k: 'sun' | 'cut', i: number) => rs.reduce((s, r) => s + f.regions[r][k][i]!, 0);
  let low = 0, lost = 0, lowLost = 0;
  for (const i of hours) for (const r of rs) { const v = f.regions[r].cut[i]!; lost += v; if (c[r][i]! < LOW_COST) { low++; lowLost += v; } }
  return { days: Math.round(hours.length / 24), sun: mean(i => sum('sun', i)), cut: mean(i => sum('cut', i)), cmo: mean(i => c[ref][i]!), pld: usePld ? mean(i => p![ref][i]!) : null, lowHours: low / (hours.length * rs.length), lowCut: lost > 0 ? lowLost / lost : null };
}

/** Hourly figures are averages centred on the half-hour. A live reading is a moment, so its range lies between two hours. */
export function rangeAt(byHour: number[][], iso: string, live: boolean): number[] {
  const h = Number(iso.slice(11, 13));
  if (!live) return byHour[h]!;
  const x = h + Number(iso.slice(14, 16)) / 60 - 0.5, i = Math.floor(x), w = x - i;
  const a = byHour[(i + 24) % 24]!, b = byHour[(i + 1) % 24]!;
  return a.map((v, k) => v * (1 - w) + b[k]! * w);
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
