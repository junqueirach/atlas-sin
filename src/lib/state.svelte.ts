import { clean, cleanAll, type Drop } from '../data/clean.ts';
import { DELAYED_AFTER_MS } from '../data/limits.ts';
import { LIVE_URL, parseLive } from '../data/live.ts';
import { gridOf, lastSlotOf, SLOTS, slotOf, slotTime } from '../data/slots.ts';
import type { LineClass } from '../data/plants.ts';
import type { ArchiveFile, Plant, PriceFile } from '../data/files.ts';
import type { Area, Reading } from '../data/types.ts';
import { files, Remote } from './remote.svelte.ts';
import { typeOf, TYPES, type PlantType } from './types.ts';
import { AT_FIRST, VOLTAGES } from './voltages.ts';

export const TABS = ['overview', 'reservoirs', 'exchanges', 'market', 'curtailment', 'plants', 'outages'] as const;
export type Tab = (typeof TABS)[number];

const POLL_MS = 60_000;
const TIMEOUT_MS = 8_000;
/** 48 half-hours in about 10 seconds. */
const STEP_MS = 10_000 / 48;
const CACHE = 'last-reading';
const AREAS: readonly string[] = ['BR', 'N', 'NE', 'SE', 'S'];

/** The spot price of a day is known the day before, so two days without one is late. */
export const pldStale = (p: PriceFile, now: number): boolean => now - Date.parse(p.dataTo) > 2 * 86400e3;

function stored(): Reading | null {
  try {
    const r = JSON.parse(localStorage.getItem(CACHE) ?? 'null');
    return r?.regions?.SE ? r : null;
  } catch { return null; }
}

class AppState {
  tab = $state<Tab>('overview');
  area = $state<Area>('BR');
  /** Curtailment tab: wind, solar or both. */
  plant = $state<Plant | 'all'>('all');
  /** Plants tab: what the dots show, and the plant chosen. */
  plants = $state<'size' | 'lost'>('size');
  types = $state.raw<readonly PlantType[]>(TYPES);
  /** Substations: off at first, to keep the map readable. */
  stations = $state(false);
  station = $state<string | null>(null);
  /** Outages tab: the event chosen, and the year or order of the list. */
  outage = $state<string | null>(null);
  outages = $state<'latest' | 'largest' | number>('largest');
  lines = $state.raw<readonly LineClass[]>(AT_FIRST);
  pick = $state<string | null>(null);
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
  grid = $derived(gridOf(this.readings, this.latest ? lastSlotOf(this.latest) : slotOf(this.now)));
  shown = $derived(this.cursor === null ? this.latest : (this.grid.rows[this.cursor - this.grid.start] ?? null));
  shownTime = $derived(this.shown ? Date.parse(this.shown.t) : slotTime(this.cursor ?? this.grid.end));
  /** The reading of this slot arrived but was impossible, so it is not shown. */
  discarded = $derived(!this.shown && this.drops.some(d => d.what === 'reading' && slotOf(d.t) === this.cursor));
  /** The slot falls on a day whose hourly file is incomplete. */
  partialDay = $derived(!this.shown && this.cursor !== null && this.drops.some(d => d.what === 'day' && this.cursor! >= slotOf(d.t) && this.cursor! < slotOf(d.t) + 48));
  /** Why the half hour shown has no reading. */
  why = $derived<'status.outside' | 'status.dayIncomplete' | 'status.discarded' | 'status.noReading'>(this.cursor !== null && this.cursor < this.grid.start ? 'status.outside' : this.partialDay ? 'status.dayIncomplete' : this.discarded ? 'status.discarded' : 'status.noReading');
  whyNoFlows = $derived<'status.flowsDropped' | 'status.flowsMissing'>(this.shown && this.drops.some(d => d.what === 'exchange' && d.t === this.shown!.t) ? 'status.flowsDropped' : 'status.flowsMissing');
  /** A week holding hourly rows shows the hourly file's categories throughout, so that nothing seems to jump. */
  merged = $derived(this.latest?.kind === 'hourly' || this.cursor !== null && this.grid.rows.some(r => r?.kind === 'hourly'));
  /** Tabs whose map follows the replay. */
  replay = $derived(this.tab === 'overview' || this.tab === 'exchanges');
  delayed = $derived(!!this.latest && this.now - Date.parse(this.latest.t) > DELAYED_AFTER_MS);

  #timer = 0;

  start(): void {
    this.#readUrl();
    const held = stored();
    if (held) this.readings = [held];
    void this.#begin();
    this.#loadTab();
    setInterval(() => { this.now = Date.now(); if (!document.hidden) void this.#poll(); }, POLL_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pause();
      else { this.now = Date.now(); void this.#poll(); if (Date.now() - this.#archiveAt > 30 * 60e3) void this.#loadArchive(); }
    });
    addEventListener('online', () => { this.online = true; void this.#poll(); });
    addEventListener('offline', () => { this.online = false; });
    addEventListener('popstate', () => { this.#readUrl(); this.#loadTab(); });
  }

  async #begin(): Promise<void> {
    await Promise.all([this.#loadArchive(), this.#poll()]);
    if (!this.readings.length) await this.#loadSample();
  }

  #archiveAt = 0;
  async #loadArchive(): Promise<void> {
    this.#archiveAt = Date.now();
    const a = await new Remote<ArchiveFile>('archive').load();
    if (a) { this.#add(a.readings); this.#addDrops(a.drops); }
  }
  /** The feed repeats a bad reading until the next one: it counts once. */
  #addDrops(more: Drop[]): void { this.drops = [...new Map([...this.drops, ...more].map(d => [d.t + d.what, d])).values()]; }

  /** Joins readings by time. A live reading wins over an hourly one that starts at the same moment. */
  #add(more: Reading[]): void {
    const all = new Map(this.readings.map(r => [r.t, r]));
    for (const r of more) if (all.get(r.t)?.kind !== 'live') all.set(r.t, r);
    this.readings = [...all.values()].sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
  }

  open(tab: Tab): void {
    this.tab = tab;
    if (!this.replay) { this.pause(); this.cursor = null; }
    this.writeUrl();
    this.#loadTab();
  }
  #loadTab(): void {
    if (this.tab === 'reservoirs') void files.reservoirs.load();
    if (this.tab === 'exchanges' || this.tab === 'market') void files.exchanges.load();
    if (this.tab === 'market') { void files.pld.load(); void files.cmo.load(); void files.cause.load(); }
    if (this.tab === 'curtailment') { void files.curtailment.load(); void files.hours.load(); }
    if (this.tab === 'plants') { void files.plants.load(); if (this.stations) void files.stations.load(); }
    if (this.tab === 'outages') void files.outages.load();
    if (this.tab === 'overview') { void files.demand.load(); void files.plan.load(); void files.range.load(); }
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
        this.#addDrops([drop]);
      }
      this.source = 'ok';
      if (!reading) return;
      if (this.sample) { this.readings = []; this.drops = []; this.sample = false; }
      this.#add([reading]);
      try { localStorage.setItem(CACHE, JSON.stringify(reading)); } catch { /* storage may be off */ }
    } catch (e) {
      console.warn('live feed:', e);
      this.source = 'down';
    } finally {
      this.now = Date.now();
      this.#polling = false;
    }
  }

  async #loadSample(): Promise<void> {
    // Inside the condition, so that the build leaves the sample out.
    if (import.meta.env.DEV) {
      const [{ default: file }, { parseSampleWeek }] = await Promise.all([
        import('../../tests/support/sample/week_2026-12-20_26.json'), import('../data/sample.ts'),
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

  choose(id: string): void {
    this.pick = this.pick === id ? null : id; this.station = null;
    const p = files.plants.value?.plants.find(x => x.id === id), k = p && typeOf(p);
    if (k && this.pick && !this.types.includes(k)) this.types = TYPES.filter(x => x === k || this.types.includes(x));
    this.writeUrl();
  }
  showTypes(on: readonly PlantType[]): void {
    this.types = TYPES.filter(k => on.includes(k));
    const p = files.plants.value?.plants.find(x => x.id === this.pick);
    if (p && !this.types.includes(typeOf(p))) this.pick = null;
    this.writeUrl();
  }
  showType(k: PlantType): void { this.showTypes(TYPES.filter(x => (x === k) !== this.types.includes(x))); }
  showStations(on: boolean): void { this.stations = on; if (on) void files.stations.load(); else this.station = null; this.writeUrl(); }
  chooseStation(id: string): void { this.station = this.station === id ? null : id; this.pick = null; this.writeUrl(); }
  chooseOutage(id: string | null): void { this.outage = id; this.writeUrl(); }
  listOutages(what: 'latest' | 'largest' | number): void { this.outages = what; this.outage = null; this.writeUrl(); }
  showLine(c: LineClass): void { this.lines = VOLTAGES.filter(v => (v === c) !== this.lines.includes(v)); this.writeUrl(); }
  showCut(what: Plant | 'all'): void { this.plant = what; this.writeUrl(); }
  showPlants(what: 'size' | 'lost'): void { this.plants = what; this.writeUrl(); }

  query(): string {
    const q = new URLSearchParams();
    if (this.tab !== 'overview') q.set('tab', this.tab);
    if (this.area !== 'BR') q.set('region', this.area);
    if (this.tab === 'curtailment' && this.plant !== 'all') q.set('source', this.plant);
    if (this.tab === 'plants') { if (this.plants === 'lost') q.set('show', 'lost'); if (this.pick) q.set('plant', this.pick); if (this.lines.join() !== AT_FIRST.join()) q.set('lines', this.lines.join('.') || 'none'); if (this.types.length < TYPES.length) q.set('types', this.types.join('.') || 'none'); if (this.stations) q.set('station', this.station ?? 'all'); }
    if (this.tab === 'outages') { if (this.outages !== 'largest') q.set('list', String(this.outages)); if (this.outage) q.set('event', this.outage); }
    if (this.cursor !== null) q.set('t', new Date(slotTime(this.cursor)).toISOString().slice(0, 16) + 'Z');
    const s = q.toString();
    return s ? `?${s}` : '';
  }
  writeUrl(): void { history.replaceState(null, '', location.pathname + this.query()); }

  #readUrl(): void {
    const q = new URLSearchParams(location.search);
    const tab = q.get('tab') as Tab;
    this.tab = TABS.includes(tab) ? tab : 'overview';
    const area = q.get('region') ?? 'BR';
    this.area = AREAS.includes(area) ? (area as Area) : 'BR';
    this.plants = q.get('show') === 'lost' ? 'lost' : 'size';
    // `circles=off` is in links shared from 0.1.1.
    const types = q.get('circles') === 'off' ? [] : q.get('types')?.split('.');
    this.types = types ? TYPES.filter(k => types.includes(k)) : TYPES;
    this.pick = q.get('plant');
    const source = q.get('source');
    this.plant = source === 'wind' || source === 'solar' ? source : 'all';
    const station = q.get('station');
    this.stations = station !== null;
    this.station = station === 'all' ? null : station;
    const list = q.get('list');
    this.outages = list === 'latest' ? list : /^20\d\d$/.test(list ?? '') ? Number(list) : 'largest';
    this.outage = q.get('event');
    const on = q.get('lines')?.split('.');
    this.lines = on ? VOLTAGES.filter(v => on.includes(v)) : AT_FIRST;
    const at = Date.parse(q.get('t') ?? '');
    const slot = slotOf(at);
    this.cursor = Number.isNaN(at) || slot > slotOf(Date.now()) || slot < slotOf(Date.now()) - 2 * SLOTS ? null : slot;
  }
}

export const app = new AppState();
