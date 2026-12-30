import { describe, expect, it } from 'vitest';
import { civil, lossOf, outagesOf } from '../../src/data/outages.ts';
import { fuelOf, heatOf } from '../../src/data/plants.ts';
import { classesOf, stationsOf } from '../../src/data/stations.ts';

const TODAY = '2026-12-30', IN = { dat_entradaoperacao: '2010-01-01', dat_desativacao: null };
describe('substations', () => {
  const bus = (name: string, kv: number, more = {}) => ({ id_subsistema: 'N  ', id_estado: 'MA', nom_agente_principal: 'DONO', id_subestacao: name.slice(0, 3), nom_subestacao: `${name}   `, val_niveltensao: kv, val_latitude: '-3.5', val_longitude: '-44.5', ...more });
  const tr = (mva: number | null, more = {}) => ({ ...IN, id_estado: 'MA', nom_subestacao: 'MIRANDA II', val_tensaoprimario_kv: 230, val_tensaosecundario_kv: 500, val_potencianominal_mva: mva, ...more });
  const rc = (kind: string, more: object) => ({ ...IN, id_estado: 'MA', nom_subestacao: 'MIRANDA II', nom_tipoequipamento: kind, val_potreativanominal_mvar: null, ...more });
  const lt = (to: string | null, amp: number | null) => ({ ...IN, id_estado_terminalde: 'MA', nom_subestacao_de: 'MIRANDA II', id_estado_terminalpara: to && 'MA', nom_subestacao_para: to, val_niveltensao_kv: 230, val_comprimento: 95.4, val_capacoperlongacomlimit: amp });
  const f = stationsOf([bus('MIRANDA II', 230), bus('MIRANDA II', 500), bus('PERITORO', 230), bus('SEM LUGAR', 230, { val_latitude: null })],
    [tr(450), tr(450), tr(100, { dat_desativacao: '2020-01-01' }), tr(100, { nom_subestacao: 'OUTRA' })],
    [rc('Reator ', { val_potreativanominal_mvar: 50 }), rc('Compensador Síncrono', { val_limiteinferior_mvar: -15, val_limitesuperior_mvar: 30 })],
    [lt('PERITORO', 586), lt(null, 0)], TODAY);
  const m = f.stations[0]!;
  it('joins the rows of one substation and counts what has no place', () => {
    expect([f.stations.length, m.name, m.kv, m.tr, f.left.transformers]).toEqual([2, 'Miranda II', [500, 230], [[500, 230, 2, 900]], 1]);
    expect(f.stations[1]!.tr).toBeUndefined();
  });
  it('keeps the range of a compensator, and a blank limit stays unknown', () => {
    expect(m.rc).toEqual([['reactor', 1, 50], ['synchronous', 1, 30, -15]]);
    expect(m.li).toEqual([[null, 230, 95, null], ['Peritoro', 230, 95, 586]].sort((a, b) => String(a[0] ?? '').localeCompare(String(b[0] ?? ''))));
    expect(f.stations[1]!.li[0]![0]).toBe('Miranda II');
  });
  it('comes onto the map with any of its voltages', () => { expect([...classesOf({ kv: [500, 138] })]).toEqual(['500', '230']); });
});

describe('interruptions', () => {
  const row = (id: string, t: string, reg: string, uf: string, mw: number, min: number | null = 5) => ({ cod_perturbacao: id, din_interrupcaocarga: new Date(t), id_subsistema: reg, id_estado: uf, nom_agente: 'X', val_cargainterrompida_mw: mw, val_tempomedio_minutos: min, val_energianaosuprida_mwh: mw / 2, flg_envolveuredebasica: 'N', flg_envolveuredeoperacao: 'S' });
  const f = outagesOf([row('1/2009', '2009-11-10T22:13:00Z', 'SE', 'SP', 90, 3), row('1/2009', '2009-11-10T22:13:00Z', 'SE', 'SP', 10, 200), row('1/2009', '2009-11-10T22:13:00Z', 'NE', 'BA', 50), row('2/2010', '2010-06-01T10:00:00Z', 'S', 'RS', 5), row('3/2026', '2026-12-28T22:15:48Z', 'N', 'MA', 5)], Date.parse('2026-12-30T12:00:00-03:00'));
  it('reads the time on the clock, also in the years of summer time', () => {
    expect(civil(new Date('2009-11-10T22:13:00Z'))).toBe('2009-11-10T22:13:00-02:00');
    expect(civil('2023-08-15 08:30:00')).toBe('2023-08-15T08:30:00-03:00');
    expect(civil('2026-12-28 22:15:48')).toBe('2026-12-28T22:15:00-03:00');
  });
  it('lists the large and the recent, but counts them all', () => {
    expect(f.events.map(e => e.id)).toEqual(['3/2026', '1/2009']);
    expect(f.years.map(y => [y.y, y.n.BR])).toEqual([[2009, 1], [2010, 1], [2026, 1]]);
  });
  it('a record with a time or energy below zero is unknown, not negative', () => {
    const g = outagesOf([{ ...row('1/2019', '2019-11-01T10:00:00Z', 'S', 'RS', 120, -64182), val_energianaosuprida_mwh: -7487 }, row('2/2019', '2019-11-02T10:00:00Z', 'S', 'RS', 200)], 0);
    expect([g.years[0]!.mwh.S, g.years[0]!.n.S, g.unknown]).toEqual([100, 2, 1]);
    expect(lossOf(g.events[1]!, 'S')).toMatchObject({ mw: 120, mwh: null, min: null });
  });
  it('adds up MW by state, never the times', () => {
    expect(lossOf(f.events[1]!, 'BR')).toEqual({ mw: 150, mwh: 75, states: [{ uf: 'SP', mw: 100 }, { uf: 'BA', mw: 50 }], min: [3, 200] });
    expect(lossOf(f.events[1]!, 'NE').mw).toBe(50);
  });
});

it('a combined cycle counts under the fuel of its gas turbines, however large its steam side', () => {
  const u = (fuel: string, mw: number) => ({ ...IN, nom_tipousina: 'TÉRMICA', nom_usina: 'X', ceg: 'UTE.GN.RJ.000200-1', id_subsistema: 'SE', nom_combustivel: fuel, val_potenciaefetiva: mw });
  expect(heatOf([u('GÁS', 100), u('RESÍDUO CICLO COMBINADO', 300)], new Map([['000200', [-43, -22]]]), TODAY).plants[0]).toMatchObject({ fuel: 'gas', mw: 400 });
  expect(['ÓLEO DIESEL', 'MULTI-COMBUSTÍVEL GÁS/DIESEL', 'CARVÃO', 'BIOMASSA', 'RESÍDUOS INDUSTRIAIS', '?'].map(fuelOf)).toEqual(['oil', 'gas', 'coal', 'biomass', 'waste', null]);
});
