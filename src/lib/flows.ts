import type { Country, Exchange, Leg } from '../data/types.ts';

type LonLat = [number, number];
/** Curve from a to b, bent towards c. Positive flow runs from a to b. `text` places the figure beside the line, in px. */
export interface Route { id: Leg | Country; a: LonLat; c: LonLat; b: LonLat; text: [number, number]; anchor: 'start' | 'middle' | 'end' }

/** The fictitious node where three corridors meet. A calculation point, not a place. */
export const JUNCTION: LonLat = [-48.5, -8.1];

export const ROUTES: Route[] = [
  { id: 'S>SE', a: [-51.8, -26.8], c: [-51.6, -23.8], b: [-49.6, -21.0], text: [14, 8], anchor: 'start' },
  { id: 'SE>NE', a: [-46.4, -18.8], c: [-45.8, -15.6], b: [-43.4, -13.5], text: [14, 12], anchor: 'start' },
  { id: 'SE>J', a: [-49.6, -15.2], c: [-50.3, -11.6], b: JUNCTION, text: [14, 6], anchor: 'start' },
  { id: 'N>J', a: [-54.6, -4.6], c: [-51.0, -4.9], b: JUNCTION, text: [4, -14], anchor: 'start' },
  { id: 'J>NE', a: JUNCTION, c: [-46.4, -5.6], b: [-42.8, -5.7], text: [0, -14], anchor: 'middle' },
  { id: 'AR', a: [-53.6, -28.4], c: [-55.8, -27.9], b: [-58.2, -28.8], text: [-4, 24], anchor: 'middle' },
  { id: 'PY', a: [-53.4, -24.8], c: [-55.0, -24.2], b: [-56.8, -24.4], text: [0, -14], anchor: 'middle' },
  { id: 'UY', a: [-53.8, -29.9], c: [-54.6, -30.9], b: [-55.8, -31.6], text: [14, 12], anchor: 'start' },
];

/** Below this a line would suggest a flow that is only measurement noise. */
export const MIN_FLOW = 50;

export const valueOf = (x: Exchange, id: Route['id']): number =>
  id === 'AR' || id === 'PY' || id === 'UY' ? (x.countries[id] ?? 0) : x.legs[id];

export const flowWidth = (mw: number, scale: number): number => (3 + Math.abs(mw) * 0.0017) * scale;

export type Point = { x: number; y: number };
export interface Curve { points: Point[]; length: number }

export function curve(a: Point, c: Point, b: Point, trimA: number, trimB: number): Curve {
  const raw: Point[] = [];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60, u = 1 - t;
    raw.push({ x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y });
  }
  const points = raw.filter(p => Math.hypot(p.x - a.x, p.y - a.y) >= trimA && Math.hypot(p.x - b.x, p.y - b.y) >= trimB);
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
  return { points, length };
}

export const reversed = (c: Curve): Curve => ({ points: [...c.points].reverse(), length: c.length });

export function at(c: Curve, distance: number): Point & { angle: number } {
  let left = distance;
  for (let i = 1; i < c.points.length; i++) {
    const p = c.points[i - 1]!, q = c.points[i]!;
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (left <= d || i === c.points.length - 1) {
      const k = d ? Math.min(1, left / d) : 0;
      return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, angle: Math.atan2(q.y - p.y, q.x - p.x) };
    }
    left -= d;
  }
  return { x: 0, y: 0, angle: 0 };
}

export const pathOf = (c: Curve): string => c.points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
