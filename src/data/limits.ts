import type { MergedSource, Region } from './types.ts';

// Plausibility limits, MW. Highest good values seen 20-26 Dec 2026: corridors 8.6 GW; SE 58, NE 31, S 22, N 17 GW;
// balance out by 1.2 GW (Northeast).
export const LIMITS = {
  corridor: 15_000,
  country: 5_000,
  balance: 3_000,
  region: { SE: 90_000, NE: 50_000, S: 45_000, N: 35_000 } satisfies Record<Region, number>,
  // At least 1.5 times the highest hour of 2026 in the ONS hourly file, with more room for thermal, which runs higher in
  // dry years. Needed because a false source can stay inside the regional limit: on 24 Dec 2026 at 12:31 the feed gave the
  // Southeast 8,836 MW of wind, where the year's highest hour was 262.
  source: {
    SE: { hydro: 75_000, thermalAll: 25_000, wind: 2_000, solarAll: 50_000 },
    NE: { hydro: 14_000, thermalAll: 12_000, wind: 38_000, solarAll: 30_000 },
    S: { hydro: 26_000, thermalAll: 8_000, wind: 4_000, solarAll: 18_000 },
    N: { hydro: 28_000, thermalAll: 10_000, wind: 2_000, solarAll: 8_000 },
  } satisfies Record<Region, Record<MergedSource, number>>,
} as const;

/** A live reading older than this is shown as delayed. */
export const DELAYED_AFTER_MS = 15 * 60_000;
