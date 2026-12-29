import type { Reading, Region } from './types.ts';

type Row = Record<Region, Record<'hydro' | 'thermal' | 'wind' | 'solar' | 'nuclear' | 'dg' | 'gen' | 'load' | 'imp' | 'exp', number>> & {
  t: string; flow: Record<string, number>; intl: { argentina: number; paraguai: number; uruguai: number };
};

/** Reads tests/support/sample/week_*.json. For development and tests only. */
export function parseSampleWeek(file: { rows: unknown[] }): Reading[] {
  return (file.rows as Row[]).map(r => {
    const region = (id: Region) => {
      const { hydro, wind, solar, dg, thermal, nuclear, gen, load } = r[id];
      return { gen: { hydro, wind, solar, dg, thermal, nuclear }, total: gen, load };
    };
    const net = (id: Region) => r[id].exp - r[id].imp;
    const f = (k: string) => { const v = r.flow[k]; if (v === undefined) throw new Error(`sample: no flow ${k}`); return v; };
    return {
      t: r.t, kind: 'live',
      regions: { N: region('N'), NE: region('NE'), SE: region('SE'), S: region('S') },
      exchange: {
        legs: { 'S>SE': f('S>SE'), 'SE>NE': f('SE>NE'), 'SE>J': f('SE>Nfic'), 'N>J': f('N>Nfic'), 'J>NE': f('Nfic>NE') },
        countries: { AR: r.intl.argentina, PY: r.intl.paraguai, UY: r.intl.uruguai },
        net: { N: net('N'), NE: net('NE'), SE: net('SE'), S: net('S') },
      },
    };
  });
}
