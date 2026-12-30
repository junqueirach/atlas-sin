import { locale } from './i18n.ts';

/** A value that rounds to nothing carries no minus sign. */
const figures = (o: Intl.NumberFormatOptions) => { const f = new Intl.NumberFormat(locale, o); return { format: (v: number): string => f.format(v).replace(/^-(?=[0.,]+$)/, '') }; };
const n0 = figures({ maximumFractionDigits: 0 });
const n1 = figures({ minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });
const pctFine = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
const zone = { timeZone: 'America/Sao_Paulo' } as const;
const dtf = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { ...zone, hourCycle: 'h23', ...o });
const dayTime = dtf({ weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const day = dtf({ day: 'numeric', month: 'short', year: 'numeric' });
const weekday = dtf({ weekday: 'short', day: 'numeric' });
const hour = dtf({ hour: '2-digit', minute: '2-digit' });

export type Quantity = { value: string; unit: string };
/** GW from 1,000 MW up, MW below. */
export function power(mw: number): Quantity {
  const a = Math.abs(mw);
  return a >= 999.5 ? { value: n1.format(mw / 1000), unit: 'GW' } : { value: n0.format(a < 0.5 ? 0 : mw), unit: 'MW' };
}
export const powerText = (mw: number): string => { const p = power(mw); return `${p.value}\u00a0${p.unit}`; };
/** One decimal below 1%, so that a small share is not shown as nothing. */
export const share = (x: number): string => (x > 0 && x < 0.00995 ? pctFine : pct).format(x);
export const fmtDayTime = (ms: number): string => dayTime.format(ms);
export const fmtDay = (ms: number): string => day.format(ms);
export const fmtWeekday = (ms: number): string => weekday.format(ms);
export const fmtHour = (ms: number): string => hour.format(ms);

const n2 = figures({ minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = figures({ maximumFractionDigits: 1 });
const month = dtf({ month: 'short' });
const monthYear = dtf({ month: 'long', year: 'numeric' });
const dayShort = dtf({ day: 'numeric', month: 'short' });
export const whole = (v: number): string => n0.format(v);
export const percent = (v: number, digits: 0 | 1 = 1): string => `${(digits ? n1 : n0).format(v)}%`;
/** Prices are in reais in every language. */
export const price = (v: number): string => `R$\u00a0${n2.format(v)}`;
/** Percentage points, without a sign. */
export const points = (v: number): string => n1.format(v);
export const short = (v: number): string => compact.format(v);
export function energyText(mwh: number): string {
  return mwh >= 1e6 ? `${n1.format(mwh / 1e6)}\u00a0TWh` : mwh >= 1e4 ? `${n0.format(mwh / 1e3)}\u00a0GWh` : mwh >= 1e3 ? `${n1.format(mwh / 1e3)}\u00a0GWh` : `${n0.format(mwh)}\u00a0MWh`;
}
/** Noon, so that a plain date stays on its day in Brasília. */
export const dateMs = (day: string): number => Date.parse(`${day.length === 7 ? `${day}-01` : day}T12:00:00-03:00`);
export const fmtMonth = (ms: number): string => month.format(ms);
export const fmtMonthYear = (ms: number): string => monthYear.format(ms);
export const fmtDayShort = (ms: number): string => dayShort.format(ms);
/** Day marks for a chart of `n` values, one every `stepMin` minutes. */
export const dayTicks = (start: number, n: number, stepMin: number): { i: number; label: string }[] =>
  Array.from({ length: n }, (_, i) => i).filter(i => fmtHour(start + i * stepMin * 60e3) === '00:00' && i < n * 0.93).map(i => ({ i, label: fmtWeekday(start + i * stepMin * 60e3) }));
/** Where a mark's label starts, moved left when it would run off the right edge. */
export const inside = (x: number, label: string, width: number): number => Math.min(x, width - label.length * 7.5);
