// Turns rows of the ONS bulk files into the page's files. Pure functions: no network, no disk.
import { rampOf } from './summary.ts';
import { QUANTILES, type RangeFile, type RangeOf } from './files.ts';
import type { CurtailmentFile, CutHours, DemandFile, ExchangesFile, HoursFile, PlanDay, Plant, PriceFile, Reason, ReservoirsFile, Series } from './files.ts';
import { REGIONS, type Area, type Reading, type Region } from './types.ts';

export type Row = Record<string, unknown>;
const HOUR = 3600e3, DAY = 24 * HOUR;

export const text = (v: unknown): string => String(v ?? '').trim();
/** null for an empty field: a blank is never a zero. */
export function number(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(typeof v === 'string' ? v.trim() : v);
  return Number.isFinite(n) ? n : null;
}
/** ONS files hold Brasília time without an offset; the Parquet reader hands it over as if it were UTC. */
export function local(v: unknown): string {
  const s = v instanceof Date ? v.toISOString() : text(v).replace(' ', 'T');
  const m = /^(\d{4}-\d\d-\d\d)(?:T(\d\d:\d\d))?/.exec(s);
  if (!m) throw new Error(`bad time: ${s}`);
  return `${m[1]}T${m[2] ?? '00:00'}:00-03:00`;
}
export const localIso = (ms: number): string => new Date(ms - 3 * HOUR).toISOString().slice(0, 19) + '-03:00';
/** Whether data up to `dataTo` hold the whole month (YYYY-MM), its last half-hour included. */
export const coversMonth = (dataTo: string, month: string): boolean => dataTo >= `${month}-${new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate()}T23:30`;
export const dayOf = (iso: string): string => iso.slice(0, 10);
const region = (v: unknown): Region | null => { const s = text(v) as Region; return REGIONS.includes(s) ? s : null; };
const round = (n: number, d = 0): number => { const k = 10 ** d; return Math.round(n * k) / k; };
const dayIndex = (day: string): number => (Date.parse(`${day}T00:00:00Z`) - Date.parse(`${day.slice(0, 4)}-01-01T00:00:00Z`)) / DAY;
const last = (xs: string[]): string => xs.reduce((a, b) => (b > a ? b : a), '');

const CORRIDOR_IDS = ['S>SE', 'SE>NE', 'N>SE', 'N>NE'] as const;

/** Signed flow by hour. In the file the sign is in the order of the regions. */
function corridorHours(rows: Row[], column: string): Map<string, Partial<Record<(typeof CORRIDOR_IDS)[number], number>>> {
  const out = new Map<string, Partial<Record<(typeof CORRIDOR_IDS)[number], number>>>();
  for (const r of rows) {
    const mw = number(r[column]);
    if (mw === null) continue;
    const a = text(r.id_subsistema_origem), b = text(r.id_subsistema_destino);
    const id = CORRIDOR_IDS.find(c => c === `${a}>${b}` || c === `${b}>${a}`);
    if (!id) continue;
    const t = local(r.din_instante);
    const hour = out.get(t) ?? {};
    hour[id] = id === `${a}>${b}` ? mw : -mw;
    out.set(t, hour);
  }
  return out;
}

function countryHours(rows: Row[], column: string): Map<string, Partial<Record<'AR' | 'PY' | 'UY', number>>> {
  const ids: Record<string, 'AR' | 'PY' | 'UY'> = { argentina: 'AR', paraguai: 'PY', uruguai: 'UY' };
  const out = new Map<string, Partial<Record<'AR' | 'PY' | 'UY', number>>>();
  for (const r of rows) {
    const id = ids[text(r.nom_paisdestino).toLowerCase()];
    const mw = number(r[column]);
    if (!id || mw === null) continue;
    const t = local(r.din_instante);
    out.set(t, { ...out.get(t), [id]: mw });
  }
  return out;
}

/** One reading an hour. Solar includes distributed generation and thermal includes nuclear, as the file has them. */
export function hourlyReadings(balance: Row[], national: Row[], international: Row[], from: string): Reading[] {
  const flows = corridorHours(national, 'val_intercambiomwmed');
  const abroad = countryHours(international, 'val_intercambiomwmed');
  const hours = new Map<string, Partial<Record<Region, Row>>>();
  for (const r of balance) {
    const id = region(r.id_subsistema); // leaves out SIN, the national total
    if (!id) continue;
    const t = local(r.din_instante);
    if (t < from) continue;
    hours.set(t, { ...hours.get(t), [id]: r });
  }
  const out: Reading[] = [];
  for (const [t, by] of [...hours].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const regions = {} as Reading['regions'];
    const net = {} as Record<Region, number>;
    let whole = true, nets = true;
    for (const id of REGIONS) {
      const r = by[id];
      const [hydro, thermalAll, wind, solarAll, load] = ['val_gerhidraulica', 'val_gertermica', 'val_gereolica', 'val_gersolar', 'val_carga'].map(c => number(r?.[c]));
      if (load == null || hydro == null || thermalAll == null) { whole = false; break; }
      // Wind and solar are blank where a region has none.
      const gen = { hydro: round(hydro), wind: round(wind ?? 0), solarAll: round(solarAll ?? 0), thermalAll: round(thermalAll) };
      regions[id] = { gen, total: gen.hydro + gen.wind + gen.solarAll + gen.thermalAll, load: round(load) };
      const x = number(r?.val_intercambio);
      if (x === null) nets = false; else net[id] = round(x);
    }
    if (!whole) continue;
    const f = flows.get(t), c = abroad.get(t);
    const complete = f && CORRIDOR_IDS.every(id => f[id] !== undefined);
    out.push({
      t, kind: 'hourly', regions,
      exchange: complete && nets ? {
        legs: {
          'S>SE': round(f['S>SE']!), 'SE>NE': round(f['SE>NE']!), 'SE>J': round(-f['N>SE']!), 'J>NE': round(f['N>NE']!),
          // The three corridors balance at the junction.
          'N>J': round(f['N>NE']! + f['N>SE']!),
        },
        countries: { AR: c?.AR ?? null, PY: c?.PY ?? null, UY: c?.UY ?? null },
        net,
      } : null,
    });
  }
  return out;
}

/** Lowest solar energy of a day, as a share of the median of the days around it. */
const SOLAR_DAY_LIMIT = 0.35;
/**
 * Days whose hourly file lacks distributed generation. On 25 Dec 2026 it gave 3 GW of solar at noon where the live feed had
 * 46, and a load lower by the same 40 GW. That day had 17% of the solar of the days around it; the next lowest of 2026, 53%.
 */
export function daysWithoutDistributed(balance: Row[]): string[] {
  const solar = new Map<string, number>(), hours = new Map<string, Set<string>>();
  for (const r of balance) {
    if (!region(r.id_subsistema)) continue;
    const t = local(r.din_instante), d = dayOf(t);
    solar.set(d, (solar.get(d) ?? 0) + (number(r.val_gersolar) ?? 0));
    hours.set(d, (hours.get(d) ?? new Set()).add(t));
  }
  const whole = [...solar.keys()].filter(d => hours.get(d)!.size === 24);
  return whole.filter(d => {
    const others = whole.filter(x => x !== d).map(x => solar.get(x)!).sort((a, b) => a - b);
    return others.length >= 5 && solar.get(d)! < SOLAR_DAY_LIMIT * others[others.length >> 1]!;
  });
}

/** Hour-by-hour demand and what wind and solar leave of it. Days with an hour missing, or without distributed generation, are left out. */
export function demandFile(balance: Row[]): DemandFile {
  const AREAS: Area[] = ['BR', ...REGIONS];
  const bad = new Set(daysWithoutDistributed(balance));
  const days = new Map<string, { n: number; load: Record<Area, number[]>; rest: Record<Area, number[]> }>();
  const blank = () => Object.fromEntries(AREAS.map(a => [a, Array<number>(24).fill(0)])) as Record<Area, number[]>;
  for (const r of balance) {
    const id = region(r.id_subsistema), load = number(r.val_carga);
    if (!id || load === null) continue;
    const t = local(r.din_instante), d = dayOf(t), h = Number(t.slice(11, 13));
    if (bad.has(d)) continue;
    let x = days.get(d);
    if (!x) days.set(d, (x = { n: 0, load: blank(), rest: blank() }));
    x.n++;
    const rest = load - (number(r.val_gereolica) ?? 0) - (number(r.val_gersolar) ?? 0);
    for (const a of [id, 'BR'] as const) { x.load[a][h]! += load; x.rest[a][h]! += rest; }
  }
  const whole = [...days].filter(([, x]) => x.n === 24 * REGIONS.length).sort(([a], [b]) => (a < b ? -1 : 1));
  if (!whole.length) throw new Error('no complete day');
  const [dataTo, end] = whole.at(-1)!;
  const mean = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / xs.length;
  const week = new Date(Date.parse(`${dataTo}T00:00:00Z`) - 7 * DAY).toISOString().slice(0, 10);
  const prior = whole.find(([d]) => d === week)?.[1];
  // A few days, New Year's among them, are not a month's average.
  const months = [...new Set(whole.map(([d]) => d.slice(0, 7)))].filter(m => whole.filter(([d]) => d.startsWith(m)).length >= 7);
  const of = <T>(f: (a: Area) => T) => Object.fromEntries(AREAS.map(a => [a, f(a)])) as Record<Area, T>;
  return {
    dataTo,
    day: of(a => ({ load: end.load[a].map(v => round(v)), rest: end.rest[a].map(v => round(v)) })),
    mean: of(a => [round(mean(end.load[a])), prior ? round(mean(prior.load[a])) : null]),
    months,
    ramps: of(a => months.map(m => round(mean(whole.filter(([d]) => d.startsWith(m)).map(([, x]) => rampOf(x.rest[a]).rise))))),
  };
}

/** Solar by hour and region, keyed like the `byHour` of curtailment. Days without distributed generation are left out. */
export function solarHours(balance: Row[]): Map<string, number> {
  const bad = new Set(daysWithoutDistributed(balance)), out = new Map<string, number>();
  for (const r of balance) {
    const id = region(r.id_subsistema);
    if (!id) continue;
    const t = local(r.din_instante);
    if (!bad.has(dayOf(t))) out.set(t.slice(0, 13) + id, Math.max(0, number(r.val_gersolar) ?? 0));
  }
  return out;
}

/** The last `days` days that both sources cover. */
export function hoursFile(sun: Map<string, number>, cut: Map<string, number>, days: number): HoursFile {
  const newest = (m: Map<string, number>) => last([...m.keys()].map(k => k.slice(0, 13)));
  const end = [newest(sun), newest(cut)].sort()[0]!;
  if (!end) throw new Error('no common hour');
  const stop = Date.parse(`${end}:00:00-03:00`), first = stop - (days * 24 - 1) * HOUR;
  const keys = Array.from({ length: days * 24 }, (_, i) => localIso(first + i * HOUR).slice(0, 13));
  const pick = (m: Map<string, number>, id: Region): Series => keys.map(k => { const v = m.get(k + id); return v === undefined ? null : round(v); });
  return { start: localIso(first), dataTo: localIso(stop), regions: Object.fromEntries(REGIONS.map(id => [id, { sun: pick(sun, id), cut: pick(cut, id) }])) as HoursFile['regions'] };
}

const quantiles = (xs: number[]): number[] => { const s = xs.sort((a, b) => a - b); return QUANTILES.map(q => round(s[Math.round(q * (s.length - 1))]!)); };
/** Where each figure stood, hour of the day by hour of the day, over the past year. */
export function rangeFile(balance: Row[], national: Row[]): RangeFile {
  const bad = new Set(daysWithoutDistributed(balance));
  const readings = hourlyReadings(balance, [], [], '').filter(r => !bad.has(dayOf(r.t)));
  const dataTo = last(readings.map(r => dayOf(r.t)));
  if (!dataTo) throw new Error('no complete hour');
  const from = new Date(Date.parse(`${dataTo}T00:00:00Z`) - 364 * DAY).toISOString().slice(0, 10);
  const KEYS: RangeOf[] = ['load', 'hydro', 'wind', 'solarAll', 'thermalAll'], AREAS: Area[] = ['BR', ...REGIONS];
  const lists = () => Array.from({ length: 24 }, () => [] as number[]);
  const all = Object.fromEntries(AREAS.map(a => [a, Object.fromEntries(KEYS.map(k => [k, lists()]))])) as Record<Area, Record<RangeOf, number[][]>>;
  for (const r of readings) {
    if (r.t < from) continue;
    const h = Number(r.t.slice(11, 13));
    for (const k of KEYS) {
      let sum = 0;
      for (const id of REGIONS) { const x = r.regions[id], v = k === 'load' ? x.load : x.gen[k]!; sum += v; all[id][k][h]!.push(v); }
      all.BR[k][h]!.push(sum);
    }
  }
  const flows = Object.fromEntries(CORRIDOR_IDS.map(id => [id.replace('>', '-'), lists()]));
  for (const [t, x] of corridorHours(national, 'val_intercambiomwmed')) if (t >= from) for (const id of CORRIDOR_IDS) if (x[id] !== undefined) flows[id.replace('>', '-')]![Number(t.slice(11, 13))]!.push(x[id]!);
  return {
    from, dataTo,
    areas: Object.fromEntries(AREAS.map(a => [a, Object.fromEntries(KEYS.map(k => [k, all[a][k].map(quantiles)]))])) as RangeFile['areas'],
    corridors: Object.fromEntries(Object.entries(flows).map(([id, x]) => [id, x.map(quantiles)])),
  };
}

/** One day of the ONS plan. Throws unless all four regions have their 48 half-hours. */
export function planDay(rows: Row[]): Record<Area, PlanDay> {
  const blank = (): PlanDay => ({ load: Array(48).fill(0), hydro: Array(48).fill(0), renewable: Array(48).fill(0), thermal: Array(48).fill(0) });
  const out = Object.fromEntries((['BR', ...REGIONS] as const).map(a => [a, blank()])) as Record<Area, PlanDay>;
  const seen = new Set<string>();
  for (const r of rows) {
    const id = region(r.cod_subsistema), slot = Number(r.num_patamar) - 1;
    if (!id || !(slot >= 0 && slot < 48)) continue;
    seen.add(id + slot);
    for (const [k, c] of [['load', 'val_demanda'], ['hydro', 'val_geracao_hidraulica'], ['renewable', 'val_geracao_renovavel'], ['thermal', 'val_geracao_termica']] as const) {
      const v = number(r[c]);
      if (v === null) throw new Error(`plan without ${c}`);
      out[id][k][slot]! += v; out.BR[k][slot]! += v;
    }
  }
  if (seen.size !== 48 * REGIONS.length) throw new Error(`plan has ${seen.size} of 192 rows`);
  for (const a of Object.values(out)) for (const k of Object.keys(a) as (keyof PlanDay)[]) a[k] = a[k].map(v => round(v));
  return out;
}

const HOURLY_DAY_LIMIT = 0.05;
/**
 * Seven days: live rows, with gaps filled from hourly ones. A day whose hourly load disagrees with the live load by more
 * than 5% is not filled (it happened on 25 Dec 2026), because the replay would jump between two versions of the day.
 */
export function mergeArchive(live: Reading[], hourly: Reading[], end: number): { readings: Reading[]; refused: string[] } {
  const start = end - 7 * DAY;
  const load = (r: Reading) => REGIONS.reduce((s, id) => s + r.regions[id].load, 0);
  const inside = (r: Reading) => { const t = Date.parse(r.t); return t > start && t <= end; };
  const liveRows = live.filter(r => r.kind === 'live' && inside(r));
  const byHour = new Map<string, Reading[]>();
  for (const r of liveRows) { const h = localIso(Date.parse(r.t)).slice(0, 13); byHour.set(h, [...(byHour.get(h) ?? []), r]); }
  const days = new Map<string, { live: number; hourly: number }>();
  for (const h of hourly) {
    const same = byHour.get(h.t.slice(0, 13));
    if (!same) continue;
    const d = days.get(dayOf(h.t)) ?? { live: 0, hourly: 0 };
    d.live += same.reduce((s, r) => s + load(r), 0) / same.length;
    d.hourly += load(h);
    days.set(dayOf(h.t), d);
  }
  const refused = [...days].filter(([, d]) => Math.abs(d.hourly / d.live - 1) > HOURLY_DAY_LIMIT).map(([d]) => d);
  const fill = hourly.filter(h => inside(h) && !refused.includes(dayOf(h.t)) && (byHour.get(h.t.slice(0, 13))?.length ?? 0) < 2);
  return { readings: [...liveRows, ...fill].sort((a, b) => Date.parse(a.t) - Date.parse(b.t)), refused };
}

export function exchangesFile(national: Row[], international: Row[]): ExchangesFile {
  const actual = corridorHours(national, 'val_intercambiomwmed'), scheduled = corridorHours(national, 'val_intercambioprogmwmed');
  const cActual = countryHours(international, 'val_intercambiomwmed'), cScheduled = countryHours(international, 'val_intercambioprogmwmed');
  const dataTo = last([...actual.keys()]);
  if (!dataTo) throw new Error('no exchange rows');
  const first = Date.parse(dataTo) - 167 * HOUR;
  const hours = Array.from({ length: 168 }, (_, i) => localIso(first + i * HOUR));
  const pick = <K extends string>(m: Map<string, Partial<Record<K, number>>>, id: K): Series => hours.map(h => { const v = m.get(h)?.[id]; return v === undefined ? null : round(v); });
  return {
    start: hours[0]!, dataTo,
    corridors: Object.fromEntries(CORRIDOR_IDS.map(id => [id, { actual: pick(actual, id), scheduled: pick(scheduled, id) }])),
    before: Object.fromEntries(CORRIDOR_IDS.map(id => {
      const v = Array.from({ length: 168 }, (_, i) => actual.get(localIso(first - (i + 1) * HOUR))?.[id]).filter(x => x !== undefined);
      return [id, v.length === 168 ? round(v.reduce((a, b) => a + b, 0) / 168) : null];
    })),
    countries: Object.fromEntries((['AR', 'PY', 'UY'] as const).map(id => [id, { actual: pick(cActual, id), scheduled: pick(cScheduled, id) }])),
  };
}

export function priceFile(rows: { t: string; r: Region; v: number }[], stepMin: number, days: number): PriceFile {
  const dataTo = last(rows.map(r => r.t));
  if (!dataTo) throw new Error('no price rows');
  const step = stepMin * 60e3, n = (days * DAY) / step;
  const first = Date.parse(dataTo) - (n - 1) * step;
  const regions = Object.fromEntries(REGIONS.map(r => [r, Array(n).fill(null)])) as Record<Region, Series>;
  for (const { t, r, v } of rows) {
    const i = (Date.parse(t) - first) / step;
    if (Number.isInteger(i) && i >= 0) regions[r][i] = round(v, 2);
  }
  return { start: localIso(first), dataTo, stepMin, regions };
}
export const cmoRows = (rows: Row[]) => rows.flatMap(r => { const id = region(r.id_subsistema), v = number(r.val_cmo); return id && v !== null ? [{ t: local(r.din_instante), r: id, v }] : []; });

/** CCEE: DIA is text without padding and submarket names vary. */
export function pldRows(rows: Row[]): { t: string; r: Region; v: number }[] {
  const names: [RegExp, Region][] = [[/^SUDESTE/, 'SE'], [/^NORDESTE/, 'NE'], [/^NORTE/, 'N'], [/^SUL/, 'S']];
  return rows.flatMap(x => {
    const id = names.find(([re]) => re.test(text(x.SUBMERCADO).toUpperCase()))?.[1];
    const v = number(x.PLD_HORA), m = text(x.MES_REFERENCIA), d = number(x.DIA), h = number(x.HORA);
    if (!id || v === null || d === null || h === null || !/^\d{6}$/.test(m) || h < 0 || h > 23) return [];
    const p = (n: number) => String(n).padStart(2, '0');
    return [{ t: `${m.slice(0, 4)}-${m.slice(4)}-${p(d)}T${p(h)}:00:00-03:00`, r: id, v }];
  });
}

export const MAIN_RESERVOIR_MWMONTH = 1000;
export function reservoirsFile(stored: Row[], inflow: Row[], ear: Row[], volumes: Row[]): ReservoirsFile {
  const years: ReservoirsFile['years'] = {};
  const byDay = new Map<string, Partial<Record<Region, { max: number; stored: number; pct: number }>>>();
  for (const r of stored) {
    const id = region(r.id_subsistema);
    const max = number(r.ear_max_subsistema), mw = number(r.ear_verif_subsistema_mwmes), pct = number(r.ear_verif_subsistema_percentual);
    if (!id || max === null || mw === null || pct === null) continue;
    const d = dayOf(local(r.ear_data));
    byDay.set(d, { ...byDay.get(d), [id]: { max, stored: mw, pct } });
  }
  const national = (x: Record<Region, { max: number; stored: number }>) => (100 * REGIONS.reduce((s, r) => s + x[r].stored, 0)) / REGIONS.reduce((s, r) => s + x[r].max, 0);
  let dataTo = '';
  for (const [d, x] of byDay) {
    const year = (years[d.slice(0, 4)] ??= Object.fromEntries(['BR', ...REGIONS].map(a => [a, []])) as unknown as Record<Area, Series>);
    const i = dayIndex(d);
    const put = (a: Area, v: number) => { while (year[a].length < i) year[a].push(null); year[a][i] = round(v, 1); };
    for (const id of REGIONS) if (x[id]) put(id, x[id].pct);
    if (REGIONS.every(id => x[id])) { put('BR', national(x as never)); if (d > dataTo) dataTo = d; }
  }
  if (!dataTo) throw new Error('no day with the four regions');
  const regions = byDay.get(dataTo) as ReservoirsFile['regions'];

  const flow = Object.fromEntries(['BR', ...REGIONS].map(a => [a, []])) as unknown as Record<Area, Series>;
  const ena = new Map<string, Partial<Record<Region, { mw: number; pct: number }>>>();
  for (const r of inflow) {
    const id = region(r.id_subsistema), mw = number(r.ena_bruta_regiao_mwmed), pct = number(r.ena_bruta_regiao_percentualmlt);
    if (!id || mw === null || pct === null) continue;
    const d = dayOf(local(r.ena_data));
    ena.set(d, { ...ena.get(d), [id]: { mw, pct } });
  }
  const inflowTo = last([...ena.keys()]);
  for (const [d, x] of ena) {
    if (d.slice(0, 4) !== inflowTo.slice(0, 4)) continue;
    const i = dayIndex(d);
    const put = (a: Area, v: number) => { while (flow[a].length < i) flow[a].push(null); flow[a][i] = round(v); };
    for (const id of REGIONS) if (x[id]) put(id, x[id].pct);
    // The average in MW is not published here, but each region's follows from its value and percentage.
    if (REGIONS.every(id => x[id] && x[id]!.pct > 0)) put('BR', (100 * REGIONS.reduce((s, id) => s + x[id]!.mw, 0)) / REGIONS.reduce((s, id) => s + x[id]!.mw / (x[id]!.pct / 100), 0));
  }

  // ONS adds the rows of a day before their values: the latest day is the latest one filled in, not the latest listed.
  const filled = new Map<string, number>();
  for (const r of volumes) if (number(r.val_volumeutilcon) !== null) { const d = dayOf(local(r.din_instante)); filled.set(d, (filled.get(d) ?? 0) + 1); }
  const most = Math.max(0, ...filled.values());
  const listTo = last([...filled].filter(([, n]) => n >= most * 0.8).map(([d]) => d));
  const volume = new Map(volumes.filter(r => dayOf(local(r.din_instante)) === listTo).map(r => [text(r.nom_reservatorio), number(r.val_volumeutilcon)]));
  const earTo = last(ear.filter(r => number(r.ear_maxima_total_mwmes) !== null).map(r => dayOf(local(r.ear_data))));
  const list = new Map<string, ReservoirsFile['list'][number]>();
  for (const r of ear) {
    const id = region(r.id_subsistema), max = number(r.ear_maxima_total_mwmes), name = text(r.nom_reservatorio);
    if (dayOf(local(r.ear_data)) !== earTo || !id || max === null || max < MAIN_RESERVOIR_MWMONTH || list.has(name)) continue;
    list.set(name, { name, basin: text(r.nom_bacia), region: id, volume: volume.get(name) ?? null, max: round(max) });
  }
  return { dataTo, regions, brazil: round(national(regions), 1), years, inflowTo, inflow: flow, listTo, list: [...list.values()].sort((a, b) => b.max - a.max) };
}

const REASON_IDS = ['REL', 'CNF', 'ENE', 'PAR'];
export type Groups = Map<string, CurtailmentFile['ranking']['groups'][number]>;
/** Adds one month of one source. Values are average MW over half an hour, so energy is half of that in MWh. */
export function curtailment(rows: Iterable<Row>, p: Plant): { days: CurtailmentFile['days']; groups: Groups; hours: CutHours[]; dataTo: string; byHour: Map<string, number> } {
  const days = new Map<string, CurtailmentFile['days'][number]>();
  const groups: Groups = new Map();
  const hours = new Map<string, CutHours & { seen: Set<string> }>();
  const byHour = new Map<string, number>();
  let dataTo = '';
  for (const r of rows) {
    const id = region(r.id_subsistema);
    if (!id) continue;
    const t = local(r.din_instante);
    if (t > dataTo) dataTo = t;
    const d = dayOf(t), key = `${d}${id}`;
    let day = days.get(key);
    if (!day) days.set(key, (day = { d, p, r: id, gen: 0, lost: {} }));
    let g = groups.get(text(r.id_ons));
    if (!g) groups.set(text(r.id_ons), (g = { name: text(r.nom_usina), state: text(r.id_estado), region: id, p, lost: 0, gen: 0 }));
    const slot = d.slice(0, 7) + id;
    let c = hours.get(slot);
    if (!c) hours.set(slot, (c = { d: d.slice(0, 7), p, r: id, n: 0, lost: Array<number>(24).fill(0), seen: new Set() }));
    c.seen.add(d);
    const gen = (number(r.val_geracao) ?? 0) / 2;
    day.gen += gen; g.gen += gen;
    const at = `${t.slice(0, 13)}${id}`;
    if (!byHour.has(at)) byHour.set(at, 0);
    const code = text(r.cod_razaorestricao), lost = number(r.val_geracaonaorealizadaapurada);
    // Blank with no reason: no curtailment. Blank with a reason: the figure is missing.
    if (lost === null) { if (code) day.missing = (day.missing ?? 0) + 1; continue; }
    const reason = (REASON_IDS.includes(code) ? code : 'unknown') as Reason;
    day.lost[reason] = (day.lost[reason] ?? 0) + lost / 2;
    g.lost += lost / 2;
    c.lost[Number(t.slice(11, 13))]! += lost / 2;
    byHour.set(at, byHour.get(at)! + lost / 2);
  }
  for (const x of days.values()) {
    x.gen = round(x.gen);
    for (const k of Object.keys(x.lost) as Reason[]) x.lost[k] = round(x.lost[k]!);
  }
  return { days: [...days.values()], groups, dataTo, byHour, hours: [...hours.values()].map(({ seen, ...c }) => ({ ...c, n: seen.size, lost: c.lost.map(v => round(v)) })) };
}
