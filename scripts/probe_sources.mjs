#!/usr/bin/env node
// Checks every data source from THIS machine. Node 20+, no dependencies.
//   node scripts/probe_sources.mjs          -> table + support/probe_report.json
// Run it first, and again whenever a source looks broken. It never bypasses a block: it reports it.
import { writeFile, mkdir } from 'node:fs/promises';

const S3 = 'https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/';
const LIVE = 'https://tr.ons.org.br/Content/';
const now = new Date(Date.now() - 3 * 3600e3); // Brasilia civil time (UTC-3, no DST)
const pad = n => String(n).padStart(2, '0');
const month = off => {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + off, 1));
  return `${d.getUTCFullYear()}_${pad(d.getUTCMonth() + 1)}`;
};
const y = now.getUTCFullYear();
// Early in a year or month the current file may not exist yet, so the previous one is accepted.
const yearly = (dir, stem, cols) => ({ name: dir, kind: 'csv', cols, urls: [y, y - 1].map(v => `${S3}${dir}/${stem}_${v}.csv`) });
const monthly = (dir, stem, cols) => ({ name: dir, kind: 'csv', cols, urls: [0, -1].map(o => `${S3}${dir}/${stem}_${month(o)}.csv`) });

const SOURCES = [
  { name: 'live balance', kind: 'json', urls: [LIVE + 'GetBalancoEnergetico/null'], check: j => j?.sudesteECentroOeste?.geracao?.total > 0 && `reading ${j.Data}` },
  { name: 'live reservoirs', kind: 'json', urls: [LIVE + 'Get/SituacaoDosReservatorios'], check: j => Array.isArray(j) && j.length > 0 && `${j.length} reservoirs, ${j[0].Data?.slice(0, 10)}` },
  { name: 'live day curve', kind: 'json', urls: [LIVE + 'Get/Geracao_SIN_Eolica'], check: j => Array.isArray(j?.rows) && `${j.rows.length} points` },
  yearly('balanco_energia_subsistema_ho', 'BALANCO_ENERGIA_SUBSISTEMA', ['id_subsistema', 'din_instante', 'val_gersolar', 'val_carga', 'val_intercambio']),
  yearly('intercambio_nacional_ho', 'INTERCAMBIO_NACIONAL', ['din_instante', 'id_subsistema_origem', 'id_subsistema_destino', 'val_intercambiomwmed']),
  yearly('intercambio_internacional_ho', 'INTERCAMBIO_INTERNACIONAL', ['din_instante', 'nom_paisdestino', 'val_intercambiomwmed']),
  yearly('ear_subsistema_di', 'EAR_DIARIO_SUBSISTEMA', ['id_subsistema', 'ear_data', 'ear_verif_subsistema_percentual']),
  yearly('ena_subsistema_di', 'ENA_DIARIO_SUBSISTEMA', ['id_subsistema', 'ena_data', 'ena_bruta_regiao_percentualmlt']),
  yearly('cmo_tm', 'CMO_SEMIHORARIO', ['id_subsistema', 'din_instante', 'val_cmo']),
  monthly('restricao_coff_eolica_tm', 'RESTRICAO_COFF_EOLICA', ['din_instante', 'id_ons', 'cod_razaorestricao', 'val_geracaonaorealizadaapurada']),
  monthly('restricao_coff_fotovoltaica_tm', 'RESTRICAO_COFF_FOTOVOLTAICA', ['din_instante', 'id_ons', 'cod_razaorestricao', 'val_geracaonaorealizadaapurada']),
  monthly('fator_capacidade_2_di', 'FATOR_CAPACIDADE-2', ['nom_usina_conjunto', 'val_latitudesecoletora', 'val_longitudesecoletora', 'val_capacidadeinstalada']),
  monthly('geracao_usina_2_ho', 'GERACAO_USINA-2', ['din_instante', 'nom_usina', 'ceg', 'val_geracao']),
  { name: 'CCEE pld_horario', kind: 'json', urls: ['https://dadosabertos.ccee.org.br/api/3/action/package_show?id=pld_horario'], check: j => j?.success && `${j.result.resources.length} resources` },
  { name: 'ANEEL SIGA (plants)', kind: 'json', urls: ['https://dadosabertos.aneel.gov.br/api/3/action/datastore_search?resource_id=2f65a1b0-19b8-4360-8238-b34ab4693d55&limit=1'], check: j => j?.success && `fields: ${j.result.fields.map(f => f.id).join(', ')}` },
];

async function tryUrl(src, url) {
  const headers = { 'user-agent': 'brazil-grid-atlas-probe/1.0', origin: 'https://example.com' };
  if (src.kind === 'csv') headers.range = 'bytes=0-1999';
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
  const meta = { url, status: r.status, cors: r.headers.get('access-control-allow-origin') ?? 'none', lastModified: r.headers.get('last-modified') };
  if (!r.ok) { await r.body?.cancel(); return { ...meta, ok: false, detail: `HTTP ${r.status}` }; }
  if (src.kind === 'json') {
    const text = await r.text();
    let j; try { j = JSON.parse(text); } catch { return { ...meta, ok: false, detail: `not JSON: ${text.slice(0, 60)}` }; }
    const good = src.check(j);
    return { ...meta, ok: Boolean(good), detail: good || 'unexpected shape' };
  }
  // Read only the header, even if the server ignores Range.
  const reader = r.body.getReader(); const dec = new TextDecoder(); let text = '';
  while (!text.includes('\n')) { const { done, value } = await reader.read(); if (done) break; text += dec.decode(value, { stream: true }); }
  await reader.cancel();
  const head = text.replace(/^\uFEFF/, '').split(/\r?\n/)[0].split(';').map(s => s.trim());
  const missing = src.cols.filter(c => !head.includes(c));
  return { ...meta, ok: !missing.length, detail: missing.length ? `MISSING ${missing.join(', ')}` : `${head.length} columns ok`, header: head };
}

const report = await Promise.all(SOURCES.map(async src => {
  let last;
  for (const url of src.urls) {
    try { last = await tryUrl(src, url); } catch (e) { last = { url, ok: false, status: null, cors: '-', detail: `${e.name}: ${e.cause?.code ?? e.message}` }; }
    if (last.ok) break;
  }
  return { name: src.name, ...last };
}));
for (const r of report) console.log(`${r.ok ? 'OK  ' : 'FAIL'} ${r.name.padEnd(32)} cors=${String(r.cors).padEnd(20)} ${r.lastModified ?? ''} ${r.detail}`);
await mkdir('support', { recursive: true });
await writeFile('support/probe_report.json', JSON.stringify({ at: new Date().toISOString(), report }, null, 2));
console.log(`\n${report.filter(r => r.ok).length}/${report.length} sources ok. Details: support/probe_report.json`);
