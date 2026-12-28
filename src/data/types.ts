export const REGIONS = ['N', 'NE', 'SE', 'S'] as const;
export type Region = (typeof REGIONS)[number];
export type Area = Region | 'BR';

export const SOURCES = ['hydro', 'wind', 'solar', 'dg', 'thermal', 'nuclear'] as const;
export type Source = (typeof SOURCES)[number];
/** Categories of the hourly file: solar includes distributed generation, thermal includes nuclear. */
export const MERGED_SOURCES = ['hydro', 'wind', 'solarAll', 'thermalAll'] as const;
export type MergedSource = (typeof MERGED_SOURCES)[number];
export type AnySource = Source | MergedSource;

export const COUNTRIES = ['AR', 'PY', 'UY'] as const;
export type Country = (typeof COUNTRIES)[number];

/** Legs of the network. J is the fictitious node where three corridors meet. Positive = first to second. */
export const LEGS = ['S>SE', 'SE>NE', 'SE>J', 'N>J', 'J>NE'] as const;
export type Leg = (typeof LEGS)[number];

export interface RegionReading {
  /** MW. As published: solar can be slightly negative at night. */
  gen: Partial<Record<AnySource, number>>;
  total: number;
  load: number;
}

export interface Exchange {
  legs: Record<Leg, number>;
  /** Positive = export from Brazil. null = not in the source. */
  countries: Record<Country, number | null>;
  /** Each region's balance. Positive = export. */
  net: Record<Region, number>;
}

export interface Reading {
  /** ISO 8601 with -03:00, the time the source gave. */
  t: string;
  kind: 'live' | 'hourly';
  regions: Record<Region, RegionReading>;
  /** null when the exchange values of this reading were impossible and were discarded. */
  exchange: Exchange | null;
}
