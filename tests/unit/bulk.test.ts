import { describe, expect, it } from 'vitest';
import { coversMonth, curtailment, daysWithoutDistributed, demandFile, exchangesFile, hourlyReadings, hoursFile, local, localIso, mergeArchive, planDay, pldRows, priceFile, rangeFile, reservoirsFile, solarHours, type Row } from '../../src/data/bulk.ts';
import { clean } from '../../src/data/clean.ts';
import { gridOf, slotOf } from '../../src/data/slots.ts';
import { causes, cutHours, cutsBy, cutShare, daytimeShare, hourly, levelChange, monthly, placeIn, priceChange, rangeAt, rampOf, sumCuts } from '../../src/data/summary.ts';
import { REGIONS, type Reading } from '../../src/data/types.ts';

const T = '2026-12-23 12:00:00';
const bal = (id: string, h: number, th: number, w: number, s: number, load: number, net: number, t = T): Row => ({ id_subsistema: id, din_instante: t, val_gerhidraulica: h, val_gertermica: th, val_gereolica: w, val_gersolar: s, val_carga: load, val_intercambio: net });
const day = (t = T) => [bal('N  ', 3000, 2300, 150, 3100, 9650, -1100, t), bal('NE ', 2500, 600, 6700, 15500, 16200, 9100, t), bal('SE ', 20800, 5600, 100, 30500, 60400, -3400, t), bal('S  ', 7400, 1350, 260, 9800, 21250, -2440, t), bal('SIN', 1, 1, 1, 1, 1, 1, t)];
const flow = (a: string, b: string, mw: number, plan = mw, t = T): Row => ({ din_instante: t, id_subsistema_origem: `${a} `, id_subsistema_destino: b, val_intercambiomwmed: String(mw), val_intercambioprogmwmed: String(plan) });
const flows = [flow('SE', 'S', 4650), flow('NE', 'SE', 5200), flow('N', 'SE', 2830), flow('NE', 'N', 3920)];
const abroad: Row[] = [{ din_instante: T, nom_paisdestino: 'Argentina           ', val_intercambiomwmed: '2198', val_intercambioprogmwmed: '2200' }];

describe('time', () => {
  it('reads ONS times as Brasília time, from text and from Parquet dates', () => {
    expect(local('2026-12-23 12:00:00')).toBe('2026-12-23T12:00:00-03:00');
    expect(local(new Date('2026-12-23T12:00:00Z'))).toBe('2026-12-23T12:00:00-03:00');
    expect(localIso(Date.parse('2026-12-23T12:00:00-03:00'))).toBe('2026-12-23T12:00:00-03:00');
    expect(() => local('')).toThrow();
  });
});

it('a month is finished only with its last half-hour', () => {
  expect(coversMonth('2026-12-30T23:30:00-03:00', '2026-12')).toBe(false);
  expect(coversMonth('2026-12-31T23:30:00-03:00', '2026-12')).toBe(true);
  expect(coversMonth('2027-01-02T23:30:00-03:00', '2026-12')).toBe(true);
  expect(coversMonth('2027-02-28T23:30:00-03:00', '2027-02')).toBe(true);
});

describe('hourly readings', () => {
  const [r] = hourlyReadings(day(), flows, abroad, '2026-12-20');
  it('trim the ids, leave out the national row and merge the sources', () => {
    expect(Object.keys(r!.regions).sort()).toEqual([...REGIONS].sort());
    expect(r!.regions.SE.gen).toEqual({ hydro: 20800, wind: 100, solarAll: 30500, thermalAll: 5600 });
  });
  it('give the flows the signs of the live feed', () => {
    expect(r!.exchange!.legs).toEqual({ 'S>SE': -4650, 'SE>NE': -5200, 'SE>J': -2830, 'J>NE': -3920, 'N>J': -1090 });
    expect(r!.exchange!.countries).toEqual({ AR: 2198, PY: null, UY: null });
    expect(clean(r!).drop).toBeNull();
  });
  it('have no exchange when a corridor is missing, and no reading when a region is', () => {
    expect(hourlyReadings(day(), flows.slice(1), abroad, '')[0]!.exchange).toBeNull();
    expect(hourlyReadings(day().slice(1), flows, abroad, '')).toEqual([]);
  });
  it('cover both half-hours of the grid, behind a live reading', () => {
    const live: Reading = { ...r!, kind: 'live', t: '2026-12-23T12:31:00-03:00' };
    const grid = gridOf([live, r!], slotOf('2026-12-23T12:30:00-03:00'));
    expect(grid.rows.slice(-2).map(x => x?.kind)).toEqual(['hourly', 'live']);
  });
});

describe('a day without distributed generation', () => {
  const month = (solarOf: (d: number) => number) => Array.from({ length: 10 }, (_, d) => Array.from({ length: 24 }, (_, h) => bal('SE', 1, 1, 1, h === 12 ? solarOf(d) : 0, 1, 0, `2026-12-${20 + d} ${String(h).padStart(2, '0')}:00:00`))).flat();
  it('is found, and a cloudy day is not', () => {
    expect(daysWithoutDistributed(month(d => (d === 5 ? 17 : 100)))).toEqual(['2026-12-25']);
    expect(daysWithoutDistributed(month(d => (d === 5 ? 53 : 100)))).toEqual([]);
  });
});

describe('archive', () => {
  const rows = (kind: 'live' | 'hourly', d: number, k: number): Reading[] => Array.from({ length: 24 }, (_, h) => ({
    ...hourlyReadings(day(`2026-12-${d} ${String(h).padStart(2, '0')}:00:00`).map(r => ({ ...r, val_carga: (r.val_carga as number) * k })), [], [], '')[0]!, kind }));
  const end = Date.parse('2026-12-26T23:00:00-03:00');
  it('fills gaps, but not on a day whose hourly load disagrees', () => {
    const live = [...rows('live', 25, 1).slice(0, 12), ...rows('live', 26, 1).slice(0, 12)];
    const { readings, refused } = mergeArchive(live, [...rows('hourly', 25, 0.6), ...rows('hourly', 26, 1.01)], end);
    expect(refused).toEqual(['2026-12-25']);
    expect(readings.filter(r => r.kind === 'hourly' && r.t.startsWith('2026-12-25'))).toHaveLength(0);
    expect(readings.some(r => r.kind === 'hourly' && r.t.startsWith('2026-12-26T20'))).toBe(true);
  });
  it('keeps seven days', () => {
    expect(mergeArchive(rows('live', 10, 1), rows('hourly', 26, 1), end).readings.every(r => r.t.startsWith('2026-12-26'))).toBe(true);
  });
});

describe('exchanges and prices', () => {
  it('leave gaps as null and keep the sign of the first region', () => {
    const f = exchangesFile(flows, abroad);
    expect(f.corridors['S>SE']!.actual).toHaveLength(168);
    expect(f.corridors['S>SE']!.actual.slice(-2)).toEqual([null, -4650]);
    expect(f.countries.PY!.actual.every(v => v === null)).toBe(true);
  });
  it('read CCEE rows: unpadded text days and varying names', () => {
    const base = { MES_REFERENCIA: '202612', DIA: '1', HORA: 0, PLD_HORA: 57.31 };
    const rows = pldRows([{ ...base, SUBMERCADO: 'SUDESTE/CENTRO-OESTE' }, { ...base, SUBMERCADO: 'NORDESTE', DIA: '02' }, { ...base, SUBMERCADO: 'SUL', PLD_HORA: '' }]);
    expect(rows).toEqual([{ t: '2026-12-01T00:00:00-03:00', r: 'SE', v: 57.31 }, { t: '2026-12-02T00:00:00-03:00', r: 'NE', v: 57.31 }]);
    const p = priceFile(rows, 60, 2);
    expect(p.regions.SE.filter(v => v !== null)).toEqual([57.31]);
  });
  it('average half-hours only when both exist', () => {
    const p = priceFile([{ t: '2026-12-01T23:00:00-03:00', r: 'S', v: 10 }, { t: '2026-12-01T23:30:00-03:00', r: 'S', v: 20 }, { t: '2026-12-01T22:30:00-03:00', r: 'S', v: 5 }], 30, 1);
    expect(hourly(p, Date.parse('2026-12-01T22:00:00-03:00'), 2).S).toEqual([null, 15]);
  });
});

describe('reservoirs (acceptance 5)', () => {
  it('weight the national figure by capacity: 61.4%, not the mean of 61.9%', () => {
    // 27 Dec 2026, as published.
    const v = [['NE', 51616.053, 57.9622], ['N', 15596.595, 41.4975], ['SE', 200339.189, 61.3209], ['S', 19907.678, 86.7859]] as const;
    const f = reservoirsFile(v.map(([r, max, pct]) => ({ id_subsistema: `${r} `, ear_data: '2026-12-27', ear_max_subsistema: max, ear_verif_subsistema_mwmes: (max * pct) / 100, ear_verif_subsistema_percentual: pct })), [], [], []);
    expect(f.brazil).toBe(61.4);
    expect((v.reduce((s, x) => s + x[2], 0) / 4).toFixed(1)).toBe('61.9');
    expect(f.years['2026']!.BR[360]).toBe(61.4);
  });
  it('takes volumes from the last day filled in, not the last listed', () => {
    const stored = REGIONS.map(r => ({ id_subsistema: r, ear_data: '2026-12-28', ear_max_subsistema: 100, ear_verif_subsistema_mwmes: 50, ear_verif_subsistema_percentual: 50 }));
    const ear = [{ nom_reservatorio: 'FURNAS', nom_bacia: 'GRANDE', id_subsistema: 'SE', ear_data: '2026-12-28', ear_maxima_total_mwmes: 32424 }];
    const f = reservoirsFile(stored, [], ear, [['2026-12-27', 85], ['2026-12-28', 86.4], ['2026-12-29', null]].map(([d, v]) => ({ nom_reservatorio: 'FURNAS', din_instante: d, val_volumeutilcon: v })));
    expect([f.listTo, f.list[0]!.volume]).toEqual(['2026-12-28', 86.4]);
  });
  it('keeps the last filled days of December while the January files are blank', () => {
    const by = (d: string, v: number | null) => REGIONS.map(r => ({ id_subsistema: r, ena_data: d, ena_bruta_regiao_mwmed: v, ena_bruta_regiao_percentualmlt: v }));
    const stored = REGIONS.map(r => ({ id_subsistema: r, ear_data: '2026-12-31', ear_max_subsistema: 100, ear_verif_subsistema_mwmes: 50, ear_verif_subsistema_percentual: 50 }));
    const ear = [['2026-12-31', 32424], ['2027-01-01', null]].map(([d, v]) => ({ nom_reservatorio: 'FURNAS', nom_bacia: 'GRANDE', id_subsistema: 'SE', ear_data: d, ear_maxima_total_mwmes: v }) as Row);
    const f = reservoirsFile(stored, [...by('2026-12-31', 90), ...by('2027-01-01', null)], ear, [['2026-12-31', 85], ['2027-01-01', null]].map(([d, v]) => ({ nom_reservatorio: 'FURNAS', din_instante: d, val_volumeutilcon: v }) as Row));
    expect([f.inflowTo, f.listTo, f.list.length, f.list[0]!.volume, f.inflow.BR.at(-1)]).toEqual(['2026-12-31', '2026-12-31', 1, 85, 90]);
  });
});

describe('curtailment', () => {
  const row = (code: string | null, lost: number | null, gen = 100): Row => ({ id_subsistema: 'NE', id_estado: 'BA', nom_usina: 'X', id_ons: 'X', din_instante: '2026-11-01 10:00:00', val_geracao: gen, cod_razaorestricao: code, val_geracaonaorealizadaapurada: lost });
  it('halves the average MW, counts blanks with a reason as missing, and shares over the same plants', () => {
    const { days, groups } = curtailment([row(null, null), row('ENE', 100), row('CNF', null)], 'wind');
    expect(days).toEqual([{ d: '2026-11-01', p: 'wind', r: 'NE', gen: 150, lost: { ENE: 50 }, missing: 1 }]);
    expect(cutShare(sumCuts(days, 'BR', 'all'))).toBe(0.25);
    expect(sumCuts(days, 'S', 'all').lost).toBe(0);
    expect(groups.get('X')!.lost).toBe(50);
  });
  it('gives the same totals by month as by day', () => {
    const d = (d: string, ENE: number) => ({ d, p: 'wind' as const, r: 'NE' as const, gen: 10, lost: { ENE }, missing: 1 });
    const days = [d('2025-12-30', 5), d('2025-12-31', 7), d('2026-01-01', 9)];
    expect(monthly(days)).toEqual([{ ...d('2025-12', 12), gen: 20, missing: 2 }, d('2026-01', 9)]);
    expect(sumCuts(monthly(days), 'BR', 'all')).toEqual(sumCuts(days, 'BR', 'all'));
    // A region or type without rows has no periods, instead of periods with nothing lost.
    expect(cutsBy(monthly(days).filter(d => d.p === 'wind'), 4, 'BR', 'solar')).toEqual([]);
    expect(cutsBy(monthly(days), 4, 'BR', 'all').map(y => [y.d, y.cut.lost])).toEqual([['2025', 12], ['2026', 9]]);
  });
});

describe('evening ramp', () => {
  // Demand 1,000 a region; sun from 08:00 to 16:00; one more hour of demand at 19:00.
  const row = (d: string, h: number, id: string, sun = 600): Row => ({ id_subsistema: id, din_instante: `${d} ${String(h).padStart(2, '0')}:00:00`, val_gereolica: 100, val_gersolar: h >= 8 && h <= 16 ? sun : 0, val_carga: h === 19 ? 1500 : 1000 });
  const day = (d: string, sun?: number) => Array.from({ length: 24 }, (_, h) => [...REGIONS, 'SIN'].map(id => row(d, h, id, sun))).flat();
  const dates = Array.from({ length: 8 }, (_, i) => `2026-11-${String(20 + i)}`);
  it('takes the last whole day, leaves out the national row, and finds the rise', () => {
    const f = demandFile([...dates.flatMap(d => day(d)), row('2026-11-28', 0, 'SE')]);
    expect(f.dataTo).toBe('2026-11-27');
    expect(f.day.BR.load[12]).toBe(4000);
    expect(f.day.BR.rest[12]).toBe(1200);
    expect(rampOf(f.day.S.rest)).toEqual({ from: 8, to: 19, rise: 1100 });
    expect(f.ramps.BR).toEqual([4400]);
    expect(f.mean.S[1]).toBe(f.mean.S[0]);
  });
  it('gives no monthly average from fewer than seven days', () => {
    expect(demandFile([...dates.flatMap(d => day(d)), ...['2026-12-01', '2026-12-02'].flatMap(d => day(d))]).months).toEqual(['2026-11']);
  });
  it('leaves out a day without distributed generation', () => {
    expect(demandFile([...dates.flatMap(d => day(d)), ...day('2026-11-28', 50)]).dataTo).toBe('2026-11-27');
  });
  it('compares with nothing when the day a week before is absent', () => {
    expect(demandFile(dates.slice(1).flatMap(d => day(d))).mean.BR[1]).toBeNull();
  });
});

describe('changes', () => {
  it('levels: a week before, across the new year, and the same day last year', () => {
    const old = Array.from({ length: 365 }, (_, i) => i / 10);
    expect(levelChange({ 2025: old, 2026: [...Array(9).fill(40), 50] })).toEqual({ now: 50, week: 10, year: 50 - 0.9, before: '2025' });
    expect(levelChange({ 2025: old, 2026: [40, 41] })!.week).toBeCloseTo(41 - 35.9);
  });
  it('prices: the last day against the seven before, and nothing if an hour is missing', () => {
    const p = (s: (number | null)[]) => ({ start: '', dataTo: '', stepMin: 60, regions: { N: s, NE: s, SE: s, S: s } });
    expect(priceChange(p([...Array(168).fill(50), ...Array(24).fill(80)]), 'SE')).toEqual({ day: 80, week: 50 });
    expect(priceChange(p([...Array(167).fill(50), null, ...Array(24).fill(80)]), 'SE')).toBeNull();
  });
  it('hours lost: average power per hour of the day', () => {
    const at = (h: string, d: string): Row => ({ id_subsistema: 'NE', id_estado: 'BA', nom_usina: 'X', id_ons: 'X', din_instante: `2026-11-${d} ${h}`, val_geracao: 1, cod_razaorestricao: 'ENE', val_geracaonaorealizadaapurada: 300 });
    const { hours } = curtailment([at('10:00:00', '01'), at('10:30:00', '01'), at('20:00:00', '02'), at('20:30:00', '02')], 'wind');
    const [m] = cutHours(hours, 'BR', 'all');
    expect([m!.mw[10], m!.mw[20], m!.mw[11]]).toEqual([150, 150, 0]);
    expect(daytimeShare(m!.mw)).toBe(0.5);
  });
});

describe('price and its cause', () => {
  const start = Date.parse('2026-11-01T00:00:00-03:00'), N = 240;
  const at = (i: number) => localIso(start + i * 3600e3).slice(0, 13);
  const map = (f: (h: number) => number, n = N) => new Map(Array.from({ length: n }, (_, i) => REGIONS.map(r => [at(i) + r, f(i % 24)] as [string, number])).flat());
  const prices = (f: (h: number) => number | null, n = N) => { const s = Array.from({ length: n }, (_, i) => f(i % 24)); return { start: localIso(start), dataTo: '', stepMin: 60, regions: { N: s, NE: s, SE: s, S: s } }; };
  const f = hoursFile(map(h => (h === 12 ? 1000 : 0)), map(h => (h === 12 ? 90 : h === 20 ? 10 : 0), N + 5), 10);
  it('covers the hours both sources have', () => { expect([f.start, f.dataTo]).toEqual(['2026-11-01T00:00:00-03:00', '2026-11-10T23:00:00-03:00']); });
  it('averages by hour of the day and weighs lost energy against a marginal cost of nothing', () => {
    const c = causes(f, prices(h => (h >= 8 && h < 14 ? 0 : 80)), prices(() => 57), 'BR')!;
    expect([c.days, c.sun[12], c.cut[12], c.cmo[12], c.cmo[20], c.pld![5]]).toEqual([10, 4000, 360, 0, 80, 57]);
    expect(c.lowHours).toBe(0.25);
    expect(c.lowCut).toBeCloseTo(0.9);
  });
  it('drops the spot price when it shares less than a week, and gives up without marginal cost', () => {
    expect(causes(f, prices(() => 5), prices(() => 57, 100), 'S')!.pld).toBeNull();
    expect(causes(f, prices(() => null), null, 'S')).toBeNull();
  });
});

describe('usual range', () => {
  it('ranks a value among the same hour of the past year', () => {
    const rows = Array.from({ length: 21 }, (_, d) => Array.from({ length: 24 }, (_, h) => REGIONS.map(id => bal(id, 1000 + d * 10, 100, 50, h === 12 ? 500 : 0, 2000, 0, `2026-11-${String(d + 1).padStart(2, '0')} ${String(h).padStart(2, '0')}:00:00`))).flat()).flat();
    const f = rangeFile(rows, [flow('SE', 'S', 300, 300, '2026-11-05 12:00:00')]);
    expect(f.areas.S.hydro[3]).toEqual([1000, 1010, 1050, 1100, 1150, 1190, 1200]);
    expect(f.areas.BR.solarAll[12]![0]).toBe(2000);
    expect(f.corridors['S-SE']![12]![0]).toBe(-300);
    expect(placeIn(f.areas.S.hydro[3]!, 1195).word).toBe('high');
    expect(placeIn(f.areas.S.hydro[3]!, 900)).toEqual({ at: 0, word: 'low' });
    expect(placeIn(f.areas.S.hydro[3]!, 1100)).toEqual({ at: 0.5, word: 'usual' });
  });
});

describe('plan for the day', () => {
  const rows = Array.from({ length: 48 }, (_, i) => REGIONS.map(id => ({ num_patamar: i + 1, cod_subsistema: id, val_demanda: '100.4', val_geracao_renovavel: '10', val_geracao_hidraulica: '80', val_geracao_termica: '10' }))).flat();
  it('adds the regions up, and refuses a plan with a hole', () => {
    expect(planDay(rows).BR.load[47]).toBe(402);
    expect(() => planDay(rows.slice(1))).toThrow('191 of 192');
  });
});

it('solar by hour leaves out nothing but bad days', () => { expect(solarHours(day()).get('2026-12-23T12SE')).toBe(30500); });

it('a live reading is judged between two hourly averages', () => {
  const byHour = Array.from({ length: 24 }, (_, h) => [h * 10]);
  expect([rangeAt(byHour, '2026-12-29T09:30:00-03:00', true), rangeAt(byHour, '2026-12-29T09:55:00-03:00', true)[0]!.toFixed(1), rangeAt(byHour, '2026-12-29T09:00:00-03:00', false)]).toEqual([[90], '94.2', [90]]);
  expect(rangeAt(byHour, '2026-12-29T00:00:00-03:00', true)).toEqual([115]);
});
