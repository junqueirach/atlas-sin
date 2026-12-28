import type { Reading } from './types.ts';

// The replay runs on a fixed 30-minute grid, so a missing reading is an empty slot and not a shorter week.
export const SLOT_MS = 30 * 60_000;
export const SLOTS = 7 * 48;

/** Readings arrive at :00 to :02 and :30 to :32, sometimes just before. */
export const slotOf = (t: string | number): number => Math.round((typeof t === 'number' ? t : Date.parse(t)) / SLOT_MS);
export const slotTime = (slot: number): number => slot * SLOT_MS;
/** The last slot a reading covers. An hourly value is the average of the hour that starts at its time: two slots. */
export const lastSlotOf = (r: Reading): number => slotOf(r.t) + (r.kind === 'hourly' ? 1 : 0);

export type Grid = { start: number; end: number; rows: (Reading | null)[] };

/** One entry per slot, from seven days before `end` up to and including it. A live row wins over an hourly one. */
export function gridOf(readings: Iterable<Reading>, end: number): Grid {
  const start = end - SLOTS + 1;
  const rows: (Reading | null)[] = Array(SLOTS).fill(null);
  for (const r of readings) {
    for (let s = slotOf(r.t); s <= lastSlotOf(r); s++) {
      const i = s - start;
      if (i < 0 || i >= SLOTS) continue;
      if (rows[i]?.kind !== 'live' || r.kind === 'live') rows[i] = r;
    }
  }
  return { start, end, rows };
}
