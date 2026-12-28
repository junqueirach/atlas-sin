import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clean, cleanAll } from '../../src/data/clean.ts';
import { parseLive, ShapeError } from '../../src/data/live.ts';
import { parseSampleWeek } from '../../src/data/sample.ts';
import { gridOf, slotOf } from '../../src/data/slots.ts';
import { LEGS, REGIONS } from '../../src/data/types.ts';
import { corridorFlows, viewOf } from '../../src/data/view.ts';

const json = (f: string) => JSON.parse(readFileSync(new URL(`../../support/sample/${f}`, import.meta.url), 'utf8'));
const midday = () => parseLive(json('live_midday_raw.json'));
const glitch = () => parseLive(json('live_glitch_raw.json'));
const week = () => parseSampleWeek(json('week_2026-12-20_26.json'));

describe('midday reading (acceptance 2 and 4)', () => {
  it('gives the national figures', () => {
    const { reading, drop } = clean(midday());
    expect(drop).toBeNull();
    const v = viewOf(reading!, 'BR');
    expect((v.load / 1000).toFixed(1)).toBe('107.4');
    expect((v.total / 1000).toFixed(1)).toBe('109.6');
    expect((v.bars.find(b => b.source === 'dg')!.mw / 1000).toFixed(1)).toBe('42.2');
  });
  it('has sources that add up to the total in every region', () => {
    for (const id of REGIONS) {
      const v = viewOf(midday(), id);
      expect(Math.abs(v.bars.reduce((s, b) => s + b.mw, 0) - v.total)).toBeLessThan(1);
    }
  });
  it('points the four corridors the right way', () => {
    const ways = corridorFlows(midday())!.map(f => `${f.from}>${f.to}`);
    expect(ways.sort()).toEqual(['N>SE', 'NE>N', 'NE>SE', 'SE>S'].sort());
  });
  it('has the North importing while power passes the junction to the Southeast', () => {
    const r = midday();
    expect(viewOf(r, 'N').net).toBeCloseTo(-1091.6, 0);
    expect(r.exchange!.legs['SE>J'] + r.exchange!.legs['N>J']).toBeCloseTo(r.exchange!.legs['J>NE'], 0);
  });
  it('exports to Argentina', () => {
    expect(midday().exchange!.countries.AR).toBeCloseTo(2198.2, 0);
    expect(viewOf(midday(), 'BR').net).toBeCloseTo(2198.3, 0);
  });
});

describe('glitch reading (acceptance 3)', () => {
  it('drops every exchange value and keeps generation and load', () => {
    const { reading, drop } = clean(glitch());
    expect(drop?.what).toBe('exchange');
    expect(reading!.exchange).toBeNull();
    expect(corridorFlows(reading!)).toBeNull();
    expect(viewOf(reading!, 'NE').net).toBeNull();
    expect(viewOf(reading!, 'NE').total).toBeCloseTo(26579.4, 0);
    expect(JSON.stringify(reading)).not.toContain('113913');
  });
  it('catches a false balance even when the corridors look right', () => {
    const r = midday();
    r.exchange!.net.NE = 113_913;
    expect(clean(r).reading!.exchange).toBeNull();
  });
});

describe('whole readings', () => {
  it('are discarded when a region is impossible or negative', () => {
    const high = midday(); high.regions.SE.total = 90_001;
    const low = midday(); low.regions.N.load = -1;
    expect(clean(high).reading).toBeNull();
    expect(clean(low).reading).toBeNull();
  });
  it('are discarded when older than the previous one', () => {
    expect(clean(midday(), '2026-12-23T12:02:00-03:00').reading).toBeNull();
    expect(clean(midday(), '2026-12-23T12:01:00-03:00').reading).not.toBeNull();
  });
  it('fail loudly when the feed changes shape', () => {
    const raw = json('live_midday_raw.json');
    delete raw.norte.geracao.mmgd;
    expect(() => parseLive(raw)).toThrow(ShapeError);
    expect(() => parseLive({})).toThrow(ShapeError);
    expect(() => parseLive(null)).toThrow(ShapeError);
  });
});

describe('sample week', () => {
  it('loses the exchanges of one glitch and the whole of the other', () => {
    const { readings, drops } = cleanAll(week());
    expect(readings).toHaveLength(329);
    expect(drops).toEqual([expect.objectContaining({ t: '2026-12-21T14:30:00-03:00', what: 'exchange' }),
      // Southeast wind of 8.8 GW: generation is false too, so nothing of this reading can be shown.
      expect.objectContaining({ t: '2026-12-24T12:31:00-03:00', what: 'reading' })]);
    for (const r of readings) for (const l of LEGS) if (r.exchange) expect(Math.abs(r.exchange.legs[l])).toBeLessThan(9000);
  });
  it('keeps the empty slots: six missing readings and one discarded, instead of closing the gaps', () => {
    const { readings } = cleanAll(week());
    const grid = gridOf(readings, slotOf('2026-12-26T23:30:00-03:00'));
    expect(grid.rows).toHaveLength(336);
    expect(grid.rows.filter(r => !r)).toHaveLength(7);
  });
  it('shows night-time solar as zero but keeps the published value', () => {
    const r = week()[0]!;
    expect(r.regions.NE.gen.solar).toBeLessThan(0);
    expect(viewOf(r, 'NE').bars.find(b => b.source === 'solar')!.mw).toBe(0);
  });
});

describe('merged categories', () => {
  it('match the hourly file: solar with distributed, thermal with nuclear', () => {
    const v = viewOf(midday(), 'SE', true);
    expect(v.bars.map(b => b.source)).toEqual(['hydro', 'wind', 'solarAll', 'thermalAll']);
    expect(v.bars.find(b => b.source === 'solarAll')!.mw).toBeCloseTo(8947.6 + 21784.3, 0);
    expect(v.bars.find(b => b.source === 'thermalAll')!.mw).toBeCloseTo(3673.7 + 1993.3, 0);
    expect(v.renewable).toBeCloseTo(viewOf(midday(), 'SE').renewable!, 6);
  });
});
