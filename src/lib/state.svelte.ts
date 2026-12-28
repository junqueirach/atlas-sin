import { clean, cleanAll, type Drop } from '../data/clean.ts';
import { DELAYED_AFTER_MS } from '../data/limits.ts';
import { LIVE_URL, parseLive } from '../data/live.ts';
import { gridOf, SLOTS, slotOf, slotTime } from '../data/slots.ts';
import type { Area, Reading } from '../data/types.ts';

export const TABS = ['overview', 'reservoirs', 'exchanges', 'market', 'curtailment'] as const;
export type Tab = (typeof TABS)[number];
export const READY: readonly Tab[] = ['overview'];

const POLL_MS = 60_000;
const TIMEOUT_MS = 8_000;
/** 48 half-hours in about 10 seconds. */
const STEP_MS = 10_000 / 48;
const CACHE = 'last-reading';
const AREAS: readonly string[] = ['BR', 'N', 'NE', 'SE', 'S'];

function stored(): Reading | null {
  try {
    const r = JSON.parse(localStorage.getItem(CACHE) ?? 'null');
    return r?.regions?.SE ? r : null;
  } catch { return null; }
}

class AppState {
  tab = $state<Tab>('overview');
  area = $state<Area>('BR');
  /** Slot shown in the replay. null = the latest reading. */
  cursor = $state<number | null>(null);
  playing = $state(false);
  source = $state<'loading' | 'ok' | 'down'>('loading');
  online = $state(navigator.onLine);
  sample = $state(false);
  now = $state(Date.now());
  readings = $state.raw<Reading[]>([]);

  /** What was discarded, so that the page can say why a value is missing. */
  drops = $state.raw<Drop[]>([]);

  latest = $derived(this.readings.at(-1) ?? null);
  grid = $derived(gridOf(this.readings, slotOf(this.latest?.t ?? this.now)));
  shown = $derived(this.cursor === null ? this.latest : (this.grid.rows[this.cursor - this.grid.start] ?? null));
  shownTime = $derived(this.shown ? Date.parse(this.shown.t) : slotTime(this.cursor ?? this.grid.end));
  /** The reading of this slot arrived but was impossible, so it is not shown. */
  discarded = $derived(!this.shown && this.drops.some(d => d.what === 'reading' && slotOf(d.t) === this.cursor));
  /** A week holding hourly rows shows the hourly file's categories throughout, so that nothing seems to jump. */
  merged = $derived(this.cursor !== null && this.grid.rows.some(r => r?.kind === 'hourly'));
  delayed = $derived(!!this.latest && this.now - Date.parse(this.latest.t) > DELAYED_AFTER_MS);

  #timer = 0;

  start(): void {
    this.#readUrl();
    const held = stored();
    if (held) this.readings = [held];
    void this.#poll();
    setInterval(() => { this.now = Date.now(); if (!document.hidden) void this.#poll(); }, POLL_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pause();
      else { this.now = Date.now(); void this.#poll(); }
    });
    addEventListener('online', () => { this.online = true; void this.#poll(); });
    addEventListener('offline', () => { this.online = false; });
    addEventListener('popstate', () => this.#readUrl());
  }

  #polling = false;
  async #poll(): Promise<void> {
    if (this.#polling) return;
    this.#polling = true;
    try {
      const res = await fetch(LIVE_URL, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { reading, drop } = clean(parseLive(await res.json()), this.sample ? undefined : this.latest?.t);
      if (drop) {
        console.warn(`${drop.what} discarded at ${drop.t}: ${drop.why}`);
        this.drops = [...this.drops, drop];
      }
      this.source = 'ok';
      if (!reading) return;
      this.readings = [...(this.sample ? [] : this.readings.filter(r => r.t !== reading.t)), reading];
      this.sample = false;
      try { localStorage.setItem(CACHE, JSON.stringify(reading)); } catch { /* storage may be off */ }
    } catch (e) {
      console.warn('live feed:', e);
      this.source = 'down';
      if (!this.readings.length) await this.#loadSample();
    } finally {
      this.now = Date.now();
      this.#polling = false;
    }
  }

  async #loadSample(): Promise<void> {
    // Inside the condition, so that the build leaves the sample out.
    if (import.meta.env.DEV) {
      const [{ default: file }, { parseSampleWeek }] = await Promise.all([
        import('../../support/sample/week_2026-12-20_26.json'), import('../data/sample.ts'),
      ]);
      const { readings, drops } = cleanAll(parseSampleWeek(file));
      for (const d of drops) console.warn(`${d.what} discarded at ${d.t}: ${d.why}`);
      this.readings = readings;
      this.drops = drops;
      this.sample = true;
    }
  }

  select(area: Area): void { this.area = this.area === area ? 'BR' : area; this.writeUrl(); }

  goTo(slot: number): void {
    const { start, end } = this.grid;
    this.cursor = Math.max(start, Math.min(end, slot));
  }
  step(by: number): void { this.pause(); this.goTo((this.cursor ?? this.grid.end) + by); this.writeUrl(); }
  live(): void { this.pause(); this.cursor = null; this.writeUrl(); }

  play(): void {
    if (this.playing) return;
    if (this.cursor === null || this.cursor >= this.grid.end) this.cursor = this.grid.start;
    this.playing = true;
    this.#timer = window.setInterval(() => {
      if (this.cursor === null || this.cursor >= this.grid.end) this.live();
      else this.goTo(this.cursor + 1);
    }, STEP_MS);
  }
  pause(): void {
    if (!this.playing) return;
    clearInterval(this.#timer);
    this.playing = false;
    this.writeUrl();
  }

  query(): string {
    const q = new URLSearchParams();
    if (this.tab !== 'overview') q.set('tab', this.tab);
    if (this.area !== 'BR') q.set('region', this.area);
    if (this.cursor !== null) q.set('t', new Date(slotTime(this.cursor)).toISOString().slice(0, 16) + 'Z');
    const s = q.toString();
    return s ? `?${s}` : '';
  }
  writeUrl(): void { history.replaceState(null, '', location.pathname + this.query()); }

  #readUrl(): void {
    const q = new URLSearchParams(location.search);
    const tab = q.get('tab') as Tab;
    this.tab = READY.includes(tab) ? tab : 'overview';
    const area = q.get('region') ?? 'BR';
    this.area = AREAS.includes(area) ? (area as Area) : 'BR';
    const at = Date.parse(q.get('t') ?? '');
    const slot = slotOf(at);
    this.cursor = Number.isNaN(at) || slot > slotOf(Date.now()) || slot < slotOf(Date.now()) - 2 * SLOTS ? null : slot;
  }
}

export const app = new AppState();
