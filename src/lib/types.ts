import { FUELS, type Plant } from '../data/plants.ts';

/** Switches on the plant map. Thermal plants go by main fuel; `thermal` holds those whose fuel is not known. */
export const TYPES = ['hydro', 'wind', 'solar', ...FUELS, 'thermal', 'nuclear'] as const;
export type PlantType = (typeof TYPES)[number];
export const typeOf = (p: Pick<Plant, 'kind' | 'fuel'>): PlantType => (p.kind === 'thermal' ? (p.fuel ?? 'thermal') : p.kind);
/** The five colours stay: every fuel has the colour of thermal plants, and its name. */
export const colourOf = (k: PlantType): string => `var(--${(FUELS as readonly string[]).includes(k) ? 'thermal' : k})`;
