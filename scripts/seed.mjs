// Before a release: keeps the finished monthly curtailment totals in the repository (scripts/seed), so that a first start
// does not download five years of monthly files. Takes only months the daily job no longer reads again.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const now = new Date(Date.now() - 3 * 3600e3);
const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1)).toISOString().slice(0, 7);
const load = n => JSON.parse(readFileSync(new URL(`../public/data/${n}.json`, import.meta.url), 'utf8'));
const old = rows => rows.filter(r => r.d.slice(0, 7) < first);
const files = {
  curtailment: { dataTo: '', days: [], months: old(load('curtailment').months), ranking: { month: '', groups: [] } },
  curtailment_hours: { rows: old(load('curtailment_hours').rows) },
};
mkdirSync(new URL('seed/', import.meta.url), { recursive: true });
for (const [n, v] of Object.entries(files)) writeFileSync(new URL(`seed/${n}.json`, import.meta.url), JSON.stringify(v));
console.log(`months before ${first}: ${files.curtailment.months.length} and ${files.curtailment_hours.rows.length} rows`);
