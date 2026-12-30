// The plant map: where the plants and lines are, and what each plant could have generated and did not.
import { dayOf, local, number, text, type Groups, type Row } from './bulk.ts';
import type { Region } from './types.ts';
import { REGIONS } from './types.ts';

/** By voltage in kV: 230; 345 and 440; 500 and 525; 765. Direct current: 600 and 800. */
export type LineClass = '230' | '345' | '500' | '765' | 'dc';
/** lost: MWh in the month. Hydro: spilled water that could have gone through the turbines. Wind and solar: curtailment. Thermal and nuclear: does not apply. */
export const FUELS = ['gas', 'biomass', 'oil', 'coal', 'waste'] as const;
export type Fuel = (typeof FUELS)[number];
/** `fuel`: the main one of a thermal plant. */
export interface Plant { fuel?: Fuel; id: string; name: string; kind: 'hydro' | 'wind' | 'solar' | 'thermal' | 'nuclear'; region: Region; mw: number; at: [number, number]; lost: number | null; hours?: number; link?: true }
export interface PlantsFile {
  /** Month of the energy lost. */
  month: string; dataTo: string; plants: Plant[];
  /** One entry for each pair of substations and class, with its circuits. */
  lines: { c: LineClass; a: [number, number]; b: [number, number]; n: number }[];
  /** Circuits in service that are not drawn: a substation without a place, or ends that cannot be right. */
  linesLeftOut: number; linesTotal: number;
  /** MW in service by type, whether on the map or not. */
  inService: Record<'hydro' | 'wind' | 'solar' | 'thermal' | 'nuclear', number>;
  itaipuPinned: number | null;
  /** Thermal and nuclear plants in service without a place in the EPE map. */
  unplaced: { n: number; mw: number };
}

const day = (v: unknown): string => (v == null || v === '' ? '' : dayOf(local(v)));
export const point = (lon: unknown, lat: unknown): [number, number] | null => {
  const x = number(lon), y = number(lat);
  return x && y && x > -75 && x < -33 && y > -35 && y < 7 ? [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000] : null;
};
export function km(a: [number, number], b: [number, number]): number {
  const r = Math.PI / 180, s = Math.sin(((a[1] - b[1]) * r) / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(((a[0] - b[0]) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(s));
}
export const region = (v: unknown): Region | null => { const s = text(v); return (REGIONS as readonly string[]).includes(s) ? (s as Region) : null; };
export const running = (from: unknown, to: unknown, today: string) => day(from) !== '' && day(from) <= today && (day(to) === '' || day(to) > today);

export const classOf = (kv: number): LineClass => (kv === 600 || kv === 800 ? 'dc' : kv >= 765 ? '765' : kv >= 500 ? '500' : kv >= 345 ? '345' : '230');

/** A straight line cannot be longer than the line itself. Some slack: lengths are rounded, and a substation has a size. */
export const believable = (straight: number, length: number | null): boolean => (length === null ? straight < 150 : straight <= length * 1.5 + 25);

export function linesOf(substations: Row[], lines: Row[], today: string): Pick<PlantsFile, 'lines' | 'linesLeftOut' | 'linesTotal'> {
  const place = new Map<string, [number, number]>();
  for (const s of substations) { const p = point(s.val_longitude, s.val_latitude); if (p) place.set(`${text(s.id_estado)}|${text(s.nom_subestacao)}`, p); }
  const out = new Map<string, PlantsFile['lines'][number]>();
  let linesLeftOut = 0, linesTotal = 0;
  for (const l of lines) {
    if (!running(l.dat_entradaoperacao, l.dat_desativacao, today)) continue;
    linesTotal++;
    const from = `${text(l.id_estado_terminalde)}|${text(l.nom_subestacao_de)}`, to = `${text(l.id_estado_terminalpara)}|${text(l.nom_subestacao_para)}`;
    const a = place.get(from), b = place.get(to), kv = number(l.val_niveltensao_kv);
    if (!a || !b || kv === null || !believable(km(a, b), number(l.val_comprimento))) { linesLeftOut++; continue; }
    const c = classOf(kv);
    const key = [from, to].sort().join('>') + c, known = out.get(key);
    if (known) known.n++; else out.set(key, { c, a, b, n: 1 });
  }
  return { lines: [...out.values()], linesLeftOut, linesTotal };
}

const core = (ceg: unknown): string => text(ceg).match(/\.(\d{6})-/)?.[1] ?? '';
/** One row in the dam list stands for three plants, but carries the code of the first alone. */
const PAULO_AFONSO = /^(UHE )?PAULO AFONSO (I|II|III)$/i;

/** ONS writes dams in capitals. Roman numerals and the state after a hyphen stay as they are. */
export const named = (s: string): string => s.toLowerCase().replace(/[\p{L}]+/gu, (w, i: number) => (/^(i{1,3}|iv|vi{0,3})$/.test(w) && !s.slice(i).startsWith(`${w.toUpperCase()}.`) || (s[i - 1] === '-' && w.length === 2) ? w.toUpperCase() : i > 0 && /^(d[aeo]s?|e)$/.test(w) ? w : w[0]!.toUpperCase() + w.slice(1)));

export function damsOf(dams: Row[], units: Row[], spill: Row[], today: string): { plants: Plant[]; itaipuPinned: number | null } {
  const size = new Map<string, number>();
  let afonso = 0;
  for (const u of units) {
    if (!/HIDRO/.test(text(u.nom_tipousina)) || !running(u.dat_entradaoperacao, u.dat_desativacao, today)) continue;
    const mw = number(u.val_potenciaefetiva) ?? 0, k = core(u.ceg);
    size.set(k, (size.get(k) ?? 0) + mw);
    if (PAULO_AFONSO.test(text(u.nom_usina))) afonso += mw;
  }
  const lost = new Map<string, { mwh: number; hours: number }>();
  let wet = 0, pinned = 0;
  for (const r of spill) {
    const v = number(r.val_energiavertidaturbinavel), name = text(r.nom_reservatorio);
    const x = lost.get(name) ?? { mwh: 0, hours: 0 };
    lost.set(name, x);
    if (v === null) continue;
    x.mwh += v; x.hours++;
    if (name === 'ITAIPU' && v > 0) { wet++; if (Math.abs(v - (number(r.val_folgadegeracao) ?? NaN)) < 1) pinned++; }
  }
  const out = new Map<string, Plant>(), done = new Set<string>();
  for (const d of dams) {
    const at = point(d.val_longitude, d.val_latitude), r = region(d.id_subsistema), k = core(d.ceg), name = text(d.nom_reservatorio), l = lost.get(name);
    const mw = /^P\. AFONSO 1,2,3$/.test(name) ? afonso : (size.get(k) ?? 0);
    // The list repeats some dams (Itaipu, Paulo Afonso), one row for each code.
    if (!at || !r || !mw || !l || done.has(name)) continue;
    done.add(name);
    // Two dams of one plant: one mark, so that its capacity counts once.
    const known = out.get(k);
    if (known) { known.name += ` / ${named(name)}`; known.lost = (known.lost ?? 0) + Math.round(l.mwh); known.hours = Math.min(known.hours!, l.hours); continue; }
    out.set(k, { id: `h${k}`, name: named(name), kind: 'hydro', region: r, mw: Math.round(mw), at, lost: l.hours ? Math.round(l.mwh) : null, hours: l.hours });
  }
  return { plants: [...out.values()], itaipuPinned: wet ? pinned / wet : null };
}

/** Wind and solar groups, at the substation that collects their power; `link` marks those placed where they join the grid. */
export function groupsOf(rows: Row[], cut: Groups): Plant[] {
  const last = new Map<string, Row>();
  for (const r of rows) last.set(text(r.id_ons), r);
  return [...last].flatMap(([id, r]): Plant[] => {
    const own = point(r.val_longitudesecoletora, r.val_latitudesecoletora), at = own ?? point(r.val_longitudepontoconexao, r.val_latitudepontoconexao), g = cut.get(id), reg = g?.region ?? region(r.id_subsistema);
    const mw = number(r.val_capacidadeinstalada);
    if (!at || !reg || !mw) return [];
    return [{ id, name: text(r.nom_usina_conjunto).replace(/^Conj\. /, ''), kind: /^E/.test(text(r.nom_tipousina)) ? 'wind' : 'solar', region: reg, mw: Math.round(mw), at, lost: g ? Math.round(g.lost) : null, ...(own ? {} : { link: true as const }) }];
  });
}

/** null for the steam side of a combined cycle: it burns nothing of its own, so the plant's other units decide. */
export function fuelOf(v: unknown): Fuel | null {
  const s = text(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return /^RESIDUO CICLO/.test(s) ? null : /GAS/.test(s) ? 'gas' : /CARVAO/.test(s) ? 'coal' : /BIOMASSA/.test(s) ? 'biomass' : /OLEO|DIESEL/.test(s) ? 'oil' : /RESIDUOS IND/.test(s) ? 'waste' : null;
}

/** Thermal and nuclear plants in the ONS list, placed by the EPE map. Both use the same plant codes. */
export function heatOf(units: Row[], places: Map<string, [number, number]>, today: string): { plants: Plant[]; unplaced: PlantsFile['unplaced'] } {
  const all = new Map<string, Plant>(), burnt = new Map<string, Map<Fuel, number>>();
  for (const u of units) {
    const type = text(u.nom_tipousina), k = core(u.ceg), r = region(u.id_subsistema);
    if (!/^(T[EÉ]RM|NUC)/.test(type) || !k || !r || !running(u.dat_entradaoperacao, u.dat_desativacao, today)) continue;
    const p = all.get(k) ?? { id: `t${k}`, name: named(text(u.nom_usina)), kind: /^NUC/.test(type) ? 'nuclear' as const : 'thermal' as const, region: r, mw: 0, at: places.get(k) ?? [0, 0], lost: null };
    const mw = number(u.val_potenciaefetiva) ?? 0, fuel = p.kind === 'thermal' ? fuelOf(u.nom_combustivel) : null, by = burnt.get(k) ?? new Map<Fuel, number>();
    p.mw += mw;
    if (fuel) by.set(fuel, (by.get(fuel) ?? 0) + mw);
    burnt.set(k, by); all.set(k, p);
  }
  for (const [k, p] of all) { const main = [...burnt.get(k)!].sort((a, b) => b[1] - a[1])[0]; if (main) p.fuel = main[0]; }
  const rows = [...all].map(([k, p]) => ({ k, p: { ...p, mw: Math.round(p.mw) } })).filter(x => x.p.mw > 0), out = rows.filter(x => !places.has(x.k));
  return { plants: rows.filter(x => places.has(x.k)).map(x => x.p), unplaced: { n: out.length, mw: out.reduce((s, x) => s + x.p.mw, 0) } };
}

/** Answer of the EPE map service (ArcGIS JSON, WGS 84). */
export function placesOf(features: { attributes: Row; geometry?: { x?: number; y?: number } }[]): Map<string, [number, number]> {
  return new Map(features.flatMap(f => { const at = point(f.geometry?.x, f.geometry?.y), k = core(f.attributes.ceg); return at && k ? [[k, at] as [string, [number, number]]] : []; }));
}

export function inService(units: Row[], today: string): PlantsFile['inService'] {
  const out = { hydro: 0, wind: 0, solar: 0, thermal: 0, nuclear: 0 };
  for (const u of units) {
    if (!running(u.dat_entradaoperacao, u.dat_desativacao, today)) continue;
    const s = text(u.nom_tipousina), k = /^HIDRO/.test(s) ? 'hydro' : /^EOL/.test(s) ? 'wind' : /^FOTO/.test(s) ? 'solar' : /^NUC/.test(s) ? 'nuclear' : 'thermal';
    out[k] += number(u.val_potenciaefetiva) ?? 0;
  }
  for (const k of Object.keys(out) as (keyof typeof out)[]) out[k] = Math.round(out[k]);
  return out;
}
