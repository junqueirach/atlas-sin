import type { CurtailmentFile, CurtailmentHoursFile, DemandFile, ExchangesFile, HoursFile, PlanFile, RangeFile, PriceFile, ReservoirsFile, StatusFile } from '../data/files.ts';
import type { OutagesFile } from '../data/outages.ts';
import type { PlantsFile } from '../data/plants.ts';
import type { StationsFile } from '../data/stations.ts';

/** A JSON file made by the data jobs, fetched when first needed. */
export class Remote<T> {
  state = $state<'idle' | 'loading' | 'ok' | 'failed'>('idle');
  value = $state.raw<T | null>(null);
  #name: string;
  constructor(name: string) { this.#name = name; }
  async load(): Promise<T | null> {
    if (this.state === 'loading' || this.state === 'ok') return this.value;
    this.state = 'loading';
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}data/${this.#name}.json`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this.value = (await res.json()) as T;
      this.state = 'ok';
    } catch (e) {
      console.warn(`${this.#name}.json:`, e);
      this.state = 'failed';
    }
    return this.value;
  }
}

export const files = {
  reservoirs: new Remote<ReservoirsFile>('reservoirs'),
  exchanges: new Remote<ExchangesFile>('exchanges'),
  pld: new Remote<PriceFile>('pld'),
  cmo: new Remote<PriceFile>('cmo'),
  curtailment: new Remote<CurtailmentFile>('curtailment'),
  hours: new Remote<CurtailmentHoursFile>('curtailment_hours'),
  demand: new Remote<DemandFile>('demand'),
  cause: new Remote<HoursFile>('hours'),
  range: new Remote<RangeFile>('range'),
  plan: new Remote<PlanFile>('plan'),
  plants: new Remote<PlantsFile>('plants'),
  stations: new Remote<StationsFile>('stations'),
  outages: new Remote<OutagesFile>('outages'),
  status: new Remote<StatusFile>('status'),
};
