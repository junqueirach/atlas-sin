// Shapes of the JSON files in public/data, shared by the jobs that write them and the page that reads them.
import type { Drop } from './clean.ts';
import type { Area, Reading, Region } from './types.ts';

export type Series = (number | null)[];
export type Reason = 'REL' | 'CNF' | 'ENE' | 'PAR' | 'unknown';
export const REASONS: readonly Reason[] = ['ENE', 'CNF', 'REL', 'PAR', 'unknown'];
export type Plant = 'wind' | 'solar';

export interface ArchiveFile { readings: Reading[]; drops: Drop[] }

export interface ReservoirsFile {
  /** Day of the regional figures, YYYY-MM-DD. */
  dataTo: string;
  regions: Record<Region, { max: number; stored: number; pct: number }>;
  brazil: number;
  /** One value a day from 1 January, % of maximum. */
  years: Record<string, Record<Area, Series>>;
  inflowTo: string;
  /** Current year, % of the long-term average, one value a day from 1 January. */
  inflow: Record<Area, Series>;
  listTo: string;
  list: { name: string; basin: string; region: Region; volume: number | null; max: number }[];
}

/** Hourly, from `start`. Positive runs from the first region named to the second; for countries, export from Brazil. */
export interface ExchangesFile {
  start: string; dataTo: string;
  corridors: Record<string, { actual: Series; scheduled: Series }>;
  countries: Record<string, { actual: Series; scheduled: Series }>;
}

/** R$/MWh from `start`, one value every `stepMin` minutes. */
export interface PriceFile { start: string; dataTo: string; stepMin: number; regions: Record<Region, Series> }

export interface CurtailmentFile {
  dataTo: string;
  /** MWh. `lost` by reason; `gen` is what the same plants generated. */
  days: { d: string; p: Plant; r: Region; gen: number; lost: Partial<Record<Reason, number>>; missing?: number }[];
  ranking: { month: string; groups: { name: string; state: string; region: Region; p: Plant; lost: number; gen: number }[] };
}

export interface StatusFile { [dataset: string]: { dataTo: string | null; tried: string; ok: boolean; error?: string; dropped?: number } }
