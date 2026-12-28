import { describe, expect, it } from 'vitest';
import { curtailment, daysWithoutDistributed, exchangesFile, hourlyReadings, local, localIso, mergeArchive, pldRows, priceFile, reservoirsFile, type Row } from '../../src/data/bulk.ts';
import { clean } from '../../src/data/clean.ts';
import { gridOf, slotOf } from '../../src/data/slots.ts';
import { cutShare, hourly, sumCuts } from '../../src/data/summary.ts';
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
});
