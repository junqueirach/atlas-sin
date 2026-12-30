import { describe, expect, it } from 'vitest';
import { believable, damsOf, groupsOf, heatOf, inService, placesOf, linesOf, named } from '../../src/data/plants.ts';

const TODAY = '2026-12-29';
const sub = (name: string, lon: number, lat: number) => ({ id_estado: 'MG ', nom_subestacao: `${name}  `, val_longitude: lon, val_latitude: lat });
const line = (a: string, b: string, kv: string, length: number | null, more = {}) => ({ id_estado_terminalde: 'MG', id_estado_terminalpara: 'MG', nom_subestacao_de: a, nom_subestacao_para: b, val_niveltensao_kv: kv, val_comprimento: length, dat_entradaoperacao: '2010-01-01', dat_desativacao: null, ...more });

describe('lines', () => {
  const places = [sub('A', -45, -19), sub('B', -44, -19), sub('C', -60, -3)];
  it('joins parallel circuits, whichever way they are written', () => {
    const r = linesOf(places, [line('A', 'B', '500', 110), line('B', 'A', '500', 110), line('A', 'B', '230', 110), line('A', 'B', '800', 110), line('A', 'B', '525', 110), line('A', 'B', '440', 110), line('A', 'B', '345', 110), line('A', 'B', '765', 110), line('A', 'B', '600', 110)], TODAY);
    expect(r.lines.map(l => [l.c, l.n])).toEqual([['500', 3], ['230', 1], ['dc', 2], ['345', 2], ['765', 1]]);
  });
  it('leaves out and counts ends that cannot be right, and skips lines not in service', () => {
    const r = linesOf(places, [line('A', 'C', '500', 0.1), line('A', 'X', '500', 10), line('A', 'B', '500', 110, { dat_desativacao: '2020-01-01' }), line('A', 'B', '500', 110, { dat_entradaoperacao: '2027-05-01' })], TODAY);
    expect(r).toEqual({ lines: [], linesLeftOut: 2, linesTotal: 2 });
  });
  it('allows some slack', () => { expect([believable(290, 232), believable(72, 23), believable(65, null), believable(2435, 0.1)]).toEqual([true, false, true, false]); });
});

describe('dams', () => {
  const unit = (name: string, ceg: string, mw: string, more = {}) => ({ nom_tipousina: 'HIDROELÉTRICA', nom_usina: name, ceg, dat_entradaoperacao: '1990-01-01', dat_desativacao: null, val_potenciaefetiva: mw, ...more });
  const dam = (name: string, ceg: string) => ({ nom_reservatorio: name, ceg, id_subsistema: 'SE', val_longitude: -54.6, val_latitude: -25.4 });
  const spill = (name: string, v: number | null, spare = 50) => ({ nom_reservatorio: name, val_energiavertidaturbinavel: v, val_folgadegeracao: spare });
  const units = [unit('Itaipu', 'UHE.PH.PR.001161-1', '700'), unit('Itaipu', 'UHE.PH.PR.001161-1', '700'), unit('Itaipu', 'UHE.PH.PR.001161-1', '700', { dat_desativacao: '2020-01-01' }), unit('Itiquira', 'UHE.PH.MT.027244-0', '156'), unit('PAULO AFONSO I', 'UHE.PH.BA.000001-0', '180'), unit('PAULO AFONSO II', 'UHE.PH.BA.000002-0', '443')];
  it('counts a dam once when the list repeats it', () => {
    const r = damsOf([dam('ITAIPU', 'UHE.PH.PR.001161-1.01'), dam('ITAIPU', 'UHE.PH.PR.001161-1.02')], units, [spill('ITAIPU', 50), spill('ITAIPU', 20), spill('ITAIPU', 0), spill('ITAIPU', null)], TODAY);
    expect(r.plants).toEqual([{ id: 'h001161', name: 'Itaipu', kind: 'hydro', region: 'SE', mw: 1400, at: [-54.6, -25.4], lost: 70, hours: 3 }]);
    expect(r.itaipuPinned).toBe(0.5);
  });
  it('shows two dams of one plant as one, and Paulo Afonso with all its units', () => {
    const r = damsOf([dam('ITIQUIRA I', 'UHE.PH.MT.027244-0.01'), dam('ITIQUIRA II', 'UHE.PH.MT.027244-0.01'), dam('P. AFONSO 1,2,3', 'UHE.PH.BA.000001-0.01')], units, [spill('ITIQUIRA I', 5), spill('ITIQUIRA II', 7), spill('P. AFONSO 1,2,3', 0)], TODAY);
    expect(r.plants.map(p => [p.name, p.mw, p.lost])).toEqual([['Itiquira I / Itiquira II', 156, 12], ['P. Afonso 1,2,3', 623, 0]]);
  });
  it('adds up what is in service', () => { expect(inService(units, TODAY).hydro).toBe(2179); });
});

it('groups stand at their collector, or say that they do not; an unknown loss stays unknown', () => {
  const g = (id: string, lat: number | null) => ({ id_ons: id, id_subsistema: 'NE', nom_usina_conjunto: 'Conj. Araçás', nom_tipousina: 'Eólica', val_latitudesecoletora: lat, val_longitudesecoletora: lat && -42, val_latitudepontoconexao: -14, val_longitudepontoconexao: -43, val_capacidadeinstalada: '167.700' });
  const cut = new Map([['a', { name: '', state: 'BA', region: 'NE' as const, p: 'wind' as const, lost: 12.4, gen: 1 }]]);
  expect(groupsOf([g('a', -13), g('b', null)], cut)).toEqual([
    { id: 'a', name: 'Araçás', kind: 'wind', region: 'NE', mw: 168, at: [-42, -13], lost: 12 },
    { id: 'b', name: 'Araçás', kind: 'wind', region: 'NE', mw: 168, at: [-43, -14], lost: null, link: true },
  ]);
});

it('writes names in ordinary case', () => {
  expect(['I. SOLTEIRA', 'NILO PEÇANHA', 'SANTA CLARA-PR', '14 DE JULHO', 'ITIQUIRA II'].map(named)).toEqual(['I. Solteira', 'Nilo Peçanha', 'Santa Clara-PR', '14 de Julho', 'Itiquira II']);
});

it('thermal plants take their place from the EPE map by plant code; the rest are counted', () => {
  const unit = (nom_tipousina: string, nom_usina: string, ceg: string, mw: string) => ({ id_subsistema: 'SE', nom_tipousina, nom_usina, ceg, val_potenciaefetiva: mw, dat_entradaoperacao: '2000-01-01', dat_desativacao: null });
  const places = placesOf([{ attributes: { ceg: ' UTN.UR.RJ.000100-7.01' }, geometry: { x: -44.457, y: -23.009 } }, { attributes: { ceg: 'UTE.GN.RJ.000200-1.01' } }]);
  const r = heatOf([unit('NUCLEAR', 'ANGRA I', 'UTN.UR.RJ.000100-7', '640'), unit('TÉRMICA', 'GNA I', 'UTE.GN.RJ.000200-1', '700'), unit('TÉRMICA', 'GNA I', 'UTE.GN.RJ.000200-1', '638')], places, TODAY);
  expect(r).toEqual({ plants: [{ id: 't000100', name: 'Angra I', kind: 'nuclear', region: 'SE', mw: 640, at: [-44.457, -23.009], lost: null }], unplaced: { n: 1, mw: 1338 } });
});
