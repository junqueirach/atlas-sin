// Substations: what stands in them and which lines leave them. ONS publishes no measurement per substation.
import { number, text, type Row } from './bulk.ts';
import { classOf, named, point, region, running, type LineClass } from './plants.ts';
import type { Region } from './types.ts';

/** Equipment for voltage control: capacitor banks, reactors, synchronous and static compensators. */
export type Reactive = 'capacitor' | 'reactor' | 'synchronous' | 'static';
export interface Station {
  id: string; name: string; uf: string; region: Region; owner: string; at: [number, number];
  /** Voltages in kV, highest first. */
  kv: number[];
  /** Transformers in the ONS list by pair of voltages: [kV, kV, units, MVA]. Absent: none listed, which is not the same as none there. */
  tr?: [number, number, number, number][];
  /** [kind, units, Mvar, lower end in Mvar]. The last only for compensators, which work over a range. */
  rc?: [Reactive, number, number, number?][];
  /** Circuits in service: other end (null for a branch line), kV, km, long-term limit in amperes with the limiting factor. */
  li: [string | null, number, number | null, number | null][];
}
export interface StationsFile {
  dataTo: string; stations: Station[];
  /** Rows in service whose substation is not in the list, or has no place. */
  left: { transformers: number; reactive: number; lineEnds: number };
}

const REACTIVE: [RegExp, Reactive][] = [[/^Banco/i, 'capacitor'], [/^Reator/i, 'reactor'], [/S[ií]ncrono/i, 'synchronous'], [/Est[aá]tico/i, 'static']];

export function stationsOf(rows: Row[], transformers: Row[], reactive: Row[], lines: Row[], today: string): StationsFile {
  const all = new Map<string, Station>(), key = (uf: unknown, name: unknown) => `${text(uf)}|${text(name)}`;
  for (const r of rows) {
    const k = key(r.id_estado, r.nom_subestacao), at = point(r.val_longitude, r.val_latitude), reg = region(r.id_subsistema), kv = number(r.val_niveltensao);
    if (!at || !reg) continue;
    const s = all.get(k) ?? { id: text(r.id_subestacao), name: named(text(r.nom_subestacao)), uf: text(r.id_estado), region: reg, owner: text(r.nom_agente_principal), at, kv: [], li: [] };
    if (kv && !s.kv.includes(kv)) s.kv.push(kv);
    all.set(k, s);
  }
  const left = { transformers: 0, reactive: 0, lineEnds: 0 };
  for (const r of transformers) {
    if (!running(r.dat_entradaoperacao, r.dat_desativacao, today)) continue;
    const s = all.get(key(r.id_estado, r.nom_subestacao)), a = number(r.val_tensaoprimario_kv), b = number(r.val_tensaosecundario_kv), mva = number(r.val_potencianominal_mva);
    if (!s || a === null || b === null || mva === null) { left.transformers++; continue; }
    const hi = Math.max(a, b), lo = Math.min(a, b), known = (s.tr ??= []).find(t => t[0] === hi && t[1] === lo);
    if (known) { known[2]++; known[3] += mva; } else s.tr.push([hi, lo, 1, mva]);
  }
  for (const r of reactive) {
    if (!running(r.dat_entradaoperacao, r.dat_desativacao, today)) continue;
    const s = all.get(key(r.id_estado, r.nom_subestacao)), kind = REACTIVE.find(([re]) => re.test(text(r.nom_tipoequipamento)))?.[1], low = number(r.val_limiteinferior_mvar), mvar = number(r.val_potreativanominal_mvar) ?? number(r.val_limitesuperior_mvar);
    if (!s || !kind || mvar === null) { left.reactive++; continue; }
    const known = (s.rc ??= []).find(t => t[0] === kind);
    if (known) { known[1]++; known[2] += mvar; if (low !== null) known[3] = (known[3] ?? 0) + low; } else s.rc.push(low === null ? [kind, 1, mvar] : [kind, 1, mvar, low]);
  }
  for (const l of lines) {
    if (!running(l.dat_entradaoperacao, l.dat_desativacao, today)) continue;
    const kv = number(l.val_niveltensao_kv), a = key(l.id_estado_terminalde, l.nom_subestacao_de), b = key(l.id_estado_terminalpara, l.nom_subestacao_para);
    if (kv === null) continue;
    const km = number(l.val_comprimento), amp = number(l.val_capacoperlongacomlimit);
    for (const [here, there, name] of [[a, b, l.nom_subestacao_para], [b, a, l.nom_subestacao_de]] as const) {
      if (here.endsWith('|')) continue; // The far end of a branch line.
      const s = all.get(here);
      if (!s) { left.lineEnds++; continue; }
      // A limit of 0 is a blank, not a line that carries nothing.
      s.li.push([all.get(there)?.name ?? (named(text(name)) || null), kv, km === null ? null : Math.round(km), amp ? Math.round(amp) : null]);
    }
  }
  const stations = [...all.values()];
  for (const s of stations) {
    s.kv.sort((a, b) => b - a); s.li.sort((a, b) => b[1] - a[1] || (a[0] ?? '').localeCompare(b[0] ?? '')); s.tr?.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
    s.tr?.forEach(t => { t[3] = Math.round(t[3]); }); s.rc?.forEach(t => { t[2] = Math.round(t[2]); if (t[3] !== undefined) t[3] = Math.round(t[3]); });
  }
  return { dataTo: today, stations: stations.sort((a, b) => b.kv[0]! - a.kv[0]! || a.name.localeCompare(b.name)), left };
}

/** The switches that bring a substation onto the map: one for each of its voltages. Those below 230 kV come with 230 kV. */
export const classesOf = (s: Pick<Station, 'kv'>): Set<LineClass> => new Set(s.kv.map(classOf));
