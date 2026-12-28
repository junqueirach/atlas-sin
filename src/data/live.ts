import type { Reading, Region, RegionReading } from './types.ts';

export const LIVE_URL = 'https://tr.ons.org.br/Content/GetBalancoEnergetico/null';

const NAMES: Record<Region, string> = { SE: 'sudesteECentroOeste', S: 'sul', NE: 'nordeste', N: 'norte' };

export class ShapeError extends Error {}

function num(o: any, path: string): number {
  const v = path.split('.').reduce((a, k) => a?.[k], o);
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new ShapeError(`live feed: ${path} is not a number`);
  return v;
}

/** Reads the raw ONS live feed. Throws ShapeError if ONS changes its format. */
export function parseLive(raw: any): Reading {
  const t = raw?.Data;
  if (typeof t !== 'string' || !/T.*(Z|[+-]\d\d:\d\d)$/.test(t) || Number.isNaN(Date.parse(t))) throw new ShapeError('live feed: bad Data');
  const region = (id: Region): RegionReading => {
    const g = (k: string) => num(raw, `${NAMES[id]}.geracao.${k}`);
    return {
      gen: {
        // Hydro excludes Itaipu in the feed.
        hydro: g('hidraulica') + (id === 'SE' ? g('itaipu50HzBrasil') + g('itaipu60Hz') : 0),
        wind: g('eolica'), solar: g('solar'), dg: g('mmgd'), thermal: g('termica'), nuclear: g('nuclear'),
      },
      total: g('total'),
      load: num(raw, `${NAMES[id]}.cargaVerificada`),
    };
  };
  const net = (id: Region) => num(raw, `${NAMES[id]}.exportacao`) - num(raw, `${NAMES[id]}.importacao`);
  const x = (k: string) => num(raw, `intercambio.${k}`);
  return {
    t, kind: 'live',
    regions: { N: region('N'), NE: region('NE'), SE: region('SE'), S: region('S') },
    exchange: {
      legs: { 'S>SE': x('sul_sudeste'), 'SE>NE': x('sudeste_nordeste'), 'SE>J': x('sudeste_norteFic'), 'N>J': x('norte_norteFic'), 'J>NE': x('norteFic_nordeste') },
      countries: { AR: num(raw, 'internacional.argentina'), PY: num(raw, 'internacional.paraguai'), UY: num(raw, 'internacional.uruguai') },
      net: { N: net('N'), NE: net('NE'), SE: net('SE'), S: net('S') },
    },
  };
}
