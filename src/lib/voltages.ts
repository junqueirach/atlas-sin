import type { LineClass } from '../data/plants.ts';

/** Groups of transmission lines, highest first. They differ in thickness and pattern, never in colour, so that they can be told apart in print and by everyone. */
export const VOLTAGES = ['dc', '765', '500', '345', '230'] as const satisfies readonly LineClass[];
export const LINE: Record<LineClass, { w: number; dash?: string; /** Drawn as two thin lines: width of the gap. */ gap?: number }> = {
  dc: { w: 2.8, dash: '12 3 2.8 3' }, 765: { w: 5.4, gap: 2 }, 500: { w: 1.9 }, 345: { w: 1.5, dash: '7 3' }, 230: { w: 1.4, dash: '1.4 2.4' },
};
/** On at first: the long-distance grid. The rest is one click away, to keep the map readable. */
export const AT_FIRST: readonly LineClass[] = ['dc', '765', '500'];
