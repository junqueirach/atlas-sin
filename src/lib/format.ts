import { locale } from './i18n.ts';

const n0 = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });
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
export const share = (x: number): string => pct.format(x);
export const fmtDayTime = (ms: number): string => dayTime.format(ms);
export const fmtDay = (ms: number): string => day.format(ms);
export const fmtWeekday = (ms: number): string => weekday.format(ms);
export const fmtHour = (ms: number): string => hour.format(ms);
