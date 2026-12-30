// Builds public/data. Usage: node scripts/update.ts [live] [daily]   (both when none is given)
//   PUBLISHED_URL  address of the site, to start from the files it serves instead of the local ones
import { cleanAll, type Drop } from '../src/data/clean.ts';
import { cmoRows, coversMonth, curtailment, dayOf, demandFile, hoursFile, planDay, rangeFile, solarHours, daysWithoutDistributed, exchangesFile, hourlyReadings, localIso, mergeArchive, priceFile, reservoirsFile, type Groups, type Row } from '../src/data/bulk.ts';
import type { ArchiveFile, CurtailmentFile, CurtailmentHoursFile, CutRow, PlanFile } from '../src/data/files.ts';
import { monthly } from '../src/data/summary.ts';
import { damsOf, groupsOf, heatOf, placesOf, inService, linesOf, type PlantsFile } from '../src/data/plants.ts';
import { stationsOf } from '../src/data/stations.ts';
import { outagesOf } from '../src/data/outages.ts';
import { LIVE_URL, parseLive } from '../src/data/live.ts';
import type { Reading } from '../src/data/types.ts';
import { AGENT, read, readYear } from './lib/ons.ts';
import { job, load, pullPublished, reloadStatus, save, seed } from './lib/store.ts';

const asked = process.argv.slice(2);
const now = new Date(Date.now() - 3 * 3600e3); // Brasília civil time in the UTC fields
if (process.env.PUBLISHED_URL) { console.log('published files'); await pullPublished(process.env.PUBLISHED_URL); await reloadStatus(); }
// A site without its daily files gets them, whatever was asked.
const bare = !(await load('reservoirs')) || !(await load<CurtailmentFile>('curtailment'))?.months || !(await load('curtailment_hours')) || !(await load('demand')) || !(await load('hours')) || !(await load('range')) || !(await load<PlantsFile>('plants'))?.plants.some(p => p.fuel) || !(await load('stations')) || !(await load('outages'));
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
/** Finished months read in this run, oldest first. */
const closed: { month: string; groups: Groups }[] = [];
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
    // Without the exchange files, those already held stay.
    const heldFlows = new Map((await load<ArchiveFile>('archive'))?.readings.filter(r => r.kind === 'hourly').map(r => [r.t, r.exchange]) ?? []);
    hourly = hourlyReadings(balance, national ?? [], international ?? [], localIso(Date.now() - 11 * 86400e3)).filter(r => !partial.includes(dayOf(r.t))).map(r => (r.exchange || national ? r : { ...r, exchange: heldFlows.get(r.t) ?? null }));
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
    const ask = () => fetch(LIVE_URL, { headers: AGENT, signal: AbortSignal.timeout(20_000) });
    // The feed hangs now and then. An answer, even a refusal, is not asked for twice.
    const res = await ask().catch(() => ask());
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
      await readYear('ena_subsistema_di/ENA_DIARIO_SUBSISTEMA', ['id_subsistema', 'ena_data', 'ena_bruta_regiao_mwmed', 'ena_bruta_regiao_percentualmlt'], now, 10),
      await readYear('ear_reservatorio_di/EAR_DIARIO_RESERVATORIOS', ['nom_reservatorio', 'nom_bacia', 'id_subsistema', 'ear_data', 'ear_maxima_total_mwmes'], now, 10),
      await readYear('dados_hidrologicos_di/DADOS_HIDROLOGICOS_RES', ['nom_reservatorio', 'din_instante', 'val_volumeutilcon'], now, 10),
    );
    // Early in January the new files hold only blanks. The file already published is better than one without dates.
    if (!file.inflowTo || !file.listTo) throw new Error(`no filled day of ${file.inflowTo ? 'volumes' : 'inflow'}`);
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
    const held = (await load<CurtailmentFile>('curtailment')) ?? (await seed<CurtailmentFile>('curtailment'));
    const days = new Map((held?.days ?? []).map(d => [d.d + d.p + d.r, d]));
    const totals = new Map((held?.months ?? []).map(m => [m.d + m.p + m.r, m]));
    const heldHours = (await load<CurtailmentHoursFile>('curtailment_hours')) ?? (await seed<CurtailmentHoursFile>('curtailment_hours'));
    const hours = new Map((heldHours?.rows ?? []).map(m => [m.d + m.p + m.r, m]));
    const timed = new Set((heldHours?.rows ?? []).map(m => m.d + m.p));
    const have = new Set((held?.months ?? []).map(m => m.d + m.p).filter(k => timed.has(k)));
    const months: string[] = [];
    for (let k = 0; month(k) >= FIRST.wind; k--) months.unshift(month(k));
    const cut = new Map<string, number>();
    let ranking = held?.ranking ?? { month: '', groups: [] }, dataTo = '';
    for (const m of months) {
      const all: Groups[] = [];
      let whole = m < month(0);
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
        // ONS publishes days late: early in a month the one before is not finished yet.
        whole &&= coversMonth(part.dataTo, m);
        for (const [k, v] of part.byHour) if (m >= month(-2)) cut.set(k, (cut.get(k) ?? 0) + v);
        all.push(part.groups);
      }
      if (all.length === 2 && whole) closed.push({ month: m, groups: new Map(all.flatMap(g => [...g])) });
      if (all.length === 2 && whole && m >= ranking.month) {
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
  // Read as slowly as they change, but a daily run costs little: files that did not change are not downloaded again.
  await job('plants', async () => {
    const today = now.toISOString().slice(0, 10), stem = (k: number) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + k, 1)).toISOString().slice(0, 7).replace('-', '_');
    const wanted = async (path: string, columns: string[]) => { const r = await read(path, columns); if (!r?.length) throw new Error(`${path}: not published`); return r; };
    const FC = ['id_ons', 'id_subsistema', 'nom_usina_conjunto', 'nom_tipousina', 'val_latitudesecoletora', 'val_longitudesecoletora', 'val_latitudepontoconexao', 'val_longitudepontoconexao', 'val_capacidadeinstalada'];
    const units = await wanted('capacidade-geracao/CAPACIDADE_GERACAO', ['id_subsistema', 'nom_tipousina', 'nom_usina', 'ceg', 'dat_entradaoperacao', 'dat_desativacao', 'val_potenciaefetiva', 'nom_combustivel']);
    const list = await wanted('reservatorio/RESERVATORIOS', ['nom_reservatorio', 'ceg', 'id_subsistema', 'val_latitude', 'val_longitude']);
    // The latest month finished in both the curtailment and the spill files. One still being filled would pass a part for the whole.
    let c: (typeof closed)[number] | null = null, dams: ReturnType<typeof damsOf> | null = null;
    for (const x of closed.toReversed()) {
      const spill = await read(`energia_vertida_turbinavel_ho/ENERGIA_VERTIDA_TURBINAVEL_${x.month.replace('-', '_')}`, ['nom_reservatorio', 'val_folgadegeracao', 'val_energiavertidaturbinavel']);
      const d = spill?.length ? damsOf(list, units, spill, today) : null;
      const full = new Date(Date.UTC(+x.month.slice(0, 4), +x.month.slice(5), 0)).getUTCDate() * 24;
      if (d?.plants.length && d.plants.filter(p => p.hours === full).length >= d.plants.length * 0.9) { [c, dams] = [x, d]; break; }
      console.log(`  ${x.month}: spill file missing or incomplete`);
    }
    if (!c || !dams) throw new Error('no finished month of curtailment and spill');
    const factor = (k: number) => read(`fator_capacidade_2_di/FATOR_CAPACIDADE-2_${stem(k)}`, FC);
    const groups = groupsOf([await factor(0), await factor(-1)].find(r => r?.length) ?? [], c.groups);
    if (!groups.length) throw new Error('plants without a place');
    const lines = linesOf(await wanted('subestacao/SUBESTACAO', ['nom_subestacao', 'id_estado', 'val_latitude', 'val_longitude']),
      await wanted('linha_transmissao/LINHA_TRANSMISSAO', ['id_estado_terminalde', 'id_estado_terminalpara', 'nom_subestacao_de', 'nom_subestacao_para', 'val_niveltensao_kv', 'dat_desativacao', 'dat_entradaoperacao', 'val_comprimento']), today);
    // ONS gives no place for thermal and nuclear plants; the public EPE map does. If it does not answer, the places already known stay.
    let places = new Map((await load<PlantsFile>('plants'))?.plants.filter(p => p.id.startsWith('t')).map(p => [p.id.slice(1), p.at]) ?? []);
    try {
      const EPE = 'https://gisepeprd2.epe.gov.br/arcgis/rest/services/SMA/Webmap_EPE_Sistema_Eletrico_Existente/MapServer';
      const layers = await Promise.all([5, 6, 7].map(async id => {
        const res = await fetch(`${EPE}/${id}/query?where=1%3D1&outFields=ceg&outSR=4326&returnGeometry=true&f=json`, { headers: AGENT, signal: AbortSignal.timeout(30_000) });
        const body = res.ok ? await res.json() : null;
        if (!body?.features?.length) throw new Error(`HTTP ${res.status}, layer ${id}`);
        return body.features;
      }));
      places = placesOf(layers.flat());
    } catch (e) { console.warn(`  EPE map: ${(e as Error).message}, keeping ${places.size} known places`); }
    const heat = heatOf(units, places, today);
    await save('plants', { month: c.month, dataTo: today, plants: [...dams.plants, ...groups, ...heat.plants], unplaced: heat.unplaced, ...lines, inService: inService(units, today), itaipuPinned: dams.itaipuPinned } satisfies PlantsFile);
    return { dataTo: today };
  });
  await job('stations', async () => {
    const wanted = async (path: string, columns: string[]) => { const r = await read(path, columns); if (!r?.length) throw new Error(`${path}: not published`); return r; };
    const LIFE = ['id_estado', 'nom_subestacao', 'dat_entradaoperacao', 'dat_desativacao'];
    const [places, transformers, reactive, lines] = await Promise.all([
      wanted('subestacao/SUBESTACAO', ['id_subsistema', 'id_estado', 'nom_agente_principal', 'id_subestacao', 'nom_subestacao', 'val_niveltensao', 'val_latitude', 'val_longitude']),
      wanted('capacidade-transformacao/CAPACIDADE_TRANSFORMACAO', [...LIFE, 'val_tensaoprimario_kv', 'val_tensaosecundario_kv', 'val_potencianominal_mva']),
      wanted('equipamento_controle_reativo/EQP_CONTROLE_REATIVO', [...LIFE, 'nom_tipoequipamento', 'val_potreativanominal_mvar', 'val_limiteinferior_mvar', 'val_limitesuperior_mvar']),
      wanted('linha_transmissao/LINHA_TRANSMISSAO', ['id_estado_terminalde', 'id_estado_terminalpara', 'nom_subestacao_de', 'nom_subestacao_para', 'val_niveltensao_kv', 'dat_desativacao', 'dat_entradaoperacao', 'val_comprimento', 'val_capacoperlongacomlimit']),
    ]);
    const file = stationsOf(places, transformers, reactive, lines, now.toISOString().slice(0, 10));
    if (file.stations.length < 500) throw new Error(`only ${file.stations.length} substations`);
    await save('stations', file);
    return { dataTo: file.dataTo };
  });
  await job('outages', async () => {
    const rows = await read('interrupcao_carga/INTERRUPCAO_CARGA', ['cod_perturbacao', 'din_interrupcaocarga', 'id_subsistema', 'id_estado', 'nom_agente', 'val_cargainterrompida_mw', 'val_tempomedio_minutos', 'val_energianaosuprida_mwh', 'flg_envolveuredebasica', 'flg_envolveuredeoperacao']);
    const file = outagesOf(rows ?? [], Date.now());
    await save('outages', file);
    return { dataTo: file.dataTo };
  });
}
