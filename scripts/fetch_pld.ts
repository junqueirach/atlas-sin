// Spot price from CCEE, run by hand: npm run fetch:pld. Then commit public/data/pld.json.
// CCEE refuses some clients and is reported to refuse cloud servers. A refusal is reported here, never worked round.
import { localIso, pldRows, priceFile, type Row } from '../src/data/bulk.ts';
import { AGENT } from './lib/ons.ts';
import { save } from './lib/store.ts';

const API = 'https://dadosabertos.ccee.org.br/api/3/action/';
async function call(path: string): Promise<any> {
  const res = await fetch(API + path, { headers: AGENT, signal: AbortSignal.timeout(60_000) });
  const body = await res.text();
  let json: any;
  try { json = JSON.parse(body); } catch { throw new Error(`CCEE refused this client (HTTP ${res.status}). Download the file by hand from the pld_horario page.`); }
  if (!json.success) throw new Error(`CCEE: ${JSON.stringify(json.error)}`);
  return json.result;
}

const { resources } = await call('package_show?id=pld_horario');
const months = [...new Set(Array.from({ length: 33 }, (_, i) => i - 31).map(d => localIso(Date.now() + d * 86400e3).slice(0, 7).replace('-', '')))];
const rows: Row[] = [];
for (const m of months) {
  const id = resources.find((r: any) => r.name === `pld_horario_${m.slice(0, 4)}`)?.id;
  if (!id) { console.log(`no file for ${m.slice(0, 4)} yet`); continue; }
  const r = await call(`datastore_search?resource_id=${id}&limit=5000&filters=${encodeURIComponent(JSON.stringify({ MES_REFERENCIA: m }))}`);
  if (r.total > r.records.length) throw new Error(`${m}: ${r.total} rows, only ${r.records.length} received`);
  rows.push(...r.records);
}
const file = priceFile(pldRows(rows), 60, 30);
await save('pld', file);
console.log(`PLD to ${file.dataTo}`);
