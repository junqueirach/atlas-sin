// Builds public/data. Usage: node scripts/update.ts [live] [daily]   (both when none is given)
//   PUBLISHED_URL  address of the site, to start from the files it serves instead of the local ones
import { cleanAll, type Drop } from '../src/data/clean.ts';
import { cmoRows, curtailment, dayOf, demandFile, hoursFile, planDay, rangeFile, solarHours, daysWithoutDistributed, exchangesFile, hourlyReadings, localIso, mergeArchive, priceFile, reservoirsFile, type Groups, type Row } from '../src/data/bulk.ts';
import type { ArchiveFile, CurtailmentFile, CurtailmentHoursFile, CutRow, PlanFile } from '../src/data/files.ts';
import { monthly } from '../src/data/summary.ts';
import { LIVE_URL, parseLive } from '../src/data/live.ts';
import type { Reading } from '../src/data/types.ts';
import { AGENT, read, readYear } from './lib/ons.ts';
import { job, load, pullPublished, reloadStatus, save } from './lib/store.ts';

const asked = process.argv.slice(2);
const now = new Date(Date.now() - 3 * 3600e3); // Brasília civil time in the UTC fields
if (process.env.PUBLISHED_URL) { console.log('published files'); await pullPublished(process.env.PUBLISHED_URL); await reloadStatus(); }
// A site without its daily files gets them, whatever was asked.
const bare = !(await load('reservoirs')) || !(await load<CurtailmentFile>('curtailment'))?.months || !(await load('curtailment_hours')) || !(await load('demand')) || !(await load('hours')) || !(await load('range'));
const wants = (k: 'live' | 'daily'): boolean => !asked.length || asked.includes(k) || (k === 'daily' && bare);

const BAL = ['id_subsistema', 'din_instante', 'val_gerhidraulica', 'val_gertermica', 'val_gereolica', 'val_gersolar', 'val_carga', 'val_intercambio'];
const NAT = ['din_instante', 'id_subsistema_origem', 'id_subsistema_destino', 'val_intercambiomwmed', 'val_intercambioprogmwmed'];
const INT = ['din_instante', 'nom_paisdestino', 'val_intercambiomwmed', 'val_intercambioprogmwmed'];
const recent = (rows: Row[], days: number): Row[] => {
  const since = Date.now() - days * 86400e3;
  return rows.filter(r => Date.parse(r.din_instante instanceof Date ? r.din_instante.toISOString() : `${String(r.din_instante).replace(' ', 'T')}Z`) > since);
};

let national: Row[] | null = null, international: Row[] | null = null;
let hourly: Reading[] | null = null;
let sun: Map<string, number> | null = null;
const lost: Drop[] = [];
if (wants('daily')) {
  await job('exchanges', async () => {
    [national, international] = (await Promise.all([
      readYear('intercambio_nacional_ho/INTERCAMBIO_NACIONAL', NAT, now, 20), readYear('intercambio_internacional_ho/INTERCAMBIO_INTERNACIONAL', INT, now, 20),
    ])).map(r => recent(r, 20)) as [Row[], Row[]];
    const file = exchangesFile(national, international);
    await save('exchanges', file);
    return { dataTo: file.dataTo };
  });
  await job('balance', async () => {
    const balance = recent(await readYear('balanco_energia_subsistema_ho/BALANCO_ENERGIA_SUBSISTEMA', BAL, now, 12), 14);
    const partial = daysWithoutDistributed(balance);
    for (const d of partial) lost.push({ t: `${d}T00:00:00-03:00`, what: 'day', why: 'hourly file without distributed generation' });
    hourly = hourlyReadings(balance, national ?? [], international ?? [], localIso(Date.now() - 11 * 86400e3)).filter(r => !partial.includes(dayOf(r.t)));
    if (!hourly.length) throw new Error('no complete hour');
    return { dataTo: hourly.at(-1)!.t };
  });
  await job('demand', async () => {
    const rows = await readYear('balanco_energia_subsistema_ho/BALANCO_ENERGIA_SUBSISTEMA', BAL, now, 366);
    sun = solarHours(recent(rows, 45));
    await save('range', rangeFile(rows, await readYear('intercambio_nacional_ho/INTERCAMBIO_NACIONAL', NAT.slice(0, 4), now, 366)));
    const file = demandFile(rows);
    await save('demand', file);
    return { dataTo: file.dataTo };
  });
}

// The archive takes what there is: a refused live feed leaves the hourly rows, and the other way round.
const before = (await load<ArchiveFile>('archive')) ?? { readings: [], drops: [] };
let snapshot: Reading | null = null;
if (wants('live')) {
  await job('live', async () => {
    const res = await fetch(LIVE_URL, { headers: AGENT, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    snapshot = parseLive(await res.json());
    return { dataTo: snapshot.t };
  });
}
// The plan comes out before the day begins, so it is looked for in every run.
await job('plan', async () => {
  const held = (await load<PlanFile>('plan'))?.days ?? {};
  const day = (off: number) => new Date(now.getTime() + off * 86400e3).toISOString().slice(0, 10);
  const days: PlanFile['days'] = {};
  for (const d of [day(-1), day(0), day(1)]) {
    const rows = await read(`balanco_dessem_geral/BALANCO_DESSEM_GERAL_${d.replaceAll('-', '_')}`, ['num_patamar', 'cod_subsistema', 'val_demanda', 'val_geracao_renovavel', 'val_geracao_hidraulica', 'val_geracao_termica']);
    if (rows) days[d] = planDay(rows); else if (held[d]) days[d] = held[d];
  }
  const newest = Object.keys(days).at(-1);
  if (!newest) throw new Error('no plan published');
  await save('plan', { days } satisfies PlanFile);
  return { dataTo: newest };
});
await job('archive', async () => {
  const known = new Set(before.readings.map(r => r.t));
  const live = [...before.readings.filter(r => r.kind === 'live'), ...(snapshot && !known.has(snapshot.t) ? [snapshot] : [])];
  const a = cleanAll(live), b = cleanAll(hourly ?? before.readings.filter(r => r.kind === 'hourly'));
  const newest = [...a.readings, ...b.readings].reduce((m, r) => Math.max(m, Date.parse(r.t)), 0);
  if (!newest) throw new Error('no reading at all');
  const { readings, refused } = mergeArchive(a.readings, b.readings, newest);
  for (const d of refused) console.warn(`  ${d}: hourly file disagrees with live readings, gaps left empty`);
  const since = newest - 7 * 86400e3;
  const drops = [...new Map([...before.drops.filter(d => d.what !== 'day' || !hourly), ...lost, ...a.drops, ...b.drops].map(d => [d.t + d.what, d])).values()].filter(d => Date.parse(d.t) > since);
  for (const d of drops) console.warn(`  ${d.what} discarded at ${d.t}: ${d.why}`);
  await save('archive', { readings, drops } satisfies ArchiveFile);
  return { dataTo: readings.at(-1)!.t, dropped: drops.length };
});

if (wants('daily')) {
  await job('reservoirs', async () => {
    const y = now.getUTCFullYear();
    const earColumns = ['id_subsistema', 'ear_data', 'ear_max_subsistema', 'ear_verif_subsistema_mwmes', 'ear_verif_subsistema_percentual'];
    const years = await Promise.all([5, 4, 3, 2, 1, 0].map(k => read(`ear_subsistema_di/EAR_DIARIO_SUBSISTEMA_${y - k}`, earColumns)));
    const file = reservoirsFile(
      years.flatMap(r => r ?? []),
      await readYear('ena_subsistema_di/ENA_DIARIO_SUBSISTEMA', ['id_subsistema', 'ena_data', 'ena_bruta_regiao_mwmed', 'ena_bruta_regiao_percentualmlt'], now, 1),
      await readYear('ear_reservatorio_di/EAR_DIARIO_RESERVATORIOS', ['nom_reservatorio', 'nom_bacia', 'id_subsistema', 'ear_data', 'ear_maxima_total_mwmes'], now, 1),
      await readYear('dados_hidrologicos_di/DADOS_HIDROLOGICOS_RES', ['nom_reservatorio', 'din_instante', 'val_volumeutilcon'], now, 1),
    );
    await save('reservoirs', file);
    return { dataTo: file.dataTo };
  });
  await job('cmo', async () => {
    const file = priceFile(cmoRows(await readYear('cmo_tm/CMO_SEMIHORARIO', ['id_subsistema', 'din_instante', 'val_cmo'], now, 35)), 30, 30);
    await save('cmo', file);
    return { dataTo: file.dataTo };
  });
  await job('curtailment', async () => {
    const FIRST = { wind: '2021-10', solar: '2024-04' }; // first file ONS publishes for each
    const columns = ['id_subsistema', 'id_estado', 'nom_usina', 'id_ons', 'din_instante', 'val_geracao', 'cod_razaorestricao', 'val_geracaonaorealizadaapurada'];
    const month = (off: number) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + off, 1)).toISOString().slice(0, 7);
    const held = await load<CurtailmentFile>('curtailment');
    const days = new Map((held?.days ?? []).map(d => [d.d + d.p + d.r, d]));
    const totals = new Map((held?.months ?? []).map(m => [m.d + m.p + m.r, m]));
    const heldHours = await load<CurtailmentHoursFile>('curtailment_hours');
    const hours = new Map((heldHours?.rows ?? []).map(m => [m.d + m.p + m.r, m]));
    const timed = new Set((heldHours?.rows ?? []).map(m => m.d + m.p));
    const have = new Set((held?.months ?? []).map(m => m.d + m.p).filter(k => timed.has(k)));
    const months: string[] = [];
    for (let k = 0; month(k) >= FIRST.wind; k--) months.unshift(month(k));
    const cut = new Map<string, number>();
    let ranking = held?.ranking ?? { month: '', groups: [] }, dataTo = '';
    for (const m of months) {
      const all: Groups[] = [];
      for (const [stem, p] of [['restricao_coff_eolica_tm/RESTRICAO_COFF_EOLICA', 'wind'], ['restricao_coff_fotovoltaica_tm/RESTRICAO_COFF_FOTOVOLTAICA', 'solar']] as const) {
        // ONS revises: this month and the two before are always read again. Older months only if absent.
        if (m < FIRST[p] || (m < month(-2) && have.has(m + p))) continue;
        const rows = await read(`${stem}_${m.replace('-', '_')}`, columns);
        if (!rows) { console.log(`  ${m} ${p}: not published`); continue; }
        const part = curtailment(rows, p);
        for (const d of part.days) days.set(d.d + d.p + d.r, d);
        for (const x of monthly(part.days)) totals.set(x.d + x.p + x.r, x);
        for (const x of part.hours) hours.set(x.d + x.p + x.r, x);
        if (part.dataTo > dataTo) dataTo = part.dataTo;
        for (const [k, v] of part.byHour) if (m >= month(-2)) cut.set(k, (cut.get(k) ?? 0) + v);
        all.push(part.groups);
      }
      if (all.length === 2 && m < month(0) && m >= ranking.month) {
        ranking = { month: m, groups: all.flatMap(g => [...g.values()]).filter(g => g.lost > 0).sort((a, b) => b.lost - a.lost).slice(0, 15).map(g => ({ ...g, lost: Math.round(g.lost), gen: Math.round(g.gen) })) };
      }
    }
    const byDate = (a: CutRow, b: CutRow) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
    if (!days.size || !dataTo) throw new Error('no curtailment file could be read');
    if (sun) await save('hours', hoursFile(sun, cut, 30));
    await save('curtailment_hours', { rows: [...hours.values()].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)) } satisfies CurtailmentHoursFile);
    await save('curtailment', { dataTo, days: [...days.values()].filter(x => x.d >= month(-2)).sort(byDate), months: [...totals.values()].sort(byDate), ranking } satisfies CurtailmentFile);
    return { dataTo };
  });
}
