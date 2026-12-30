// Interruptions of supply, as ONS records them after the event. The records name the state and the distributor, never the equipment.
import { local, number, text, type Row } from './bulk.ts';
import { region } from './plants.ts';
import type { Area, Region } from './types.ts';

/** One distributor or large customer in one state: state, region, name, MW lost, mean minutes until supply was back, MWh not supplied. */
export type Loss = [uf: string, region: Region, who: string, mw: number, min: number | null, mwh: number | null];
/** `net` tells which network took part: the main grid, the rest of the grid ONS operates, or distribution alone. */
export interface Outage { id: string; t: string; net: 'main' | 'operated' | 'distribution'; rows: Loss[] }
export interface OutagesFile {
  /** Time of the last record. */
  dataTo: string; from: string;
  /** Those of `least` MW or more, and all of the last 90 days. Latest first. */
  events: Outage[]; least: number;
  /** Every record, by year and region: number of events, MWh. An event counts in each region it reached; BR counts it once. */
  years: { y: number; n: Record<Area, number>; mwh: Record<Area, number> }[];
  /** Rows whose time or energy is missing or below zero: not in the sums of energy. */
  unknown?: number;
  /** Rows that could not be used. */
  left: number;
}
const none = (): Record<Area, number> => ({ BR: 0, N: 0, NE: 0, SE: 0, S: 0 });
const r1 = (n: number): number => Math.round(n * 10) / 10;

const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** These records go back to the years of summer time (until 2019) and hold the time on the clock, so the offset depends on the date. */
export function civil(v: unknown): string {
  const winter = local(v), summer = winter.replace('-03:00', '-02:00');
  return clock.format(Date.parse(winter)) === winter.slice(11, 16) ? winter : summer;
}

export function outagesOf(rows: Row[], now: number, least = 100): OutagesFile {
  const all = new Map<string, Outage>();
  let left = 0, unknown = 0;
  for (const r of rows) {
    const reg = region(r.id_subsistema), mw = number(r.val_cargainterrompida_mw), id = text(r.cod_perturbacao), uf = text(r.id_estado);
    if (!reg || mw === null || mw < 0 || !id || !uf) { left++; continue; }
    const e = all.get(id) ?? { id, t: civil(r.din_interrupcaocarga), net: text(r.flg_envolveuredebasica) === 'S' ? 'main' : text(r.flg_envolveuredeoperacao) === 'S' ? 'operated' : 'distribution', rows: [] };
    // One record of 2019 has a time and an energy below zero. That is an error of the source, not a figure.
    const min = number(r.val_tempomedio_minutos), mwh = number(r.val_energianaosuprida_mwh), good = min !== null && min >= 0 && mwh !== null && mwh >= 0;
    if (!good) unknown++;
    e.rows.push([uf, reg, text(r.nom_agente), mw, good ? min : null, good ? mwh : null]);
    all.set(id, e);
  }
  const events = [...all.values()].sort((a, b) => (a.t < b.t ? 1 : -1));
  if (!events.length) throw new Error('no interruptions');
  const years = new Map<number, OutagesFile['years'][number]>();
  for (const e of events) {
    const y = +e.t.slice(0, 4), s = years.get(y) ?? { y, n: none(), mwh: none() };
    years.set(y, s); s.n.BR++;
    for (const a of new Set(e.rows.map(r => r[1]))) s.n[a]++;
    for (const r of e.rows) { s.mwh.BR += r[5] ?? 0; s.mwh[r[1]] += r[5] ?? 0; }
  }
  for (const s of years.values()) for (const a of Object.keys(s.mwh) as Area[]) s.mwh[a] = Math.round(s.mwh[a]);
  const recent = now - 90 * 86400e3;
  return {
    dataTo: events[0]!.t, from: events.at(-1)!.t, least, left, unknown, years: [...years.values()].sort((a, b) => a.y - b.y),
    events: events.filter(e => lossOf(e, 'BR').mw >= least || Date.parse(e.t) > recent)
      .map(e => ({ ...e, rows: e.rows.sort((a, b) => b[3] - a[3]).map(([uf, reg, who, mw, min, mwh]): Loss => [uf, reg, who, r1(mw), min === null ? null : Math.round(min), mwh === null ? null : r1(mwh)]) })),
  };
}

/** Sums for a region. The mean times are never added or averaged: only their range is told. */
export function lossOf(e: Outage, area: Area): { mw: number; mwh: number | null; states: { uf: string; mw: number }[]; min: [number, number] | null } {
  const own = e.rows.filter(r => area === 'BR' || r[1] === area), by = new Map<string, number>();
  for (const r of own) by.set(r[0], (by.get(r[0]) ?? 0) + r[3]);
  const times = own.flatMap(r => (r[4] === null ? [] : [r[4]]));
  return {
    mw: own.reduce((s, r) => s + r[3], 0), mwh: own.some(r => r[5] === null) ? null : own.reduce((s, r) => s + r[5]!, 0),
    states: [...by].map(([uf, mw]) => ({ uf, mw })).sort((a, b) => b.mw - a.mw), min: times.length ? [Math.min(...times), Math.max(...times)] : null,
  };
}
